import { Router } from "express";
import { zodMessage } from "../lib/validationError";
import { z } from "zod";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "../config/db";
import { projects, units, leads, buyerCrmLeads, users, projectAssets, IProject } from "../db/schema";
import { isValidId } from "../lib/ids";
import { isApprovalEvidenceVerified } from "../lib/approvalEvidence";
import { createProjectSchema } from "../lib/validations/inventory";
import { authenticate, requireRole, AuthedRequest } from "../middleware/auth";
import { expireStaleLocks } from "../services/inventoryService";
import { withoutPremiumProjectInsights, withoutPrivateProjectFields } from "../lib/projectPrivacy";
import { getPropertyAccessTier } from "../lib/propertyAccess";
import { filterPropertyDetails, getSubcategory, missingRequiredPropertyFields, resolvePropertyCategoryId, validatePropertyDetails } from "../lib/propertySystem";
import { loadPropertyCatalog } from "../lib/propertyCatalogStore";
import { notifyRole, NotificationType } from "../services/notificationService";
import { enqueueRequirementMatchJob } from "../services/propertyRequirementMatching";

const router = Router();
router.use(authenticate);

// The same catalogue drives developer data entry and buyer field visibility.
router.get("/property-catalog", async (req: AuthedRequest, res) => {
  const catalog = await loadPropertyCatalog(getDb());
  // INTERNAL definitions are visible only to administrators. Keeping them out
  // of the developer catalogue prevents internal negotiation / finance fields
  // from being exposed through the form-definition API.
  if (req.user?.role === "ADMIN") return res.json({ ...catalog });
  const visibleCatalog = {
    ...catalog,
    sharedFields: catalog.sharedFields.filter((field) => field.access !== "INTERNAL"),
    categories: catalog.categories.map((category) => ({
      ...category,
      subcategories: category.subcategories.map((subcategory) => ({
        ...subcategory,
        fields: subcategory.fields.filter((field) => field.access !== "INTERNAL"),
      })),
    })),
  };
  res.json(visibleCatalog);
});

router.get("/", async (req: AuthedRequest, res) => {
  await expireStaleLocks();

  const { city } = req.query;
  const user = req.user!;
  if (user.role === "CP" && user.onboardingVerified !== true) {
    return res.status(403).json({ error: "Complete onboarding verification to access project details" });
  }

  const db = getDb();
  const catalog = await loadPropertyCatalog(db);
  const conditions =
    user.role === "DEVELOPER"
      ? [eq(projects.developerId, user.userId)]
      : [
          eq(projects.approvalStatus, "APPROVED"),
          ...(city ? [eq(projects.city, String(city))] : []),
        ];

  const rows = await db
    .select()
    .from(projects)
    .where(and(...conditions))
    .orderBy(desc(projects.listingTier), desc(projects.createdAt));

  const projectIds = rows.map((project) => project._id);

  const [unitCounts, leadCounts, buyerCrmCounts] = await Promise.all([
    projectIds.length
      ? db
          .select({ projectId: units.projectId, count: sql<number>`count(*)::int` })
          .from(units)
          .where(inArray(units.projectId, projectIds))
          .groupBy(units.projectId)
      : Promise.resolve([]),
    projectIds.length
      ? db
          .select({ projectId: leads.projectId, count: sql<number>`count(*)::int` })
          .from(leads)
          .where(inArray(leads.projectId, projectIds))
          .groupBy(leads.projectId)
      : Promise.resolve([]),
    projectIds.length
      ? db
          .select({ projectId: buyerCrmLeads.projectId, count: sql<number>`count(*)::int` })
          .from(buyerCrmLeads)
          .where(inArray(buyerCrmLeads.projectId, projectIds))
          .groupBy(buyerCrmLeads.projectId)
      : Promise.resolve([]),
  ]);

  const unitCountMap = new Map(unitCounts.map((item) => [String(item.projectId), item.count]));
  const leadCountMap = new Map(leadCounts.map((item) => [String(item.projectId), item.count]));
  const buyerCrmCountMap = new Map(buyerCrmCounts.map((item) => [String(item.projectId), item.count]));

  // Cover photo for the listing card = the project's first public gallery
  // image (developers add these at registration or from the workspace).
  const coverRows = projectIds.length
    ? await db
        .select({ projectId: projectAssets.projectId, fileUrl: projectAssets.fileUrl })
        .from(projectAssets)
        .where(
          and(
            inArray(projectAssets.projectId, projectIds),
            inArray(projectAssets.category, ["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"]),
            eq(projectAssets.verified, true),
            isNull(projectAssets.unitId),
          ),
        )
        // AI visual-quality score wins; unscored fall back to resolution, then newest.
        .orderBy(sql`${projectAssets.aiScore} desc nulls last`, desc(projectAssets.sizeBytes), desc(projectAssets.createdAt))
    : [];
  const coverMap = new Map<string, string>();
  for (const c of coverRows) {
    if (!coverMap.has(String(c.projectId))) coverMap.set(String(c.projectId), c.fileUrl);
  }

  const developerIds = [...new Set(rows.map((project) => project.developerId))];
  const developers = developerIds.length
    ? await db
      .select({ _id: users._id, name: users.name, developerProfile: users.developerProfile })
        .from(users)
        .where(inArray(users._id, developerIds))
    : [];
  const developerMap = new Map(developers.map((dev) => [String(dev._id), dev]));

  let buyerProfile: { savedProjectIds?: string[]; compareProjectIds?: string[] } | null = null;
  if (user.role === "BUYER") {
    const [buyer] = await db
      .select({ buyerProfile: users.buyerProfile })
      .from(users)
      .where(eq(users._id, user.userId));
    buyerProfile = buyer?.buyerProfile ?? null;
  }

  const accountPropertyTier = await getPropertyAccessTier(db, user);
  const enriched = rows.map((project) => {
    const developer = developerMap.get(String(project.developerId)) || null;
    const isSaved = Boolean(
      buyerProfile?.savedProjectIds?.some((id) => String(id) === String(project._id)),
    );
    const isCompared = Boolean(
      buyerProfile?.compareProjectIds?.some((id) => String(id) === String(project._id)),
    );

    const privilegedProjectViewer = user.role === "ADMIN" || String(project.developerId) === user.userId;
    const categoryId = resolvePropertyCategoryId(project.projectType, project.subcategory, catalog);
    const propertyAccessTier = privilegedProjectViewer ? "PREMIUM" : accountPropertyTier;
    return {
      ...withoutPrivateProjectFields(
        withoutPremiumProjectInsights(project, privilegedProjectViewer || propertyAccessTier === "PREMIUM"),
        user,
        project.developerId,
      ),
      propertyDetails: privilegedProjectViewer
        ? project.propertyDetails
        : filterPropertyDetails(project.propertyDetails, categoryId, project.subcategory, propertyAccessTier, catalog),
      isVerified: project.isVerified === true &&
        (privilegedProjectViewer || isApprovalEvidenceVerified(project)),
      developerId: developer ? {
        _id: developer._id,
        ...(privilegedProjectViewer ? { name: developer.name, developerProfile: developer.developerProfile } : {}),
        companyName: developer.developerProfile?.companyName?.trim() || null,
      } : null,
      unitCount: unitCountMap.get(String(project._id)) || 0,
      // The developer dashboard's project count includes Meta/call enquiries
      // managed in Buyer CRM as well as referral leads in the sales pipeline.
      leadCount: user.role === "DEVELOPER"
        ? (leadCountMap.get(String(project._id)) || 0) + (buyerCrmCountMap.get(String(project._id)) || 0)
        : (leadCountMap.get(String(project._id)) || 0),
      coverImageUrl: coverMap.get(String(project._id)) ?? null,
      isSaved,
      isCompared,
    };
  });

  res.json({ projects: enriched });
});

/** Anonymized Meta/call + referral lead summary for the owning developer. */
router.get("/lead-summary", requireRole("DEVELOPER"), async (req: AuthedRequest, res) => {
  const db = getDb();
  const ownedProjects = await db.select({
    _id: projects._id,
    name: projects.name,
    developerLeadDetailsEnabled: projects.developerLeadDetailsEnabled,
  }).from(projects).where(eq(projects.developerId, req.user!.userId));
  const ids = ownedProjects.map((project) => project._id);
  if (!ids.length) return res.json({ projects: [] });

  const [pipelineRows, buyerCrmRows] = await Promise.all([
    db.select({
      projectId: leads.projectId,
      clientName: leads.clientName,
      clientPhone: leads.clientPhone,
      clientEmail: leads.clientEmail,
      contactConsent: leads.contactConsent,
      stage: leads.stage,
      source: leads.source,
      budgetRange: leads.budgetRange,
      purchasePurpose: leads.purchasePurpose,
      purchaseTimeline: leads.purchaseTimeline,
      preferredLocation: leads.preferredLocation,
      preferredPropertyType: leads.preferredPropertyType,
      preferredPlotSize: leads.preferredPlotSize,
      createdAt: leads.createdAt,
    }).from(leads).where(inArray(leads.projectId, ids)).orderBy(desc(leads.createdAt)),
    db.select({
      projectId: buyerCrmLeads.projectId,
      fullName: buyerCrmLeads.fullName,
      phone: buyerCrmLeads.phone,
      email: buyerCrmLeads.email,
      contactConsent: buyerCrmLeads.contactConsent,
      status: buyerCrmLeads.status,
      source: buyerCrmLeads.source,
      providerAdName: buyerCrmLeads.providerAdName,
      providerCampaignName: buyerCrmLeads.providerCampaignName,
      propertyType: buyerCrmLeads.propertyType,
      preferredLocation: buyerCrmLeads.preferredLocation,
      budgetRange: buyerCrmLeads.budgetRange,
      purchasePurpose: buyerCrmLeads.purchasePurpose,
      purchaseTimeline: buyerCrmLeads.purchaseTimeline,
      createdAt: buyerCrmLeads.createdAt,
    }).from(buyerCrmLeads).where(inArray(buyerCrmLeads.projectId, ids)).orderBy(desc(buyerCrmLeads.createdAt)),
  ]);

  const cleanQualification = (value: string | null | undefined) => value
    ? value.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email hidden]")
      .replace(/(?:\+?91[\s-]?)?[6-9]\d(?:[\s-]?\d){8}/g, "[phone hidden]")
    : null;
  const byProject = new Map(ids.map((projectId) => [String(projectId), [] as Array<Record<string, unknown>>]));
  const addEntry = (projectId: string, entry: Record<string, unknown>) => {
    const list = byProject.get(projectId);
    if (list) list.push(entry);
  };

  for (const lead of pipelineRows) {
    const projectId = String(lead.projectId);
    const project = ownedProjects.find((item) => String(item._id) === projectId);
    const canShowContact = project?.developerLeadDetailsEnabled === true && lead.contactConsent === true;
    addEntry(projectId, {
      kind: "REFERRAL",
      status: lead.stage,
      source: lead.source,
      budgetRange: lead.budgetRange,
      propertyType: lead.preferredPropertyType,
      preferredLocation: lead.preferredLocation,
      plotSize: lead.preferredPlotSize,
      purchasePurpose: lead.purchasePurpose,
      purchaseTimeline: lead.purchaseTimeline,
      contactDetailsVisible: canShowContact,
      ...(canShowContact ? { name: lead.clientName, phone: lead.clientPhone, email: lead.clientEmail } : {}),
      createdAt: lead.createdAt,
    });
  }
  for (const lead of buyerCrmRows) {
    if (!lead.projectId) continue;
    const projectId = String(lead.projectId);
    const project = ownedProjects.find((item) => String(item._id) === projectId);
    const canShowContact = project?.developerLeadDetailsEnabled === true && lead.contactConsent === true;
    addEntry(projectId, {
      kind: "BUYER_CRM",
      status: lead.status,
      source: lead.source,
      campaign: cleanQualification(lead.providerCampaignName),
      ad: cleanQualification(lead.providerAdName),
      budgetRange: lead.budgetRange,
      propertyType: lead.propertyType,
      preferredLocation: lead.preferredLocation,
      purchasePurpose: lead.purchasePurpose,
      purchaseTimeline: lead.purchaseTimeline,
      contactDetailsVisible: canShowContact,
      ...(canShowContact ? { name: lead.fullName, phone: lead.phone, email: lead.email } : {}),
      createdAt: lead.createdAt,
    });
  }

  res.json({
    projects: ownedProjects.map((project) => {
      const entries = (byProject.get(String(project._id)) ?? []).sort((a, b) =>
        new Date(String(b.createdAt)).getTime() - new Date(String(a.createdAt)).getTime(),
      );
      return {
        projectId: project._id,
        projectName: project.name,
        total: entries.length,
        detailsEnabled: project.developerLeadDetailsEnabled,
        entries: entries.map((entry, index) => ({ label: `Enquiry ${index + 1}`, ...entry })),
      };
    }),
  });
});

router.get("/:id", async (req: AuthedRequest, res) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Project not found" });

  const db = getDb();
  const catalog = await loadPropertyCatalog(db);
  const [project] = await db.select().from(projects).where(eq(projects._id, req.params.id));
  if (!project) return res.status(404).json({ error: "Project not found" });

  const userRole = req.user?.role;
  if (userRole === "CP" && req.user?.onboardingVerified !== true) {
    return res.status(403).json({ error: "Complete onboarding verification to access project details" });
  }
  // Unapproved (draft/pending/rejected) projects are visible only to their
  // own developer and admins — not to other developers.
  const isOwner = String(project.developerId) === req.user?.userId;
  if (project.approvalStatus !== "APPROVED" && userRole !== "ADMIN" && !isOwner) {
    return res.status(404).json({ error: "Project not found" });
  }

  const [developer] = await db
    .select({ _id: users._id, name: users.name, developerProfile: users.developerProfile })
    .from(users)
    .where(eq(users._id, project.developerId));
  const unitRows = await db
    .select()
    .from(units)
    .where(eq(units.projectId, project._id))
    .orderBy(asc(units.unitNumber));
  const unitIds = unitRows.map((unit) => unit._id);
  const unitAssets = unitIds.length
    ? await db.select().from(projectAssets)
      .where(and(
        eq(projectAssets.projectId, project._id),
        inArray(projectAssets.unitId, unitIds),
        inArray(projectAssets.category, ["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"]),
        eq(projectAssets.verified, true),
      ))
      .orderBy(desc(projectAssets.createdAt))
    : [];
  const unitAssetsById = new Map<string, typeof unitAssets>();
  for (const asset of unitAssets) {
    if (!asset.unitId) continue;
    unitAssetsById.set(String(asset.unitId), [...(unitAssetsById.get(String(asset.unitId)) ?? []), asset]);
  }

  const privilegedProjectViewer = userRole === "ADMIN" || isOwner;
  const propertyAccessTier = privilegedProjectViewer ? "PREMIUM" : await getPropertyAccessTier(db, req.user);
  const categoryId = resolvePropertyCategoryId(project.projectType, project.subcategory, catalog);
  res.json({
    project: {
      ...withoutPrivateProjectFields(
        withoutPremiumProjectInsights(project, privilegedProjectViewer || propertyAccessTier === "PREMIUM"),
        req.user,
        project.developerId,
      ),
      propertyDetails: privilegedProjectViewer
        ? project.propertyDetails
        : filterPropertyDetails(project.propertyDetails, categoryId, project.subcategory, propertyAccessTier, catalog),
      isVerified: project.isVerified === true &&
        (privilegedProjectViewer || isApprovalEvidenceVerified(project)),
      developerId: developer ? {
        _id: developer._id,
        ...(privilegedProjectViewer ? { name: developer.name, developerProfile: developer.developerProfile } : {}),
        companyName: developer.developerProfile?.companyName?.trim() || null,
      } : project.developerId,
    },
    units: unitRows.map((unit) => ({
      ...unit,
      priceHistory: privilegedProjectViewer || propertyAccessTier === "PREMIUM" ? unit.priceHistory : [],
      assets: unitAssetsById.get(String(unit._id)) ?? [],
      propertyDetails: privilegedProjectViewer
        ? unit.propertyDetails
        : filterPropertyDetails(unit.propertyDetails, categoryId, project.subcategory, propertyAccessTier, catalog),
    })),
  });
});

const updateProjectSchema = z.object({
  // Developer-editable project details.
  name: z.string().min(2).optional(),
  city: z.string().min(2).optional(),
  location: z.string().min(2).optional(),
  reraNumber: z.string().max(60).or(z.literal("")).optional(),
  approvalAuthority: z.enum(["RERA", "DISTRICT_PANCHAYAT", "DTCP"]).or(z.literal("")).optional(),
  totalUnits: z.number().int().min(0).max(100000).nullable().optional(),
  reraStatus: z.enum(["REGISTERED", "PENDING", "NOT_REGISTERED"]).optional(),
  reraValidityDate: z.string().datetime().or(z.literal("")).nullable().optional(),
  brochureUrl: z.string().url().optional(),
  priceListUrl: z.string().url().optional(),
  // Uploaded 2D site plan / master layout image (or PDF) shown as the project's
  // 3D master-plan map. Accepts a relative /uploads path or a full URL.
  masterPlanUrl: z.string().max(500).or(z.literal("")).nullable().optional(),
  description: z.string().min(10).optional(),
  commissionPercent: z.number().min(0).max(20).optional(),
  projectType: z.string().trim().min(1).max(80).optional(),
  subcategory: z.string().trim().max(80).nullable().optional(),
  propertyDetails: z.record(z.string(), z.unknown()).nullable().optional(),
  possessionDate: z.string().datetime().or(z.literal("")).nullable().optional(),
  // GIS pin (both or neither; null clears the pin).
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  salesContact: z
    .object({
      name: z.string().max(120).optional(),
      phone: z.string().max(20).optional(),
      email: z.string().email().or(z.literal("")).optional(),
    })
    .nullable()
    .optional(),
  // Set once the Truvi team physically visited the site (ADMIN only). Adds +20
  // to the Trust Score via the seeded physical-site-visit verification check.
  teamSiteVisited: z.boolean().optional(),
  // Truvi-verified risk assessment (ADMIN only; ignored for developers).
  // `null` clears an assessment back to "not assessed".
  legalRiskLevel: z.enum(["LOW", "MEDIUM", "HIGH"]).nullable().optional(),
  floodRiskLevel: z.enum(["LOW", "MEDIUM", "HIGH"]).nullable().optional(),
  crimeIndexLevel: z.enum(["LOW", "MEDIUM", "HIGH"]).nullable().optional(),
  // Truvi-verified ownership history + appreciation forecast (ADMIN only).
  // `null` (or an empty array) clears the data.
  ownerHistory: z
    .array(
      z.object({
        ownerLabel: z.string().min(1).max(80),
        startYear: z.number().int().min(1900).max(2100),
        endYear: z.number().int().min(1900).max(2100).nullable(),
      }),
    )
    .nullable()
    .optional(),
  appreciationForecast: z
    .object({
      fiveYearPct: z.number().min(-100).max(1000),
      outlook: z.enum(["Strong", "Moderate", "Stable"]).optional(),
      note: z.string().max(280).optional(),
    })
    .nullable()
    .optional(),
  // Developer-reported construction progress + milestones (developer or admin).
  constructionStatus: z
    .enum(["PLANNING", "EXCAVATION", "FOUNDATION", "STRUCTURE", "FINISHING", "COMPLETED"])
    .nullable()
    .optional(),
  constructionProgress: z.number().int().min(0).max(100).nullable().optional(),
  milestones: z
    .array(
      z.object({
        label: z.string().min(1).max(120),
        targetDate: z.string().datetime().or(z.literal("")).nullable().optional(),
        done: z.boolean(),
      }),
    )
    .nullable()
    .optional(),
  availabilityStatus: z.enum(["AVAILABLE", "SOLD_OUT"]).optional(),
});

router.patch("/:id", requireRole("DEVELOPER", "ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = updateProjectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: zodMessage(parsed.error), issues: parsed.error.flatten() });

  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Project not found" });

  const db = getDb();
  const [project] = await db.select().from(projects).where(eq(projects._id, req.params.id));
  if (!project) return res.status(404).json({ error: "Project not found" });
  if (req.user!.role === "DEVELOPER" && String(project.developerId) !== req.user!.userId) {
    return res.status(403).json({ error: "Not your project" });
  }

  const d = parsed.data;
  const nextProjectType = d.projectType ?? project.projectType;
  const nextSubcategory = d.subcategory === undefined ? project.subcategory : d.subcategory;
  const catalog = await loadPropertyCatalog(db);
  if (d.projectType && !catalog.categories.some((category) => category.projectType === d.projectType)) {
    return res.status(400).json({ error: "Choose a project category from the configured property catalogue." });
  }
  if (nextSubcategory && !getSubcategory(resolvePropertyCategoryId(nextProjectType, nextSubcategory, catalog), nextSubcategory, catalog)) {
    return res.status(400).json({ error: "Choose a subtype that belongs to this project category." });
  }
  const update: Record<string, unknown> = {};
  for (const k of ["brochureUrl", "priceListUrl", "description", "commissionPercent", "name", "city", "location", "reraStatus", "salesContact", "projectType"] as const) {
    if (d[k] !== undefined) update[k] = d[k];
  }
  if (d.reraNumber !== undefined) update.reraNumber = d.reraNumber || null;
  if (d.subcategory !== undefined) update.subcategory = d.subcategory || null;
  if (d.propertyDetails !== undefined) {
    if (d.propertyDetails === null) update.propertyDetails = {};
    else {
      const checked = validatePropertyDetails(d.propertyDetails);
      if (!checked.ok) return res.status(400).json({ error: checked.error });
      update.propertyDetails = checked.value;
    }
  }
  if (d.approvalAuthority !== undefined) update.approvalAuthority = d.approvalAuthority || null;
  if (d.totalUnits !== undefined) update.totalUnits = d.totalUnits ?? null;
  // Developer-uploaded master-plan / layout map (empty string clears it).
  if (d.masterPlanUrl !== undefined) update.masterPlanUrl = d.masterPlanUrl || null;
  if (d.reraValidityDate !== undefined) update.reraValidityDate = d.reraValidityDate ? new Date(d.reraValidityDate) : null;
  if (d.possessionDate !== undefined) update.possessionDate = d.possessionDate ? new Date(d.possessionDate) : null;

  // Approval identity changes invalidate the prior manual verification. A
  // previous RERA or planning-authority check must never carry over to a new
  // number, authority, status or validity period.
  const approvalIdentityChanged =
    (d.reraNumber !== undefined && (d.reraNumber || null) !== project.reraNumber) ||
    (d.approvalAuthority !== undefined && (d.approvalAuthority || null) !== project.approvalAuthority) ||
    (d.reraStatus !== undefined && d.reraStatus !== project.reraStatus) ||
    (d.reraValidityDate !== undefined &&
      (d.reraValidityDate ? new Date(d.reraValidityDate).getTime() : null) !==
        (project.reraValidityDate ? new Date(project.reraValidityDate).getTime() : null));
  if (approvalIdentityChanged) {
    update.verificationDetails = {
      ...(project.verificationDetails ?? {}),
      reraVerified: false,
      approvalVerified: false,
      reraExemptionVerified: false,
      reraExemptionBasis: "",
      verificationSource: "",
      lastVerifiedAt: null,
    };
    update.isVerified = false;
    update.verifiedAt = null;
  }
  if (d.lat !== undefined) update.lat = d.lat;
  if (d.lng !== undefined) update.lng = d.lng;

  // Construction progress is developer-reported — the developer (or an admin)
  // may set it on their own project.
  if (d.constructionStatus !== undefined) update.constructionStatus = d.constructionStatus;
  if (d.constructionProgress !== undefined) update.constructionProgress = d.constructionProgress;
  if (d.milestones !== undefined) {
    update.milestones =
      d.milestones && d.milestones.length
        ? d.milestones.map((m) => ({ label: m.label, targetDate: m.targetDate || null, done: m.done }))
        : null;
  }
  if (d.availabilityStatus !== undefined) update.availabilityStatus = d.availabilityStatus;

  // Risk assessment, ownership history and the appreciation forecast are all
  // Truvi-verified data — only admins may set them. A developer editing their
  // own project cannot rate its risk or publish these figures.
  if (req.user!.role === "ADMIN") {
    for (const k of ["legalRiskLevel", "floodRiskLevel", "crimeIndexLevel"] as const) {
      if (d[k] !== undefined) update[k] = d[k];
    }
    if (d.teamSiteVisited !== undefined) update.teamSiteVisited = d.teamSiteVisited;
    if (d.ownerHistory !== undefined) update.ownerHistory = d.ownerHistory && d.ownerHistory.length ? d.ownerHistory : null;
    if (d.appreciationForecast !== undefined) update.appreciationForecast = d.appreciationForecast;
  }

  // Nothing this caller may change was sent (e.g. only admin-only fields from
  // a developer) — say so instead of failing on an empty update.
  if (Object.keys(update).length === 0) return res.status(400).json({ error: "Nothing to update." });

  const [updated] = await db
    .update(projects)
    .set(update)
    .where(eq(projects._id, project._id))
    .returning();

  // Changes to location/type or listing availability alter matching eligibility.
  // The persistent worker handles the recheck away from the request path.
  if (
    (d.city !== undefined && d.city !== project.city) ||
    (d.location !== undefined && d.location !== project.location) ||
    (d.projectType !== undefined && d.projectType !== project.projectType) ||
    (d.availabilityStatus !== undefined && d.availabilityStatus !== project.availabilityStatus)
  ) {
    void enqueueRequirementMatchJob("PROJECT", { projectId: String(updated._id) }).catch(() => {
      console.warn("[property-matching] project update match job could not be queued");
    });
  }
  res.json({ project: updated });
});

router.post("/", requireRole("DEVELOPER", "ADMIN"), async (req: AuthedRequest, res) => {
  const parsed = createProjectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: zodMessage(parsed.error), issues: parsed.error.flatten() });
  const db = getDb();
  const catalog = await loadPropertyCatalog(db);
  if (parsed.data.projectType && !catalog.categories.some((category) => category.projectType === parsed.data.projectType)) {
    return res.status(400).json({ error: "Choose a project category from the configured property catalogue." });
  }
  if (parsed.data.subcategory && !getSubcategory(resolvePropertyCategoryId(parsed.data.projectType, parsed.data.subcategory, catalog), parsed.data.subcategory, catalog)) {
    return res.status(400).json({ error: "Choose a subtype that belongs to this project category." });
  }
  const checkedDetails = validatePropertyDetails(parsed.data.propertyDetails);
  if (!checkedDetails.ok) return res.status(400).json({ error: checkedDetails.error });

  const { possessionDate, developerId: assignedDeveloperId, ...rest } = parsed.data;

  // Developers always create under their own account. Admins may optionally
  // assign the project to an existing developer; otherwise it is created under
  // the admin's own account.
  let developerId = req.user!.userId;
  if (req.user!.role === "ADMIN" && assignedDeveloperId) {
    if (!isValidId(assignedDeveloperId)) {
      return res.status(400).json({ error: "Invalid developer selected" });
    }
    const [developer] = await db.select().from(users).where(eq(users._id, assignedDeveloperId));
    if (!developer || developer.role !== "DEVELOPER") {
      return res.status(400).json({ error: "Selected developer not found" });
    }
    developerId = assignedDeveloperId;
  }

  const [project] = await db
    .insert(projects)
    .values({
      ...rest,
      projectType: rest.projectType as IProject["projectType"],
      propertyDetails: checkedDetails.value,
      possessionDate: possessionDate ? new Date(possessionDate) : undefined,
      brochureUrl: parsed.data.brochureUrl || undefined,
      priceListUrl: parsed.data.priceListUrl || undefined,
      developerId,
      // A developer's new listing is saved as a DRAFT: it only goes to the
      // admin review queue once they've added the essentials and submitted it
      // (POST /:id/submit), so a half-finished listing never lands there. An
      // admin creating a project is the reviewer, so theirs goes straight to
      // PENDING as before.
      approvalStatus: req.user!.role === "ADMIN" ? "PENDING" : "DRAFT",
    })
    .returning();

  res.status(201).json({ project });
});

/**
 * What a listing still needs before it can be sent for admin review. The
 * step-1 form already guarantees name, description, city and location.
 */
async function missingForSubmission(project: IProject): Promise<string[]> {
  const db = getDb();
  const catalog = await loadPropertyCatalog(db);
  const [photos, projectUnits] = await Promise.all([
    db
      .select({ _id: projectAssets._id })
      .from(projectAssets)
      .where(and(eq(projectAssets.projectId, project._id), isNull(projectAssets.unitId), inArray(projectAssets.category, ["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"])))
      .limit(31),
    db.select({ _id: units._id, unitNumber: units.unitNumber, propertyDetails: units.propertyDetails })
      .from(units).where(eq(units.projectId, project._id)),
  ]);
  const missing: string[] = [];
  if (!project.projectType) missing.push("Project type");
  const categoryId = resolvePropertyCategoryId(project.projectType, project.subcategory, catalog);
  const minPhotos = project.subcategory
    ? getSubcategory(categoryId, project.subcategory, catalog)?.minProjectPhotos ?? catalog.mediaGuidelines.projectPhotosMinimum
    : 1; // Legacy projects retain the original one-photo submission rule.
  if (photos.length < minPhotos) missing.push(`At least ${minPhotos} project photos (${photos.length} uploaded)`);
  if (!projectUnits.length && !(project.totalUnits && project.totalUnits > 0)) missing.push("Inventory (add units or the total plots/units)");

  const requiredProjectFields = missingRequiredPropertyFields(project.propertyDetails, categoryId, project.subcategory, "PROJECT", catalog);
  if (requiredProjectFields.length) missing.push(`Required project facts: ${requiredProjectFields.join(", ")}`);

  if (projectUnits.length) {
    const subcategory = getSubcategory(categoryId, project.subcategory, catalog);
    const minUnitPhotos = subcategory?.minUnitPhotos ?? 0;
    const unitIds = projectUnits.map((unit) => unit._id);
    const unitPhotoRows = minUnitPhotos > 0 && unitIds.length
      ? await db.select({ unitId: projectAssets.unitId })
          .from(projectAssets)
          .where(and(
            eq(projectAssets.projectId, project._id),
            inArray(projectAssets.unitId, unitIds),
            inArray(projectAssets.category, ["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"]),
          ))
      : [];
    const unitPhotoCounts = new Map<string, number>();
    for (const photo of unitPhotoRows) {
      if (photo.unitId) unitPhotoCounts.set(String(photo.unitId), (unitPhotoCounts.get(String(photo.unitId)) ?? 0) + 1);
    }
    const missingUnitPhotos: string[] = [];
    const missingUnitFacts: string[] = [];
    for (const unit of projectUnits) {
      const label = unit.unitNumber?.trim() || String(unit._id).slice(0, 8);
      const count = unitPhotoCounts.get(String(unit._id)) ?? 0;
      if (count < minUnitPhotos) missingUnitPhotos.push(`${label} (${count}/${minUnitPhotos})`);
      const facts = missingRequiredPropertyFields(unit.propertyDetails, categoryId, project.subcategory, "UNIT", catalog);
      if (facts.length) missingUnitFacts.push(`${label}: ${facts.join(", ")}`);
    }
    if (missingUnitPhotos.length) {
      const sample = missingUnitPhotos.slice(0, 3).join(", ");
      missing.push(`Unit photos below minimum: ${sample}${missingUnitPhotos.length > 3 ? ` and ${missingUnitPhotos.length - 3} more` : ""}`);
    }
    if (missingUnitFacts.length) {
      const sample = missingUnitFacts.slice(0, 3).join("; ");
      missing.push(`Required unit facts: ${sample}${missingUnitFacts.length > 3 ? ` and ${missingUnitFacts.length - 3} more` : ""}`);
    }
  }
  return missing;
}

/** GET /api/projects/:id/submission — the draft checklist for the owner. */
router.get("/:id/submission", requireRole("DEVELOPER", "ADMIN"), async (req: AuthedRequest, res) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Project not found" });
  const db = getDb();
  const [project] = await db.select().from(projects).where(eq(projects._id, req.params.id));
  if (!project) return res.status(404).json({ error: "Project not found" });
  if (req.user!.role !== "ADMIN" && String(project.developerId) !== req.user!.userId) {
    return res.status(404).json({ error: "Project not found" });
  }
  res.json({ approvalStatus: project.approvalStatus, missing: await missingForSubmission(project) });
});

/**
 * POST /api/projects/:id/submit — send a DRAFT (or a REJECTED listing that's
 * been fixed) to the admin review queue, once its essentials are complete.
 */
router.post("/:id/submit", requireRole("DEVELOPER", "ADMIN"), async (req: AuthedRequest, res) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Project not found" });
  const db = getDb();
  const [project] = await db.select().from(projects).where(eq(projects._id, req.params.id));
  if (!project) return res.status(404).json({ error: "Project not found" });
  if (req.user!.role !== "ADMIN" && String(project.developerId) !== req.user!.userId) {
    return res.status(404).json({ error: "Project not found" });
  }
  if (project.approvalStatus !== "DRAFT" && project.approvalStatus !== "REJECTED") {
    return res.status(409).json({ error: `This project is already ${project.approvalStatus.toLowerCase()}.` });
  }

  const missing = await missingForSubmission(project);
  if (missing.length) {
    return res.status(400).json({ error: `Add these before submitting: ${missing.join(", ")}.`, missing });
  }

  const [updated] = await db
    .update(projects)
    .set({ approvalStatus: "PENDING" })
    .where(eq(projects._id, project._id))
    .returning();

  // Notify admins/founders that a listing is ready for review. Never let a
  // notification failure block the submission.
  try {
    const [actor] = await db.select({ name: users.name }).from(users).where(eq(users._id, req.user!.userId));
    await notifyRole("ADMIN", {
      type: NotificationType.PROJECT_SUBMITTED,
      title: "New project submitted",
      message: `${actor?.name ?? "A developer"} submitted "${project.name}" for review.`,
      actorUserId: req.user!.userId,
      data: { href: `/admin/listings/${project._id}` },
    });
  } catch {
    /* non-fatal */
  }

  res.json({ project: updated });
});

export default router;
