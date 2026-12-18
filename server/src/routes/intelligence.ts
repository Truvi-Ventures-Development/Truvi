import { Router } from "express";
import { authenticate, AuthedRequest, requireRole } from "../middleware/auth";
import { describeEngineReadiness, detectEngineIds, INTELLIGENCE_ENGINES, buildEngineSystemContext } from "../services/intelligence/engineRegistry";
import { getDb } from "../config/db";
import { projects, units, projectRegulatoryApprovals } from "../db/schema";
import { count, eq } from "drizzle-orm";
import { aiChatLimiter } from "../middleware/security";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { getGeminiKey } from "../services/geminiKey";
import { retrieveContext } from "../services/askTruviService";
import { DATA_CATEGORIES, CATEGORY_TABLES, verificationResults, fraudFlags } from "../db/verificationSchema";
import { inventoryPriceHistory, inventoryAvailabilityHistory } from "../db/schema";
import { DATA_CATEGORIES, CATEGORY_TABLES, verificationResults, fraudFlags } from "../db/verificationSchema";
import { inventoryPriceHistory, inventoryAvailabilityHistory } from "../db/schema";

const router = Router();

/**
 * Lightweight capability discovery endpoint. This is intentionally limited
 * to authenticated internal users because the registry describes operational
 * and planned intelligence capabilities, not public marketing promises.
 */
router.get("/engines", authenticate, requireRole("ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "VERIFIER", "EMPLOYEE"), async (_req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  const [projectCount] = await getDb().select({ value: count() }).from(projects);
  const [unitCount] = await getDb().select({ value: count() }).from(units);
  const [approvalCount] = await getDb().select({ value: count() }).from(projectRegulatoryApprovals);
  const [priceHistoryCount] = await getDb().select({ value: count() }).from(inventoryPriceHistory);
  const [availabilityHistoryCount] = await getDb().select({ value: count() }).from(inventoryAvailabilityHistory);
  const [verifiedCount] = await getDb().select({ value: count() }).from(projects).where(eq(projects.isVerified, true));
  const categoryCounts = await Promise.all(DATA_CATEGORIES.map(async (category) => {
    const table = CATEGORY_TABLES[category];
    const [row] = await getDb().select({ value: count() }).from(table);
    return [category, Number(row?.value ?? 0)] as const;
  }));
  const [verificationCount] = await getDb().select({ value: count() }).from(verificationResults);
  const [fraudFlagCount] = await getDb().select({ value: count() }).from(fraudFlags);
  const summary = {
    properties: Number(projectCount?.value ?? 0),
    inventoryUnits: Number(unitCount?.value ?? 0),
    legalApprovals: Number(approvalCount?.value ?? 0),
    verifiedProjects: Number(verifiedCount?.value ?? 0),
    priceHistoryRecords: Number(priceHistoryCount?.value ?? 0),
    availabilityHistoryRecords: Number(availabilityHistoryCount?.value ?? 0),
    verificationRuns: Number(verificationCount?.value ?? 0),
    fraudFlags: Number(fraudFlagCount?.value ?? 0),
    categoryRecords: Object.fromEntries(categoryCounts),
  };
  const engines = describeEngineReadiness(summary);
  res.json({
    product: "TRUVI Intelligence",
    advisor: "TRUVI AI Advisor",
    engines,
    dataSummary: summary,
    counts: {
      total: engines.length,
      available: engines.filter((engine) => engine.status === "AVAILABLE").length,
      partial: engines.filter((engine) => engine.status === "PARTIAL").length,
      planned: engines.filter((engine) => engine.status === "PLANNED").length,
    },
  });
});

/**
 * Intent preview helps the client show which specialist engines will support
 * a question. It does not return private data or make an AI/provider call.
 */
router.post("/advisor", authenticate, aiChatLimiter, async (req: AuthedRequest, res) => {
  const schema = z.object({
    message: z.string().trim().min(1).max(2000),
    context: z.record(z.string(), z.unknown()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "message must contain 1–2000 characters." });

  const message = parsed.data.message;
  const engineIds = detectEngineIds(message);
  const engines = INTELLIGENCE_ENGINES.filter((engine) => engineIds.includes(engine.id));
  const { key } = getGeminiKey();
  if (!key) return res.status(503).json({ error: "AI service is not configured." });

  try {
    const retrieved = await retrieveContext(message);
    const [projectCount] = await getDb().select({ value: count() }).from(projects);
    const [unitCount] = await getDb().select({ value: count() }).from(units);
    const [approvalCount] = await getDb().select({ value: count() }).from(projectRegulatoryApprovals);
    const [priceHistoryCount] = await getDb().select({ value: count() }).from(inventoryPriceHistory);
    const [availabilityHistoryCount] = await getDb().select({ value: count() }).from(inventoryAvailabilityHistory);
    const summary = {
      projects: Number(projectCount?.value ?? 0),
      inventoryUnits: Number(unitCount?.value ?? 0),
      approvalRecords: Number(approvalCount?.value ?? 0),
      datedPriceEvents: Number(priceHistoryCount?.value ?? 0),
      availabilityEvents: Number(availabilityHistoryCount?.value ?? 0),
    };

    const ai = new GoogleGenAI({ apiKey: key });
    const model = process.env.ASK_AI_MODEL?.trim() && !/^gen-lang-client-/i.test(process.env.ASK_AI_MODEL.trim())
      ? process.env.ASK_AI_MODEL.trim()
      : "gemini-3.8-flash";
    const response = await ai.models.generateContent({
      model,
      contents: message,
      config: {
        systemInstruction: `You are TRUVI AI Advisor, an Indian real-estate intelligence assistant. Be helpful, practical and source-aware. Never invent a property, price, RERA status, legal conclusion, transaction, market statistic, infrastructure announcement or investment return. Clearly distinguish user-provided assumptions, platform inventory and independent public evidence. Where live project-specific evidence is not supplied, say that the advisor can route the question but this endpoint has not retrieved project-specific evidence for it. Legal document review is not legal advice; investment scenarios are not guaranteed returns. Explain calculations and assumptions. Mirror the user's language.

Matched specialist engines:
${buildEngineSystemContext(engineIds)}

Retrieved Truvi evidence from the existing permission-aware Ask Truvi retrieval pipeline:
${JSON.stringify({ intent: retrieved.intent, catalog: retrieved.catalog, projects: retrieved.projects, builders: retrieved.builders, location: retrieved.location, retrievalNotes: retrieved.retrievalNotes }, null, 1)}

Connected Truvi platform data coverage summary (aggregate counts only):
${JSON.stringify(summary)}

IMPORTANT: Counts indicate data existence, not validation or completeness. The platform inventory is not the entire market. Approval rows are not proof of legal title or a legal opinion. No individual buyer, lead or staff private records are available to this response. Never infer sensitive buyer attributes.`,
        maxOutputTokens: 1200,
      },
    });
    return res.json({
      reply: response.text?.trim() || "I could not produce an answer. Please try again.",
      engines: engines.map(({ id, name, status }) => ({ id, name, status })),
      retrievedIntent: retrieved.intent,
      dataCoverage: summary,
      limitations: ["This answer uses aggregate platform coverage, not a project-specific evidence retrieval.", "Confirm legal matters with an independent qualified professional.", "Forecasts and investment scenarios are not guaranteed outcomes."],
    });
  } catch (error) {
    console.error("[TRUVI Intelligence Advisor] provider error", error instanceof Error ? error.message : "unknown error");
    return res.status(503).json({ error: "TRUVI AI Advisor is temporarily unavailable. Please try again." });
  }
});

router.post("/route-preview", authenticate, requireRole("ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "VERIFIER", "EMPLOYEE"), (req: AuthedRequest, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message || message.length > 2000) {
    return res.status(400).json({ error: "message must contain 1–2000 characters." });
  }
  const ids = detectEngineIds(message);
  const engines = INTELLIGENCE_ENGINES.filter((engine) => ids.includes(engine.id));
  res.setHeader("Cache-Control", "private, no-store");
  return res.json({
    intent: ids,
    engines: engines.map(({ id, name, status, description }) => ({ id, name, status, description })),
    note: "Routing preview only. Engine output depends on connected and permission-checked data sources.",
  });
});

export default router;
