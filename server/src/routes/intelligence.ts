import { Router } from "express";
import { authenticate, AuthedRequest, requireRole } from "../middleware/auth";
import { INTELLIGENCE_ENGINES, detectEngineIds } from "../services/intelligence/engineRegistry";

const router = Router();

/**
 * Lightweight capability discovery endpoint. This is intentionally limited
 * to authenticated internal users because the registry describes operational
 * and planned intelligence capabilities, not public marketing promises.
 */
router.get("/engines", authenticate, requireRole("ADMIN", "DEVELOPER", "CP", "BUYER", "AMBASSADOR", "VERIFIER", "EMPLOYEE"), (_req: AuthedRequest, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.json({
    product: "TRUVI Intelligence",
    advisor: "TRUVI AI Advisor",
    engines: INTELLIGENCE_ENGINES,
    counts: {
      total: INTELLIGENCE_ENGINES.length,
      available: INTELLIGENCE_ENGINES.filter((engine) => engine.status === "AVAILABLE").length,
      partial: INTELLIGENCE_ENGINES.filter((engine) => engine.status === "PARTIAL").length,
      planned: INTELLIGENCE_ENGINES.filter((engine) => engine.status === "PLANNED").length,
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
