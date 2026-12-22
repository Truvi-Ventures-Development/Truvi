import { Router } from "express";
import fs from "node:fs";
import { isWebhookTokenValid } from "../lib/webhookToken";
import { trustedExotelRecordingUrl } from "../lib/trustedExotelRecordingUrl";
import { and, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { getDb } from "../config/db";
import { automationJobs, buyerCrmLeadAssignments, buyerCrmLeads, calls, projects, users, CallStatus } from "../db/schema";
import { authenticate, requireRole, AuthedRequest } from "../middleware/auth";
import { isValidId } from "../lib/ids";
import { getEnv } from "../config/env";
import { getTelephonyProvider } from "../services/telephony";
import {
  applyBolnaWebhook,
  enqueueManualAiCall,
  enqueueNeverCalledLeads,
  getBolnaRecordingBody,
  getCallAutomationDashboard,
  getCallAutomationSettings,
  getCallAutomationConfigStatus,
  getPrivateRecording,
  updateCallAutomationSettings,
} from "../services/callAutomation";


const MAX_RECORDING_BYTES = 100 * 1024 * 1024;
const MAX_RECORDING_REDIRECTS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/** Fetch only approved Exotel S3 recordings; validate every redirect target. */
async function fetchTrustedRecording(rawUrl: string, authorization?: string): Promise<Response | null> {
  const initial = trustedExotelRecordingUrl(rawUrl);
  if (!initial) return null;
  let current = initial;

  for (let hop = 0; hop <= MAX_RECORDING_REDIRECTS; hop += 1) {
    const headers: Record<string, string> = {};
    // Preserve existing provider authentication on the original destination
    // and same-host redirects only. Never forward it to a different host.
    if (authorization && current.hostname === initial.hostname) headers.Authorization = authorization;

    const upstream = await fetch(current.toString(), {
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    if (!REDIRECT_STATUSES.has(upstream.status)) return upstream;

    const location = upstream.headers.get("location");
    await upstream.body?.cancel().catch(() => {});
    if (!location || hop === MAX_RECORDING_REDIRECTS) return null;

    let redirectTarget: URL;
    try {
      redirectTarget = new URL(location, current);
    } catch {
      return null;
    }
    const trustedTarget = trustedExotelRecordingUrl(redirectTarget.toString());
    if (!trustedTarget) return null;
    current = trustedTarget;
  }

  return null;
}

/** Bounded read: a provider or stale database URL cannot exhaust server memory. */
async function readRecordingBody(upstream: Response): Promise<Buffer | null> {
  const declaredLength = Number(upstream.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_RECORDING_BYTES) {
    await upstream.body?.cancel().catch(() => {});
    return null;
  }

  const reader = upstream.body?.getReader();
  if (!reader) return null;
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_RECORDING_BYTES) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, totalBytes);
}

const router = Router();

// ── Employee: own website-call history ─────────────────────────────────────
// Employees can see only calls they placed. Phone numbers and provider URLs
// are intentionally omitted; Admins can review the full call log separately.
router.get("/employee/calls", authenticate, requireRole("EMPLOYEE"), async (req: AuthedRequest, res) => {
  const db = getDb();
  const userId = req.user!.userId;
  const rows = await db
    .select()
    .from(calls)
    .where(eq(calls.employeeId, userId))
    .orderBy(desc(calls.createdAt))
    .limit(100);

  const projectIds = [...new Set(rows.flatMap((row) => row.projectId ? [row.projectId] : []))];
  const leadIds = [...new Set(rows.flatMap((row) => row.buyerCrmLeadId ? [row.buyerCrmLeadId] : []))];
  const projectRows = projectIds.length
    ? await db.select({ id: projects._id, name: projects.name }).from(projects).where(inArray(projects._id, projectIds))
    : [];
  const leadRows = leadIds.length
    ? await db.select({ id: buyerCrmLeads._id, name: buyerCrmLeads.fullName }).from(buyerCrmLeads).where(inArray(buyerCrmLeads._id, leadIds))
    : [];
  const projectNames = new Map(projectRows.map((project) => [String(project.id), project.name]));
  const leadNames = new Map(leadRows.map((lead) => [String(lead.id), lead.name]));

  res.json({
    calls: rows.map((row) => ({
      id: row._id,
      leadName: row.buyerCrmLeadId ? leadNames.get(String(row.buyerCrmLeadId)) ?? "Buyer lead" : null,
      projectName: row.projectId ? projectNames.get(String(row.projectId)) ?? null : null,
      status: row.status,
      startedAt: row.startedAt?.toISOString() ?? null,
      endedAt: row.endedAt?.toISOString() ?? null,
      durationSec: row.durationSec,
      createdAt: row.createdAt?.toISOString() ?? null,
    })),
    total: rows.length,
  });
});

// ── Admin control center for consent-gated AI calling ───────────────────────
router.get("/admin/calls/automation", authenticate, requireRole("ADMIN"), async (_req, res) => {
  res.json(await getCallAutomationDashboard());
});

router.patch("/admin/calls/automation", authenticate, requireRole("ADMIN"), async (req: AuthedRequest, res) => {
  if (typeof req.body?.autoCallNewLeads !== "boolean") {
    return res.status(400).json({ error: "Choose whether automatic calls on new consented leads are enabled." });
  }
  try {
    const settings = await updateCallAutomationSettings({
      autoCallNewLeads: req.body.autoCallNewLeads,
      updatedById: req.user!.userId,
    });
    return res.json({ settings, config: getCallAutomationConfigStatus() });
  } catch (error) {
    return res.status(409).json({ error: error instanceof Error ? error.message : "Could not update calling settings." });
  }
});

router.post("/admin/calls/automation/queue-never-called", authenticate, requireRole("ADMIN"), async (req: AuthedRequest, res) => {
  const limit = Number(req.body?.limit ?? 100);
  try {
    const result = await enqueueNeverCalledLeads(req.user!.userId, Number.isFinite(limit) ? limit : 100);
    return res.status(200).json({
      ...result,
      message: result.queued > 0
        ? `Queued ${result.queued} never-called consented lead(s). Calls are staggered by 90 seconds within calling hours.`
        : "No eligible never-called consented leads were queued.",
    });
  } catch (error) {
    return res.status(409).json({ error: error instanceof Error ? error.message : "Could not queue never-called leads." });
  }
});

router.post("/admin/leads/ai-call/bulk", authenticate, requireRole("ADMIN"), async (req: AuthedRequest, res) => {
  const rawIds = req.body?.leadIds;
  if (!Array.isArray(rawIds) || rawIds.length < 1 || rawIds.length > 100 || rawIds.some((id) => typeof id !== "string" || !isValidId(id))) {
    return res.status(400).json({ error: "Select between 1 and 100 valid buyer leads." });
  }

  const leadIds = [...new Set(rawIds as string[])];
  const db = getDb();
  const rows = await db.select().from(buyerCrmLeads).where(inArray(buyerCrmLeads._id, leadIds));
  const byId = new Map(rows.map((lead) => [lead._id, lead]));
  const result = {
    requested: leadIds.length,
    queued: 0,
    skippedConsent: 0,
    skippedAlreadyCalledOrQueued: 0,
    skippedInvalidOrClosed: 0,
    skippedConfiguration: 0,
    notFound: 0,
    failed: 0,
  };

  for (const leadId of leadIds) {
    const lead = byId.get(leadId);
    if (!lead) {
      result.notFound += 1;
      continue;
    }
    if (!lead.contactConsent || !lead.contactConsentAt || !lead.consentBasis?.trim()) {
      result.skippedConsent += 1;
      continue;
    }
    try {
      await enqueueManualAiCall(lead, req.user!.userId, {
        delayMs: result.queued * 90_000,
        trigger: "admin_bulk_queue",
      });
      result.queued += 1;
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      if (/contact permission/i.test(reason)) result.skippedConsent += 1;
      else if (/last two hours|already has an AI call waiting/i.test(reason)) result.skippedAlreadyCalledOrQueued += 1;
      else if (/valid Indian mobile|closed/i.test(reason)) result.skippedInvalidOrClosed += 1;
      else if (/not configured/i.test(reason)) result.skippedConfiguration += 1;
      else result.failed += 1;
    }
  }

  return res.status(200).json({
    ...result,
    message: `Queued ${result.queued} consented lead(s). Calls are staggered and will start only during the configured calling window.`,
  });
});

router.post("/admin/leads/:id/ai-call", authenticate, requireRole("ADMIN"), async (req: AuthedRequest, res) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Buyer lead not found." });
  const db = getDb();
  const [lead] = await db.select().from(buyerCrmLeads).where(eq(buyerCrmLeads._id, req.params.id)).limit(1);
  if (!lead) return res.status(404).json({ error: "Buyer lead not found." });
  try {
    const job = await enqueueManualAiCall(lead, req.user!.userId);
    return res.status(202).json({ jobId: job._id, runAt: job.runAt.toISOString(), message: "AI call queued for the next allowed calling time." });
  } catch (error) {
    return res.status(409).json({ error: error instanceof Error ? error.message : "Could not queue this AI call." });
  }
});

// Bolna sends status events to this URL. The shared token is never returned by
// the API and the event body is only used after checking its execution ID.
router.post("/calls/webhook/bolna", async (req, res) => {
  const token = getEnv().telephony.webhookToken;
  if (!token) return res.status(503).json({ error: "Call status webhook is not configured." });
  if (!isWebhookTokenValid(req.query.token, token)) return res.status(401).json({ error: "Unauthorized." });
  try {
    await applyBolnaWebhook({ ...req.body, ...req.query });
    return res.json({ ok: true });
  } catch (error) {
    console.warn("Bolna call webhook processing failed.", error instanceof Error ? error.message : "");
    return res.status(500).json({ error: "Bolna call webhook processing failed." });
  }
});

function callbackUrl(): string {
  const base = getEnv().publicUrl || process.env.PUBLIC_URL || "http://localhost:5000";
  const token = getEnv().telephony.webhookToken;
  return `${base}/api/calls/webhook/exotel${token ? `?token=${encodeURIComponent(token)}` : ""}`;
}

// ── CP initiates a masked call to the listing's developer ───────────────────
// POST /api/projects/:projectId/call-developer
router.post(
  "/projects/:projectId/call-developer",
  authenticate,
  requireRole("CP", "ADMIN"),
  async (req: AuthedRequest, res) => {
    const { projectId } = req.params;
    if (!isValidId(projectId)) return res.status(400).json({ error: "Invalid project id" });

    const db = getDb();
    const [project] = await db
      .select({ _id: projects._id, name: projects.name, developerId: projects.developerId })
      .from(projects)
      .where(eq(projects._id, projectId));
    if (!project) return res.status(404).json({ error: "Project not found" });

    // Both real numbers are looked up here on the server and NEVER returned.
    const [cp] = await db.select({ _id: users._id, phone: users.phone }).from(users).where(eq(users._id, req.user!.userId));
    const [dev] = await db.select({ _id: users._id, phone: users.phone }).from(users).where(eq(users._id, project.developerId));

    if (!cp?.phone) return res.status(400).json({ error: "Add a verified phone number to your profile to place a call." });
    if (!dev?.phone) return res.status(409).json({ error: "This developer hasn't added a contact number yet." });

    const provider = getTelephonyProvider();
    if (!provider.isConfigured()) {
      return res.status(503).json({ error: "Calling is not available right now. Please try again later." });
    }

    if (!getEnv().telephony.webhookToken) {
      return res.status(503).json({ error: "Calling is not available because the secure status callback is not configured." });
    }

    const callerId = getEnv().telephony.exotel.callerId;
    let providerCallId: string | null = null;
    let status: CallStatus = "INITIATED";
    try {
      const result = await provider.connect({
        firstNumber: cp.phone,
        secondNumber: dev.phone,
        callerId,
        statusCallbackUrl: callbackUrl(),
        record: getEnv().telephony.exotel.record,
      });
      providerCallId = result.providerCallId;
      status = result.status;
    } catch (err) {
      console.warn("Masked call failed:", err instanceof Error ? err.message : err);
      // Log the failed attempt for the admin call list, then report a clean error.
      await db.insert(calls).values({
        projectId, cpId: cp._id, developerId: dev._id, provider: provider.name,
        virtualNumber: callerId, status: "FAILED",
      }).catch(() => {});
      // 400 (not 5xx): the provider rejected the request (e.g. calling isn't
      // fully activated yet, or a number isn't verified), so a gateway proxy
      // won't swallow the body and a clear, non-alarming message reaches the
      // caller.
      return res.status(400).json({
        error: "Calling isn't available right now. Please try again later.",
        reason: "unavailable",
      });
    }

    const [row] = await db
      .insert(calls)
      .values({
        projectId,
        cpId: cp._id,
        developerId: dev._id,
        provider: provider.name,
        providerCallId,
        virtualNumber: callerId,
        status,
        startedAt: new Date(),
      })
      .returning({ _id: calls._id, status: calls.status });

    // No phone numbers in the response — the provider bridges the call.
    res.status(201).json({
      callId: row._id,
      status: row.status,
      message: "Connecting your call — your phone will ring shortly. Numbers stay private and the call may be recorded.",
    });
  },
);

// ── Provider status/recording webhook (public, token-guarded) ───────────────
// POST /api/calls/webhook/:provider?token=...
router.post("/calls/webhook/:provider", async (req, res) => {
  const token = getEnv().telephony.webhookToken;
  // Fail closed: an unset webhook token must not make this public callback open.
  if (!token) return res.status(503).json({ error: "Call status webhook is not configured" });
  if (!isWebhookTokenValid(req.query.token, token)) return res.status(401).json({ error: "Unauthorized" });

  try {
    const provider = getTelephonyProvider();
    const update = provider.parseWebhook({ ...req.body, ...req.query });
    if (update.providerCallId) {
      const db = getDb();
      const patch: Record<string, unknown> = { updatedAt: new Date() };
      if (update.status) patch.status = update.status;
      if (update.durationSec != null) patch.durationSec = update.durationSec;
      if (update.recordingUrl) patch.recordingUrl = update.recordingUrl;
      if (update.recordingId) patch.recordingId = update.recordingId;
      if (update.startedAt) patch.startedAt = update.startedAt;
      if (update.endedAt) patch.endedAt = update.endedAt;
      await db.update(calls).set(patch).where(eq(calls.providerCallId, update.providerCallId));
    }
  } catch (err) {
    console.warn("Call webhook error:", err instanceof Error ? err.message : err);
  }
  // Always 200 so the provider doesn't retry-storm.
  res.json({ ok: true });
});

// ── Admin: list calls with filters ──────────────────────────────────────────
// GET /api/admin/calls?projectId=&developerId=&cpId=&status=&from=&to=&page=
router.get("/admin/calls", authenticate, requireRole("ADMIN"), async (req: AuthedRequest, res) => {
  const db = getDb();
  const q = req.query;
  const conds = [] as any[];
  if (typeof q.projectId === "string" && isValidId(q.projectId)) conds.push(eq(calls.projectId, q.projectId));
  if (typeof q.developerId === "string" && isValidId(q.developerId)) conds.push(eq(calls.developerId, q.developerId));
  if (typeof q.cpId === "string" && isValidId(q.cpId)) conds.push(eq(calls.cpId, q.cpId));
  if (typeof q.status === "string" && q.status) conds.push(eq(calls.status, q.status as CallStatus));
  if (typeof q.from === "string" && q.from) { const d = new Date(q.from); if (!isNaN(d.getTime())) conds.push(gte(calls.createdAt, d)); }
  if (typeof q.to === "string" && q.to) { const d = new Date(q.to); if (!isNaN(d.getTime())) { d.setHours(23, 59, 59, 999); conds.push(lte(calls.createdAt, d)); } }

  const where = conds.length ? and(...conds) : undefined;
  const limit = Math.min(Number(q.limit) || 50, 200);
  const page = Math.max(Number(q.page) || 1, 1);

  const rows = await db
    .select()
    .from(calls)
    .where(where)
    .orderBy(desc(calls.createdAt))
    .limit(limit)
    .offset((page - 1) * limit);

  // Resolve display names in batch (never any phone numbers).
  const projectIds = [...new Set(rows.flatMap((r) => r.projectId ? [r.projectId] : []))];
  const userIds = [...new Set(rows.flatMap((r) => [r.developerId, r.cpId, r.employeeId].filter((id): id is string => Boolean(id))))];
  const crmLeadIds = [...new Set(rows.flatMap((r) => r.buyerCrmLeadId ? [r.buyerCrmLeadId] : []))];
  const projectRows = projectIds.length ? await db.select({ _id: projects._id, name: projects.name }).from(projects).where(inArray(projects._id, projectIds)) : [];
  const userRows = userIds.length ? await db.select({ _id: users._id, name: users.name }).from(users).where(inArray(users._id, userIds)) : [];
  const crmLeadRows = crmLeadIds.length ? await db.select({ _id: buyerCrmLeads._id, name: buyerCrmLeads.fullName }).from(buyerCrmLeads).where(inArray(buyerCrmLeads._id, crmLeadIds)) : [];
  const projName = new Map(projectRows.map((p) => [String(p._id), p.name]));
  const userName = new Map(userRows.map((u) => [String(u._id), u.name]));
  const crmLeadName = new Map(crmLeadRows.map((lead) => [String(lead._id), lead.name]));

  const [{ count } = { count: 0 }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(calls)
    .where(where);

  res.json({
    calls: rows.map((c) => ({
      ...serializeCall(c),
      projectName: c.projectId ? projName.get(String(c.projectId)) ?? null : null,
      developerName: c.developerId ? userName.get(String(c.developerId)) ?? null : null,
      cpName: c.cpId ? userName.get(String(c.cpId)) ?? null : null,
      employeeName: c.employeeId ? userName.get(String(c.employeeId)) ?? null : null,
      leadName: c.buyerCrmLeadId ? crmLeadName.get(String(c.buyerCrmLeadId)) ?? null : null,
    })),
    total: Number(count),
    page,
    limit,
  });
});

// ── Admin: one call ─────────────────────────────────────────────────────────
router.get("/admin/calls/:callId", authenticate, requireRole("ADMIN"), async (req: AuthedRequest, res) => {
  const { callId } = req.params;
  if (!isValidId(callId)) return res.status(400).json({ error: "Invalid call id" });
  const db = getDb();
  const [row] = await db.select().from(calls).where(eq(calls._id, callId));
  if (!row) return res.status(404).json({ error: "Call not found" });
  res.json({ call: { ...serializeCall(row), transcript: row.transcript, extractedData: row.extractedData } });
});

// ── Admin: stream a call recording (proxied — provider URL never exposed) ────
router.get("/admin/calls/:callId/recording", authenticate, requireRole("ADMIN"), async (req: AuthedRequest, res) => {
  const { callId } = req.params;
  if (!isValidId(callId)) return res.status(400).json({ error: "Invalid call id" });
  const db = getDb();
  const [row] = await db.select().from(calls).where(eq(calls._id, callId));
  if (!row) return res.status(404).json({ error: "No recording available" });

  try {
    if (row.recordingStoragePath) {
      const recording = await getPrivateRecording(row.recordingStoragePath);
      if (recording) {
        res.setHeader("Content-Type", recording.mimeType);
        res.setHeader("Cache-Control", "private, no-store");
        const stream = fs.createReadStream(recording.path);
        stream.on("error", () => res.destroy());
        stream.pipe(res);
        return;
      }
    }
    if (!row.recordingUrl) return res.status(404).json({ error: "No recording available" });

    if (row.provider === "bolna") {
      const recording = await getBolnaRecordingBody(row.recordingUrl);
      if (!recording) return res.status(502).json({ error: "Couldn't fetch the recording from the calling provider." });
      res.setHeader("Content-Type", recording.mimeType);
      res.setHeader("Content-Length", String(recording.bytes.length));
      res.setHeader("Cache-Control", "private, no-store");
      res.end(recording.bytes);
      return;
    }

    const e = getEnv().telephony.exotel;
    const authorization = row.provider === "exotel" && e.apiKey && e.apiToken
      ? `Basic ${Buffer.from(`${e.apiKey}:${e.apiToken}`).toString("base64")}`
      : undefined;
    const upstream = await fetchTrustedRecording(row.recordingUrl, authorization);
    if (!upstream || !upstream.ok || !upstream.body) {
      return res.status(502).json({ error: "Couldn't fetch the recording from a trusted provider URL" });
    }

    const recording = await readRecordingBody(upstream);
    if (!recording) return res.status(502).json({ error: "Recording is too large or could not be read safely" });
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "audio/mpeg");
    res.setHeader("Content-Length", String(recording.length));
    res.setHeader("Cache-Control", "private, no-store");
    res.end(recording);
  } catch {
    if (!res.headersSent) res.status(502).json({ error: "Couldn't fetch the recording" });
    else res.destroy();
  }
});

/** Call row shaped for the admin UI — never includes any real phone number. */
function serializeCall(c: typeof calls.$inferSelect) {
  return {
    id: c._id,
    projectId: c.projectId,
    cpId: c.cpId,
    developerId: c.developerId,
    buyerCrmLeadId: c.buyerCrmLeadId,
    employeeId: c.employeeId,
    provider: c.provider,
    virtualNumber: c.virtualNumber,
    status: c.status,
    startedAt: c.startedAt ? c.startedAt.toISOString() : null,
    endedAt: c.endedAt ? c.endedAt.toISOString() : null,
    durationSec: c.durationSec,
    hasRecording: !!(c.recordingStoragePath || c.recordingUrl),
    aiSummary: c.aiSummary,
    hasTranscript: Boolean(c.transcript),
    createdAt: c.createdAt ? c.createdAt.toISOString() : null,
  };
}

export default router;
