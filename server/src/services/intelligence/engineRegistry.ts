/**
 * TRUVI Intelligence Engine Registry
 *
 * Describes the 20 specialist capabilities exposed through the unified AI
 * advisor. A capability is only advertised as operational when its backing
 * data/tool is connected; this registry intentionally distinguishes
 * "available", "partial", and "planned" to prevent misleading claims.
 */
export type IntelligenceStatus = "AVAILABLE" | "PARTIAL" | "PLANNED";

export type IntelligenceEngine = {
  id: string;
  name: string;
  description: string;
  capabilities: string[];
  status: IntelligenceStatus;
  readinessNote?: string;
  dataDomains: string[];
};

export const INTELLIGENCE_ENGINES: IntelligenceEngine[] = [
  { id: "property", name: "Property Intelligence", description: "Digital property history, project structure, inventory, availability, verification and price changes.", capabilities: ["property_profile", "project_history", "inventory_history", "verification_timeline"], status: "PARTIAL", dataDomains: ["projects", "units", "project_verification_history", "inventory_price_history", "inventory_availability_history"] },
  { id: "buyer", name: "Buyer Intelligence", description: "Buyer budgets, preferences, intent and consent-based purchase readiness signals.", capabilities: ["buyer_preferences", "requirement_match", "lead_intent"], status: "PARTIAL", dataDomains: ["buyers", "requirements", "leads"] },
  { id: "developer", name: "Developer Intelligence", description: "Developer profile, delivery history, project progress and recorded platform performance.", capabilities: ["developer_profile", "portfolio", "delivery_signals"], status: "PARTIAL", dataDomains: ["users", "projects", "project_phases"] },
  { id: "location", name: "Location Intelligence", description: "Locality, connectivity, environmental, GIS and community evidence organised by property.", capabilities: ["project_locality", "location_context", "gis_evidence"], status: "PARTIAL", dataDomains: ["location_intelligence", "environmental_data", "satellite_gis", "community_intelligence", "infrastructure"] },
  { id: "search", name: "Search Intelligence", description: "Aggregated search demand and emerging buyer preferences, subject to privacy thresholds.", capabilities: ["search_trends", "popular_filters"], status: "PLANNED", dataDomains: ["privacy_safe_search_aggregates"] },
  { id: "price", name: "Price Intelligence", description: "Comparable asking-price ranges and dated price history; estimates are not registered transaction values.", capabilities: ["price_history", "asking_price_comparables"], status: "PARTIAL", dataDomains: ["units", "inventory_price_history"] },
  { id: "investment", name: "Investment Intelligence", description: "Rental yield, ownership costs and clearly labelled scenario analysis.", capabilities: ["rental_yield", "investment_scenarios"], status: "PARTIAL", dataDomains: ["units", "user_assumptions"] },
  { id: "legal", name: "Legal Intelligence", description: "Seven-category evidence ingestion, configured checks, regulatory approval review and document gap signals; not a title opinion or legal certification.", capabilities: ["document_checklist", "approval_status", "review_flags", "government_legal_evidence"], status: "PARTIAL", dataDomains: ["government_legal", "verification_checks", "verification_results", "legal_documents", "project_regulatory_approvals"] },
  { id: "fraud", name: "Fraud Intelligence", description: "Configurable verification and fraud rules detect project-level inconsistencies for human review; no automated accusation.", capabilities: ["duplicate_signals", "record_mismatch", "dynamic_fraud_rules", "verification_checks"], status: "PARTIAL", dataDomains: ["fraud_rules", "fraud_flags", "verification_results", "project_data_uploads"] },
  { id: "market", name: "Market Intelligence", description: "Platform inventory supply, dated availability and uploaded comparable-rate evidence.", capabilities: ["inventory_supply", "availability_changes", "market_rate_evidence"], status: "PARTIAL", dataDomains: ["market_intelligence", "inventory_availability_history", "inventory_price_history", "projects", "units"] },
  { id: "predictive", name: "Predictive Intelligence", description: "Forecasting demand and pricing only after sufficient historical data and validation.", capabilities: ["demand_forecast", "price_scenarios"], status: "PLANNED", dataDomains: ["time_series", "validated_market_dataset"] },
  { id: "construction", name: "Construction Intelligence", description: "Milestone progress, evidence-backed updates and delay monitoring.", capabilities: ["phase_milestones", "progress_evidence"], status: "PARTIAL", dataDomains: ["project_phases", "project_verification_history"] },
  { id: "channel-partner", name: "Channel Partner Intelligence", description: "Channel partner performance, conversions and commission history.", capabilities: ["partner_performance", "commission_analytics"], status: "PARTIAL", dataDomains: ["leads", "commissions", "users"] },
  { id: "transaction", name: "Transaction Intelligence", description: "Recorded platform bookings, offers and transaction events, distinct from registered sale deeds.", capabilities: ["booking_history", "offer_analytics"], status: "PARTIAL", dataDomains: ["offers", "leads", "units"] },
  { id: "financial", name: "Financial Intelligence", description: "Affordability, EMI and acquisition-cost calculations with explicit assumptions.", capabilities: ["emi", "affordability", "acquisition_costs"], status: "PARTIAL", dataDomains: ["loan_checks", "user_assumptions"] },
  { id: "infrastructure", name: "Infrastructure Intelligence", description: "Sourced infrastructure proposals and status, with official source and date.", capabilities: ["infrastructure_records"], status: "PLANNED", dataDomains: ["official_government_sources"] },
  { id: "sales", name: "Sales Intelligence", description: "Lead prioritisation, sales assistance and consent-aware call/follow-up workflows.", capabilities: ["lead_scoring", "sales_copilot", "call_workflows"], status: "PARTIAL", dataDomains: ["leads", "calls", "requirements"] },
  { id: "feasibility", name: "Feasibility Intelligence", description: "Development scenarios based on land, market, constraints and explicit assumptions.", capabilities: ["product_mix_scenarios", "site_feasibility"], status: "PLANNED", dataDomains: ["land_records", "market_dataset", "planning_constraints"] },
  { id: "news", name: "News Intelligence", description: "Real-estate news and policy updates with publication date, event date and source.", capabilities: ["news_digest", "policy_impact"], status: "PLANNED", dataDomains: ["licensed_news_sources", "official_policy_sources"] },
  { id: "advisor", name: "TRUVI AI Advisor", description: "Conversational interface that orchestrates connected intelligence engines and cites evidence.", capabilities: ["conversation", "intent_routing", "evidence_synthesis"], status: "AVAILABLE", dataDomains: ["ask_truvi_retrieval", "connected_engines"] },
];

export function getEngine(id: string): IntelligenceEngine | undefined {
  return INTELLIGENCE_ENGINES.find((engine) => engine.id === id);
}

export function detectEngineIds(message: string): string[] {
  const value = message.toLowerCase();
  const rules: Array<[string, RegExp]> = [
    ["property", /property|project|plot|villa|flat|inventory|history|listing/],
    ["buyer", /buyer|budget|preference|purchase intent|requirement/],
    ["developer", /developer|builder|delivery|completion|credibility/],
    ["location", /location|locality|connectivity|nearby|amenities|neighbourhood|neighborhood/],
    ["search", /search trend|popular search|demand trend/],
    ["price", /price|valuation|fair value|rate|per sqft|per sq ft|comparable/],
    ["investment", /investment|rental yield|appreciation|return|roi/],
    ["legal", /legal|rera|approval|document|title|registry|registration/],
    ["fraud", /fraud|duplicate|suspicious|mismatch|fake listing/],
    ["market", /market|supply|demand|absorption|inventory velocity/],
    ["predictive", /forecast|predict|future price|future demand/],
    ["construction", /construction|progress|delay|milestone|completion status/],
    ["channel-partner", /channel partner|broker|commission|agent performance/],
    ["transaction", /transaction|booking|deal history|sale deed/],
    ["financial", /emi|afford|loan|stamp duty|acquisition cost|down payment/],
    ["infrastructure", /infrastructure|metro|highway|ring road|government project/],
    ["sales", /lead|calling|follow.?up|sales|conversion/],
    ["feasibility", /feasib|what to build|where to build|land development/],
    ["news", /news|policy|regulation update|real estate update/],
  ];
  const matched = rules.filter(([, pattern]) => pattern.test(value)).map(([id]) => id);
  return [...new Set(matched.length ? matched : ["advisor"])];
}

export function buildEngineSystemContext(ids: string[]): string {
  const engines = ids.map(getEngine).filter((engine): engine is IntelligenceEngine => Boolean(engine));
  return engines.map((engine) =>
    `ENGINE ${engine.id} — ${engine.name} [${engine.status}]: ${engine.description}\nCapabilities: ${engine.capabilities.join(", ")}.\nData domains: ${engine.dataDomains.join(", ")}.`
  ).join("\n\n");
}

export type EngineDataSummary = {
  properties: number;
  inventoryUnits: number;
  legalApprovals: number;
  verifiedProjects: number;
  priceHistoryRecords: number;
  availabilityHistoryRecords: number;
  verificationRuns: number;
  fraudFlags: number;
  categoryRecords: Record<string, number>;
};

export function describeEngineReadiness(summary: EngineDataSummary) {
  return INTELLIGENCE_ENGINES.map((engine) => {
    let status = engine.status;
    let readinessNote = "Capability is not yet connected to a validated production data source.";
    if (engine.id === "advisor") {
      status = "AVAILABLE";
      readinessNote = "Conversational advisor is connected to the existing Ask Truvi retrieval workflow.";
    } else if (engine.id === "property") {
      status = summary.properties > 0 ? "PARTIAL" : "PLANNED";
      readinessNote = summary.properties > 0
        ? `Connected records include ${summary.properties} projects and ${summary.inventoryUnits} inventory units; ${summary.verificationRuns} verification runs are recorded. Historical coverage depends on recorded events.`
        : "No project records are available yet.";
    } else if (engine.id === "price") {
      status = summary.priceHistoryRecords > 0 ? "PARTIAL" : "PLANNED";
      readinessNote = summary.priceHistoryRecords > 0
        ? `${summary.priceHistoryRecords} dated price-history events are available; comparable sale transactions are not implied.`
        : "Price history is not populated yet.";
    } else if (engine.id === "legal") {
      const legalEvidence = Number(summary.categoryRecords.government_legal ?? 0) + summary.legalApprovals;
      status = legalEvidence > 0 ? "PARTIAL" : "PLANNED";
      readinessNote = legalEvidence > 0
        ? `${legalEvidence} government/legal and approval evidence records exist; approval metadata is not a legal opinion.`
        : "No government/legal or approval evidence records are currently available.";
    } else if (engine.id === "construction") {
      const progressEvidence = Number(summary.categoryRecords.infrastructure ?? 0);
      status = progressEvidence > 0 ? "PARTIAL" : "PLANNED";
      readinessNote = progressEvidence > 0
        ? `${progressEvidence} infrastructure/progress evidence rows exist; construction milestone completion still requires project-specific dated evidence.`
        : "Evidence-backed construction progress is not yet populated.";
    } else if (engine.id === "market") {
      const marketEvidence = Number(summary.categoryRecords.market_intelligence ?? 0);
      status = summary.inventoryUnits > 0 || marketEvidence > 0 ? "PARTIAL" : "PLANNED";
      readinessNote = summary.inventoryUnits > 0 || marketEvidence > 0
        ? `Market view has ${summary.inventoryUnits} Truvi inventory units and ${marketEvidence} market-evidence rows; this is not the whole locality market.`
        : "Inventory and market-evidence coverage are not yet available.";
    }
    return { ...engine, status, readinessNote };
  });
}
