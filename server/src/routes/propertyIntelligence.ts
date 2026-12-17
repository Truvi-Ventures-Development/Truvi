import { Router } from "express";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../config/db";
import {
  inventoryAvailabilityHistory,
  inventoryPriceHistory,
  projectBlocks,
  projectComponents,
  projectPhases,
  projectRegulatoryApprovals,
  projectVerificationHistory,
  legalDocuments,
  projects,
  units,
} from "../db/schema";
import { isValidId } from "../lib/ids";
import { validatePropertyDetails } from "../lib/propertySystem";
import { authenticate, AuthedRequest, requireRole } from "../middleware/auth";
import { logAudit } from "../services/audit";

const router = Router();
router.use(authenticate);

function routeParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

const MARKET_STATUSES = [
  "AVAILABLE", "RESERVED", "BOOKED", "SOLD", "ON_HOLD",
  "UNDER_NEGOTIATION", "LEASED", "OCCUPIED", "NOT_FOR_SALE", "UNVERIFIED",
] as const;

const dateValue = (value?: string | null) => value ? new Date(value) : null;
const detailsSchema = z.record(z.string(), z.unknown()).optional();

async function loadWritableProject(req: AuthedRequest, projectId: string) {
  if (!isValidId(projectId)) return { error: "Invalid project ID." } as const;
  const [project] = await getDb().select().from(projects).where(eq(projects._id, projectId)).limit(1);
  if (!project) return { error: "Project not found." } as const;
  if (req.user?.role !== "ADMIN" && !(req.user?.role === "DEVELOPER" && project.developerId === req.user.userId)) {
    return { error: "You do not have permission to manage this project." } as const;
  }
  return { project } as const;
}

async function loadWritableUnit(req: AuthedRequest, unitId: string) {
  if (!isValidId(unitId)) return { error: "Invalid inventory ID." } as const;
  const [unit] = await getDb().select().from(units).where(eq(units._id, unitId)).limit(1);
  if (!unit) return { error: "Inventory item not found." } as const;
  const [project] = await getDb().select().from(projects).where(eq(projects._id, unit.projectId)).limit(1);
  if (!project) return { error: "Parent project not found." } as const;
  if (req.user?.role !== "ADMIN" && !(req.user?.role === "DEVELOPER" && project.developerId === req.user.userId)) {
    return { error: "You do not have permission to manage this inventory item." } as const;
  }
  return { unit, project } as const;
}

const phaseSchema = z.object({
  phaseCode: z.string().trim().max(60).optional(),
  name: z.string().trim().min(2).max(160),
  description: z.string().max(4000).optional(),
  status: z.enum(["PLANNED", "LAUNCHED", "UNDER_CONSTRUCTION", "COMPLETED", "ON_HOLD"]).optional(),
  launchDate: z.string().optional(),
  expectedCompletionDate: z.string().optional(),
  actualCompletionDate: z.string().optional(),
  plannedUnits: z.number().int().nonnegative().max(100000).optional(),
  totalAreaSqft: z.number().nonnegative().max(1_000_000_000).optional(),
  details: detailsSchema,
});

const blockSchema = z.object({
  phaseId: z.string().uuid().optional(),
  code: z.string().trim().max(60).optional(),
  name: z.string().trim().min(1).max(160),
  blockType: z.string().trim().max(80).optional(),
  floorCount: z.number().int().nonnegative().max(300).optional(),
  plannedInventoryCount: z.number().int().nonnegative().max(100000).optional(),
  details: detailsSchema,
});

const componentSchema = z.object({
  phaseId: z.string().uuid().optional(),
  blockId: z.string().uuid().optional(),
  componentCode: z.string().trim().max(60).optional(),
  name: z.string().trim().min(2).max(160),
  categoryId: z.string().regex(/^[A-Z][A-Z0-9_]{0,79}$/),
  subcategoryId: z.string().regex(/^[A-Z][A-Z0-9_]{0,79}$/).optional(),
  plannedInventoryCount: z.number().int().nonnegative().max(100000).optional(),
  totalAreaSqft: z.number().nonnegative().max(1_000_000_000).optional(),
  allocationPercent: z.number().min(0).max(100).optional(),
  details: detailsSchema,
});

const availabilitySchema = z.object({
  status: z.enum(MARKET_STATUSES),
  reason: z.string().trim().max(1000).optional(),
});

const priceSchema = z.object({
  salePrice: z.number().nonnegative().max(1_000_000_000_000).optional(),
  monthlyRent: z.number().nonnegative().max(1_000_000_000).optional(),
  annualLeasePrice: z.number().nonnegative().max(1_000_000_000_000).optional(),
  securityDeposit: z.number().nonnegative().max(1_000_000_000_000).optional(),
  maintenanceCharges: z.number().nonnegative().max(1_000_000_000).optional(),
  bookingAmount: z.number().nonnegative().max(1_000_000_000_000).optional(),
  priceBasis: z.string().trim().max(80).optional(),
  reason: z.string().trim().max(1000).optional(),
});

const approvalSchema = z.object({
  approvalType: z.string().trim().min(2).max(100),
  authority: z.string().trim().max(200).optional(),
  registrationNumber: z.string().trim().max(160).optional(),
  status: z.enum(["UNVERIFIED", "APPLIED", "APPROVED", "REJECTED", "EXPIRED", "NOT_APPLICABLE"]).optional(),
  issueDate: z.string().optional(),
  expiryDate: z.string().optional(),
  sourceUrl: z.string().url().max(2000).optional(),
  legalDocumentId: z.string().uuid().optional(),
});

router.get("/admin/overview", requireRole("ADMIN"), async (_req, res) => {
  const rows = await getDb().select({
    _id: projects._id,
    projectType: projects.projectType,
    subcategory: projects.subcategory,
    approvalStatus: projects.approvalStatus,
  }).from(projects);
  const byCategory = new Map<string, number>();
  const bySubcategory = new Map<string, number>();
  const byApproval = new Map<string, number>();
  for (const row of rows) {
    const category = row.projectType || "UNCATEGORIZED";
    byCategory.set(category, (byCategory.get(category) ?? 0) + 1);
    if (row.subcategory) bySubcategory.set(row.subcategory, (bySubcategory.get(row.subcategory) ?? 0) + 1);
    byApproval.set(row.approvalStatus, (byApproval.get(row.approvalStatus) ?? 0) + 1);
  }
  res.json({
    totalProjects: rows.length,
    byCategory: Object.fromEntries(byCategory),
    bySubcategory: Object.fromEntries(bySubcategory),
    byApprovalStatus: Object.fromEntries(byApproval),
    inventoryStatuses: MARKET_STATUSES,
  });
});

router.get("/projects/:projectId/structure", requireRole("ADMIN", "DEVELOPER"), async (req: AuthedRequest, res) => {
  const access = await loadWritableProject(req, routeParam(req.params.projectId));
  if ("error" in access) return res.status(403).json({ error: access.error });
  const [phases, blocks, components, inventory, approvals, verificationHistory] = await Promise.all([
    getDb().select().from(projectPhases).where(eq(projectPhases.projectId, access.project._id)).orderBy(desc(projectPhases.createdAt)),
    getDb().select().from(projectBlocks).where(eq(projectBlocks.projectId, access.project._id)).orderBy(desc(projectBlocks.createdAt)),
    getDb().select().from(projectComponents).where(eq(projectComponents.projectId, access.project._id)).orderBy(desc(projectComponents.createdAt)),
    getDb().select({
      _id: units._id,
      unitNumber: units.unitNumber,
      type: units.type,
      areaSqft: units.areaSqft,
      price: units.price,
      monthlyRent: units.monthlyRent,
      annualLeasePrice: units.annualLeasePrice,
      status: units.status,
      marketAvailabilityStatus: units.marketAvailabilityStatus,
      lastAvailabilityConfirmedAt: units.lastAvailabilityConfirmedAt,
      phaseId: units.phaseId,
      blockId: units.blockId,
    }).from(units).where(eq(units.projectId, access.project._id)).orderBy(units.unitNumber).limit(1000),
    getDb().select().from(projectRegulatoryApprovals).where(eq(projectRegulatoryApprovals.projectId, access.project._id)).orderBy(desc(projectRegulatoryApprovals.createdAt)),
    getDb().select().from(projectVerificationHistory).where(eq(projectVerificationHistory.projectId, access.project._id)).orderBy(desc(projectVerificationHistory.reviewedAt)).limit(100),
  ]);
  res.json({ phases, blocks, components, inventory, approvals, verificationHistory });
});

router.post("/projects/:projectId/phases", requireRole("ADMIN", "DEVELOPER"), async (req: AuthedRequest, res) => {
  const access = await loadWritableProject(req, routeParam(req.params.projectId));
  if ("error" in access) return res.status(403).json({ error: access.error });
  const parsed = phaseSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid phase details.", issues: parsed.error.flatten() });
  const checkedDetails = validatePropertyDetails(parsed.data.details);
  if (!checkedDetails.ok) return res.status(400).json({ error: checkedDetails.error });
  const [phase] = await getDb().insert(projectPhases).values({
    projectId: access.project._id,
    phaseCode: parsed.data.phaseCode,
    name: parsed.data.name,
    description: parsed.data.description,
    status: parsed.data.status ?? "PLANNED",
    launchDate: dateValue(parsed.data.launchDate),
    expectedCompletionDate: dateValue(parsed.data.expectedCompletionDate),
    actualCompletionDate: dateValue(parsed.data.actualCompletionDate),
    plannedUnits: parsed.data.plannedUnits,
    totalAreaSqft: parsed.data.totalAreaSqft,
    details: checkedDetails.value,
    createdById: req.user!.userId,
  }).returning();
  void logAudit({ userId: req.user!.userId, action: "property.phase.create", resourceType: "project_phase", resourceId: phase._id, metadata: { projectId: access.project._id, phaseName: phase.name } });
  res.status(201).json({ phase });
});

router.post("/projects/:projectId/blocks", requireRole("ADMIN", "DEVELOPER"), async (req: AuthedRequest, res) => {
  const access = await loadWritableProject(req, routeParam(req.params.projectId));
  if ("error" in access) return res.status(403).json({ error: access.error });
  const parsed = blockSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid block details.", issues: parsed.error.flatten() });
  if (parsed.data.phaseId) {
    const [phase] = await getDb().select({ _id: projectPhases._id }).from(projectPhases)
      .where(and(eq(projectPhases._id, parsed.data.phaseId), eq(projectPhases.projectId, access.project._id))).limit(1);
    if (!phase) return res.status(400).json({ error: "Selected phase does not belong to this project." });
  }
  const checkedDetails = validatePropertyDetails(parsed.data.details);
  if (!checkedDetails.ok) return res.status(400).json({ error: checkedDetails.error });
  const [block] = await getDb().insert(projectBlocks).values({
    projectId: access.project._id,
    phaseId: parsed.data.phaseId,
    code: parsed.data.code,
    name: parsed.data.name,
    blockType: parsed.data.blockType,
    floorCount: parsed.data.floorCount,
    plannedInventoryCount: parsed.data.plannedInventoryCount,
    details: checkedDetails.value,
    createdById: req.user!.userId,
  }).returning();
  void logAudit({ userId: req.user!.userId, action: "property.block.create", resourceType: "project_block", resourceId: block._id, metadata: { projectId: access.project._id, blockName: block.name } });
  res.status(201).json({ block });
});

router.post("/projects/:projectId/components", requireRole("ADMIN", "DEVELOPER"), async (req: AuthedRequest, res) => {
  const access = await loadWritableProject(req, routeParam(req.params.projectId));
  if ("error" in access) return res.status(403).json({ error: access.error });
  const parsed = componentSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid mixed-use component.", issues: parsed.error.flatten() });
  if (parsed.data.phaseId) {
    const [phase] = await getDb().select({ _id: projectPhases._id }).from(projectPhases)
      .where(and(eq(projectPhases._id, parsed.data.phaseId), eq(projectPhases.projectId, access.project._id))).limit(1);
    if (!phase) return res.status(400).json({ error: "Selected phase does not belong to this project." });
  }
  if (parsed.data.blockId) {
    const [block] = await getDb().select({ _id: projectBlocks._id }).from(projectBlocks)
      .where(and(eq(projectBlocks._id, parsed.data.blockId), eq(projectBlocks.projectId, access.project._id))).limit(1);
    if (!block) return res.status(400).json({ error: "Selected block does not belong to this project." });
  }
  const checkedDetails = validatePropertyDetails(parsed.data.details);
  if (!checkedDetails.ok) return res.status(400).json({ error: checkedDetails.error });
  const [component] = await getDb().insert(projectComponents).values({
    projectId: access.project._id,
    phaseId: parsed.data.phaseId,
    blockId: parsed.data.blockId,
    componentCode: parsed.data.componentCode,
    name: parsed.data.name,
    categoryId: parsed.data.categoryId,
    subcategoryId: parsed.data.subcategoryId,
    plannedInventoryCount: parsed.data.plannedInventoryCount,
    totalAreaSqft: parsed.data.totalAreaSqft,
    allocationPercent: parsed.data.allocationPercent,
    details: checkedDetails.value,
    createdById: req.user!.userId,
  }).returning();
  void logAudit({ userId: req.user!.userId, action: "property.component.create", resourceType: "project_component", resourceId: component._id, metadata: { projectId: access.project._id, componentName: component.name } });
  res.status(201).json({ component });
});

router.patch("/inventory/:unitId/availability", requireRole("ADMIN", "DEVELOPER"), async (req: AuthedRequest, res) => {
  const access = await loadWritableUnit(req, routeParam(req.params.unitId));
  if ("error" in access) return res.status(403).json({ error: access.error });
  const parsed = availabilitySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid availability update.", issues: parsed.error.flatten() });
  const now = new Date();
  const previous = access.unit.marketAvailabilityStatus;
  const [unit] = await getDb().transaction(async (tx) => {
    const [updated] = await tx.update(units).set({
      marketAvailabilityStatus: parsed.data.status,
      lastAvailabilityConfirmedAt: now,
    }).where(eq(units._id, access.unit._id)).returning();
    await tx.insert(inventoryAvailabilityHistory).values({
      projectId: access.project._id,
      unitId: access.unit._id,
      previousStatus: previous,
      newStatus: parsed.data.status,
      reason: parsed.data.reason,
      source: "ADMIN_OR_DEVELOPER",
      changedById: req.user!.userId,
      confirmedAt: now,
    });
    return [updated];
  });
  void logAudit({ userId: req.user!.userId, action: "inventory.availability.update", resourceType: "unit", resourceId: unit._id, metadata: { previousStatus: previous, newStatus: parsed.data.status } });
  res.json({ unit });
});

router.patch("/inventory/:unitId/pricing", requireRole("ADMIN", "DEVELOPER"), async (req: AuthedRequest, res) => {
  const access = await loadWritableUnit(req, routeParam(req.params.unitId));
  if ("error" in access) return res.status(403).json({ error: access.error });
  const parsed = priceSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid price update.", issues: parsed.error.flatten() });
  const input = parsed.data;
  if (input.salePrice === undefined && input.monthlyRent === undefined && input.annualLeasePrice === undefined &&
      input.securityDeposit === undefined && input.maintenanceCharges === undefined && input.bookingAmount === undefined &&
      input.priceBasis === undefined) {
    return res.status(400).json({ error: "Provide at least one price or terms field." });
  }
  const now = new Date();
  const [unit] = await getDb().transaction(async (tx) => {
    const [updated] = await tx.update(units).set({
      ...(input.salePrice !== undefined ? { price: input.salePrice } : {}),
      ...(input.monthlyRent !== undefined ? { monthlyRent: input.monthlyRent } : {}),
      ...(input.annualLeasePrice !== undefined ? { annualLeasePrice: input.annualLeasePrice } : {}),
      ...(input.securityDeposit !== undefined ? { securityDeposit: input.securityDeposit } : {}),
      ...(input.maintenanceCharges !== undefined ? { maintenanceCharges: input.maintenanceCharges } : {}),
      ...(input.bookingAmount !== undefined ? { bookingAmount: input.bookingAmount } : {}),
      ...(input.priceBasis !== undefined ? { priceBasis: input.priceBasis } : {}),
    }).where(eq(units._id, access.unit._id)).returning();
    await tx.insert(inventoryPriceHistory).values({
      projectId: access.project._id,
      unitId: access.unit._id,
      previousSalePrice: access.unit.price,
      newSalePrice: input.salePrice ?? access.unit.price,
      previousMonthlyRent: access.unit.monthlyRent,
      newMonthlyRent: input.monthlyRent ?? access.unit.monthlyRent,
      previousAnnualLeasePrice: access.unit.annualLeasePrice,
      newAnnualLeasePrice: input.annualLeasePrice ?? access.unit.annualLeasePrice,
      priceBasis: input.priceBasis ?? access.unit.priceBasis,
      reason: input.reason,
      source: "ADMIN_OR_DEVELOPER",
      changedById: req.user!.userId,
      effectiveAt: now,
    });
    return [updated];
  });
  void logAudit({ userId: req.user!.userId, action: "inventory.pricing.update", resourceType: "unit", resourceId: unit._id, metadata: { updatedFields: Object.keys(input).filter((key) => key !== "reason") } });
  res.json({ unit });
});

router.get("/inventory/:unitId/history", requireRole("ADMIN", "DEVELOPER"), async (req: AuthedRequest, res) => {
  const access = await loadWritableUnit(req, routeParam(req.params.unitId));
  if ("error" in access) return res.status(403).json({ error: access.error });
  const [availability, pricing] = await Promise.all([
    getDb().select().from(inventoryAvailabilityHistory).where(eq(inventoryAvailabilityHistory.unitId, access.unit._id)).orderBy(desc(inventoryAvailabilityHistory.confirmedAt)).limit(200),
    getDb().select().from(inventoryPriceHistory).where(eq(inventoryPriceHistory.unitId, access.unit._id)).orderBy(desc(inventoryPriceHistory.effectiveAt)).limit(200),
  ]);
  res.json({ availability, pricing });
});

router.post("/projects/:projectId/approvals", requireRole("ADMIN", "DEVELOPER"), async (req: AuthedRequest, res) => {
  const access = await loadWritableProject(req, routeParam(req.params.projectId));
  if ("error" in access) return res.status(403).json({ error: access.error });
  const parsed = approvalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid regulatory approval.", issues: parsed.error.flatten() });
  if (parsed.data.legalDocumentId) {
    const [doc] = await getDb().select({ _id: legalDocuments._id }).from(legalDocuments)
      .where(and(eq(legalDocuments._id, parsed.data.legalDocumentId), eq(legalDocuments.projectId, access.project._id))).limit(1);
    if (!doc) return res.status(400).json({ error: "Selected legal document does not belong to this project." });
  }
  const [approval] = await getDb().insert(projectRegulatoryApprovals).values({
    projectId: access.project._id,
    approvalType: parsed.data.approvalType,
    authority: parsed.data.authority,
    registrationNumber: parsed.data.registrationNumber,
    status: parsed.data.status ?? "UNVERIFIED",
    issueDate: dateValue(parsed.data.issueDate),
    expiryDate: dateValue(parsed.data.expiryDate),
    sourceUrl: parsed.data.sourceUrl,
    legalDocumentId: parsed.data.legalDocumentId,
    createdById: req.user!.userId,
  }).returning();
  void logAudit({ userId: req.user!.userId, action: "project.approval.create", resourceType: "project_regulatory_approval", resourceId: approval._id, metadata: { projectId: access.project._id, approvalType: approval.approvalType } });
  res.status(201).json({ approval });
});

router.patch("/projects/:projectId/approvals/:approvalId/review", requireRole("ADMIN"), async (req: AuthedRequest, res) => {
  const projectId = routeParam(req.params.projectId);
  if (!isValidId(projectId) || !isValidId(routeParam(req.params.approvalId))) return res.status(400).json({ error: "Invalid approval ID." });
  const [approval] = await getDb().select().from(projectRegulatoryApprovals)
    .where(and(eq(projectRegulatoryApprovals._id, routeParam(req.params.approvalId)), eq(projectRegulatoryApprovals.projectId, projectId))).limit(1);
  if (!approval) return res.status(404).json({ error: "Approval not found." });
  const schema = z.object({ status: z.enum(["APPROVED", "REJECTED", "EXPIRED", "UNVERIFIED"]), verificationNotes: z.string().max(2000).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid approval review.", issues: parsed.error.flatten() });
  const verified = parsed.data.status === "APPROVED";
  const [updated] = await getDb().update(projectRegulatoryApprovals).set({
    status: parsed.data.status,
    verified,
    verifiedById: req.user!.userId,
    verifiedAt: new Date(),
    verificationNotes: parsed.data.verificationNotes,
  }).where(eq(projectRegulatoryApprovals._id, approval._id)).returning();
  void logAudit({ userId: req.user!.userId, action: "project.approval.review", resourceType: "project_regulatory_approval", resourceId: approval._id, metadata: { status: parsed.data.status } });
  res.json({ approval: updated });
});

router.post("/projects/:projectId/verification", requireRole("ADMIN", "VERIFIER"), async (req: AuthedRequest, res) => {
  if (!isValidId(routeParam(req.params.projectId))) return res.status(400).json({ error: "Invalid project ID." });
  const [project] = await getDb().select().from(projects).where(eq(projects._id, routeParam(req.params.projectId))).limit(1);
  if (!project) return res.status(404).json({ error: "Project not found." });
  const schema = z.object({
    newStatus: z.enum(["UNVERIFIED", "IN_REVIEW", "VERIFIED", "REJECTED", "EXPIRED"]),
    verificationType: z.string().trim().min(2).max(80).default("PROJECT"),
    source: z.string().max(500).optional(),
    reason: z.string().max(2000).optional(),
    evidenceReferences: z.array(z.string().max(1000)).max(50).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid verification record.", issues: parsed.error.flatten() });
  const previousStatus = project.isVerified ? "VERIFIED" : "UNVERIFIED";
  const now = new Date();
  const [history] = await getDb().transaction(async (tx) => {
    const [record] = await tx.insert(projectVerificationHistory).values({
      projectId: project._id,
      previousStatus,
      newStatus: parsed.data.newStatus,
      verificationType: parsed.data.verificationType,
      source: parsed.data.source,
      reason: parsed.data.reason,
      evidenceReferences: parsed.data.evidenceReferences ?? [],
      reviewedById: req.user!.userId,
      reviewedAt: now,
    }).returning();
    if (parsed.data.verificationType === "PROJECT") {
      await tx.update(projects).set({
        isVerified: parsed.data.newStatus === "VERIFIED",
        verifiedAt: parsed.data.newStatus === "VERIFIED" ? now : null,
      }).where(eq(projects._id, project._id));
    }
    return [record];
  });
  void logAudit({ userId: req.user!.userId, action: "project.verification.update", resourceType: "project", resourceId: project._id, metadata: { status: parsed.data.newStatus, verificationType: parsed.data.verificationType } });
  res.status(201).json({ verification: history });
});

router.get("/projects/:projectId/verification-history", requireRole("ADMIN", "VERIFIER"), async (req: AuthedRequest, res) => {
  if (!isValidId(routeParam(req.params.projectId))) return res.status(400).json({ error: "Invalid project ID." });
  const history = await getDb().select().from(projectVerificationHistory)
    .where(eq(projectVerificationHistory.projectId, routeParam(req.params.projectId)))
    .orderBy(desc(projectVerificationHistory.reviewedAt)).limit(200);
  res.json({ history });
});

export default router;
