import { createHmac, timingSafeEqual } from "node:crypto";
import { Router, type Request, type Response } from "express";
import multer from "multer";
import Papa from "papaparse";
import { and, asc, count, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { getDatabaseStatus, getDb } from "../config/db";
import { getEnv } from "../config/env";
import {
  buyerCrmActivities,
  buyerCrmCsvImports,
  buyerCrmLeadAssignments,
  buyerCrmLeads,
  calls,
  employees,
  leads,
  metaAdFormMappings,
  projects,
  propertyRequirements,
  users,
  type CallStatus,
} from "../db/schema";
import { authenticate, requireRole, type AuthedRequest } from "../middleware/auth";
import { isValidId } from "../lib/ids";
import { logAudit } from "../services/audit";
import { createNotifications } from "../services/notificationService";
import { getTelephonyProvider } from "../services/telephony";
import { cancelPendingLeadCalls, enqueueAutonomousLeadCall, enqueueManualAiCall, getCallAutomationConfigStatus } from "../services/callAutomation";
import { emitBuyerCrmProjectLeadCountUpdate } from "../sockets";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
const SOURCES = ["META_AD", "GOOGLE_AD", "TELECALLER", "WHATSAPP", "WEBSITE", "CUSTOMER_REFERRAL", "OTHER"] as const;
const STATUSES = [
  "NEW",
  "CONTACTED",
  "QUALIFIED",
  "SITE_VISIT_SCHEDULED",
  "SITE_VISIT_COMPLETED",
  "BOOKING_TOKEN",
  "CONVERTED",
  "LOST",
] as const;
const ACTIVITY_TYPES = ["CALL", "WHATSAPP", "NOTE", "FOLLOW_UP"] as const;

function normalizePhone(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

/** Normalize common Indian mobile formats to the number Exotel expects. */
function normalizeIndianMobile(value: string): string | null {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("0091")) digits = digits.slice(4);
  else if (digits.length >= 12 && digits.startsWith("91")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

function callStatusCallbackUrl(): string | null {
  const env = getEnv();
  const base = env.publicUrl.replace(/\/+$/, "");
  if (!/^https:\/\//i.test(base) || !env.telephony.webhookToken) return null;
  return `${base}/api/calls/webhook/exotel?token=${encodeURIComponent(env.telephony.webhookToken)}`;
}

export type BuyerCrmAccess = {
  isAdmin: boolean;
  canReadAssigned: boolean;
  canReadSite: boolean;
  canUpdateStatus: boolean;
  canCreateActivity: boolean;
  userId: string;
};

async function getBuyerCrmAccess(req: AuthedRequest): Promise<BuyerCrmAccess | null> {
  if (!req.user) return null;
  if (req.user.role === "ADMIN") {
    return {
      isAdmin: true,
      canReadAssigned: true,
      canReadSite: true,
      canUpdateStatus: true,
      canCreateActivity: true,
      userId: req.user.userId,
    };
  }
  if (req.user.role === "EMPLOYEE") {
    const db = getDb();
    const [emp] = await db.select({ permissions: employees.permissions, status: employees.status })
      .from(employees)
      .where(eq(employees.accountUserId, req.user.userId))
      .limit(1);
    if (!emp || emp.status === "INACTIVE") return null;
    const perms = emp.permissions || [];
    // Active employees can read assigned leads, update status, and log activities by default
    const canReadAssigned = perms.includes("buyer_crm.read.assigned") || perms.includes("lead.read.assigned") || perms.includes("lead.read.own") || perms.length === 0;
    const canReadSite = perms.includes("buyer_crm.read.site");
    const canUpdateStatus = perms.includes("buyer_crm.status.update") || perms.includes("lead.update") || perms.length === 0;
    const canCreateActivity = perms.includes("buyer_crm.activity.create") || perms.includes("lead.activity.create") || perms.length === 0;

    return {
      isAdmin: false,
      canReadAssigned,
      canReadSite,
      canUpdateStatus,
      canCreateActivity,
      userId: req.user.userId,
    };
  }
  return null;
}

const createLeadSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(10).max(24),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  source: z.enum(SOURCES),
  projectId: z.string().refine(isValidId).optional().or(z.literal("")),
  propertyType: z.string().trim().max(50).optional().or(z.literal("")),
  preferredLocation: z.string().trim().max(120).optional().or(z.literal("")),
  budgetRange: z.string().trim().max(80).optional().or(z.literal("")),
  purchasePurpose: z.enum(["SELF_USE", "INVESTMENT", "UNDECIDED"]).optional().or(z.literal("")),
  purchaseTimeline: z.enum(["IMMEDIATE", "WITHIN_3_MONTHS", "3_TO_6_MONTHS", "6_TO_12_MONTHS", "MORE_THAN_12_MONTHS", "NOT_DECIDED"]).optional().or(z.literal("")),
  requirement: z.string().trim().max(1200).optional().or(z.literal("")),
  nextFollowUpAt: z.string().datetime().optional().or(z.literal("")),
  assignedToId: z.string().refine(isValidId).optional().or(z.literal("")),
  assignedToIds: z.array(z.string().refine(isValidId, "Invalid staff ID")).max(50).optional(),
  contactConsent: z.literal(true, { error: "Confirm the buyer agreed to be contacted." }),
  consentBasis: z.string().trim().min(4).max(300),
}).refine((data) => Boolean(data.projectId || data.requirement || data.propertyType || data.preferredLocation || data.budgetRange), {
  message: "Choose a project or describe the buyer's broader requirement.",
  path: ["requirement"],
});

const updateLeadSchema = z.object({
  status: z.enum(STATUSES).optional(),
  projectId: z.string().refine(isValidId).nullable().optional(),
  nextFollowUpAt: z.string().datetime().nullable().optional(),
  assignedToId: z.string().refine(isValidId).nullable().optional(),
  assignedToIds: z.array(z.string().refine(isValidId, "Invalid staff ID")).max(50).optional(),
  requirement: z.string().trim().max(1200).nullable().optional(),
  contactConsent: z.boolean().optional(),
  consentBasis: z.string().trim().max(300).nullable().optional(),
}).refine((data) => data.contactConsent !== true || Boolean(data.consentBasis && data.consentBasis.trim().length >= 4), {
  message: "Record how the buyer gave permission before enabling contact.",
  path: ["consentBasis"],
});

const bulkAssignSchema = z.object({
  leadIds: z.array(z.string().refine(isValidId, "Invalid lead ID")).min(1, "Select at least one lead."),
  assignedToId: z.string().refine(isValidId, "Invalid staff ID").nullable().optional(),
  assignedToIds: z.array(z.string().refine(isValidId, "Invalid staff ID")).max(50).optional(),
  mode: z.enum(["replace", "add"]).optional().default("replace"),
});

const bulkStatusSchema = z.object({
  leadIds: z.array(z.string().refine(isValidId, "Invalid lead ID")).min(1, "Select at least one lead."),
  status: z.enum(STATUSES),
});

const createMappingSchema = z.object({
  formId: z.string().trim().min(1).max(160),
  formName: z.string().trim().max(250).optional().or(z.literal("")),
  adId: z.string().trim().max(160).optional().or(z.literal("")),
  adName: z.string().trim().max(250).optional().or(z.literal("")),
  campaignId: z.string().trim().max(160).optional().or(z.literal("")),
  campaignName: z.string().trim().max(250).optional().or(z.literal("")),
  projectId: z.string().refine(isValidId, "Choose an approved project."),
});

const updateMappingSchema = z.object({
  formId: z.string().trim().min(1).max(160).optional(),
  formName: z.string().trim().max(250).nullable().optional(),
  adId: z.string().trim().max(160).nullable().optional(),
  adName: z.string().trim().max(250).nullable().optional(),
  campaignId: z.string().trim().max(160).nullable().optional(),
  campaignName: z.string().trim().max(250).nullable().optional(),
  projectId: z.string().refine(isValidId, "Choose an approved project.").optional(),
  isActive: z.boolean().optional(),
});

function isUserAssignedToBuyerCrmLeadSql(userId: string): SQL {
  return or(
    eq(buyerCrmLeads.assignedToId, userId),
    sql`EXISTS (SELECT 1 FROM "buyer_crm_lead_assignments" a WHERE a."lead_id" = ${buyerCrmLeads._id} AND a."user_id" = ${userId})`,
  )!;
}

async function validateActiveStaffIds(
  db: ReturnType<typeof getDb>,
  rawIds: string[],
): Promise<{ ids: string[]; staff: Array<{ _id: string; name: string }> } | { error: string }> {
  const uniqueIds = Array.from(new Set(rawIds.map((id) => id.trim()).filter(Boolean)));
  if (!uniqueIds.length) return { ids: [], staff: [] };
  const staffRows = await db
    .select({ _id: users._id, name: users.name })
    .from(users)
    .where(and(inArray(users._id, uniqueIds), inArray(users.role, ["ADMIN", "EMPLOYEE"]), eq(users.disabled, false)));
  if (staffRows.length !== uniqueIds.length) {
    return { error: "Choose active admins or employees only." };
  }
  const byId = new Map(staffRows.map((s) => [s._id, s]));
  const ordered = uniqueIds.map((id) => byId.get(id)!);
  return { ids: uniqueIds, staff: ordered };
}

async function getBuyerCrmLeadAssigneeIds(db: ReturnType<typeof getDb>, leadId: string, legacyAssignedToId: string | null): Promise<string[]> {
  const rows = await db
    .select({ userId: buyerCrmLeadAssignments.userId })
    .from(buyerCrmLeadAssignments)
    .where(eq(buyerCrmLeadAssignments.leadId, leadId));
  const ids = new Set<string>(rows.map((r) => r.userId));
  if (legacyAssignedToId) ids.add(legacyAssignedToId);
  return Array.from(ids);
}

async function syncBuyerCrmLeadAssignments(
  db: ReturnType<typeof getDb>,
  leadId: string,
  userIds: string[],
  actorUserId: string,
): Promise<void> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  await db.delete(buyerCrmLeadAssignments).where(eq(buyerCrmLeadAssignments.leadId, leadId));
  if (uniqueIds.length) {
    await db
      .insert(buyerCrmLeadAssignments)
      .values(uniqueIds.map((userId) => ({ leadId, userId, assignedByUserId: actorUserId })))
      .onConflictDoNothing();
  }
}

async function canEmployeeAccessBuyerCrmLead(
  db: ReturnType<typeof getDb>,
  access: BuyerCrmAccess,
  lead: { _id: string; assignedToId: string | null; createdById: string | null; projectId: string | null },
): Promise<boolean> {
  if (access.isAdmin) return true;
  if (lead.createdById === access.userId) return true;
  if (Boolean(lead.projectId) && access.canReadSite) return true;
  if (lead.assignedToId === access.userId) return true;
  const [assignment] = await db
    .select({ _id: buyerCrmLeadAssignments._id })
    .from(buyerCrmLeadAssignments)
    .where(and(eq(buyerCrmLeadAssignments.leadId, lead._id), eq(buyerCrmLeadAssignments.userId, access.userId)))
    .limit(1);
  return Boolean(assignment);
}

function listFilters(query: Record<string, unknown>, access: BuyerCrmAccess): { conditions: SQL[]; page: number; limit: number } {
  const page = Math.max(1, Math.min(10000, Number(query.page) || 1));
  const limit = Math.max(1, Math.min(100, Number(query.limit) || 50));
  const conditions: SQL[] = [];

  // Employee scoping
  if (!access.isAdmin) {
    const ownOrAssigned = or(
      isUserAssignedToBuyerCrmLeadSql(access.userId),
      eq(buyerCrmLeads.createdById, access.userId)
    )!;
    if (access.canReadAssigned && !access.canReadSite) {
      conditions.push(ownOrAssigned);
    } else if (access.canReadSite && !access.canReadAssigned) {
      conditions.push(sql`${buyerCrmLeads.projectId} IS NOT NULL`);
    } else if (access.canReadSite && access.canReadAssigned) {
      if (query.scope === "assigned" || query.assignedTo === "me") {
        conditions.push(ownOrAssigned);
      } else if (typeof query.projectId === "string" && isValidId(query.projectId)) {
        conditions.push(eq(buyerCrmLeads.projectId, query.projectId));
      } else {
        conditions.push(or(ownOrAssigned, sql`${buyerCrmLeads.projectId} IS NOT NULL`)!);
      }
    }
  }

  if (typeof query.status === "string" && STATUSES.includes(query.status as typeof STATUSES[number])) {
    conditions.push(eq(buyerCrmLeads.status, query.status));
  }
  if (typeof query.source === "string" && SOURCES.includes(query.source as typeof SOURCES[number])) {
    conditions.push(eq(buyerCrmLeads.source, query.source));
  }
  if (typeof query.projectId === "string") {
    if (query.projectId === "GENERAL") {
      conditions.push(sql`${buyerCrmLeads.projectId} IS NULL`);
      conditions.push(sql`${buyerCrmLeads.requirement} IS NOT NULL AND ${buyerCrmLeads.requirement} <> ''`);
    } else if (query.projectId === "UNASSIGNED") {
      conditions.push(sql`${buyerCrmLeads.projectId} IS NULL`);
    }
    else if (isValidId(query.projectId)) conditions.push(eq(buyerCrmLeads.projectId, query.projectId));
  }
  if (typeof query.campaign === "string" && query.campaign.trim()) {
    conditions.push(eq(buyerCrmLeads.providerCampaignName, query.campaign.trim()));
  }
  if (typeof query.adName === "string" && query.adName.trim()) {
    conditions.push(eq(buyerCrmLeads.providerAdName, query.adName.trim()));
  }
  if (query.isDuplicate === "true") {
    conditions.push(eq(buyerCrmLeads.isDuplicate, true));
  } else if (query.isDuplicate === "false") {
    conditions.push(eq(buyerCrmLeads.isDuplicate, false));
  }
  if (access.isAdmin && typeof query.assignedTo === "string" && isValidId(query.assignedTo)) {
    conditions.push(isUserAssignedToBuyerCrmLeadSql(query.assignedTo));
  }

  if (typeof query.q === "string" && query.q.trim()) {
    const escaped = `%${query.q.trim().replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(or(
      ilike(buyerCrmLeads.fullName, escaped),
      ilike(buyerCrmLeads.phone, escaped),
      ilike(buyerCrmLeads.email, escaped),
      ilike(buyerCrmLeads.requirement, escaped),
      ilike(buyerCrmLeads.providerCampaignName, escaped),
      ilike(buyerCrmLeads.providerAdName, escaped),
      ilike(projects.name, escaped),
    )!);
  }
  return { conditions, page, limit };
}

router.use(authenticate);

router.get("/admin/summary", requireRole("ADMIN", "EMPLOYEE"), async (req: AuthedRequest, res: Response) => {
  const access = await getBuyerCrmAccess(req);
  if (!access) return res.status(403).json({ error: "Insufficient permissions for Buyer CRM." });

  const db = getDb();
  const scopeCondition: SQL[] = [];
  if (!access.isAdmin) {
    const ownOrAssigned = or(
      isUserAssignedToBuyerCrmLeadSql(access.userId),
      eq(buyerCrmLeads.createdById, access.userId),
    )!;
    if (access.canReadAssigned && !access.canReadSite) {
      scopeCondition.push(ownOrAssigned);
    } else if (access.canReadSite && !access.canReadAssigned) {
      scopeCondition.push(sql`${buyerCrmLeads.projectId} IS NOT NULL`);
    } else {
      scopeCondition.push(or(ownOrAssigned, sql`${buyerCrmLeads.projectId} IS NOT NULL`)!);
    }
  }
  const scopeWhere = scopeCondition.length ? and(...scopeCondition) : undefined;

  const [crmStats] = await db.select({
    total: count(),
    new: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.status} = 'NEW')::int`,
    projectInterests: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.projectId} IS NOT NULL)::int`,
    unassigned: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.projectId} IS NULL)::int`,
    broaderRequirements: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.projectId} IS NULL AND ${buyerCrmLeads.requirement} IS NOT NULL AND ${buyerCrmLeads.requirement} <> '')::int`,
    followUpsDue: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.nextFollowUpAt} <= now() AND ${buyerCrmLeads.status} NOT IN ('CONVERTED','LOST'))::int`,
    siteVisitsScheduled: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.status} = 'SITE_VISIT_SCHEDULED')::int`,
    siteVisitsCompleted: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.status} = 'SITE_VISIT_COMPLETED')::int`,
    bookingTokens: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.status} = 'BOOKING_TOKEN')::int`,
    converted: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.status} = 'CONVERTED')::int`,
    duplicates: sql<number>`count(*) FILTER (WHERE ${buyerCrmLeads.isDuplicate} = true)::int`,
  }).from(buyerCrmLeads).where(scopeWhere);

  const [registeredBuyers] = access.isAdmin
    ? await db.select({ total: count() }).from(users).where(eq(users.role, "BUYER"))
    : [{ total: 0 }];

  const bySource = await db.select({ source: buyerCrmLeads.source, total: count() })
    .from(buyerCrmLeads).where(scopeWhere).groupBy(buyerCrmLeads.source).orderBy(desc(count()));

  const [campaignRows, adRows] = await Promise.all([
    db.selectDistinct({ name: buyerCrmLeads.providerCampaignName })
      .from(buyerCrmLeads)
      .where(and(scopeWhere, sql`${buyerCrmLeads.providerCampaignName} IS NOT NULL AND ${buyerCrmLeads.providerCampaignName} <> ''`)),
    db.selectDistinct({ name: buyerCrmLeads.providerAdName })
      .from(buyerCrmLeads)
      .where(and(scopeWhere, sql`${buyerCrmLeads.providerAdName} IS NOT NULL AND ${buyerCrmLeads.providerAdName} <> ''`)),
  ]);

  res.json({
    leads: crmStats,
    registeredBuyers: registeredBuyers?.total ?? 0,
    bySource,
    distinctCampaigns: campaignRows.map((r) => r.name).filter(Boolean),
    distinctAds: adRows.map((r) => r.name).filter(Boolean),
    metaAdsConfig: {
      configured: Boolean(process.env.META_LEADS_VERIFY_TOKEN?.trim() && process.env.META_LEADS_APP_SECRET?.trim() && process.env.META_LEADS_ACCESS_TOKEN?.trim()),
      hasVerifyToken: Boolean(process.env.META_LEADS_VERIFY_TOKEN?.trim()),
      hasAppSecret: Boolean(process.env.META_LEADS_APP_SECRET?.trim()),
      hasAccessToken: Boolean(process.env.META_LEADS_ACCESS_TOKEN?.trim()),
      graphVersion: process.env.META_GRAPH_API_VERSION?.trim() || "v27.0",
    },
    metaAdsConfigured: Boolean(process.env.META_LEADS_VERIFY_TOKEN?.trim() && process.env.META_LEADS_APP_SECRET?.trim() && process.env.META_LEADS_ACCESS_TOKEN?.trim()),
    userPermissions: {
      isAdmin: access.isAdmin,
      canReadAssigned: access.canReadAssigned,
      canReadSite: access.canReadSite,
      canUpdateStatus: access.canUpdateStatus,
      canCreateActivity: access.canCreateActivity,
    },
  });
});

router.get("/admin/projects", requireRole("ADMIN", "EMPLOYEE"), async (req: AuthedRequest, res: Response) => {
  const access = await getBuyerCrmAccess(req);
  if (!access) return res.status(403).json({ error: "Insufficient permissions for Buyer CRM." });
  const rows = await getDb().select({ _id: projects._id, name: projects.name, city: projects.city, location: projects.location })
    .from(projects).where(eq(projects.approvalStatus, "APPROVED")).orderBy(asc(projects.name));
  res.json({ projects: rows });
});

router.get("/admin/staff", requireRole("ADMIN"), async (_req: AuthedRequest, res: Response) => {
  const rows = await getDb().select({ _id: users._id, name: users.name, role: users.role })
    .from(users).where(and(inArray(users.role, ["ADMIN", "EMPLOYEE"]), eq(users.disabled, false))).orderBy(asc(users.name));
  res.json({ staff: rows });
});

router.get("/admin/leads", requireRole("ADMIN", "EMPLOYEE"), async (req: AuthedRequest, res: Response) => {
  const access = await getBuyerCrmAccess(req);
  if (!access) return res.status(403).json({ error: "Insufficient permissions for Buyer CRM." });

  const db = getDb();
  const { conditions, page, limit } = listFilters(req.query as Record<string, unknown>, access);
  const where = and(...conditions);
  const [countRow] = await db.select({ total: count() }).from(buyerCrmLeads)
    .leftJoin(projects, eq(buyerCrmLeads.projectId, projects._id)).where(where);
  const assignee = alias(users, "buyer_crm_assignee");
  const rows = await db.select({
    _id: buyerCrmLeads._id,
    buyerUserId: buyerCrmLeads.buyerUserId,
    fullName: buyerCrmLeads.fullName,
    phone: buyerCrmLeads.phone,
    email: buyerCrmLeads.email,
    source: buyerCrmLeads.source,
    status: buyerCrmLeads.status,
    propertyType: buyerCrmLeads.propertyType,
    preferredLocation: buyerCrmLeads.preferredLocation,
    budgetRange: buyerCrmLeads.budgetRange,
    purchasePurpose: buyerCrmLeads.purchasePurpose,
    purchaseTimeline: buyerCrmLeads.purchaseTimeline,
    requirement: buyerCrmLeads.requirement,
    contactConsent: buyerCrmLeads.contactConsent,
    contactConsentAt: buyerCrmLeads.contactConsentAt,
    consentBasis: buyerCrmLeads.consentBasis,
    interestLevel: buyerCrmLeads.interestLevel,
    followUpRequired: buyerCrmLeads.followUpRequired,
    followUpReason: buyerCrmLeads.followUpReason,
    lastAiCallSummary: buyerCrmLeads.lastAiCallSummary,
    lastCallOutcome: buyerCrmLeads.lastCallOutcome,
    aiAttemptCount: buyerCrmLeads.aiAttemptCount,
    formAnswers: buyerCrmLeads.formAnswers,
    nextFollowUpAt: buyerCrmLeads.nextFollowUpAt,
    assignedToId: buyerCrmLeads.assignedToId,
    providerLeadId: buyerCrmLeads.providerLeadId,
    providerPageId: buyerCrmLeads.providerPageId,
    providerFormId: buyerCrmLeads.providerFormId,
    providerAdId: buyerCrmLeads.providerAdId,
    providerAdName: buyerCrmLeads.providerAdName,
    providerCampaignId: buyerCrmLeads.providerCampaignId,
    providerCampaignName: buyerCrmLeads.providerCampaignName,
    providerAdsetId: buyerCrmLeads.providerAdsetId,
    providerAdsetName: buyerCrmLeads.providerAdsetName,
    isDuplicate: buyerCrmLeads.isDuplicate,
    duplicateCount: buyerCrmLeads.duplicateCount,
    createdAt: buyerCrmLeads.createdAt,
    updatedAt: buyerCrmLeads.updatedAt,
    project: { _id: projects._id, name: projects.name, city: projects.city },
    assignedTo: { _id: assignee._id, name: assignee.name },
  }).from(buyerCrmLeads)
    .leftJoin(projects, eq(buyerCrmLeads.projectId, projects._id))
    .leftJoin(assignee, eq(buyerCrmLeads.assignedToId, assignee._id))
    .where(where).orderBy(desc(buyerCrmLeads.updatedAt)).limit(limit).offset((page - 1) * limit);

  const leadIds = rows.map((r) => r._id);
  const assignmentRows = leadIds.length
    ? await db
        .select({
          leadId: buyerCrmLeadAssignments.leadId,
          _id: users._id,
          name: users.name,
        })
        .from(buyerCrmLeadAssignments)
        .innerJoin(users, eq(buyerCrmLeadAssignments.userId, users._id))
        .where(inArray(buyerCrmLeadAssignments.leadId, leadIds))
        .orderBy(asc(buyerCrmLeadAssignments.createdAt))
    : [];

  const assigneesByLead = new Map<string, Array<{ _id: string; name: string }>>();
  for (const a of assignmentRows) {
    const list = assigneesByLead.get(a.leadId) ?? [];
    if (!list.some((x) => x._id === a._id)) list.push({ _id: a._id, name: a.name });
    assigneesByLead.set(a.leadId, list);
  }

  res.json({
    leads: rows.map((row) => {
      const mergedAssignees = [...(assigneesByLead.get(row._id) ?? [])];
      if (row.assignedTo?._id && !mergedAssignees.some((x) => x._id === row.assignedTo!._id)) {
        mergedAssignees.unshift({ _id: row.assignedTo._id, name: row.assignedTo.name });
      }
      return {
        ...row,
        project: row.project?._id ? row.project : null,
        assignedTo: row.assignedTo?._id ? row.assignedTo : (mergedAssignees[0] ?? null),
        assignedToIds: mergedAssignees.map((x) => x._id),
        assignedUsers: mergedAssignees,
      };
    }),
    total: countRow?.total ?? 0,
    page,
    limit,
  });
});

router.get("/admin/buyers", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const page = Math.max(1, Math.min(10000, Number(req.query.page) || 1));
  const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 50));
  const conditions: SQL[] = [eq(users.role, "BUYER")];
  if (typeof req.query.q === "string" && req.query.q.trim()) {
    const escaped = `%${req.query.q.trim().replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(or(ilike(users.name, escaped), ilike(users.email, escaped), ilike(users.phone, escaped))!);
  }
  const where = and(...conditions);
  const [countRow] = await db.select({ total: count() }).from(users).where(where);
  const rows = await db.select({ _id: users._id, name: users.name, email: users.email, phone: users.phone, disabled: users.disabled, createdAt: users.createdAt })
    .from(users).where(where).orderBy(desc(users.createdAt)).limit(limit).offset((page - 1) * limit);
  const ids = rows.map((row) => row._id);
  const [requirementCounts, platformLeadCounts, crmLeadCounts] = ids.length ? await Promise.all([
    db.select({ buyerId: propertyRequirements.submittedById, total: count() }).from(propertyRequirements)
      .where(and(inArray(propertyRequirements.submittedById, ids), eq(propertyRequirements.requirementKind, "BUYER")))
      .groupBy(propertyRequirements.submittedById),
    db.select({ buyerId: leads.submittedById, total: count() }).from(leads)
      .where(inArray(leads.submittedById, ids)).groupBy(leads.submittedById),
    db.select({ buyerId: buyerCrmLeads.buyerUserId, total: count() }).from(buyerCrmLeads)
      .where(inArray(buyerCrmLeads.buyerUserId, ids)).groupBy(buyerCrmLeads.buyerUserId),
  ]) : [[], [], []];
  res.json({
    buyers: rows.map((row) => ({
      ...row,
      requirements: requirementCounts.find((value) => value.buyerId === row._id)?.total ?? 0,
      platformLeads: platformLeadCounts.find((value) => value.buyerId === row._id)?.total ?? 0,
      crmLeads: crmLeadCounts.find((value) => value.buyerId === row._id)?.total ?? 0,
    })),
    total: countRow?.total ?? 0,
    page,
    limit,
  });
});

router.get("/admin/buyers/:id/interests", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Registered buyer not found." });
  const db = getDb();
  const [buyer] = await db.select({ _id: users._id }).from(users)
    .where(and(eq(users._id, req.params.id), eq(users.role, "BUYER"))).limit(1);
  if (!buyer) return res.status(404).json({ error: "Registered buyer not found." });
  const [requirements, listingEnquiries, crmEnquiries] = await Promise.all([
    db.select({
      _id: propertyRequirements._id,
      title: propertyRequirements.title,
      propertyType: propertyRequirements.propertyType,
      city: propertyRequirements.city,
      location: propertyRequirements.location,
      minBudget: propertyRequirements.minBudget,
      maxBudget: propertyRequirements.maxBudget,
      purpose: propertyRequirements.purpose,
      timeline: propertyRequirements.timeline,
      details: propertyRequirements.details,
      status: propertyRequirements.status,
      createdAt: propertyRequirements.createdAt,
    }).from(propertyRequirements)
      .where(and(eq(propertyRequirements.submittedById, buyer._id), eq(propertyRequirements.requirementKind, "BUYER")))
      .orderBy(desc(propertyRequirements.createdAt)).limit(50),
    db.select({
      _id: leads._id,
      projectId: leads.projectId,
      projectName: projects.name,
      projectCity: projects.city,
      stage: leads.stage,
      requirement: leads.requirement,
      budgetRange: leads.budgetRange,
      purchasePurpose: leads.purchasePurpose,
      purchaseTimeline: leads.purchaseTimeline,
      createdAt: leads.createdAt,
    }).from(leads).leftJoin(projects, eq(leads.projectId, projects._id))
      .where(eq(leads.submittedById, buyer._id)).orderBy(desc(leads.createdAt)).limit(50),
    db.select({
      _id: buyerCrmLeads._id,
      source: buyerCrmLeads.source,
      status: buyerCrmLeads.status,
      projectName: projects.name,
      preferredLocation: buyerCrmLeads.preferredLocation,
      propertyType: buyerCrmLeads.propertyType,
      budgetRange: buyerCrmLeads.budgetRange,
      requirement: buyerCrmLeads.requirement,
      contactConsent: buyerCrmLeads.contactConsent,
      createdAt: buyerCrmLeads.createdAt,
    }).from(buyerCrmLeads).leftJoin(projects, eq(buyerCrmLeads.projectId, projects._id))
      .where(eq(buyerCrmLeads.buyerUserId, buyer._id)).orderBy(desc(buyerCrmLeads.createdAt)).limit(50),
  ]);
  res.json({ requirements, listingEnquiries, crmEnquiries });
});

router.post("/admin/leads", requireRole("ADMIN", "EMPLOYEE"), async (req: AuthedRequest, res: Response) => {
  const access = await getBuyerCrmAccess(req);
  if (!access) return res.status(403).json({ error: "Insufficient permissions for Buyer CRM." });

  const parsed = createLeadSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Check the buyer details." });
  const d = parsed.data;
  const phone = normalizePhone(d.phone);
  if (!/^[6-9]\d{9}$/.test(phone)) return res.status(400).json({ error: "Enter a valid 10-digit Indian mobile number." });
  const db = getDb();
  const projectId = d.projectId || null;
  if (projectId) {
    const [project] = await db.select({ _id: projects._id }).from(projects)
      .where(and(eq(projects._id, projectId), eq(projects.approvalStatus, "APPROVED"))).limit(1);
    if (!project) return res.status(400).json({ error: "Choose an approved project." });
  }

  let resolvedAssigneeIds: string[] = [];
  let resolvedStaff: Array<{ _id: string; name: string }> = [];
  if (!access.isAdmin) {
    resolvedAssigneeIds = [req.user!.userId];
  } else {
    const rawIds = d.assignedToIds !== undefined
      ? d.assignedToIds
      : (d.assignedToId ? [d.assignedToId] : []);
    const validated = await validateActiveStaffIds(db, rawIds);
    if ("error" in validated) return res.status(400).json({ error: validated.error });
    resolvedAssigneeIds = validated.ids;
    resolvedStaff = validated.staff;
  }
  const assignedToId = resolvedAssigneeIds[0] ?? null;

  const conditions = [eq(users.role, "BUYER"), or(
    sql`right(regexp_replace(coalesce(${users.phone}, ''), '\\D', '', 'g'), 10) = ${phone}`,
    ...(d.email ? [eq(users.email, d.email.trim().toLowerCase())] : []),
  )!];
  const [matchingBuyer] = await db.select({ _id: users._id }).from(users).where(and(...conditions)).limit(1);
  const [lead] = await db.insert(buyerCrmLeads).values({
    buyerUserId: matchingBuyer?._id ?? null,
    fullName: d.fullName,
    phone,
    email: d.email ? d.email.trim().toLowerCase() : null,
    source: d.source,
    status: "NEW",
    projectId,
    propertyType: d.propertyType || null,
    preferredLocation: d.preferredLocation || null,
    budgetRange: d.budgetRange || null,
    purchasePurpose: d.purchasePurpose || null,
    purchaseTimeline: d.purchaseTimeline || null,
    requirement: d.requirement || null,
    contactConsent: true,
    contactConsentAt: new Date(),
    consentBasis: d.consentBasis,
    formAnswers: Object.fromEntries(
      Object.entries({
        "Full Name": d.fullName,
        "Phone": phone,
        "Email": d.email ? d.email.trim().toLowerCase() : "",
        "Source": d.source,
        "Property Type": d.propertyType || "",
        "Preferred Location": d.preferredLocation || "",
        "Budget Range": d.budgetRange || "",
        "Purchase Purpose": d.purchasePurpose || "",
        "Purchase Timeline": d.purchaseTimeline || "",
        "Requirement": d.requirement || "",
        "Consent Basis": d.consentBasis,
      }).filter(([, v]) => Boolean(v)),
    ),
    nextFollowUpAt: d.nextFollowUpAt ? new Date(d.nextFollowUpAt) : null,
    assignedToId,
    createdById: req.user!.userId,
  }).returning();
  await enqueueAutonomousLeadCall(lead._id, true).catch((error) => {
    console.warn("Could not enqueue the consented buyer lead for AI calling.", error instanceof Error ? error.message : "");
  });
  if (resolvedAssigneeIds.length) {
    await syncBuyerCrmLeadAssignments(db, lead._id, resolvedAssigneeIds, req.user!.userId);
    const notifyTargets = resolvedAssigneeIds.filter((id) => id !== req.user!.userId);
    if (notifyTargets.length) {
      await createNotifications(notifyTargets, {
        type: "general",
        title: "New Lead Assigned to You",
        message: `Buyer lead "${lead.fullName}" has been assigned to you.`,
        data: { leadIds: [lead._id], source: "crm_create_assign" },
        priority: "normal",
        actorUserId: req.user!.userId,
      }).catch(() => null);
    }
  }
  await db.insert(buyerCrmActivities).values({ leadId: lead._id, actorUserId: req.user!.userId, type: "CREATED", content: `Added manually from ${d.source.replace(/_/g, " ").toLowerCase()}.` });
  await logAudit({ userId: req.user!.userId, action: "BUYER_CRM_LEAD_CREATED", resourceType: "buyer_crm_lead", resourceId: lead._id, metadata: { source: d.source, projectId, assignedToIds: resolvedAssigneeIds } });
  emitBuyerCrmProjectLeadCountUpdate(projectId);
  res.status(201).json({
    lead: {
      ...lead,
      assignedToIds: resolvedAssigneeIds,
      assignedUsers: resolvedStaff,
    },
  });
});

router.patch("/admin/leads/bulk-assign", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  const parsed = bulkAssignSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid bulk assignment request." });
  }
  const { leadIds, assignedToId, assignedToIds, mode } = parsed.data;
  const db = getDb();

  const rawStaffIds = assignedToIds !== undefined
    ? assignedToIds
    : (assignedToId ? [assignedToId] : []);
  const validated = await validateActiveStaffIds(db, rawStaffIds);
  if ("error" in validated) return res.status(400).json({ error: validated.error });
  const targetIds = validated.ids;
  const targetStaffNames = validated.staff.map((s) => s.name);

  const existingLeads = await db
    .select({ _id: buyerCrmLeads._id, fullName: buyerCrmLeads.fullName, assignedToId: buyerCrmLeads.assignedToId })
    .from(buyerCrmLeads)
    .where(inArray(buyerCrmLeads._id, leadIds));

  if (!existingLeads.length) {
    return res.status(404).json({ error: "No matching leads found." });
  }

  const now = new Date();
  const newlyNotifiedByStaff = new Map<string, number>();

  for (const lead of existingLeads) {
    const existingIds = await getBuyerCrmLeadAssigneeIds(db, lead._id, lead.assignedToId);
    const nextIds = mode === "add"
      ? Array.from(new Set([...existingIds, ...targetIds]))
      : targetIds;
    const primaryId = nextIds[0] ?? null;

    await db
      .update(buyerCrmLeads)
      .set({ assignedToId: primaryId, updatedAt: now })
      .where(eq(buyerCrmLeads._id, lead._id));
    await syncBuyerCrmLeadAssignments(db, lead._id, nextIds, req.user!.userId);

    for (const id of nextIds) {
      if (!existingIds.includes(id) && id !== req.user!.userId) {
        newlyNotifiedByStaff.set(id, (newlyNotifiedByStaff.get(id) ?? 0) + 1);
      }
    }
  }

  const label = targetStaffNames.length ? targetStaffNames.join(", ") : "";
  const activities = existingLeads.map((l) => ({
    leadId: l._id,
    actorUserId: req.user!.userId,
    type: "ASSIGNMENT",
    content: targetIds.length
      ? (mode === "add" ? `Added ${label} to lead assignees via bulk assignment.` : `Assigned to ${label} via bulk assignment.`)
      : "Unassigned all staff via bulk action.",
  }));
  await db.insert(buyerCrmActivities).values(activities);

  for (const [staffId, assignedCount] of newlyNotifiedByStaff.entries()) {
    await createNotifications([staffId], {
      type: "general",
      title: "Leads Assigned to You",
      message: `${assignedCount} buyer ${assignedCount === 1 ? "lead has" : "leads have"} been assigned to you by admin.`,
      data: { leadIds: existingLeads.map((l) => l._id), source: "crm_bulk_assign" },
      priority: "normal",
      actorUserId: req.user!.userId,
    }).catch((err) => console.warn("Failed to create assignment notifications:", err));
  }

  await logAudit({
    userId: req.user!.userId,
    action: "BUYER_CRM_LEADS_BULK_ASSIGNED",
    resourceType: "buyer_crm_lead",
    metadata: { count: existingLeads.length, mode, assignedToIds: targetIds, leadIds: existingLeads.map((l) => l._id) },
  });

  res.json({ success: true, count: existingLeads.length, assignedToIds: targetIds, assignedToId: targetIds[0] ?? null });
});

router.patch("/admin/leads/bulk-status", requireRole("ADMIN", "EMPLOYEE"), async (req: AuthedRequest, res: Response) => {
  const access = await getBuyerCrmAccess(req);
  if (!access || (!access.isAdmin && !access.canUpdateStatus)) {
    return res.status(403).json({ error: "You do not have permission to update lead status." });
  }

  const parsed = bulkStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid bulk status request." });
  }
  const { leadIds, status } = parsed.data;
  const db = getDb();

  const conditions: SQL[] = [inArray(buyerCrmLeads._id, leadIds)];
  if (!access.isAdmin) {
    const ownOrAssigned = or(
      isUserAssignedToBuyerCrmLeadSql(access.userId),
      eq(buyerCrmLeads.createdById, access.userId),
    )!;
    if (access.canReadAssigned && !access.canReadSite) {
      conditions.push(ownOrAssigned);
    } else if (access.canReadSite && !access.canReadAssigned) {
      conditions.push(sql`${buyerCrmLeads.projectId} IS NOT NULL`);
    } else if (access.canReadSite && access.canReadAssigned) {
      conditions.push(or(ownOrAssigned, sql`${buyerCrmLeads.projectId} IS NOT NULL`)!);
    }
  }

  const existingLeads = await db
    .select({ _id: buyerCrmLeads._id, status: buyerCrmLeads.status })
    .from(buyerCrmLeads)
    .where(and(...conditions));

  if (!existingLeads.length) {
    return res.status(404).json({ error: "No matching leads found." });
  }

  await db
    .update(buyerCrmLeads)
    .set({ status, updatedAt: new Date() })
    .where(inArray(buyerCrmLeads._id, existingLeads.map((l) => l._id)));

  await db.insert(buyerCrmActivities).values(
    existingLeads.map((l) => ({
      leadId: l._id,
      actorUserId: req.user!.userId,
      type: "STATUS",
      content: `Status changed to ${status} via bulk update.`,
    }))
  );

  await logAudit({
    userId: req.user!.userId,
    action: "BUYER_CRM_LEADS_BULK_STATUS_UPDATED",
    resourceType: "buyer_crm_lead",
    metadata: { count: existingLeads.length, status, leadIds: existingLeads.map((l) => l._id) },
  });

  res.json({ success: true, count: existingLeads.length, status });
});

router.patch("/admin/leads/:id", requireRole("ADMIN", "EMPLOYEE"), async (req: AuthedRequest, res: Response) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Buyer lead not found." });
  const access = await getBuyerCrmAccess(req);
  if (!access) return res.status(403).json({ error: "Insufficient permissions for Buyer CRM." });

  const parsed = updateLeadSchema.safeParse(req.body);
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) return res.status(400).json({ error: parsed.success ? "No changes supplied." : parsed.error.issues[0]?.message });
  const db = getDb();
  const [current] = await db.select().from(buyerCrmLeads).where(eq(buyerCrmLeads._id, req.params.id)).limit(1);
  if (!current) return res.status(404).json({ error: "Buyer lead not found." });

  const d = parsed.data;
  const previousAssigneeIds = await getBuyerCrmLeadAssigneeIds(db, current._id, current.assignedToId);

  // Employee checks & restrictions
  if (!access.isAdmin) {
    if (!access.canUpdateStatus) {
      return res.status(403).json({ error: "You do not have permission to update buyer leads." });
    }
    const allowed = await canEmployeeAccessBuyerCrmLead(db, access, current);
    if (!allowed) {
      return res.status(403).json({ error: "You cannot modify this lead." });
    }
    if ((d.assignedToId !== undefined && d.assignedToId !== current.assignedToId) || d.assignedToIds !== undefined) {
      return res.status(403).json({ error: "Only administrators can assign or reassign leads." });
    }
    if (d.projectId !== undefined && d.projectId !== current.projectId) {
      return res.status(403).json({ error: "Only administrators can re-link leads to another project." });
    }
  }

  if (d.projectId === null && ![d.requirement ?? current.requirement, current.propertyType, current.preferredLocation, current.budgetRange].some((value) => Boolean(value?.trim()))) {
    return res.status(400).json({ error: "Add a broader requirement before unlinking this project." });
  }
  if (d.projectId) {
    const [project] = await db.select({ _id: projects._id }).from(projects).where(and(eq(projects._id, d.projectId), eq(projects.approvalStatus, "APPROVED"))).limit(1);
    if (!project) return res.status(400).json({ error: "Choose an approved project." });
  }

  let nextAssigneeIds: string[] | null = null;
  let nextStaffList: Array<{ _id: string; name: string }> = [];
  if (access.isAdmin && (d.assignedToIds !== undefined || d.assignedToId !== undefined)) {
    const rawIds = d.assignedToIds !== undefined
      ? d.assignedToIds
      : (d.assignedToId ? [d.assignedToId] : []);
    const validated = await validateActiveStaffIds(db, rawIds);
    if ("error" in validated) return res.status(400).json({ error: validated.error });
    nextAssigneeIds = validated.ids;
    nextStaffList = validated.staff;
  }

  const update: Partial<typeof buyerCrmLeads.$inferInsert> = { updatedAt: new Date() };
  if (d.status !== undefined) update.status = d.status;
  if (d.projectId !== undefined && access.isAdmin) update.projectId = d.projectId;
  if (d.nextFollowUpAt !== undefined) update.nextFollowUpAt = d.nextFollowUpAt ? new Date(d.nextFollowUpAt) : null;
  if (nextAssigneeIds !== null && access.isAdmin) update.assignedToId = nextAssigneeIds[0] ?? null;
  if (d.requirement !== undefined) update.requirement = d.requirement;
  if (d.contactConsent !== undefined) update.contactConsent = d.contactConsent;
  if (d.consentBasis !== undefined) update.consentBasis = d.consentBasis;
  if (d.contactConsent === true) update.contactConsentAt = current.contactConsentAt ?? new Date();
  if (d.contactConsent === false) update.contactConsentAt = null;

  const [lead] = await db.update(buyerCrmLeads).set(update).where(eq(buyerCrmLeads._id, current._id)).returning();
  if (d.contactConsent === false && current.contactConsent) await cancelPendingLeadCalls(current._id);

  const consentIsNowComplete = Boolean(
    lead.contactConsent && lead.contactConsentAt && lead.consentBasis?.trim()
  );
  const consentWasIncomplete = !current.contactConsent || !current.contactConsentAt || !current.consentBasis?.trim();
  if (consentIsNowComplete && consentWasIncomplete) {
    await enqueueAutonomousLeadCall(lead._id, true).catch((error) => {
      console.warn(
        "Could not enqueue the newly consented buyer lead for AI calling.",
        error instanceof Error ? error.message : "Unknown queue error."
      );
    });
  }

  const activities: Array<{ type: string; content: string }> = [];
  if (d.status && d.status !== current.status) activities.push({ type: "STATUS", content: `Status changed from ${current.status} to ${d.status}.` });
  if (d.projectId !== undefined && d.projectId !== current.projectId) activities.push({ type: "PROJECT", content: d.projectId ? "Linked to a project." : "Project link removed; this is now a broader requirement." });
  if (d.nextFollowUpAt !== undefined && (d.nextFollowUpAt ? new Date(d.nextFollowUpAt).getTime() : null) !== (current.nextFollowUpAt?.getTime() ?? null)) activities.push({ type: "FOLLOW_UP", content: d.nextFollowUpAt ? `Follow-up set for ${new Date(d.nextFollowUpAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}.` : "Follow-up reminder cleared." });

  if (nextAssigneeIds !== null) {
    const prevKey = [...previousAssigneeIds].sort().join(",");
    const nextKey = [...nextAssigneeIds].sort().join(",");
    if (prevKey !== nextKey) {
      await syncBuyerCrmLeadAssignments(db, current._id, nextAssigneeIds, req.user!.userId);
      const staffNames = nextStaffList.map((s) => s.name).join(", ");
      activities.push({
        type: "ASSIGNMENT",
        content: nextAssigneeIds.length ? `Buyer lead assigned to ${staffNames}.` : "Buyer lead unassigned from all team members.",
      });
      const newlyAdded = nextAssigneeIds.filter((id) => !previousAssigneeIds.includes(id) && id !== req.user!.userId);
      if (newlyAdded.length) {
        await createNotifications(newlyAdded, {
          type: "general",
          title: "Lead Assigned to You",
          message: `Buyer lead "${lead.fullName}" has been assigned to you by admin.`,
          data: { leadIds: [lead._id], source: "crm_single_assign" },
          priority: "normal",
          actorUserId: req.user!.userId,
        }).catch(() => null);
      }
    }
  }

  if (d.contactConsent === false && current.contactConsent) activities.push({ type: "CONSENT", content: "Contact permission was withdrawn." });
  if (d.contactConsent === true && !current.contactConsent) activities.push({ type: "CONSENT", content: `Contact permission recorded: ${d.consentBasis}` });
  if (activities.length) await db.insert(buyerCrmActivities).values(activities.map((activity) => ({ ...activity, leadId: current._id, actorUserId: req.user!.userId })));
  await logAudit({ userId: req.user!.userId, action: "BUYER_CRM_LEAD_UPDATED", resourceType: "buyer_crm_lead", resourceId: current._id, metadata: { fields: Object.keys(d) } });
  if (d.projectId !== undefined && d.projectId !== current.projectId) {
    emitBuyerCrmProjectLeadCountUpdate([current.projectId, lead.projectId]);
  }
  const finalAssigneeIds = nextAssigneeIds ?? previousAssigneeIds;
  res.json({
    lead: {
      ...lead,
      assignedToIds: finalAssigneeIds,
      ...(nextAssigneeIds !== null ? { assignedUsers: nextStaffList } : {}),
    },
  });
});

router.post("/admin/leads/:id/follow-up/complete", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Buyer lead not found." });
  const db = getDb();
  const [lead] = await db.update(buyerCrmLeads).set({
    followUpRequired: false,
    nextFollowUpAt: null,
    updatedAt: new Date(),
  }).where(eq(buyerCrmLeads._id, req.params.id)).returning({ _id: buyerCrmLeads._id, fullName: buyerCrmLeads.fullName });
  if (!lead) return res.status(404).json({ error: "Buyer lead not found." });
  await db.insert(buyerCrmActivities).values({
    leadId: lead._id,
    actorUserId: req.user!.userId,
    type: "FOLLOW_UP",
    content: "AI call follow-up marked complete by an administrator.",
  });
  return res.json({ ok: true });
});

router.post("/admin/leads/:id/call", requireRole("ADMIN", "EMPLOYEE"), async (req: AuthedRequest, res: Response) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Buyer lead not found." });
  const access = await getBuyerCrmAccess(req);
  if (!access) return res.status(403).json({ error: "Insufficient permissions for Buyer CRM." });

  const db = getDb();
  const [lead] = await db.select().from(buyerCrmLeads).where(eq(buyerCrmLeads._id, req.params.id)).limit(1);
  if (!lead) return res.status(404).json({ error: "Buyer lead not found." });

  if (!access.isAdmin) {
    if (!access.canCreateActivity) return res.status(403).json({ error: "You do not have permission to call buyer leads." });
    const [employee] = await db.select({ permissions: employees.permissions, status: employees.status })
      .from(employees).where(eq(employees.accountUserId, access.userId)).limit(1);
    const permissions = employee?.permissions || [];
    if (!employee || employee.status === "INACTIVE" || (permissions.length > 0 && !permissions.includes("telecalling.use"))) {
      return res.status(403).json({ error: "Telecalling access is not enabled for your account." });
    }
    const assignedIds = await getBuyerCrmLeadAssigneeIds(db, lead._id, lead.assignedToId);
    if (lead.createdById !== access.userId && !assignedIds.includes(access.userId)) {
      return res.status(404).json({ error: "This lead must be assigned to you before you can call it." });
    }
  }

  if (!lead.contactConsent) {
    return res.status(409).json({ error: "Contact consent must be confirmed on this lead before calling." });
  }

  const [caller] = await db.select({ name: users.name, phone: users.phone, phoneVerified: users.phoneVerified })
    .from(users).where(eq(users._id, access.userId)).limit(1);
  if (!caller?.phone) return res.status(400).json({ error: "Add a phone number to your Truvi profile before placing calls." });
  if (!caller.phoneVerified) return res.status(403).json({ error: "Verify your phone number in your Truvi profile before placing calls." });
  const callerPhone = normalizeIndianMobile(caller.phone);
  const buyerPhone = normalizeIndianMobile(lead.phone);
  if (!callerPhone) return res.status(400).json({ error: "We couldn't use your verified profile number. Update it in My Profile using your Indian mobile number, then verify it again." });
  if (!buyerPhone) return res.status(400).json({ error: "This lead doesn't have a valid Indian mobile number, so a call can't be placed." });

  const env = getEnv();
  const provider = getTelephonyProvider();
  if (!provider.isConfigured()) {
    return res.status(503).json({ error: "Website calling is not configured. Add the Exotel account credentials and virtual number on the VPS." });
  }
  const statusCallbackUrl = callStatusCallbackUrl();
  if (!statusCallbackUrl) {
    return res.status(503).json({ error: "Set PUBLIC_URL to the HTTPS website address and configure TELEPHONY_WEBHOOK_TOKEN on the VPS." });
  }

  let providerCallId: string | null = null;
  let status: CallStatus = "INITIATED";
  try {
    const result = await provider.connect({
      firstNumber: callerPhone,
      secondNumber: buyerPhone,
      callerId: env.telephony.exotel.callerId,
      statusCallbackUrl,
      record: env.telephony.exotel.record,
    });
    providerCallId = result.providerCallId;
    status = result.status;
  } catch (error) {
    const rawProviderError = error instanceof Error ? error.message : "Unknown Exotel provider error.";
    const providerError = rawProviderError
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]")
      .replace(/\b(api[_-]?key|token|authorization)\b\s*[:=]\s*["']?[^,\s"']+/gi, "$1=[redacted]")
      .replace(/\+?\d[\d\s().-]{7,}\d/g, "[phone redacted]")
      .replace(/\s+/g, " ")
      .slice(0, 300);
    console.warn("Buyer CRM call request failed at the telephony provider:", providerError);
    await db.insert(calls).values({
      projectId: lead.projectId,
      buyerCrmLeadId: lead._id,
      employeeId: access.userId,
      provider: provider.name,
      virtualNumber: env.telephony.exotel.callerId,
      status: "FAILED",
      startedAt: new Date(),
    });
    await db.insert(buyerCrmActivities).values({
      leadId: lead._id,
      actorUserId: access.userId,
      type: "CALL",
      content: `Website call could not be started by ${caller.name}.`,
    });
    return res.status(502).json({ error: "The calling provider could not start this call. Check the Exotel account and number settings." });
  }

  const [call] = await db.insert(calls).values({
    projectId: lead.projectId,
    buyerCrmLeadId: lead._id,
    employeeId: access.userId,
    provider: provider.name,
    providerCallId,
    virtualNumber: env.telephony.exotel.callerId,
    status,
    startedAt: new Date(),
  }).returning({ _id: calls._id, status: calls.status });

  await db.insert(buyerCrmActivities).values({
    leadId: lead._id,
    actorUserId: access.userId,
    type: "CALL",
    content: `Website call initiated by ${caller.name}. Answer your phone to connect with the buyer.`,
  });
  await db.update(buyerCrmLeads).set({ updatedAt: new Date() }).where(eq(buyerCrmLeads._id, lead._id));
  await logAudit({
    userId: access.userId,
    action: "BUYER_CRM_CALL_INITIATED",
    resourceType: "buyer_crm_lead",
    resourceId: lead._id,
    metadata: { callId: call._id, provider: provider.name, status: call.status },
  });

  return res.status(201).json({
    callId: call._id,
    status: call.status,
    message: "Call started. Answer your verified phone to be connected to the buyer.",
  });
});

router.post("/admin/leads/:id/activities", requireRole("ADMIN", "EMPLOYEE"), async (req: AuthedRequest, res: Response) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Buyer lead not found." });
  const access = await getBuyerCrmAccess(req);
  if (!access) return res.status(403).json({ error: "Insufficient permissions for Buyer CRM." });

  if (!access.isAdmin && !access.canCreateActivity) {
    return res.status(403).json({ error: "You do not have permission to log activities." });
  }

  const parsed = z.object({ type: z.enum(ACTIVITY_TYPES), content: z.string().trim().min(2).max(1200) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Enter a short activity note." });
  const db = getDb();
  const [lead] = await db.select().from(buyerCrmLeads).where(eq(buyerCrmLeads._id, req.params.id)).limit(1);
  if (!lead) return res.status(404).json({ error: "Buyer lead not found." });

  if (!(await canEmployeeAccessBuyerCrmLead(db, access, lead))) {
    return res.status(403).json({ error: "You cannot add notes to this lead." });
  }

  const [activity] = await db.insert(buyerCrmActivities).values({ leadId: lead._id, actorUserId: req.user!.userId, type: parsed.data.type, content: parsed.data.content }).returning();
  await db.update(buyerCrmLeads).set({ updatedAt: new Date() }).where(eq(buyerCrmLeads._id, lead._id));
  res.status(201).json({ activity });
});

router.get("/admin/leads/:id/activities", requireRole("ADMIN", "EMPLOYEE"), async (req: AuthedRequest, res: Response) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Buyer lead not found." });
  const access = await getBuyerCrmAccess(req);
  if (!access) return res.status(403).json({ error: "Insufficient permissions for Buyer CRM." });

  const db = getDb();
  const [lead] = await db.select({ _id: buyerCrmLeads._id, assignedToId: buyerCrmLeads.assignedToId, createdById: buyerCrmLeads.createdById, projectId: buyerCrmLeads.projectId })
    .from(buyerCrmLeads).where(eq(buyerCrmLeads._id, req.params.id)).limit(1);
  if (!lead) return res.status(404).json({ error: "Buyer lead not found." });

  if (!(await canEmployeeAccessBuyerCrmLead(db, access, lead))) {
    return res.status(403).json({ error: "You cannot view activities for this lead." });
  }

  const rows = await db.select({ _id: buyerCrmActivities._id, type: buyerCrmActivities.type, content: buyerCrmActivities.content, createdAt: buyerCrmActivities.createdAt, actor: users.name })
    .from(buyerCrmActivities).leftJoin(users, eq(buyerCrmActivities.actorUserId, users._id))
    .where(eq(buyerCrmActivities.leadId, req.params.id)).orderBy(desc(buyerCrmActivities.createdAt)).limit(100);
  res.json({ activities: rows });
});

/* =========================================================================
 * Meta Lead Ad Form & Campaign Mapping Endpoints (Admin Only)
 * ========================================================================= */

router.get("/admin/meta-mappings", requireRole("ADMIN"), async (_req: AuthedRequest, res: Response) => {
  const rows = await getDb().select({
    _id: metaAdFormMappings._id,
    formId: metaAdFormMappings.formId,
    formName: metaAdFormMappings.formName,
    adId: metaAdFormMappings.adId,
    adName: metaAdFormMappings.adName,
    campaignId: metaAdFormMappings.campaignId,
    campaignName: metaAdFormMappings.campaignName,
    projectId: metaAdFormMappings.projectId,
    isActive: metaAdFormMappings.isActive,
    createdAt: metaAdFormMappings.createdAt,
    updatedAt: metaAdFormMappings.updatedAt,
    project: { _id: projects._id, name: projects.name, city: projects.city },
  }).from(metaAdFormMappings)
    .leftJoin(projects, eq(metaAdFormMappings.projectId, projects._id))
    .orderBy(desc(metaAdFormMappings.createdAt));

  res.json({ mappings: rows });
});

router.post("/admin/meta-mappings", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  const parsed = createMappingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid mapping details." });
  const d = parsed.data;
  const db = getDb();

  const [project] = await db.select({ _id: projects._id, name: projects.name }).from(projects)
    .where(and(eq(projects._id, d.projectId), eq(projects.approvalStatus, "APPROVED"))).limit(1);
  if (!project) return res.status(400).json({ error: "Selected project was not found or is not approved." });

  const [mapping] = await db.insert(metaAdFormMappings).values({
    formId: d.formId,
    formName: d.formName || null,
    adId: d.adId || null,
    adName: d.adName || null,
    campaignId: d.campaignId || null,
    campaignName: d.campaignName || null,
    projectId: d.projectId,
    isActive: true,
    createdById: req.user!.userId,
  }).returning();

  await logAudit({
    userId: req.user!.userId,
    action: "META_MAPPING_CREATED",
    resourceType: "meta_ad_form_mapping",
    resourceId: mapping._id,
    metadata: { formId: d.formId, projectId: d.projectId, projectName: project.name },
  });

  res.status(201).json({ mapping: { ...mapping, project } });
});

router.patch("/admin/meta-mappings/:id", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Mapping not found." });
  const parsed = updateMappingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid mapping updates." });
  const d = parsed.data;
  const db = getDb();

  const [current] = await db.select().from(metaAdFormMappings).where(eq(metaAdFormMappings._id, req.params.id)).limit(1);
  if (!current) return res.status(404).json({ error: "Mapping not found." });

  if (d.projectId) {
    const [project] = await db.select({ _id: projects._id }).from(projects)
      .where(and(eq(projects._id, d.projectId), eq(projects.approvalStatus, "APPROVED"))).limit(1);
    if (!project) return res.status(400).json({ error: "Selected project was not found." });
  }

  const update: Partial<typeof metaAdFormMappings.$inferInsert> = { updatedAt: new Date() };
  if (d.formId !== undefined) update.formId = d.formId;
  if (d.formName !== undefined) update.formName = d.formName;
  if (d.adId !== undefined) update.adId = d.adId;
  if (d.adName !== undefined) update.adName = d.adName;
  if (d.campaignId !== undefined) update.campaignId = d.campaignId;
  if (d.campaignName !== undefined) update.campaignName = d.campaignName;
  if (d.projectId !== undefined) update.projectId = d.projectId;
  if (d.isActive !== undefined) update.isActive = d.isActive;

  const [mapping] = await db.update(metaAdFormMappings).set(update).where(eq(metaAdFormMappings._id, current._id)).returning();
  res.json({ mapping });
});

router.delete("/admin/meta-mappings/:id", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Mapping not found." });
  const db = getDb();
  const [deleted] = await db.delete(metaAdFormMappings).where(eq(metaAdFormMappings._id, req.params.id)).returning();
  if (!deleted) return res.status(404).json({ error: "Mapping not found." });
  await logAudit({
    userId: req.user!.userId,
    action: "META_MAPPING_DELETED",
    resourceType: "meta_ad_form_mapping",
    resourceId: deleted._id,
    metadata: { formId: deleted.formId, projectId: deleted.projectId },
  });
  res.json({ success: true });
});

/* =========================================================================
 * Meta Lead Extraction & Validation Engine
 * ========================================================================= */

type MetaField = { name?: unknown; values?: unknown };
type MetaLead = {
  id?: unknown;
  created_time?: unknown;
  form_id?: unknown;
  ad_id?: unknown;
  ad_name?: unknown;
  campaign_id?: unknown;
  campaign_name?: unknown;
  adset_id?: unknown;
  adset_name?: unknown;
  field_data?: unknown;
};

function safeText(value: unknown, limit = 250): string {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

function normalizeFieldKey(key: string): string {
  return key
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

type MetaAttributionMapping = Pick<
  typeof metaAdFormMappings.$inferSelect,
  "formId" | "adId" | "adName" | "campaignId" | "campaignName" | "projectId"
>;
type ApprovedProjectAttribution = Pick<typeof projects.$inferSelect, "_id" | "name">;

const ATTRIBUTION_STOP_WORDS = new Set([
  "a", "an", "and", "by", "the", "truvi", "lead", "leads", "buyer", "buyers",
  "campaign", "new", "investment", "investor", "launch", "phase", "estate",
  "private", "residences", "villas", "townhouses", "commercial", "mall", "enclave",
  "garden", "township", "plot", "plots", "al",
]);

function attributionTokens(value: string): string[] {
  return (value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]+/g) ?? [])
    .filter((token) => !ATTRIBUTION_STOP_WORDS.has(token) && !/^\d+$/.test(token));
}

function normalizedMappingName(value: string | null | undefined): string {
  return (value ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().match(/[a-z0-9]+/g)?.join(" ") ?? "";
}

function uniqueProjectId(projectIds: string[]): string | null {
  const unique = Array.from(new Set(projectIds));
  return unique.length === 1 ? unique[0] : null;
}

function resolveMappedProjectId(
  mappings: MetaAttributionMapping[],
  input: { formId?: string | null; adId?: string | null; campaignId?: string | null; adName?: string | null; campaignName?: string | null },
): { matched: boolean; projectId: string | null } {
  const idMatches = mappings.filter((mapping) =>
    (input.formId && mapping.formId === input.formId) ||
    (input.adId && mapping.adId === input.adId) ||
    (input.campaignId && mapping.campaignId === input.campaignId)
  );
  if (idMatches.length) {
    return { matched: true, projectId: uniqueProjectId(idMatches.map((mapping) => mapping.projectId)) };
  }

  const campaignName = normalizedMappingName(input.campaignName);
  const adName = normalizedMappingName(input.adName);
  const nameMatches = mappings.filter((mapping) =>
    (campaignName && normalizedMappingName(mapping.campaignName) === campaignName) ||
    (adName && normalizedMappingName(mapping.adName) === adName)
  );
  if (nameMatches.length) {
    return { matched: true, projectId: uniqueProjectId(nameMatches.map((mapping) => mapping.projectId)) };
  }
  return { matched: false, projectId: null };
}

function resolveProjectFromText(value: string, approvedProjects: ApprovedProjectAttribution[]): string | null {
  const textTokens = new Set(attributionTokens(value));
  if (!textTokens.size) return null;

  const matches = approvedProjects.filter((project) => {
    const projectTokens = Array.from(new Set(attributionTokens(project.name)));
    return projectTokens.length > 0 && projectTokens.every((token) => textTokens.has(token));
  });
  return matches.length === 1 ? matches[0]._id : null;
}

function resolveProjectAnswer(value: string, approvedProjects: ApprovedProjectAttribution[]): string | null {
  const answer = value.trim();
  if (!answer) return null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(answer)) {
    return approvedProjects.find((project) => project._id === answer)?._id ?? null;
  }
  return resolveProjectFromText(answer, approvedProjects);
}

function fieldsToMap(value: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (!Array.isArray(value)) return map;
  for (const item of value as MetaField[]) {
    const rawName = safeText(item.name, 150);
    const name = normalizeFieldKey(rawName);
    const raw = Array.isArray(item.values) ? item.values[0] : item.values;
    const answer = safeText(raw, 1200);
    if (name && answer) map.set(name, answer);
  }
  return map;
}

function fieldsToRawRecord(value: unknown): Record<string, string> | null {
  if (!Array.isArray(value)) return null;
  const record: Record<string, string> = {};
  for (const item of value as MetaField[]) {
    const rawName = safeText(item.name, 150);
    if (!rawName) continue;
    const rawVals = Array.isArray(item.values)
      ? item.values.map((v) => safeText(v, 1200)).filter(Boolean).join(", ")
      : safeText(item.values, 1200);
    if (rawVals) record[rawName] = rawVals;
  }
  return Object.keys(record).length ? record : null;
}

function csvRowToRawRecord(row: Record<string, unknown>): Record<string, string> | null {
  const record: Record<string, string> = {};
  for (const [key, val] of Object.entries(row)) {
    const cleanKey = key.trim().slice(0, 150);
    const cleanVal = val != null ? String(val).trim().slice(0, 1200) : "";
    if (cleanKey && cleanVal) record[cleanKey] = cleanVal;
  }
  return Object.keys(record).length ? record : null;
}

function firstField(fields: Map<string, string>, ...names: string[]): string {
  for (const name of names) {
    const result = fields.get(normalizeFieldKey(name));
    if (result) return result;
  }
  return "";
}

function rawRecordToMap(value: unknown): Map<string, string> {
  const map = new Map<string, string>();
  if (!value || typeof value !== "object" || Array.isArray(value)) return map;
  for (const [key, answer] of Object.entries(value)) {
    const normalizedKey = normalizeFieldKey(key);
    const text = safeText(answer, 1200);
    if (normalizedKey && text) map.set(normalizedKey, text);
  }
  return map;
}

router.post("/admin/reattribute-unassigned", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const [mappings, approvedProjects, unassignedLeads] = await Promise.all([
    db.select().from(metaAdFormMappings).where(eq(metaAdFormMappings.isActive, true)),
    db.select({ _id: projects._id, name: projects.name }).from(projects)
      .where(eq(projects.approvalStatus, "APPROVED")),
    db.select({
      _id: buyerCrmLeads._id,
      formId: buyerCrmLeads.providerFormId,
      adId: buyerCrmLeads.providerAdId,
      adName: buyerCrmLeads.providerAdName,
      campaignId: buyerCrmLeads.providerCampaignId,
      campaignName: buyerCrmLeads.providerCampaignName,
      formAnswers: buyerCrmLeads.formAnswers,
    }).from(buyerCrmLeads).where(and(
      eq(buyerCrmLeads.source, "META_AD"),
      sql`${buyerCrmLeads.projectId} IS NULL`,
    )),
  ]);

  let assigned = 0;
  const affectedProjectIds = new Set<string>();
  for (const lead of unassignedLeads) {
    const mapped = resolveMappedProjectId(mappings, {
      formId: lead.formId,
      adId: lead.adId,
      campaignId: lead.campaignId,
      adName: lead.adName,
      campaignName: lead.campaignName,
    });
    const rawProjectAnswer = firstField(rawRecordToMap(lead.formAnswers), "project_id", "project", "project_name", "site", "property_name");
    const projectId = mapped.matched
      ? mapped.projectId
      : resolveProjectAnswer(rawProjectAnswer, approvedProjects) ??
        resolveProjectFromText(`${lead.campaignName ?? ""} ${lead.adName ?? ""}`, approvedProjects);
    if (!projectId) continue;

    const [updated] = await db.update(buyerCrmLeads)
      .set({ projectId, updatedAt: new Date() })
      .where(and(eq(buyerCrmLeads._id, lead._id), sql`${buyerCrmLeads.projectId} IS NULL`))
      .returning({ _id: buyerCrmLeads._id });
    if (!updated) continue;
    assigned += 1;
    affectedProjectIds.add(projectId);
  }

  await logAudit({
    userId: req.user!.userId,
    action: "BUYER_CRM_META_LEADS_REATTRIBUTED",
    resourceType: "buyer_crm_lead",
    resourceId: "unassigned-meta-leads",
    metadata: { checked: unassignedLeads.length, assigned, remaining: unassignedLeads.length - assigned },
  });
  emitBuyerCrmProjectLeadCountUpdate([...affectedProjectIds]);
  res.json({ checked: unassignedLeads.length, assigned, remaining: unassignedLeads.length - assigned });
});

function extractMetaFieldValues(fields: Map<string, string>) {
  const findValue = (...patterns: (string | RegExp)[]): string => {
    for (const pat of patterns) {
      if (typeof pat === "string") {
        const val = fields.get(normalizeFieldKey(pat));
        if (val && val.trim()) return val.trim();
      } else {
        for (const [k, val] of fields.entries()) {
          if (pat.test(k) && val && val.trim()) return val.trim();
        }
      }
    }
    return "";
  };

  // 1. Phone number (Mandatory - must be valid Indian 10-digit number)
  const rawPhone = findValue(
    "phone_number",
    "phone",
    "mobile_number",
    "contact_number",
    "contact",
    /phone|mobile|contact/i
  );
  const phone = normalizePhone(rawPhone);
  const isPhoneValid = /^[6-9]\d{9}$/.test(phone);

  // 2. Full Name (Mandatory)
  const firstName = findValue("first_name", /first_?name/i);
  const lastName = findValue("last_name", /last_?name/i);
  const combinedName = [firstName, lastName].filter(Boolean).join(" ");
  const rawFullName = findValue(
    "full_name",
    "name",
    "buyer_name",
    /full_?name|buyer_?name/i
  ) || combinedName;
  const fullName = rawFullName.trim().slice(0, 100);
  const isNameValid = fullName.length > 0 && !/^(unknown|ad lead|lead|n\/a|na|null|undefined|-)$/i.test(fullName);

  // 3. Email (Mandatory)
  const rawEmail = findValue(
    "email_id",
    "email",
    "email_address",
    /email/i
  ).toLowerCase().trim();
  const isEmailValid = rawEmail.length > 3 && rawEmail.includes("@") && rawEmail.includes(".");

  // Mandatory trio: Phone, Email, and Name must all be present.
  const isValidLead = isPhoneValid && isNameValid && isEmailValid;

  // 4. City (Optional: e.g. "city", "preferred_city", "location")
  const city = findValue(
    "city",
    "preferred_city",
    "location",
    "preferred_location",
    /city|location/i
  ).slice(0, 100) || null;

  // 5. Site visit timing: kab_aap_site_visit_karna_chahenge? (Optional)
  const siteVisitPreference = findValue(
    "kab_aap_site_visit_karna_chahenge",
    "site_visit",
    "preferred_site_visit",
    "site_visit_timing",
    /site_?visit|kab.*visit|visit.*karna/i
  ).slice(0, 200) || null;

  // 6. Plot size: aap_kitne_size_ka_plot_prefer_karenge? (Optional)
  const plotSize = findValue(
    "aap_kitne_size_ka_plot_prefer_karenge",
    "plot_size",
    "preferred_plot_size",
    "size_of_plot",
    /plot_?size|size.*plot|kitne.*size/i
  ).slice(0, 200) || null;

  // 7. Approximate budget: aapka_approximate_budget_kya_hai? (Optional)
  const budget = findValue(
    "aapka_approximate_budget_kya_hai",
    "approximate_budget",
    "budget_range",
    "budget",
    /approx.*budget|budget.*hai|budget/i
  ).slice(0, 100) || null;

  // 8. General requirement / additional notes (Optional)
  const generalReq = findValue(
    "requirement",
    "property_requirement",
    "what_are_you_looking_for",
    "additional_requirements",
    /requirement|looking_for/i
  );

  // Assemble structured requirement summary
  const reqParts: string[] = [];
  if (plotSize) reqParts.push(`Plot Size: ${plotSize}`);
  if (siteVisitPreference) reqParts.push(`Site Visit: ${siteVisitPreference}`);
  if (generalReq && !reqParts.some((p) => p.toLowerCase().includes(generalReq.toLowerCase()))) {
    reqParts.push(generalReq);
  }
  const requirement = reqParts.join(" | ").slice(0, 500) || null;

  // Property type: Plot if plot size is mentioned, or custom property type
  const propertyType = plotSize ? "Plot" : findValue("property_type", "type_of_property", /property_?type/i) || null;

  return {
    phone,
    fullName,
    email: rawEmail || null,
    isValidLead,
    isPhoneValid,
    isNameValid,
    isEmailValid,
    city,
    siteVisitPreference,
    plotSize,
    budget,
    requirement,
    propertyType,
  };
}

router.post("/admin/meta-mappings/:id/sync", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Mapping not found." });
  const db = getDb();
  const [mapping] = await db.select().from(metaAdFormMappings).where(eq(metaAdFormMappings._id, req.params.id)).limit(1);
  if (!mapping) return res.status(404).json({ error: "Mapping not found." });

  const token = process.env.META_LEADS_ACCESS_TOKEN?.trim();
  if (!token) {
    return res.status(400).json({
      error: "META_LEADS_ACCESS_TOKEN is not configured in .env. Please configure it or use the 'Import Meta CSV' option.",
    });
  }

  const graphVersion = (process.env.META_GRAPH_API_VERSION?.trim() || "v27.0").replace(/^v?/, "v");
  let nextUrl: string | null = `https://graph.facebook.com/${graphVersion}/${encodeURIComponent(mapping.formId)}/leads?fields=id,created_time,field_data,ad_id,ad_name,form_id,campaign_id,campaign_name,adset_id,adset_name&limit=100&access_token=${encodeURIComponent(token)}`;

  let totalFetched = 0;
  let inserted = 0;
  let duplicates = 0;
  let skipped = 0;
  let pagesCount = 0;

  try {
    while (nextUrl && pagesCount < 10) {
      pagesCount += 1;
      const resp = await fetch(nextUrl, { signal: AbortSignal.timeout(20_000) });
      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        throw new Error(`Meta Graph API error (${resp.status}): ${errText}`);
      }
      const pageData = await resp.json() as { data?: MetaLead[]; paging?: { next?: string } };
      const list = Array.isArray(pageData.data) ? pageData.data : [];
      if (!list.length) break;

      for (const item of list) {
        totalFetched += 1;
        const providerLeadId = safeText(item.id, 160);
        const fields = fieldsToMap(item.field_data);
        const rawAnswers = fieldsToRawRecord(item.field_data);
        const extracted = extractMetaFieldValues(fields);

        // Name, Phone, and Email are mandatory
        if (!extracted.isValidLead) {
          skipped += 1;
          continue;
        }

        const purpose = firstField(fields, "purchase_purpose", "purpose").toLowerCase();
        const normalizedPurpose = purpose.includes("invest") ? "INVESTMENT" : purpose.includes("self") || purpose.includes("live") ? "SELF_USE" : purpose ? "UNDECIDED" : null;
        const consentField = ["contact_consent", "consent_to_contact", "marketing_consent", "agree_to_contact", "consent"]
          .map((f) => fields.get(f)).find(Boolean);
        const consentGranted = Boolean(consentField && /^(?:yes\b|true\b|1$|i\s+agree\b|agree(?:d)?\b|opt[\s-]?in\b)/i.test(consentField.trim()));

        const [existing] = await db.select({
          _id: buyerCrmLeads._id,
          duplicateCount: buyerCrmLeads.duplicateCount,
          projectId: buyerCrmLeads.projectId,
          email: buyerCrmLeads.email,
          preferredLocation: buyerCrmLeads.preferredLocation,
          budgetRange: buyerCrmLeads.budgetRange,
          propertyType: buyerCrmLeads.propertyType,
          purchaseTimeline: buyerCrmLeads.purchaseTimeline,
          requirement: buyerCrmLeads.requirement,
          formAnswers: buyerCrmLeads.formAnswers,
        })
          .from(buyerCrmLeads)
          .where(or(
            eq(buyerCrmLeads.phone, extracted.phone),
            ...(providerLeadId ? [eq(buyerCrmLeads.providerLeadId, providerLeadId)] : [])
          )!)
          .limit(1);

        if (existing) {
          duplicates += 1;
          const updates: Partial<typeof buyerCrmLeads.$inferInsert> = {
            isDuplicate: true,
            duplicateCount: (existing.duplicateCount || 1) + 1,
            updatedAt: new Date(),
          };
          if (!existing.projectId && mapping.projectId) updates.projectId = mapping.projectId;
          if (!existing.email && extracted.email) updates.email = extracted.email;
          if (!existing.preferredLocation && extracted.city) updates.preferredLocation = extracted.city;
          if (!existing.budgetRange && extracted.budget) updates.budgetRange = extracted.budget;
          if (!existing.propertyType && extracted.propertyType) updates.propertyType = extracted.propertyType;
          if (!existing.purchaseTimeline && extracted.siteVisitPreference) updates.purchaseTimeline = extracted.siteVisitPreference;
          if (!existing.requirement && extracted.requirement) updates.requirement = extracted.requirement;
          if (rawAnswers) updates.formAnswers = { ...(existing.formAnswers ?? {}), ...rawAnswers };

          await db.update(buyerCrmLeads).set(updates).where(eq(buyerCrmLeads._id, existing._id));
          continue;
        }

        const rawCreatedAt = item.created_time ? new Date(String(item.created_time)) : new Date();
        const leadCreatedAt = isNaN(rawCreatedAt.getTime()) ? new Date() : rawCreatedAt;

        const [insertedLead] = await db.insert(buyerCrmLeads).values({
          fullName: extracted.fullName,
          phone: extracted.phone,
          email: extracted.email,
          source: "META_AD",
          status: "NEW",
          projectId: mapping.projectId,
          propertyType: extracted.propertyType,
          preferredLocation: extracted.city,
          budgetRange: extracted.budget,
          purchasePurpose: normalizedPurpose,
          purchaseTimeline: extracted.siteVisitPreference,
          requirement: extracted.requirement,
          contactConsent: consentGranted,
          contactConsentAt: consentGranted ? leadCreatedAt : null,
          consentBasis: consentGranted ? `Meta form consent: ${consentField}` : "Synced from Meta Lead Form history",
          formAnswers: rawAnswers,
          providerLeadId: providerLeadId || null,
          providerFormId: mapping.formId,
          providerAdId: safeText(item.ad_id, 160) || mapping.adId || null,
          providerAdName: safeText(item.ad_name, 250) || mapping.adName || null,
          providerCampaignId: safeText(item.campaign_id, 160) || mapping.campaignId || null,
          providerCampaignName: safeText(item.campaign_name, 250) || mapping.campaignName || null,
          providerAdsetId: safeText(item.adset_id, 160) || null,
          providerAdsetName: safeText(item.adset_name, 250) || null,
          isDuplicate: false,
          duplicateCount: 1,
          createdAt: leadCreatedAt,
          createdById: req.user!.userId,
        }).onConflictDoNothing().returning({ id: buyerCrmLeads._id });

        if (insertedLead && consentGranted) {
          await enqueueAutonomousLeadCall(insertedLead.id, true).catch((error) => {
            console.warn("Could not enqueue the consented Meta lead for AI calling.", error instanceof Error ? error.message : "");
          });
        }

        if (insertedLead) inserted += 1;
      }

      nextUrl = pageData.paging?.next || null;
    }

    await logAudit({
      userId: req.user!.userId,
      action: "META_FORM_LEADS_SYNCED",
      resourceType: "meta_ad_form_mapping",
      resourceId: mapping._id,
      metadata: { formId: mapping.formId, projectId: mapping.projectId, totalFetched, inserted, duplicates, skipped },
    });

    emitBuyerCrmProjectLeadCountUpdate(mapping.projectId);
    res.json({ success: true, totalFetched, inserted, duplicates, skipped });
  } catch (err: any) {
    console.warn("Meta lead form sync failed:", err?.message || err);
    res.status(502).json({ error: err?.message || "Failed to fetch leads from Meta Graph API." });
  }
});


router.get("/admin/csv-imports", requireRole("ADMIN"), async (_req: AuthedRequest, res: Response) => {
  const limit = Math.max(1, Math.min(100, Number(_req.query.limit) || 50));
  const db = getDb();
  const imports = await db.select({
    _id: buyerCrmCsvImports._id,
    filename: buyerCrmCsvImports.filename,
    fileSizeBytes: buyerCrmCsvImports.fileSizeBytes,
    totalRows: buyerCrmCsvImports.totalRows,
    inserted: buyerCrmCsvImports.inserted,
    duplicates: buyerCrmCsvImports.duplicates,
    skipped: buyerCrmCsvImports.skipped,
    attributed: buyerCrmCsvImports.attributed,
    unassigned: buyerCrmCsvImports.unassigned,
    aiCallsRequested: buyerCrmCsvImports.aiCallsRequested,
    aiCallsQueued: buyerCrmCsvImports.aiCallsQueued,
    projectId: buyerCrmCsvImports.projectId,
    createdAt: buyerCrmCsvImports.createdAt,
    uploadedByName: users.name,
  })
    .from(buyerCrmCsvImports)
    .leftJoin(users, eq(buyerCrmCsvImports.uploadedById, users._id))
    .orderBy(desc(buyerCrmCsvImports.createdAt))
    .limit(limit);
  res.json({ imports, limit });
});

router.get("/admin/csv-imports/:id/download", requireRole("ADMIN"), async (req: AuthedRequest, res: Response) => {
  const importId = String(req.params.id ?? "");
  if (!isValidId(importId)) return res.status(400).json({ error: "Invalid CSV import ID." });

  const [record] = await getDb().select({
    filename: buyerCrmCsvImports.filename,
    fileContentBase64: buyerCrmCsvImports.fileContentBase64,
  })
    .from(buyerCrmCsvImports)
    .where(eq(buyerCrmCsvImports._id, importId))
    .limit(1);

  if (!record) return res.status(404).json({ error: "CSV import file was not found." });

  const filename = record.filename.split(String.fromCharCode(92)).join("_").split("/").join("_").replaceAll("\r", "_").replaceAll("\n", "_").replaceAll('"', "_").trim() || "truvi-leads.csv";
  const fallbackFilename = filename.replace(/[^a-zA-Z0-9._-]/g, "_") || "truvi-leads.csv";
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${fallbackFilename}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.setHeader("Cache-Control", "private, no-store");
  return res.send(Buffer.from(record.fileContentBase64, "base64"));
});

router.post("/admin/import-leads-csv", requireRole("ADMIN"), upload.single("file"), async (req: AuthedRequest, res: Response) => {
  if (!req.file) return res.status(400).json({ error: "Choose a CSV file to upload." });
  const targetProjectId = req.body.projectId && isValidId(req.body.projectId) ? req.body.projectId : null;
  const db = getDb();

  const csvText = req.file.buffer.toString("utf8");
  const parsed = Papa.parse<Record<string, string>>(csvText, { header: true, skipEmptyLines: true });
  if (!parsed.data || !parsed.data.length) {
    return res.status(400).json({ error: "The CSV file contains no data rows." });
  }

  let inserted = 0;
  let duplicates = 0;
  let skipped = 0;
  let attributed = 0;
  let unassigned = 0;
  const queueConsentedLeads = req.body.queueConsentedLeads === "true";
  const callQueue = {
    requested: queueConsentedLeads,
    queued: 0,
    skippedNoConsent: 0,
    skippedAutomaticCallsDisabled: 0,
    skippedHistoricalAutomatic: 0,
    skippedAlreadyCalledOrQueued: 0,
    skippedInvalidOrClosed: 0,
    skippedBatchLimit: 0,
    skippedConfiguration: 0,
    failed: 0,
    configurationMissing: [] as string[],
  };
  const callConfig = getCallAutomationConfigStatus();
  if (callConfig && !callConfig.configured) callQueue.configurationMissing = callConfig.missing;

  async function queueImportedLeadCall(leadId: string, hasConsent: boolean) {
    if (!hasConsent) {
      callQueue.skippedNoConsent += 1;
      return;
    }
    if (queueConsentedLeads) {
      if (!callConfig?.configured) {
        callQueue.skippedConfiguration += 1;
        return;
      }
      if (callQueue.queued >= 100) {
        callQueue.skippedBatchLimit += 1;
        return;
      }
      const [lead] = await db.select().from(buyerCrmLeads).where(eq(buyerCrmLeads._id, leadId)).limit(1);
      if (!lead) {
        callQueue.failed += 1;
        return;
      }
      try {
        await enqueueManualAiCall(lead, req.user!.userId, {
          delayMs: callQueue.queued * 90_000,
          trigger: "csv_import_explicit_admin_queue",
        });
        callQueue.queued += 1;
      } catch (error) {
        const reason = error instanceof Error ? error.message : "";
        if (/contact permission/i.test(reason)) callQueue.skippedNoConsent += 1;
        else if (/last two hours|already has an AI call waiting/i.test(reason)) callQueue.skippedAlreadyCalledOrQueued += 1;
        else if (/valid Indian mobile|closed/i.test(reason)) callQueue.skippedInvalidOrClosed += 1;
        else if (/not configured/i.test(reason)) callQueue.skippedConfiguration += 1;
        else callQueue.failed += 1;
      }
      return;
    }

    const result = await enqueueAutonomousLeadCall(leadId, true);
    if (result === "QUEUED") callQueue.queued += 1;
    else if (result === "AUTO_CALL_DISABLED") callQueue.skippedAutomaticCallsDisabled += 1;
    else if (result === "HISTORICAL_IMPORT") callQueue.skippedHistoricalAutomatic += 1;
    else if (result === "RECENT_CALL_EXISTS" || result === "ALREADY_QUEUED") callQueue.skippedAlreadyCalledOrQueued += 1;
    else if (result === "CALLING_PROVIDER_NOT_CONFIGURED") callQueue.skippedConfiguration += 1;
    else if (result === "NO_CONSENT" || result === "CONSENT_NOT_RECORDED") callQueue.skippedNoConsent += 1;
    else callQueue.failed += 1;
  }

  const affectedProjectIds = new Set<string>();

  const [mappings, approvedProjects] = await Promise.all([
    db.select().from(metaAdFormMappings).where(eq(metaAdFormMappings.isActive, true)),
    db.select({ _id: projects._id, name: projects.name }).from(projects)
      .where(eq(projects.approvalStatus, "APPROVED")),
  ]);
  if (targetProjectId && !approvedProjects.some((project) => project._id === targetProjectId)) {
    return res.status(400).json({ error: "Selected project was not found or is not approved." });
  }

  for (const row of parsed.data) {
    const fields = new Map<string, string>();
    for (const [k, v] of Object.entries(row)) {
      const cleanKey = normalizeFieldKey(k);
      if (cleanKey && v != null && String(v).trim()) {
        fields.set(cleanKey, String(v).trim());
      }
    }

    const rawAnswers = csvRowToRawRecord(row);
    const extracted = extractMetaFieldValues(fields);

    // Name, Phone, and Email are mandatory
    if (!extracted.isValidLead) {
      skipped += 1;
      continue;
    }

    const keys = Object.keys(row);
    const adKey = keys.find((k) => /ad[\s_-]*name/i.test(k));
    const adIdKey = keys.find((k) => /ad[\s_-]*id/i.test(k));
    const campaignKey = keys.find((k) => /campaign[\s_-]*name/i.test(k));
    const campaignIdKey = keys.find((k) => /campaign[\s_-]*id/i.test(k));
    const formIdKey = keys.find((k) => /form[\s_-]*id/i.test(k));
    const formId = formIdKey ? String(row[formIdKey] || "").trim() : null;
    const adId = adIdKey ? String(row[adIdKey] || "").trim() : null;
    const campaignId = campaignIdKey ? String(row[campaignIdKey] || "").trim() : null;
    const providerAdName = adKey ? String(row[adKey] || "").trim().slice(0, 250) : null;
    const providerCampaignName = campaignKey ? String(row[campaignKey] || "").trim().slice(0, 250) : null;
    const rawProjectAnswer = firstField(fields, "project_id", "project", "project_name", "site", "property_name");
    const explicitProjectId = resolveProjectAnswer(rawProjectAnswer, approvedProjects);
    const mappingResolution = resolveMappedProjectId(mappings, {
      formId,
      adId,
      campaignId,
      adName: providerAdName,
      campaignName: providerCampaignName,
    });
    const resolvedProjectId = targetProjectId || explicitProjectId || (
      mappingResolution.matched
        ? mappingResolution.projectId
        : resolveProjectFromText(`${providerCampaignName ?? ""} ${providerAdName ?? ""}`, approvedProjects)
    );
    if (resolvedProjectId) affectedProjectIds.add(resolvedProjectId);

    const leadIdKey = keys.find((k) => /^id$|lead_?id/i.test(k));
    const providerLeadId = leadIdKey ? String(row[leadIdKey] || "").trim() : null;

    const createdTimeKey = keys.find((k) => /^(?:created[\s_-]*(?:time|at)|date[\s_-]*created|lead[\s_-]*date)$/i.test(k.trim()));
    const rawTime = createdTimeKey ? row[createdTimeKey] : null;
    const rawCreatedAt = rawTime ? new Date(String(rawTime)) : new Date();
    const createdAt = isNaN(rawCreatedAt.getTime()) ? new Date() : rawCreatedAt;
    const consentField = [
      "contact_consent",
      "consent_to_contact",
      "marketing_consent",
      "agree_to_contact",
      "consent",
      "consent_status",
      "call_consent",
      "whatsapp_consent",
      "permission_to_contact",
    ].map((field) => fields.get(field)).find(Boolean);
    const consentGranted = Boolean(consentField && /^(?:yes\b|true\b|1$|i\s+agree\b|agree(?:d)?\b|opt[\s-]?in\b)/i.test(consentField.trim()));
    const consentDenied = Boolean(consentField && /^(?:no\b|false\b|0$|stop\b|unsubscribe\b|do not contact\b|not agreed\b)/i.test(consentField.trim()));

    const [existing] = await db.select({
      _id: buyerCrmLeads._id,
      duplicateCount: buyerCrmLeads.duplicateCount,
      projectId: buyerCrmLeads.projectId,
      providerFormId: buyerCrmLeads.providerFormId,
      providerAdId: buyerCrmLeads.providerAdId,
      providerCampaignId: buyerCrmLeads.providerCampaignId,
      providerAdName: buyerCrmLeads.providerAdName,
      providerCampaignName: buyerCrmLeads.providerCampaignName,
      email: buyerCrmLeads.email,
      preferredLocation: buyerCrmLeads.preferredLocation,
      budgetRange: buyerCrmLeads.budgetRange,
      propertyType: buyerCrmLeads.propertyType,
      purchaseTimeline: buyerCrmLeads.purchaseTimeline,
      requirement: buyerCrmLeads.requirement,
      formAnswers: buyerCrmLeads.formAnswers,
      contactConsent: buyerCrmLeads.contactConsent,
      contactConsentAt: buyerCrmLeads.contactConsentAt,
      consentBasis: buyerCrmLeads.consentBasis,
    })
      .from(buyerCrmLeads)
      .where(eq(buyerCrmLeads.phone, extracted.phone))
      .limit(1);

    if (existing) {
      duplicates += 1;
      const updates: Partial<typeof buyerCrmLeads.$inferInsert> = {
        isDuplicate: true,
        duplicateCount: (existing.duplicateCount || 1) + 1,
        updatedAt: new Date(),
      };
      if (!existing.projectId && resolvedProjectId) updates.projectId = resolvedProjectId;
      if (!existing.email && extracted.email) updates.email = extracted.email;
      if (!existing.preferredLocation && extracted.city) updates.preferredLocation = extracted.city;
      if (!existing.budgetRange && extracted.budget) updates.budgetRange = extracted.budget;
      if (!existing.propertyType && extracted.propertyType) updates.propertyType = extracted.propertyType;
      if (!existing.purchaseTimeline && extracted.siteVisitPreference) updates.purchaseTimeline = extracted.siteVisitPreference;
      if (!existing.requirement && extracted.requirement) updates.requirement = extracted.requirement;
      if (rawAnswers) updates.formAnswers = { ...(existing.formAnswers ?? {}), ...rawAnswers };
      if (consentGranted) {
        updates.contactConsent = true;
        updates.contactConsentAt = createdAt;
        updates.consentBasis = `Meta CSV consent field: ${consentField}`;
      } else if (consentDenied) {
        updates.contactConsent = false;
        updates.contactConsentAt = null;
        updates.consentBasis = `Meta CSV explicitly recorded no contact consent: ${consentField}`;
      }
      if (!existing.providerFormId && formId) updates.providerFormId = formId;
      if (!existing.providerAdId && adId) updates.providerAdId = adId;
      if (!existing.providerAdName && providerAdName) updates.providerAdName = providerAdName;
      if (!existing.providerCampaignId && campaignId) updates.providerCampaignId = campaignId;
      if (!existing.providerCampaignName && providerCampaignName) updates.providerCampaignName = providerCampaignName;

      await db.update(buyerCrmLeads).set(updates).where(eq(buyerCrmLeads._id, existing._id));
      if (consentDenied && existing.contactConsent) await cancelPendingLeadCalls(existing._id);
      if (consentGranted) {
        await queueImportedLeadCall(existing._id, true);
      } else if (queueConsentedLeads && !consentDenied && existing.contactConsent && existing.contactConsentAt && existing.consentBasis?.trim()) {
        await queueImportedLeadCall(existing._id, true);
      } else if (!existing.contactConsent || !existing.contactConsentAt || !existing.consentBasis?.trim()) {
        callQueue.skippedNoConsent += 1;
      }
      if (existing.projectId || resolvedProjectId) attributed += 1;
      else unassigned += 1;
      continue;
    }

    const [importedLead] = await db.insert(buyerCrmLeads).values({
      fullName: extracted.fullName,
      phone: extracted.phone,
      email: extracted.email,
      source: "META_AD",
      status: "NEW",
      projectId: resolvedProjectId,
      propertyType: extracted.propertyType,
      preferredLocation: extracted.city,
      budgetRange: extracted.budget,
      purchaseTimeline: extracted.siteVisitPreference,
      requirement: extracted.requirement,
      contactConsent: consentGranted,
      contactConsentAt: consentGranted ? createdAt : null,
      consentBasis: consentGranted ? `Meta CSV consent field: ${consentField}` : null,
      formAnswers: rawAnswers,
      providerLeadId: providerLeadId || null,
      providerFormId: formId || null,
      providerAdId: adId || null,
      providerAdName,
      providerCampaignId: campaignId || null,
      providerCampaignName,
      isDuplicate: false,
      duplicateCount: 1,
      createdAt,
      createdById: req.user!.userId,
    }).onConflictDoNothing().returning({ id: buyerCrmLeads._id });

    if (importedLead) {
      await queueImportedLeadCall(importedLead.id, consentGranted).catch((error) => {
        callQueue.failed += 1;
        console.warn("Could not queue the imported CSV lead for AI calling.", error instanceof Error ? error.message : "");
      });
    }

    inserted += 1;
    if (resolvedProjectId) attributed += 1;
    else unassigned += 1;
  }


  let csvImportId: string | null = null;
  try {
    const [savedImport] = await db.insert(buyerCrmCsvImports).values({
      filename: req.file.originalname.slice(0, 255) || "truvi-leads.csv",
      fileContentBase64: req.file.buffer.toString("base64"),
      fileSizeBytes: req.file.size,
      totalRows: parsed.data.length,
      inserted,
      duplicates,
      skipped,
      attributed,
      unassigned,
      aiCallsRequested: queueConsentedLeads,
      aiCallsQueued: callQueue.queued,
      projectId: targetProjectId,
      uploadedById: req.user!.userId,
    }).returning({ _id: buyerCrmCsvImports._id });
    csvImportId = savedImport?._id ?? null;
  } catch (error) {
    // Do not report the lead import itself as failed after rows have been saved.
    console.warn("Buyer CRM CSV import history could not be saved.", error instanceof Error ? error.message : "");
  }

  await logAudit({
    userId: req.user!.userId,
    action: "BUYER_CRM_LEADS_CSV_IMPORTED",
    resourceType: "buyer_crm_lead",
    resourceId: targetProjectId || "all",
    metadata: { totalRows: parsed.data.length, inserted, duplicates, skipped, attributed, unassigned, aiCallsQueued: callQueue.queued, aiCallQueueRequested: queueConsentedLeads, csvImportId },
  });

  emitBuyerCrmProjectLeadCountUpdate([...affectedProjectIds]);
  res.json({
    success: true,
    totalRows: parsed.data.length,
    inserted,
    duplicates,
    skipped,
    attributed,
    unassigned,
    aiCalls: callQueue,
    csvImportId,
    historySaved: Boolean(csvImportId),
  });
});

export default router;

/* =========================================================================
 * Meta Lead Ads Webhook Receiver & Processor
 * ========================================================================= */

function textEquals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function verifyMetaSignature(body: Buffer, header: string | undefined, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const received = Buffer.from(header.slice(7), "hex");
  const expected = createHmac("sha256", appSecret).update(body).digest();
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/** Meta verifies the endpoint with a GET challenge and signs notifications with X-Hub-Signature-256. */
export async function metaLeadWebhookHandler(req: Request, res: Response) {
  const verifyToken = process.env.META_LEADS_VERIFY_TOKEN?.trim() ?? "";
  const appSecret = process.env.META_LEADS_APP_SECRET?.trim() ?? "";
  if (req.method === "GET") {
    if (!verifyToken) return res.status(503).send("Meta lead capture is not configured.");
    const mode = safeText(req.query["hub.mode"]);
    const token = safeText(req.query["hub.verify_token"]);
    const challenge = safeText(req.query["hub.challenge"], 100);
    if (mode !== "subscribe" || !textEquals(token, verifyToken) || !challenge) return res.status(403).send("Verification failed.");
    return res.status(200).type("text/plain").send(challenge);
  }
  if (!getDatabaseStatus().connected) return res.status(503).send("Truvi is starting; retry shortly.");
  if (!verifyToken || !appSecret || !process.env.META_LEADS_ACCESS_TOKEN?.trim()) {
    return res.status(503).json({ error: "Meta lead capture is not configured." });
  }
  if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: "Expected a raw JSON webhook body." });
  if (!verifyMetaSignature(req.body, req.get("x-hub-signature-256"), appSecret)) return res.status(401).json({ error: "Invalid webhook signature." });

  let event: { object?: unknown; entry?: Array<{ id?: unknown; changes?: Array<{ field?: unknown; value?: Record<string, unknown> }> }> };
  try { event = JSON.parse(req.body.toString("utf8")) as typeof event; }
  catch { return res.status(400).json({ error: "Invalid webhook JSON." }); }
  if (event.object !== "page" || !Array.isArray(event.entry)) return res.status(200).json({ received: true, ignored: true });

  const graphVersion = (process.env.META_GRAPH_API_VERSION?.trim() || "v27.0").replace(/^v?/, "v");
  if (!/^v\d+\.\d+$/.test(graphVersion)) return res.status(500).json({ error: "Meta Graph API version is not configured correctly." });
  const db = getDb();
  let captured = 0;
  const affectedProjectIds = new Set<string>();
  try {
    const [activeMappings, approvedProjects] = await Promise.all([
      db.select().from(metaAdFormMappings).where(eq(metaAdFormMappings.isActive, true)),
      db.select({ _id: projects._id, name: projects.name }).from(projects)
        .where(eq(projects.approvalStatus, "APPROVED")),
    ]);
    for (const entry of event.entry) {
      for (const change of entry.changes ?? []) {
        if (change.field !== "leadgen") continue;
        const leadId = safeText(change.value?.leadgen_id, 160);
        if (!leadId) throw new Error("Meta notification was missing a lead ID.");

        const url = new URL(`https://graph.facebook.com/${graphVersion}/${encodeURIComponent(leadId)}`);
        url.searchParams.set("fields", "id,created_time,field_data,ad_id,ad_name,form_id,campaign_id,campaign_name,adset_id,adset_name");
        url.searchParams.set("access_token", process.env.META_LEADS_ACCESS_TOKEN!.trim());

        const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error(`Meta lead details could not be fetched (${response.status}).`);
        const data = await response.json() as MetaLead;
        const providerLeadId = safeText(data.id ?? leadId, 160);
        if (!providerLeadId) throw new Error("Meta lead details did not include a lead ID.");

        const fields = fieldsToMap(data.field_data);
        const rawAnswers = fieldsToRawRecord(data.field_data);
        const extracted = extractMetaFieldValues(fields);
        if (!extracted.isValidLead) throw new Error("Meta lead details did not include valid name, email, and Indian mobile number.");

        const providerFormId = safeText(data.form_id ?? change.value?.form_id, 160) || null;
        const providerAdId = safeText(data.ad_id ?? change.value?.ad_id, 160) || null;
        const providerAdName = safeText(data.ad_name, 250) || null;
        const providerCampaignId = safeText(data.campaign_id ?? change.value?.campaign_id, 160) || null;
        const providerCampaignName = safeText(data.campaign_name, 250) || null;
        const providerAdsetId = safeText(data.adset_id ?? change.value?.adset_id, 160) || null;
        const providerAdsetName = safeText(data.adset_name, 250) || null;
        const providerPageId = safeText(change.value?.page_id ?? entry.id, 160) || null;

        // Exact configured campaign/ad rules take precedence, including when Meta IDs are absent.
        const mappedProject = resolveMappedProjectId(activeMappings, {
          formId: providerFormId,
          adId: providerAdId,
          campaignId: providerCampaignId,
          adName: providerAdName,
          campaignName: providerCampaignName,
        });
        const rawProjectAnswer = firstField(fields, "project_id", "project", "project_name", "site", "property_name");
        const projectId = mappedProject.matched
          ? mappedProject.projectId
          : resolveProjectAnswer(rawProjectAnswer, approvedProjects) ??
            resolveProjectFromText(`${providerCampaignName ?? ""} ${providerAdName ?? ""}`, approvedProjects);

        if (projectId) affectedProjectIds.add(projectId);

        const purpose = firstField(fields, "purchase_purpose", "purpose").toLowerCase();
        const normalizedPurpose = purpose.includes("invest") ? "INVESTMENT" : purpose.includes("self") || purpose.includes("live") ? "SELF_USE" : purpose ? "UNDECIDED" : null;
        const consentField = ["contact_consent", "consent_to_contact", "marketing_consent", "agree_to_contact", "consent"]
          .map((f) => fields.get(f)).find(Boolean);
        const consentGranted = Boolean(consentField && /^(?:yes\b|true\b|1$|i\s+agree\b|agree(?:d)?\b|opt[\s-]?in\b)/i.test(consentField.trim()));

        const [buyer] = await db.select({ _id: users._id }).from(users)
          .where(and(eq(users.role, "BUYER"), or(
            sql`right(regexp_replace(coalesce(${users.phone}, ''), '\\D', '', 'g'), 10) = ${extracted.phone}`,
            ...(extracted.email ? [eq(users.email, extracted.email)] : []),
          )!)).limit(1);

        // Deduplication check: check if phone already exists
        const [existingLead] = await db.select().from(buyerCrmLeads).where(eq(buyerCrmLeads.phone, extracted.phone)).limit(1);

        if (existingLead) {
          const newCount = (existingLead.duplicateCount || 1) + 1;
          const updates: Partial<typeof buyerCrmLeads.$inferInsert> = {
            isDuplicate: true,
            duplicateCount: newCount,
            updatedAt: new Date(),
          };
          if (!existingLead.projectId && projectId) updates.projectId = projectId;
          if (!existingLead.email && extracted.email) updates.email = extracted.email;
          if (!existingLead.preferredLocation && extracted.city) updates.preferredLocation = extracted.city;
          if (!existingLead.budgetRange && extracted.budget) updates.budgetRange = extracted.budget;
          if (!existingLead.propertyType && extracted.propertyType) updates.propertyType = extracted.propertyType;
          if (!existingLead.purchaseTimeline && extracted.siteVisitPreference) updates.purchaseTimeline = extracted.siteVisitPreference;
          if (extracted.requirement) {
            updates.requirement = existingLead.requirement
              ? `${existingLead.requirement} | ${extracted.requirement}`
              : extracted.requirement;
          }
          if (providerCampaignName && !existingLead.providerCampaignName) updates.providerCampaignName = providerCampaignName;
          if (providerAdName && !existingLead.providerAdName) updates.providerAdName = providerAdName;
          if (rawAnswers) updates.formAnswers = { ...(existingLead.formAnswers ?? {}), ...rawAnswers };

          await db.update(buyerCrmLeads).set(updates).where(eq(buyerCrmLeads._id, existingLead._id));

          const adDetail = [
            providerCampaignName ? `Campaign: ${providerCampaignName}` : null,
            providerAdName ? `Ad: ${providerAdName}` : null,
            providerFormId ? `Form: ${providerFormId}` : null,
          ].filter(Boolean).join(" | ");

          await db.insert(buyerCrmActivities).values({
            leadId: existingLead._id,
            type: "NOTE",
            content: `Repeat Meta Ad submission received (${adDetail || "Instant Form"}). Submission #${newCount}.${extracted.requirement ? ` Details: "${extracted.requirement}".` : ""}`,
          });

          const admins = await db.select({ id: users._id }).from(users).where(and(eq(users.role, "ADMIN"), eq(users.disabled, false)));
          if (admins.length > 0) {
            let projName = "General Buyer CRM";
            if (projectId || existingLead.projectId) {
              const [p] = await db.select({ name: projects.name }).from(projects).where(eq(projects._id, (projectId || existingLead.projectId)!)).limit(1);
              if (p) projName = p.name;
            }
            await createNotifications(admins.map((a) => a.id), {
              type: "new_lead",
              title: `Repeat Lead (${newCount}x): ${extracted.fullName}`,
              message: `${extracted.fullName} (${extracted.phone}) submitted another Meta lead form for ${projName}.`,
              data: { href: "/admin/buyer-crm" },
              priority: "normal",
              dedupeKey: `meta-repeat:${existingLead._id}:${newCount}`,
            }).catch(() => []);
          }

          captured += 1;
          continue;
        }

        // New lead insert
        const [lead] = await db.insert(buyerCrmLeads).values({
          buyerUserId: buyer?._id ?? null,
          fullName: extracted.fullName,
          phone: extracted.phone,
          email: extracted.email,
          source: "META_AD",
          status: "NEW",
          projectId,
          propertyType: extracted.propertyType,
          preferredLocation: extracted.city,
          budgetRange: extracted.budget,
          purchasePurpose: normalizedPurpose,
          purchaseTimeline: extracted.siteVisitPreference,
          requirement: extracted.requirement,
          contactConsent: consentGranted,
          contactConsentAt: consentGranted ? new Date() : null,
          consentBasis: consentGranted ? `Meta form consent field: ${consentField}` : null,
          formAnswers: rawAnswers,
          providerLeadId,
          providerPageId,
          providerFormId,
          providerAdId,
          providerAdName,
          providerCampaignId,
          providerCampaignName,
          providerAdsetId,
          providerAdsetName,
          isDuplicate: false,
          duplicateCount: 1,
          assignedToId: null,
        }).onConflictDoNothing().returning();

        if (!lead) continue;

        if (consentGranted) {
          await enqueueAutonomousLeadCall(lead._id, true).catch((error) => {
            console.warn("Could not enqueue the consented Meta webhook lead for AI calling.", error instanceof Error ? error.message : "");
          });
        }

        const adDetail = [
          providerCampaignName ? `Campaign: ${providerCampaignName}` : null,
          providerAdName ? `Ad: ${providerAdName}` : null,
          providerFormId ? `Form: ${providerFormId}` : null,
        ].filter(Boolean).join(" | ");

        await db.insert(buyerCrmActivities).values({
          leadId: lead._id,
          type: "CREATED",
          content: `Captured from Meta Lead Ad (${adDetail || "Instant Form"}).`,
        });

        // Real-time notification to admins
        const admins = await db.select({ id: users._id }).from(users).where(and(eq(users.role, "ADMIN"), eq(users.disabled, false)));
        if (admins.length > 0) {
          let projName = "General Buyer CRM";
          if (projectId) {
            const [p] = await db.select({ name: projects.name }).from(projects).where(eq(projects._id, projectId)).limit(1);
            if (p) projName = p.name;
          }
          await createNotifications(admins.map((a) => a.id), {
            type: "new_lead",
            title: `New Meta Ad Lead: ${extracted.fullName}`,
            message: `${extracted.fullName} (${extracted.phone}) registered interest for ${projName}. Budget: ${extracted.budget || "Not specified"}.`,
            data: { href: "/admin/buyer-crm" },
            priority: "high",
            dedupeKey: `meta-lead:${lead._id}`,
          }).catch(() => []);
        }

        await logAudit({
          action: "BUYER_CRM_META_LEAD_RECEIVED",
          resourceType: "buyer_crm_lead",
          resourceId: lead._id,
          metadata: { projectId, campaign: providerCampaignName, ad: providerAdName, consentRecorded: consentGranted },
        });

        captured += 1;
      }
    }
    emitBuyerCrmProjectLeadCountUpdate([...affectedProjectIds]);
    return res.status(200).json({ received: true, captured });
  } catch (error) {
    console.warn("Meta buyer lead webhook processing failed:", error instanceof Error ? error.message : "unknown error");
    return res.status(503).json({ error: "Meta lead notification could not be processed; it can be retried." });
  }
}
