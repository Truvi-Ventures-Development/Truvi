import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import { getDb } from "../config/db";
import { getEnv } from "../config/env";
import {
  aiCallSettings,
  automationJobs,
  buyerCrmActivities,
  buyerCrmLeadAssignments,
  buyerCrmLeads,
  calls,
  employees,
  projects,
  users,
  type AutomationJobStatus,
  type IAutomationJob,
  type IBuyerCrmLead,
  type InterestLevel,
} from "../db/schema";
import { createNotifications } from "./notificationService";
import { PRIVATE_UPLOAD_DIR } from "./privateFiles";

const TIME_ZONE = "Asia/Kolkata";
const DEFAULT_MAX_CALL_ATTEMPTS = 3;
const RETRY_DELAY_MS = 2 * 60 * 60 * 1000;
const TRANSIENT_FAILURE_RETRY_DELAY_MS = 30 * 60 * 1000;
const STALE_JOB_MS = 15 * 60 * 1000;
const MAX_RECORDING_BYTES = 100 * 1024 * 1024;
const MAX_RECORDING_REDIRECTS = 3;
const BOLNA_RECONCILE_INTERVAL_MS = 45_000;
const BOLNA_RECONCILE_MAX_AGE_MS = 7 * 24 * 60 * 60_000;
const BOLNA_RECONCILE_BATCH_SIZE = 5;
const TERMINAL_BOLNA_STATUSES = new Set(["completed", "no-answer", "busy", "failed", "canceled", "stopped", "error", "balance-low"]);
let schedulerStarted = false;
let schedulerRunning = false;
let bolnaReconciliationRunning = false;

export type CallAutomationConfigStatus = {
  configured: boolean;
  bolnaConfigured: boolean;
  webhookConfigured: boolean;
  missing: string[];
};

export function getCallAutomationConfigStatus(): CallAutomationConfigStatus {
  const env = getEnv();
  const missing: string[] = [];
  if (!env.voiceAi.bolnaApiKey) missing.push("BOLNA_API_KEY");
  if (!env.voiceAi.bolnaAgentId) missing.push("BOLNA_AGENT_ID");
  if (!env.telephony.webhookToken) missing.push("TELEPHONY_WEBHOOK_TOKEN");
  if (!/^https:\/\//i.test(env.publicUrl)) missing.push("PUBLIC_URL (HTTPS)");
  return {
    configured: missing.length === 0,
    bolnaConfigured: Boolean(env.voiceAi.bolnaApiKey && env.voiceAi.bolnaAgentId),
    webhookConfigured: Boolean(env.telephony.webhookToken && /^https:\/\//i.test(env.publicUrl)),
    missing,
  };
}

export function normalizeIndianMobile(value: string | null | undefined): string | null {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (digits.startsWith("0091")) digits = digits.slice(4);
  else if (digits.startsWith("91") && digits.length >= 12) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

function parseClock(value: string, fallback: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(value || fallback);
  if (!match) return parseClock(fallback, "09:30");
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return parseClock(fallback, "09:30");
  return hours * 60 + minutes;
}

/** Indian Standard Time has no daylight-saving transitions (UTC+05:30). */
export function nextAllowedCallAt(now: Date, delayMs: number, start = "09:30", end = "19:30"): Date {
  const proposed = new Date(now.getTime() + Math.max(0, delayMs));
  const ist = new Date(proposed.getTime() + 330 * 60_000);
  const currentMinutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const startMinutes = parseClock(start, "09:30");
  const endMinutes = parseClock(end, "19:30");
  const target = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
  if (currentMinutes < startMinutes) {
    target.setUTCMinutes(startMinutes);
  } else if (currentMinutes >= endMinutes) {
    target.setUTCDate(target.getUTCDate() + 1);
    target.setUTCMinutes(startMinutes);
  } else {
    return proposed;
  }
  return new Date(target.getTime() - 330 * 60_000);
}

export async function getCallAutomationSettings() {
  const db = getDb();
  const [settings] = await db.select().from(aiCallSettings).where(eq(aiCallSettings._id, true)).limit(1);
  return settings ?? {
    _id: true,
    autoCallNewLeads: false,
    autoWhatsAppNewMissedLeads: false,
    workingStart: "09:30",
    workingEnd: "19:30",
    timezone: TIME_ZONE,
    updatedById: null,
    updatedAt: new Date(0),
  };
}

export async function updateCallAutomationSettings(input: {
  autoCallNewLeads?: boolean;
  autoWhatsAppNewMissedLeads?: boolean;
  updatedById: string;
}) {
  const db = getDb();
  const [current] = await db.select().from(aiCallSettings).where(eq(aiCallSettings._id, true)).limit(1);
  const nextAutoCall = input.autoCallNewLeads ?? current?.autoCallNewLeads ?? false;
  if (nextAutoCall && !getCallAutomationConfigStatus().configured) {
    throw new Error("Complete the Bolna API, agent, HTTPS site URL, and webhook configuration before enabling automatic calls.");
  }
  const [updated] = await db.insert(aiCallSettings).values({
    _id: true,
    autoCallNewLeads: nextAutoCall,
    autoWhatsAppNewMissedLeads: input.autoWhatsAppNewMissedLeads ?? current?.autoWhatsAppNewMissedLeads ?? false,
    updatedById: input.updatedById,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: aiCallSettings._id,
    set: {
      autoCallNewLeads: nextAutoCall,
      autoWhatsAppNewMissedLeads: input.autoWhatsAppNewMissedLeads ?? current?.autoWhatsAppNewMissedLeads ?? false,
      updatedById: input.updatedById,
      updatedAt: new Date(),
    },
  }).returning();
  return updated;
}

export type AutonomousLeadCallQueueResult =
  | "NO_CONSENT"
  | "AUTO_CALL_DISABLED"
  | "LEAD_NOT_FOUND"
  | "CONSENT_NOT_RECORDED"
  | "HISTORICAL_IMPORT"
  | "RECENT_CALL_EXISTS"
  | "ALREADY_QUEUED"
  | "CALLING_PROVIDER_NOT_CONFIGURED"
  | "QUEUED";

/** Called after a genuinely new CRM lead is saved. Automatic calling is opt-in and OFF by default. */
export async function enqueueAutonomousLeadCall(leadId: string, leadHasConsent: boolean): Promise<AutonomousLeadCallQueueResult> {
  if (!leadHasConsent) return "NO_CONSENT";
  const settings = await getCallAutomationSettings();
  if (!settings.autoCallNewLeads) return "AUTO_CALL_DISABLED";
  const db = getDb();
  const [lead] = await db.select({
    contactConsent: buyerCrmLeads.contactConsent,
    contactConsentAt: buyerCrmLeads.contactConsentAt,
    consentBasis: buyerCrmLeads.consentBasis,
    createdAt: buyerCrmLeads.createdAt,
  }).from(buyerCrmLeads).where(eq(buyerCrmLeads._id, leadId)).limit(1);
  if (!lead) return "LEAD_NOT_FOUND";
  if (!lead.contactConsent || !lead.contactConsentAt || !lead.consentBasis?.trim()) return "CONSENT_NOT_RECORDED";
  if (!getCallAutomationConfigStatus().configured) return "CALLING_PROVIDER_NOT_CONFIGURED";
  // Historical backfills never trigger calls automatically. The admin can
  // explicitly queue these through the CSV import option or bulk lead actions.
  if (lead.createdAt.getTime() < Date.now() - 24 * 60 * 60_000) return "HISTORICAL_IMPORT";
  const [recentCall] = await db.select({ _id: calls._id }).from(calls)
    .where(and(eq(calls.buyerCrmLeadId, leadId), gte(calls.createdAt, new Date(Date.now() - 2 * 60 * 60_000))))
    .orderBy(desc(calls.createdAt)).limit(1);
  if (recentCall) return "RECENT_CALL_EXISTS";
  const [job] = await db.insert(automationJobs).values({
    leadId,
    jobType: "AI_CALL",
    status: "PENDING",
    dedupeKey: `lead-ai-call:${leadId}:${lead.contactConsentAt.getTime()}`,
    runAt: nextAllowedCallAt(new Date(), 30_000, settings.workingStart, settings.workingEnd),
    maxAttempts: DEFAULT_MAX_CALL_ATTEMPTS,
    payload: { trigger: "new_lead", manual: false },
  }).onConflictDoNothing({ target: automationJobs.dedupeKey }).returning({ _id: automationJobs._id });
  return job ? "QUEUED" : "ALREADY_QUEUED";
}

/** Explicit operator action for one consented lead; can be staggered for safe bulk queues. */
export async function enqueueManualAiCall(
  lead: IBuyerCrmLead,
  actorUserId: string,
  options: { delayMs?: number; trigger?: string } = {},
): Promise<IAutomationJob> {
  if (!lead.contactConsent || !lead.contactConsentAt || !lead.consentBasis?.trim()) {
    throw new Error("A recorded contact permission is required before queuing this AI call.");
  }
  if (["CONVERTED", "LOST"].includes(lead.status)) throw new Error("This lead is closed and cannot be queued for another call.");
  const recipient = normalizeIndianMobile(lead.phone);
  if (!recipient) throw new Error("This lead does not have a valid Indian mobile number.");
  if (!getCallAutomationConfigStatus().configured) throw new Error("Autonomous calling is not configured on the server yet.");
  const settings = await getCallAutomationSettings();
  const db = getDb();
  const [recentCall] = await db.select({ _id: calls._id }).from(calls)
    .where(and(eq(calls.buyerCrmLeadId, lead._id), gte(calls.createdAt, new Date(Date.now() - 2 * 60 * 60_000))))
    .orderBy(desc(calls.createdAt)).limit(1);
  if (recentCall) throw new Error("A call was already placed for this lead in the last two hours.");
  const [existingJob] = await db.select({ _id: automationJobs._id }).from(automationJobs)
    .where(and(eq(automationJobs.leadId, lead._id), eq(automationJobs.jobType, "AI_CALL"), inArray(automationJobs.status, ["PENDING", "RUNNING"])))
    .limit(1);
  if (existingJob) throw new Error("This lead already has an AI call waiting in the queue.");
  const delayMs = Math.min(Math.max(0, options.delayMs ?? 0), 24 * 60 * 60_000);
  const firstAllowed = nextAllowedCallAt(new Date(), 0, settings.workingStart, settings.workingEnd);
  const runAt = nextAllowedCallAt(new Date(firstAllowed.getTime() + delayMs), 0, settings.workingStart, settings.workingEnd);
  const [job] = await db.insert(automationJobs).values({
    leadId: lead._id,
    jobType: "AI_CALL",
    status: "PENDING",
    dedupeKey: `manual-ai-call:${lead._id}:${cryptoRandomId()}`,
    runAt,
    maxAttempts: DEFAULT_MAX_CALL_ATTEMPTS,
    payload: { trigger: options.trigger ?? "admin_requested", manual: true, actorUserId },
  }).returning();
  return job;
}

function cryptoRandomId(): string {
  return randomUUID();
}

/** Cancel queued calls immediately when a lead withdraws permission. */
export async function cancelPendingLeadCalls(leadId: string): Promise<void> {
  const db = getDb();
  await db.update(automationJobs).set({
    status: "CANCELED",
    lastError: "Contact permission was withdrawn before the call started.",
    updatedAt: new Date(),
  }).where(and(
    eq(automationJobs.leadId, leadId),
    eq(automationJobs.jobType, "AI_CALL"),
    eq(automationJobs.status, "PENDING"),
  ));
}

function bolnaApiUrl(pathname: string): string {
  return `https://api.bolna.ai${pathname}`;
}

function isTransientCallError(message: string): boolean {
  return /HTTP\s+(429|5\d\d)|timeout|timed out|network|ECONNRESET|EAI_AGAIN|ETIMEDOUT|ENOTFOUND|fetch failed|rate limit|temporar|overloaded/i.test(message);
}

function sanitizeCallDiagnostic(value: string): string {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
    .replace(/\b(api[_-]?key|token|authorization)\b\s*[:=]\s*["']?[^,\s"']+/gi, "$1=[redacted]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[phone redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);
}

async function bolnaRequest(pathname: string, init?: RequestInit): Promise<Record<string, any>> {
  const apiKey = getEnv().voiceAi.bolnaApiKey;
  if (!apiKey) throw new Error("Bolna calling is not configured.");
  const response = await fetch(bolnaApiUrl(pathname), {
    ...init,
    headers: {
      Authorization: "Bearer " + apiKey,
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });

  const responseText = await response.text().catch(() => "");
  let body: Record<string, any> = {};
  if (responseText) {
    try {
      const parsed = JSON.parse(responseText);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed;
    } catch {
      // Some provider failures return plain text rather than JSON.
    }
  }

  if (!response.ok) {
    const detailValue = body.message ?? body.detail ?? body.description ??
      (typeof body.error === "string" ? body.error : body.error?.message);
    const detail = typeof detailValue === "string" ? detailValue : responseText;
    const diagnostic = sanitizeCallDiagnostic(detail);
    const reason = diagnostic || (response.status === 429 ? "rate limit exceeded" : "no provider error detail returned");
    throw new Error("Bolna HTTP " + response.status + ": " + reason);
  }

  return body;
}

function escapeText(value: unknown, limit = 500): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ").trim();
  return normalized ? normalized.slice(0, limit) : null;
}

async function callBolna(job: IAutomationJob): Promise<void> {
  const db = getDb();
  const [lead] = await db.select().from(buyerCrmLeads).where(eq(buyerCrmLeads._id, job.leadId)).limit(1);
  if (!lead) {
    await db.update(automationJobs).set({ status: "CANCELED", lastError: "Lead no longer exists.", updatedAt: new Date() }).where(eq(automationJobs._id, job._id));
    return;
  }
  if (!lead.contactConsent || !lead.contactConsentAt || !lead.consentBasis?.trim()) {
    await db.update(automationJobs).set({ status: "CANCELED", lastError: "Recorded contact permission is missing or was withdrawn.", updatedAt: new Date() }).where(eq(automationJobs._id, job._id));
    return;
  }
  if (["CONVERTED", "LOST"].includes(lead.status)) {
    await db.update(automationJobs).set({ status: "CANCELED", lastError: "Lead is closed.", updatedAt: new Date() }).where(eq(automationJobs._id, job._id));
    return;
  }
  const isManual = job.payload?.manual === true;
  const settings = await getCallAutomationSettings();
  if (!isManual && !settings.autoCallNewLeads) {
    await db.update(automationJobs).set({ status: "CANCELED", lastError: "Automatic calling was switched off before the call began.", updatedAt: new Date() }).where(eq(automationJobs._id, job._id));
    return;
  }
  const allowedAt = nextAllowedCallAt(new Date(), 0, settings.workingStart, settings.workingEnd);
  if (allowedAt.getTime() - Date.now() > 1_000) {
    await db.update(automationJobs).set({ status: "PENDING", runAt: allowedAt, updatedAt: new Date() })
      .where(eq(automationJobs._id, job._id));
    return;
  }
  if (!getCallAutomationConfigStatus().configured) {
    await db.update(automationJobs).set({ status: "FAILED", lastError: "Bolna agent or HTTPS webhook configuration is missing.", updatedAt: new Date() }).where(eq(automationJobs._id, job._id));
    return;
  }
  const toNumber = normalizeIndianMobile(lead.phone);
  if (!toNumber) {
    await db.update(automationJobs).set({ status: "FAILED", lastError: "Lead phone number is not a valid Indian mobile number.", updatedAt: new Date() }).where(eq(automationJobs._id, job._id));
    return;
  }
  const [consentBeforeDial] = await db.select({
    contactConsent: buyerCrmLeads.contactConsent,
    contactConsentAt: buyerCrmLeads.contactConsentAt,
    consentBasis: buyerCrmLeads.consentBasis,
  }).from(buyerCrmLeads).where(eq(buyerCrmLeads._id, lead._id)).limit(1);
  if (!consentBeforeDial?.contactConsent || !consentBeforeDial.contactConsentAt || !consentBeforeDial.consentBasis?.trim()) {
    await db.update(automationJobs).set({ status: "CANCELED", lastError: "Contact permission was withdrawn before the call started.", updatedAt: new Date() }).where(eq(automationJobs._id, job._id));
    return;
  }

  const [call] = await db.insert(calls).values({
    projectId: lead.projectId,
    buyerCrmLeadId: lead._id,
    employeeId: lead.assignedToId,
    automationJobId: job._id,
    provider: "bolna",
    status: "INITIATED",
    startedAt: new Date(),
  }).returning({ _id: calls._id });
  await db.update(buyerCrmLeads).set({ aiAttemptCount: sql`${buyerCrmLeads.aiAttemptCount} + 1`, updatedAt: new Date() }).where(eq(buyerCrmLeads._id, lead._id));

  try {
    const env = getEnv();
    const userData = {
      customer_name: escapeText(lead.fullName, 100) ?? "there",
      project_name: escapeText(lead.projectId ? (await db.select({ name: projects.name }).from(projects).where(eq(projects._id, lead.projectId)).limit(1))[0]?.name : null, 160) ?? "Truvi Ventures",
      preferred_location: escapeText(lead.preferredLocation, 160) ?? "not provided",
      budget_range: escapeText(lead.budgetRange, 100) ?? "not provided",
      property_type: escapeText(lead.propertyType, 80) ?? "not provided",
      purchase_timeline: escapeText(lead.purchaseTimeline, 80) ?? "not provided",
      purchase_purpose: escapeText(lead.purchasePurpose, 60) ?? "not provided",
      requirement: escapeText(lead.requirement, 600) ?? "not provided",
      callback_number: toNumber,
    };
    const payload: Record<string, unknown> = {
      agent_id: env.voiceAi.bolnaAgentId,
      recipient_phone_number: toNumber,
      user_data: userData,
    };
    if (env.voiceAi.bolnaFromNumber) payload.from_phone_number = env.voiceAi.bolnaFromNumber;
    const [latestConsent] = await db.select({
      contactConsent: buyerCrmLeads.contactConsent,
      contactConsentAt: buyerCrmLeads.contactConsentAt,
      consentBasis: buyerCrmLeads.consentBasis,
    }).from(buyerCrmLeads).where(eq(buyerCrmLeads._id, lead._id)).limit(1);
    if (!latestConsent?.contactConsent || !latestConsent.contactConsentAt || !latestConsent.consentBasis?.trim()) {
      throw new Error("Contact permission was withdrawn before call placement.");
    }
    const response = await bolnaRequest("/call", { method: "POST", body: JSON.stringify(payload) });
    const executionId = typeof response.execution_id === "string" ? response.execution_id : typeof response.id === "string" ? response.id : null;
    if (!executionId) throw new Error("The provider did not return a call execution ID.");

    await db.update(calls).set({ providerCallId: executionId, status: "QUEUED", updatedAt: new Date() }).where(eq(calls._id, call._id));
    await db.update(automationJobs).set({ status: "COMPLETED", lastError: null, updatedAt: new Date() }).where(eq(automationJobs._id, job._id));
    await db.insert(buyerCrmActivities).values({
      leadId: lead._id,
      actorUserId: null,
      type: "CALL",
      content: "Truvi AI calling assistant queued a consented lead call. The result and transcript will appear here when the call is finished.",
    });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : "Provider call request failed.";
    const message = sanitizeCallDiagnostic(rawMessage) || "Provider call request failed.";
    const permissionWithdrawn = /permission was withdrawn/i.test(message);
    const shouldRetry = !permissionWithdrawn
      && isTransientCallError(message)
      && job.attemptCount < job.maxAttempts
      && (isManual || settings.autoCallNewLeads);
    await db.update(calls).set({ status: permissionWithdrawn ? "CANCELED" : "FAILED", endedAt: new Date(), updatedAt: new Date() }).where(eq(calls._id, call._id));
    if (shouldRetry) {
      const nextRunAt = nextAllowedCallAt(new Date(), TRANSIENT_FAILURE_RETRY_DELAY_MS, settings.workingStart, settings.workingEnd);
      await db.update(automationJobs).set({
        status: "PENDING",
        runAt: nextRunAt,
        lastError: `Attempt ${job.attemptCount}/${job.maxAttempts} failed (${message.slice(0, 260)}). Automatic retry scheduled.`,
        updatedAt: new Date(),
      }).where(eq(automationJobs._id, job._id));
      await db.update(buyerCrmLeads).set({
        lastCallOutcome: "RETRY_SCHEDULED",
        nextFollowUpAt: nextRunAt,
        updatedAt: new Date(),
      }).where(eq(buyerCrmLeads._id, lead._id));
      await db.insert(buyerCrmActivities).values({
        leadId: lead._id,
        actorUserId: null,
        type: "CALL",
        content: `AI call attempt ${job.attemptCount}/${job.maxAttempts} failed temporarily. Automatically rescheduled for ${nextRunAt.toISOString()}.`,
      });
    } else {
      await db.update(automationJobs).set({
        status: permissionWithdrawn ? "CANCELED" : "FAILED",
        lastError: message.slice(0, 500),
        updatedAt: new Date(),
      }).where(eq(automationJobs._id, job._id));
    }
    console.warn("[call-automation] Could not start the queued AI call:", message);
  }
}

async function claimDueJobs(): Promise<IAutomationJob[]> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(automationJobs)
      .where(and(
        eq(automationJobs.jobType, "AI_CALL"),
        eq(automationJobs.status, "PENDING"),
        lte(automationJobs.runAt, new Date()),
      ))
      .orderBy(asc(automationJobs.runAt)).limit(5)
      .for("update", { skipLocked: true });
    if (!rows.length) return [];
    const ids = rows.map((row) => row._id);
    await tx.update(automationJobs).set({ status: "RUNNING", attemptCount: sql`${automationJobs.attemptCount} + 1`, updatedAt: new Date() })
      .where(inArray(automationJobs._id, ids));
    return rows.map((row) => ({ ...row, status: "RUNNING" as AutomationJobStatus, attemptCount: row.attemptCount + 1 }));
  });
}

export async function processCallAutomationQueue(): Promise<void> {
  if (schedulerRunning) return;
  schedulerRunning = true;
  try {
    const db = getDb();
    const settings = await getCallAutomationSettings();
    const config = getCallAutomationConfigStatus();
    const now = new Date();
    await reconcilePendingBolnaExecutions();
    await db.update(automationJobs).set({
      status: "FAILED",
      lastError: "Worker stopped before recording a provider call ID. Review and retry this lead manually to avoid a duplicate call.",
      updatedAt: now,
    }).where(and(
      eq(automationJobs.jobType, "AI_CALL"),
      eq(automationJobs.status, "RUNNING"),
      lte(automationJobs.updatedAt, new Date(now.getTime() - STALE_JOB_MS)),
    ));
    if (!config.configured) return;
    if (!settings.autoCallNewLeads) {
      const manualJobCondition = sql`${automationJobs.payload} ->> 'manual' = 'true'`;
      await db.update(automationJobs).set({ status: "CANCELED", lastError: "Automatic calling is disabled.", updatedAt: now })
        .where(and(
          eq(automationJobs.jobType, "AI_CALL"),
          eq(automationJobs.status, "PENDING"),
          sql`NOT (${manualJobCondition})`,
        ));
    }
    const jobs = await claimDueJobs();
    for (const job of jobs) {
      await callBolna(job);
    }
  } catch (error) {
    const diagnostic = sanitizeCallDiagnostic(error instanceof Error ? error.message : String(error ?? ""));
    console.warn("[call-automation] Queue sweep failed.", diagnostic);
  } finally {
    schedulerRunning = false;
  }
}

export function startCallAutomationScheduler(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  const run = () => void processCallAutomationQueue();
  setTimeout(run, 20_000).unref();
  setInterval(run, 15_000).unref();
}

function neverCalledOpenLeadCondition() {
  return and(
    eq(buyerCrmLeads.aiAttemptCount, 0),
    sql`${buyerCrmLeads.status} NOT IN ('CONVERTED','LOST')`,
    sql`NOT EXISTS (
      SELECT 1 FROM "automation_jobs" aj
      WHERE aj."lead_id" = ${buyerCrmLeads._id}
        AND aj."job_type" = 'AI_CALL'
        AND aj."status" IN ('PENDING', 'RUNNING')
    )`,
    sql`NOT EXISTS (
      SELECT 1 FROM "calls" c
      WHERE c."buyer_crm_lead_id" = ${buyerCrmLeads._id}
        AND c."provider" = 'bolna'
    )`,
  )!;
}

export async function enqueueNeverCalledLeads(actorUserId: string, rawLimit = 100) {
  const limit = Math.max(1, Math.min(100, Math.floor(Number(rawLimit) || 100)));
  if (!getCallAutomationConfigStatus().configured) {
    throw new Error("Autonomous calling is not configured on the server yet.");
  }
  const db = getDb();
  const eligibleCondition = and(
    neverCalledOpenLeadCondition(),
    eq(buyerCrmLeads.contactConsent, true),
    isNotNull(buyerCrmLeads.contactConsentAt),
    sql`length(trim(coalesce(${buyerCrmLeads.consentBasis}, ''))) > 0`,
  )!;
  const leads = await db.select().from(buyerCrmLeads)
    .where(eligibleCondition)
    .orderBy(asc(buyerCrmLeads.createdAt))
    .limit(limit);

  const result = {
    requested: leads.length,
    queued: 0,
    skippedInvalidOrClosed: 0,
    skippedAlreadyCalledOrQueued: 0,
    skippedConfiguration: 0,
    failed: 0,
    remainingEligible: 0,
  };

  for (const lead of leads) {
    try {
      await enqueueManualAiCall(lead, actorUserId, {
        delayMs: result.queued * 90_000,
        trigger: "admin_backfill_never_called",
      });
      result.queued += 1;
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      if (/last two hours|already has an AI call waiting/i.test(reason)) result.skippedAlreadyCalledOrQueued += 1;
      else if (/valid Indian mobile|closed/i.test(reason)) result.skippedInvalidOrClosed += 1;
      else if (/not configured/i.test(reason)) result.skippedConfiguration += 1;
      else result.failed += 1;
    }
  }

  const [remaining] = await db.select({ count: count() }).from(buyerCrmLeads).where(eligibleCondition);
  result.remainingEligible = Number(remaining?.count ?? 0);
  return result;
}

export async function getCallAutomationDashboard() {
  const db = getDb();
  const settings = await getCallAutomationSettings();
  const config = getCallAutomationConfigStatus();
  const [pending] = await db.select({ count: count() }).from(automationJobs).where(and(eq(automationJobs.jobType, "AI_CALL"), eq(automationJobs.status, "PENDING")));
  const [failed] = await db.select({ count: count() }).from(automationJobs).where(and(eq(automationJobs.jobType, "AI_CALL"), eq(automationJobs.status, "FAILED")));
  const [neverCalledEligible] = await db.select({ count: count() }).from(buyerCrmLeads).where(and(
    neverCalledOpenLeadCondition(),
    eq(buyerCrmLeads.contactConsent, true),
    isNotNull(buyerCrmLeads.contactConsentAt),
    sql`length(trim(coalesce(${buyerCrmLeads.consentBasis}, ''))) > 0`,
  ));
  const [neverCalledMissingConsent] = await db.select({ count: count() }).from(buyerCrmLeads).where(and(
    neverCalledOpenLeadCondition(),
    sql`NOT (${buyerCrmLeads.contactConsent} = true AND ${buyerCrmLeads.contactConsentAt} IS NOT NULL AND length(trim(coalesce(${buyerCrmLeads.consentBasis}, ''))) > 0)`,
  ));
  const followUpLeads = await db.select({
    _id: buyerCrmLeads._id,
    fullName: buyerCrmLeads.fullName,
    status: buyerCrmLeads.status,
    interestLevel: buyerCrmLeads.interestLevel,
    followUpReason: buyerCrmLeads.followUpReason,
    lastAiCallSummary: buyerCrmLeads.lastAiCallSummary,
    nextFollowUpAt: buyerCrmLeads.nextFollowUpAt,
    contactConsent: buyerCrmLeads.contactConsent,
    contactConsentAt: buyerCrmLeads.contactConsentAt,
    projectName: projects.name,
    assignedToId: buyerCrmLeads.assignedToId,
  }).from(buyerCrmLeads).leftJoin(projects, eq(projects._id, buyerCrmLeads.projectId))
    .where(and(eq(buyerCrmLeads.followUpRequired, true), sql`${buyerCrmLeads.status} NOT IN ('CONVERTED','LOST')`))
    .orderBy(asc(buyerCrmLeads.nextFollowUpAt), desc(buyerCrmLeads.interestLevel), desc(buyerCrmLeads.updatedAt)).limit(50);
  return {
    settings,
    config,
    pendingJobs: Number(pending?.count ?? 0),
    failedJobs: Number(failed?.count ?? 0),
    neverCalledEligibleCount: Number(neverCalledEligible?.count ?? 0),
    neverCalledMissingConsentCount: Number(neverCalledMissingConsent?.count ?? 0),
    followUpLeads,
  };
}

function flattenValues(value: unknown, result: Record<string, unknown> = {}): Record<string, unknown> {
  if (!value || typeof value !== "object") return result;
  if (Array.isArray(value)) {
    for (const child of value) flattenValues(child, result);
    return result;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const normalizedKey = key.replace(/([a-z])([A-Z])/g, "$1_$2").toLowerCase();
    if (child === null || ["string", "number", "boolean"].includes(typeof child)) result[normalizedKey] = child;
    else flattenValues(child, result);
  }
  return result;
}

function firstText(data: Record<string, unknown>, keys: string[], max = 500): string | null {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) return escapeText(value, max);
    if (typeof value === "number" || typeof value === "boolean") return String(value);
  }
  return null;
}

function yes(value: unknown): boolean {
  return value === true || value === 1 || (typeof value === "string" && /^(true|yes|1|interested|requested|hot|warm)$/i.test(value.trim()));
}

function normalizedInterest(data: Record<string, unknown>): InterestLevel {
  const value = String(data.interest_level ?? data.lead_quality ?? "").toUpperCase().replace(/[ -]/g, "_");
  if (["HOT", "WARM", "COLD", "NOT_INTERESTED"].includes(value)) return value as InterestLevel;
  if (["WRONG_NUMBER", "DNC", "DO_NOT_CONTACT"].includes(String(data.call_outcome ?? "").toUpperCase().replace(/[ -]/g, "_"))) return "NOT_INTERESTED";
  if (yes(data.is_interested) || yes(data.site_visit_requested) || yes(data.followup_requested)) return "HOT";
  return "UNKNOWN";
}

function callStatusFromBolna(value: unknown): string | null {
  const rawStatus = String(value ?? "").toLowerCase().replace(/_/g, "-");
  const status = rawStatus.includes(".") ? rawStatus.split(".").pop() ?? rawStatus : rawStatus;
  if (["queued", "scheduled"].includes(status)) return "QUEUED";
  if (["initiated", "created"].includes(status)) return "INITIATED";
  if (status === "ringing") return "RINGING";
  if (["in-progress", "in progress", "answered"].includes(status)) return "IN_PROGRESS";
  if (status === "call-disconnected") return "CALL_DISCONNECTED";
  if (status === "completed") return "COMPLETED";
  if (["no-answer", "no answer", "voicemail"].includes(status)) return "NO_ANSWER";
  if (status === "busy") return "BUSY";
  if (["canceled", "cancelled"].includes(status)) return "CANCELED";
  if (status === "stopped") return "STOPPED";
  if (["failed", "error", "balance-low"].includes(status)) return "FAILED";
  return null;
}

function safeBolnaRecordingUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || raw.length > 4096) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    const trustedHost = host === "s3.amazonaws.com"
      || host.endsWith(".s3.amazonaws.com")
      || /^s3[.-][a-z0-9-]+\.amazonaws\.com$/.test(host)
      || host === "api.bolna.ai"
      || host.endsWith(".bolna.ai");
    if (url.protocol !== "https:" || !trustedHost || url.username || url.password || url.port) return null;
    return url;
  } catch {
    return null;
  }
}

async function fetchBolnaRecording(rawUrl: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
  let current = safeBolnaRecordingUrl(rawUrl);
  if (!current) return null;
  for (let redirect = 0; redirect <= MAX_RECORDING_REDIRECTS; redirect += 1) {
    const response = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(15_000) });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => {});
      if (!location || redirect === MAX_RECORDING_REDIRECTS) return null;
      current = safeBolnaRecordingUrl(new URL(location, current).toString());
      if (!current) return null;
      continue;
    }
    if (!response.ok || !response.body) return null;
    const length = Number(response.headers.get("content-length"));
    if (Number.isFinite(length) && length > MAX_RECORDING_BYTES) {
      await response.body.cancel().catch(() => {});
      return null;
    }
    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > MAX_RECORDING_BYTES) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(Buffer.from(next.value));
    }
    return { bytes: Buffer.concat(chunks, total), mimeType: response.headers.get("content-type") || "audio/mpeg" };
  }
  return null;
}

async function archiveRecording(callId: string, rawUrl: string | null): Promise<string | null> {
  if (!rawUrl) return null;
  try {
    const result = await fetchBolnaRecording(rawUrl);
    if (!result) return null;
    const extension = /audio\/(wav|wave)/i.test(result.mimeType) ? ".wav" : /audio\/mp4/i.test(result.mimeType) ? ".m4a" : ".mp3";
    const relative = path.join("call-recordings", `${callId}${extension}`);
    const base = path.resolve(PRIVATE_UPLOAD_DIR);
    const target = path.resolve(base, relative);
    if (!target.startsWith(`${base}${path.sep}`)) return null;
    await fs.mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await fs.writeFile(target, result.bytes, { mode: 0o600 });
    return relative.replace(/\\/g, "/");
  } catch {
    return null;
  }
}

function getExecutionId(body: Record<string, any>): string | null {
  const candidate = body.execution_id ?? body.executionId ?? body.id ??
    body.execution?.id ?? body.execution?.execution_id ??
    body.data?.execution_id ?? body.data?.executionId ??
    body.data?.execution?.id ?? body.data?.execution?.execution_id;
  return typeof candidate === "string" && candidate.length <= 160 ? candidate : null;
}

async function fetchExecution(executionId: string): Promise<Record<string, any> | null> {
  try {
    const response = await bolnaRequest(`/executions/${encodeURIComponent(executionId)}`, { method: "GET" });
    return (response.execution && typeof response.execution === "object" ? response.execution : response) as Record<string, any>;
  } catch (error) {
    const diagnostic = sanitizeCallDiagnostic(error instanceof Error ? error.message : String(error ?? ""));
    console.warn("[call-automation] Could not retrieve Bolna execution:", diagnostic || "No provider detail returned.");
    return null;
  }
}

async function autoAssignLead(lead: IBuyerCrmLead): Promise<{ id: string; name: string } | null> {
  const db = getDb();
  const [existing] = await db.select({ id: buyerCrmLeadAssignments.userId, name: users.name }).from(buyerCrmLeadAssignments)
    .innerJoin(users, eq(users._id, buyerCrmLeadAssignments.userId))
    .where(eq(buyerCrmLeadAssignments.leadId, lead._id)).limit(1);
  if (existing) return { id: existing.id, name: existing.name };
  if (lead.assignedToId) return null;
  const candidates = await db.select({
    id: employees.accountUserId,
    name: users.name,
    activeLeadCount: count(buyerCrmLeadAssignments._id),
    createdAt: employees.createdAt,
  }).from(employees)
    .innerJoin(users, eq(users._id, employees.accountUserId))
    .leftJoin(buyerCrmLeadAssignments, eq(buyerCrmLeadAssignments.userId, employees.accountUserId))
    .where(and(eq(employees.status, "ACTIVE"), eq(users.disabled, false), eq(users.role, "EMPLOYEE")))
    .groupBy(employees.accountUserId, users.name, employees.createdAt)
    .orderBy(asc(count(buyerCrmLeadAssignments._id)), asc(employees.createdAt))
    .limit(1);
  const assignee = candidates[0];
  if (!assignee?.id) return null;
  const assigneeId = assignee.id;
  await db.transaction(async (tx) => {
    await tx.insert(buyerCrmLeadAssignments).values({ leadId: lead._id, userId: assigneeId }).onConflictDoNothing();
    await tx.update(buyerCrmLeads).set({ assignedToId: assigneeId, updatedAt: new Date() }).where(eq(buyerCrmLeads._id, lead._id));
  });
  return { id: assigneeId, name: assignee.name };
}

async function updateInterestedLead(call: typeof calls.$inferSelect, execution: Record<string, any>, recordingPath: string | null): Promise<void> {
  if (!call.buyerCrmLeadId) return;
  const db = getDb();
  const [lead] = await db.select().from(buyerCrmLeads).where(eq(buyerCrmLeads._id, call.buyerCrmLeadId)).limit(1);
  if (!lead) return;
  const sourceData = execution.extracted_data ?? execution.extractedData ?? execution.dispositions ?? {};
  const flattened = flattenValues(sourceData);
  const telephony = execution.telephony_data ?? execution.telephonyData ?? {};
  const transcript = escapeText(execution.transcript, 50_000);
  const summary = escapeText(execution.summary ?? execution.call_summary ?? flattened.call_summary, 3000);
  const rawOutcome = firstText(flattened, ["call_outcome", "outcome", "disposition"], 120)?.toUpperCase().replace(/[ -]/g, "_") ?? null;
  const interest = normalizedInterest(flattened);
  const interested = interest === "HOT" || interest === "WARM";
  const siteVisitScheduled = yes(flattened.site_visit_requested)
    || yes(flattened.site_visit_booked)
    || ["SITE_VISIT_BOOKED", "SITE_VISIT_SCHEDULED", "SITE_VISIT_REQUESTED"].includes(rawOutcome ?? "");
  const callbackRequested = yes(flattened.followup_requested)
    || yes(flattened.callback_requested)
    || ["CALLBACK_REQUESTED", "FOLLOW_UP_REQUESTED", "SCHEDULED_CALLBACK"].includes(rawOutcome ?? "");
  const explicitNotInterested = interest === "NOT_INTERESTED" || ["WRONG_NUMBER", "DO_NOT_CONTACT", "DNC", "NOT_INTERESTED"].includes(rawOutcome ?? "");
  const followUpRequired = !explicitNotInterested && (interested || siteVisitScheduled || callbackRequested);
  const outcome = rawOutcome ?? (
    siteVisitScheduled
      ? "SITE_VISIT_BOOKED"
      : callbackRequested
        ? "CALLBACK_REQUESTED"
        : explicitNotInterested
          ? "NOT_INTERESTED"
          : interested
            ? "INTERESTED"
            : interest === "COLD"
              ? "COLD"
              : "COMPLETED"
  );
  const answers = flattenValues(flattened.buyer_answers ?? flattened.answers ?? sourceData);
  const budget = firstText(answers, ["budget", "budget_range", "budgetrange"], 120);
  const location = firstText(answers, ["preferred_location", "preferredlocation", "locality", "location"], 160);
  const propertyType = firstText(answers, ["property_type", "propertytype", "property_type_bhk", "plot_bhk"], 100);
  const timeline = firstText(answers, ["timeline", "purchase_timeline", "purchasetimeline"], 100);
  const reason = summary ?? (siteVisitScheduled ? "Buyer scheduled or requested a site visit." : callbackRequested ? "Buyer requested a callback." : followUpRequired ? "AI call marked this buyer as interested." : null);
  const extractedDate = firstText(flattened, ["followup_requested_at", "preferred_visit_date", "callback_at", "callback_time"], 100);
  const parsedDate = extractedDate ? new Date(extractedDate) : null;
  const nextFollowUpAt = followUpRequired
    ? (parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : nextAllowedCallAt(new Date(), 30 * 60_000))
    : null;
  const update: Partial<typeof buyerCrmLeads.$inferInsert> = {
    interestLevel: explicitNotInterested ? "NOT_INTERESTED" : interest,
    followUpRequired,
    followUpReason: followUpRequired ? reason : explicitNotInterested ? "Buyer declined further property follow-up." : lead.followUpReason,
    lastAiCallSummary: summary,
    lastCallOutcome: outcome,
    updatedAt: new Date(),
  };
  if (followUpRequired) update.nextFollowUpAt = nextFollowUpAt;
  if (budget) update.budgetRange = budget;
  if (location) update.preferredLocation = location;
  if (propertyType) update.propertyType = propertyType;
  if (timeline) update.purchaseTimeline = timeline;
  if (siteVisitScheduled && ["NEW", "CONTACTED", "QUALIFIED"].includes(lead.status)) {
    update.status = "SITE_VISIT_SCHEDULED";
  } else if ((interested || callbackRequested) && ["NEW", "CONTACTED"].includes(lead.status)) {
    update.status = "QUALIFIED";
  } else if (explicitNotInterested) {
    update.followUpRequired = false;
    update.nextFollowUpAt = null;
    update.contactConsent = false;
    update.contactConsentAt = null;
    if (["NEW", "CONTACTED", "QUALIFIED"].includes(lead.status)) update.status = "LOST";
    await cancelPendingLeadCalls(lead._id);
  } else if (lead.status === "NEW") {
    update.status = "CONTACTED";
  }

  await db.update(calls).set({
    transcript,
    aiSummary: summary,
    extractedData: sourceData && typeof sourceData === "object" ? sourceData : null,
    recordingStoragePath: recordingPath,
    durationSec: Number(execution.conversation_duration ?? execution.conversationDuration ?? telephony.duration ?? call.durationSec) || call.durationSec,
    recordingUrl: typeof (telephony.recording_url ?? telephony.recordingUrl ?? execution.recording_url ?? execution.recordingUrl) === "string"
      ? (telephony.recording_url ?? telephony.recordingUrl ?? execution.recording_url ?? execution.recordingUrl)
      : call.recordingUrl,
    updatedAt: new Date(),
  }).where(eq(calls._id, call._id));
  await db.update(buyerCrmLeads).set(update).where(eq(buyerCrmLeads._id, lead._id));
  const note = ["AI call completed", outcome ? `Outcome: ${outcome}` : null, summary ? `Summary: ${summary}` : null].filter(Boolean).join(" · ");
  if (call.status !== "COMPLETED" || lead.lastAiCallSummary !== summary) {
    await db.insert(buyerCrmActivities).values({ leadId: lead._id, actorUserId: null, type: "CALL", content: note.slice(0, 4000) });
  }

  if (followUpRequired) {
    const assignee = await autoAssignLead(lead);
    const recipients = assignee ? [assignee.id] : lead.assignedToId ? [lead.assignedToId] : [];
    if (recipients.length) {
      await createNotifications(recipients, {
        type: "general",
        title: interest === "HOT" || siteVisitScheduled ? "Priority buyer follow-up" : "Buyer follow-up requested",
        message: `${lead.fullName}${lead.projectId ? " is interested in this project." : " requested a sales follow-up."}${summary ? ` ${summary.slice(0, 220)}` : ""}`,
        data: { href: "/employee/dashboard?tab=buyer_leads", leadId: lead._id, callId: call._id },
        priority: interest === "HOT" || siteVisitScheduled ? "high" : "normal",
        dedupeKey: `ai-follow-up:${call._id}`,
      }).catch(() => []);
    }
  }
}

async function scheduleMissedCallRetry(
  call: typeof calls.$inferSelect,
  outcomeLabel = "NO_ANSWER",
  delayMs = RETRY_DELAY_MS,
): Promise<void> {
  if (!call.automationJobId) return;
  const db = getDb();
  const [job] = await db.select().from(automationJobs).where(eq(automationJobs._id, call.automationJobId)).limit(1);
  if (!job) return;
  const settings = await getCallAutomationSettings();
  const now = new Date();
  if (job.attemptCount < job.maxAttempts && (job.payload?.manual === true || settings.autoCallNewLeads)) {
    const nextRunAt = nextAllowedCallAt(now, delayMs, settings.workingStart, settings.workingEnd);
    await db.update(automationJobs).set({
      status: "PENDING",
      runAt: nextRunAt,
      lastError: `Attempt ${job.attemptCount}/${job.maxAttempts} ended with ${outcomeLabel}. Automatic retry scheduled within calling hours.`,
      updatedAt: now,
    }).where(eq(automationJobs._id, job._id));
    if (call.buyerCrmLeadId) {
      await db.update(buyerCrmLeads).set({
        lastCallOutcome: outcomeLabel,
        nextFollowUpAt: nextRunAt,
        updatedAt: now,
      }).where(eq(buyerCrmLeads._id, call.buyerCrmLeadId));
      await db.insert(buyerCrmActivities).values({
        leadId: call.buyerCrmLeadId,
        actorUserId: null,
        type: "CALL",
        content: `AI call did not connect (${outcomeLabel}). Attempt ${job.attemptCount}/${job.maxAttempts} — next retry automatically scheduled for ${nextRunAt.toISOString()}.`,
      });
    }
    return;
  }
  await db.update(automationJobs).set({
    status: "FAILED",
    lastError: `Call ended with ${outcomeLabel} and the retry limit (${job.maxAttempts}) was reached.`,
    updatedAt: now,
  }).where(eq(automationJobs._id, job._id));
  if (call.buyerCrmLeadId) {
    await db.update(buyerCrmLeads).set({
      lastCallOutcome: outcomeLabel,
      followUpRequired: true,
      followUpReason: `AI call did not connect (${outcomeLabel}) after ${job.attemptCount} attempts. Follow up manually.`,
      updatedAt: now,
    }).where(eq(buyerCrmLeads._id, call.buyerCrmLeadId));
    await db.insert(buyerCrmActivities).values({
      leadId: call.buyerCrmLeadId,
      actorUserId: null,
      type: "CALL",
      content: `AI call did not connect (${outcomeLabel}). All ${job.maxAttempts} attempts completed — marked for manual follow-up.`,
    });
  }
}

async function persistBolnaExecution(
  call: typeof calls.$inferSelect,
  execution: Record<string, any>,
  status: string,
): Promise<void> {
  const db = getDb();
  const now = new Date();
  const durationCandidate = Number(
    execution.conversation_duration ??
    execution.conversationDuration ??
    execution.telephony_data?.duration ??
    execution.telephonyData?.duration
  );
  const durationSec = Number.isFinite(durationCandidate) && durationCandidate > 0
    ? Math.round(durationCandidate)
    : call.durationSec;
  const ended = ["COMPLETED", "NO_ANSWER", "BUSY", "FAILED", "CANCELED", "STOPPED"].includes(status);

  await db.update(calls).set({
    status: status as any,
    startedAt: call.startedAt ?? (["IN_PROGRESS", "CALL_DISCONNECTED", "COMPLETED"].includes(status) ? now : null),
    endedAt: ended ? now : call.endedAt,
    durationSec,
    updatedAt: now,
  }).where(eq(calls._id, call._id));

  if (status === "COMPLETED") {
    const telephony = execution.telephony_data ?? execution.telephonyData ?? {};
    const recordingCandidate = telephony.recording_url ?? telephony.recordingUrl ??
      execution.recording_url ?? execution.recordingUrl ?? null;
    const recordingUrl = typeof recordingCandidate === "string" ? recordingCandidate : null;
    const localPath = await archiveRecording(call._id, recordingUrl);
    await updateInterestedLead({
      ...call,
      status: "COMPLETED",
      startedAt: call.startedAt ?? now,
      endedAt: now,
      durationSec,
      recordingUrl: recordingUrl ?? call.recordingUrl,
    } as typeof calls.$inferSelect, execution, localPath);
    return;
  }

  if (status === "NO_ANSWER" || status === "BUSY") {
    await scheduleMissedCallRetry({ ...call, status } as typeof calls.$inferSelect, status, RETRY_DELAY_MS);
    return;
  }

  if (["FAILED", "CANCELED", "STOPPED"].includes(status) && call.automationJobId) {
    const providerReason = sanitizeCallDiagnostic(String(
      execution.error_message ?? execution.error ?? "Provider call ended with " + status.toLowerCase() + "."
    ));
    if (["FAILED", "STOPPED"].includes(status) && isTransientCallError(providerReason)) {
      await scheduleMissedCallRetry({ ...call, status } as typeof calls.$inferSelect, status, TRANSIENT_FAILURE_RETRY_DELAY_MS);
      return;
    }
    await db.update(automationJobs).set({
      status: "FAILED",
      lastError: (providerReason || "Provider call ended with " + status.toLowerCase() + ".").slice(0, 500),
      updatedAt: now,
    }).where(eq(automationJobs._id, call.automationJobId));
  }
}

/**
 * Poll a small, recent window of non-terminal Bolna executions. Bolna can emit
 * call-disconnected before final transcript/recording data is ready; this
 * reconciler waits for completed even when the final webhook is delayed/missed.
 */
async function reconcilePendingBolnaExecutions(): Promise<void> {
  if (bolnaReconciliationRunning || !getCallAutomationConfigStatus().configured) return;
  bolnaReconciliationRunning = true;
  try {
    const db = getDb();
    const now = new Date();
    const eligibleStatuses = ["QUEUED", "INITIATED", "RINGING", "IN_PROGRESS", "CALL_DISCONNECTED"];
    const rows = await db.select().from(calls)
      .where(and(
        eq(calls.provider, "bolna"),
        inArray(calls.status, eligibleStatuses as any),
        isNotNull(calls.providerCallId),
        gte(calls.createdAt, new Date(now.getTime() - BOLNA_RECONCILE_MAX_AGE_MS)),
        lte(calls.updatedAt, new Date(now.getTime() - BOLNA_RECONCILE_INTERVAL_MS)),
      ))
      .orderBy(asc(calls.updatedAt))
      .limit(BOLNA_RECONCILE_BATCH_SIZE);

    for (const call of rows) {
      if (!call.providerCallId) continue;
      const execution = await fetchExecution(call.providerCallId);
      if (!execution) {
        await db.update(calls).set({ updatedAt: new Date() }).where(eq(calls._id, call._id));
        continue;
      }
      const status = callStatusFromBolna(execution.status);
      if (!status) {
        await db.update(calls).set({ updatedAt: new Date() }).where(eq(calls._id, call._id));
        continue;
      }
      await persistBolnaExecution(call, execution, status);
    }
  } catch (error) {
    const diagnostic = sanitizeCallDiagnostic(error instanceof Error ? error.message : String(error ?? ""));
    console.warn("[call-automation] Bolna execution reconciliation failed:", diagnostic);
  } finally {
    bolnaReconciliationRunning = false;
  }
}

/** Apply a token-authenticated Bolna event. Final execution data is persisted only when completed. */
export async function applyBolnaWebhook(body: Record<string, any>): Promise<void> {
  const data = body.data && typeof body.data === "object" ? body.data : body;
  const executionId = getExecutionId({ ...body, ...data });
  if (!executionId) {
    console.warn("[call-automation] Bolna webhook did not contain an execution ID.");
    return;
  }
  const db = getDb();
  const [call] = await db.select().from(calls)
    .where(and(eq(calls.provider, "bolna"), eq(calls.providerCallId, executionId)))
    .limit(1);
  if (!call) {
    console.warn("[call-automation] Bolna webhook execution did not match a Truvi call.");
    return;
  }

  const nested = data.execution && typeof data.execution === "object" ? data.execution : data;
  let status = callStatusFromBolna(nested.status ?? data.status ?? body.status ?? data.event ?? body.event ?? data.type ?? body.type);
  let execution = nested as Record<string, any>;

  // A call-disconnected event is emitted before Bolna finalizes transcript and
  // recording data. Read once here; the scheduled reconciler continues polling.
  if (!status || status === "COMPLETED" || status === "CALL_DISCONNECTED") {
    const finalized = await fetchExecution(executionId);
    if (finalized) {
      execution = finalized;
      status = callStatusFromBolna(finalized.status) ?? status;
    }
  }
  if (!status) {
    console.warn("[call-automation] Bolna webhook contained an unrecognized call status.");
    return;
  }
  await persistBolnaExecution(call, execution, status);
}

/** Publicly safe status helper for webhook diagnostics and tests. */
export function normalizeBolnaExecutionStatus(value: unknown): string | null {
  return callStatusFromBolna(value);
}

export async function getPrivateRecording(relativePath: string | null): Promise<{ path: string; mimeType: string } | null> {
  if (!relativePath || relativePath.length > 500) return null;
  const base = path.resolve(PRIVATE_UPLOAD_DIR);
  const target = path.resolve(base, relativePath);
  if (!target.startsWith(`${base}${path.sep}`) || !relativePath.replace(/\\/g, "/").startsWith("call-recordings/")) return null;
  try {
    const stat = await fs.stat(target);
    if (!stat.isFile() || stat.size > MAX_RECORDING_BYTES) return null;
    const ext = path.extname(target).toLowerCase();
    const mimeType = ext === ".wav" ? "audio/wav" : ext === ".m4a" ? "audio/mp4" : "audio/mpeg";
    return { path: target, mimeType };
  } catch {
    return null;
  }
}

export async function getBolnaRecordingBody(rawUrl: string): Promise<{ bytes: Buffer; mimeType: string } | null> {
  return fetchBolnaRecording(rawUrl);
}

export function isTerminalBolnaStatus(value: unknown): boolean {
  return TERMINAL_BOLNA_STATUSES.has(String(value ?? "").toLowerCase().replace(/_/g, "-"));
}
