import { Router } from "express";
import { authenticate, AuthedRequest, requireRole } from "../middleware/auth";
import { describeEngineReadiness, detectEngineIds, INTELLIGENCE_ENGINES } from "../services/intelligence/engineRegistry";
import { getDb } from "../config/db";
import { projects, units, projectRegulatoryApprovals, inventoryPriceHistory, inventoryAvailabilityHistory } from "../db/schema";
import { count, eq } from "drizzle-orm";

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
  const summary = {
    properties: Number(projectCount?.value ?? 0),
    inventoryUnits: Number(unitCount?.value ?? 0),
    legalApprovals: Number(approvalCount?.value ?? 0),
    verifiedProjects: Number(verifiedCount?.value ?? 0),
    priceHistoryRecords: Number(priceHistoryCount?.value ?? 0),
    availabilityHistoryRecords: Number(availabilityHistoryCount?.value ?? 0),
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
