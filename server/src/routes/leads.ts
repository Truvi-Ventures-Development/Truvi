import { Router } from "express";
import { zodMessage } from "../lib/validationError";
import { and, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "../config/db";
import { leads, leadAssignments, leadActivities, projects, users, LeadStage } from "../db/schema";
import { isValidId } from "../lib/ids";
import { createLeadSchema, updateLeadStageSchema } from "../lib/validations/leads";
import { authenticate, requireRole, AuthedRequest } from "../middleware/auth";
import { emitLeadUpdate } from "../sockets";
import { logAudit } from "../services/audit";
import { notifyUser, notifyRole, NotificationType } from "../services/notificationService";
import { DUPLICATE_LEAD_WINDOW_DAYS } from "../config/constants";

const router = Router();
router.use(authenticate);

router.get("/", async (req: AuthedRequest, res) => {
  const { stage, projectId } = req.query;
  const user = req.user!;
  const db = getDb();

  const conditions = [];
  if (stage) conditions.push(eq(leads.stage, String(stage) as LeadStage));
  if (projectId && isValidId(String(projectId))) conditions.push(eq(leads.projectId, String(projectId)));

  if (user.role === "CP") {
    conditions.push(or(
      eq(leads.submittedById, user.userId),
      eq(leads.assignedToId, user.userId),
      sql`EXISTS (SELECT 1 FROM "lead_assignments" la WHERE la."lead_id" = ${leads._id} AND la."user_id" = ${user.userId})`,
    )!);
  } else if (user.role === "DEVELOPER") {
    // Developers only see leads on their own projects — resolved via a join.
    const myProjects = await db
      .select({ _id: projects._id })
      .from(projects)
      .where(eq(projects.developerId, user.userId));
    const myProjectIds = myProjects.map((p) => p._id);
    if (myProjectIds.length === 0) return res.json({ leads: [] });
    conditions.push(inArray(leads.projectId, myProjectIds));
  } else if (user.role !== "ADMIN") {
    // Default-deny: buyers, ambassadors and verifiers have no leads of their
    // own, and must never fall through to "every lead on the platform".
    return res.json({ leads: [] });
  }

  const submitter = alias(users, "submitter");
  const assignee = alias(users, "assignee");

  const rows = await db
    .select({
      lead: leads,
      project: {
        _id: projects._id,
        name: projects.name,
        developerLeadDetailsEnabled: projects.developerLeadDetailsEnabled,
      },
      submitter: { _id: submitter._id, name: submitter.name },
      assignee: { _id: assignee._id, name: assignee.name },
    })
    .from(leads)
    .leftJoin(projects, eq(leads.projectId, projects._id))
    .leftJoin(submitter, eq(leads.submittedById, submitter._id))
    .leftJoin(assignee, eq(leads.assignedToId, assignee._id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(leads.updatedAt));

  const result = rows.map(({ lead, project, submitter: sub, assignee: asg }) => {
    const contactDetailsVisible = user.role !== "DEVELOPER" ||
      (project?.developerLeadDetailsEnabled === true && lead.contactConsent === true);
    return {
      ...lead,
      ...(!contactDetailsVisible ? {
        clientName: "Buyer details hidden",
        clientPhone: "",
        clientEmail: null,
        notes: null,
        followUpNotes: null,
        additionalRequirements: null,
        requirement: null,
      } : {}),
      contactDetailsVisible,
      projectId: project ? { _id: project._id, name: project.name } : lead.projectId,
      submittedById: sub ?? lead.submittedById,
      assignedToId: asg ?? lead.assignedToId,
    };
  });

  res.json({ leads: result });
});

const STAGE_ORDER = ["GENERATED", "ASSIGNED", "CONTACTED", "INTERESTED", "SITE_VISIT", "NEGOTIATION", "BOOKING", "REGISTRATION", "COMPLETED"] as const;

router.post("/", requireRole("CP"), async (req: AuthedRequest, res) => {
  const parsed = createLeadSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: zodMessage(parsed.error), issues: parsed.error.flatten() });

  const { projectId, clientPhone, confirmDuplicate, ...rest } = parsed.data;
  if (!isValidId(projectId)) return res.status(404).json({ error: "Project not found" });

  const db = getDb();
  const windowStart = new Date(Date.now() - DUPLICATE_LEAD_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const [possibleDuplicate] = await db
    .select({ _id: leads._id, assignedToId: leads.assignedToId, submittedById: leads.submittedById })
    .from(leads)
    .where(and(eq(leads.projectId, projectId), eq(leads.clientPhone, clientPhone), gte(leads.createdAt, windowStart)));

  if (possibleDuplicate && !confirmDuplicate) {
    // Only reveal the existing lead's id to the CP who owns it — another CP's
    // lead id must not leak (it was used to attach a site visit to it).
    const ownsExisting =
      String(possibleDuplicate.assignedToId) === req.user!.userId ||
      String(possibleDuplicate.submittedById) === req.user!.userId;
    return res.status(409).json({
      warning: "DUPLICATE_DETECTED",
      message: "A lead with this phone number for this project was submitted recently. Submit again with confirmDuplicate: true to proceed anyway.",
      ...(ownsExisting ? { existingLeadId: possibleDuplicate._id } : {}),
    });
  }

  const [lead] = await db
    .insert(leads)
    .values({
      projectId,
      clientPhone,
      ...rest,
      clientEmail: rest.clientEmail || undefined,
      submittedById: req.user!.userId,
      assignedToId: req.user!.userId, // auto-assign to submitting CP
      stage: "ASSIGNED",
      isDuplicate: !!possibleDuplicate,
    })
    .returning();

  const [project] = await db
    .select({ name: projects.name, developerId: projects.developerId })
    .from(projects)
    .where(eq(projects._id, projectId))
    .catch(() => []);
  emitLeadUpdate(lead, project?.developerId);

  // Notify the project's developer (and admins/founders) about the new lead.
  // Never let a notification failure fail lead creation.
  try {
    if (project) {
      await notifyUser(String(project.developerId), {
        type: NotificationType.NEW_LEAD,
        title: "New lead",
        message: `A new lead came in for "${project.name}".`,
        actorUserId: req.user!.userId,
        data: { href: "/crm/pipeline" },
      });
      await notifyRole("ADMIN", {
        type: NotificationType.NEW_LEAD,
        title: "New lead",
        message: `A new lead was submitted for "${project.name}".`,
        actorUserId: req.user!.userId,
        data: { href: "/admin/referral-leads" },
      });
    }
  } catch {
    /* non-fatal */
  }

  res.status(201).json({ lead });
});

router.patch("/:id", async (req: AuthedRequest, res) => {
  const parsed = updateLeadStageSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: zodMessage(parsed.error), issues: parsed.error.flatten() });

  if (!isValidId(req.params.id)) return res.status(404).json({ error: "Lead not found" });
  const db = getDb();
  const [lead] = await db.select().from(leads).where(eq(leads._id, req.params.id));
  if (!lead) return res.status(404).json({ error: "Lead not found" });

  const user = req.user!;
  const [assignmentRow] = await db.select({ _id: leadAssignments._id }).from(leadAssignments)
    .where(and(eq(leadAssignments.leadId, lead._id), eq(leadAssignments.userId, user.userId))).limit(1);
  if (user.role === "CP" && String(lead.assignedToId) !== user.userId && !assignmentRow) {
    return res.status(403).json({ error: "You can only update leads assigned to you" });
  }
  const [leadProject] = await db
    .select({ developerId: projects.developerId, developerLeadDetailsEnabled: projects.developerLeadDetailsEnabled })
    .from(projects)
    .where(eq(projects._id, lead.projectId));
  if (user.role === "DEVELOPER") {
    if (!leadProject || String(leadProject.developerId) !== user.userId) {
      return res.status(403).json({ error: "Not your project's lead" });
    }
  } else if (user.role !== "CP" && user.role !== "ADMIN") {
    return res.status(403).json({ error: "You can't update leads" });
  }

  const newStage = parsed.data.stage;
  const currentIdx = STAGE_ORDER.indexOf(lead.stage as any);
  const newIdx = STAGE_ORDER.indexOf(newStage as any);
  const bookingIdx = STAGE_ORDER.indexOf("BOOKING");

  // CPs manage their pipeline freely (Kanban drag-and-drop, forward or back),
  // with two guardrails: only Admin/Developer can mark a lead Booked, and
  // post-booking stages are unreachable until the lead has actually booked.
  if (user.role === "CP" && newStage !== "LOST") {
    if (newStage === "BOOKING") {
      return res.status(403).json({ error: "Only an Admin or Developer can mark a lead as Booked" });
    }
    if (newIdx > bookingIdx && currentIdx < bookingIdx) {
      return res.status(400).json({ error: "Lead must be Booked before it can move to Registration or Completed" });
    }
  }

  // Capture the lost-deal reason when a lead is marked LOST; clear it if the
  // lead moves back into the active pipeline.
  const lostReason = newStage === "LOST" ? (parsed.data.lostReason?.trim() || null) : null;

  // First-response time: stamp the first time the lead is actively worked
  // (moved to CONTACTED or any later stage) if not already recorded.
  const worked = !["GENERATED", "ASSIGNED"].includes(newStage);
  const firstContactedAt = lead.firstContactedAt || (worked ? new Date() : null);

  const [updated] = await db
    .update(leads)
    .set({ stage: newStage as LeadStage, lostReason, firstContactedAt })
    .where(eq(leads._id, lead._id))
    .returning();

  // Timeline: record the stage change so the CRM Buyer Timeline shows it.
  // Best-effort — a missing table (pre-boot-SQL deploy) must not fail the move.
  try {
    await db.insert(leadActivities).values({
      leadId: lead._id,
      cpId: (lead.assignedToId || lead.submittedById) as string,
      type: "STAGE_CHANGE",
      content: `Stage moved from ${lead.stage} to ${newStage}`,
      metadata: { from: lead.stage, to: newStage, by: user.userId },
    });
  } catch {
    /* non-fatal */
  }

  await logAudit({ userId: user.userId, action: "lead.stage.update", resourceType: "lead", resourceId: String(lead._id), metadata: { from: lead.stage, to: newStage, client: lead.clientName } });
  emitLeadUpdate(updated, leadProject?.developerId);

  // Notify on a real stage change. Never fail the move on a notification.
  try {
    if (newStage !== lead.stage) {
      // Tell the assigned CP if someone else moved their lead.
      if (lead.assignedToId && String(lead.assignedToId) !== user.userId) {
        await notifyUser(String(lead.assignedToId), {
          type: "lead_updated",
          title: "Lead updated",
          message: `Lead "${lead.clientName ?? "—"}" moved to ${newStage}.`,
          actorUserId: user.userId,
          data: { href: "/crm/pipeline" },
        });
      }
      // A booking is a milestone — alert the developer and admins/founders.
      if (newStage === "BOOKING") {
        const [project] = await db
          .select({ name: projects.name, developerId: projects.developerId })
          .from(projects)
          .where(eq(projects._id, lead.projectId));
        if (project) {
          await notifyUser(String(project.developerId), {
            type: "lead_converted",
            title: "Booking! 🎉",
            message: `A lead just booked in "${project.name}".`,
            priority: "high",
            data: { href: "/crm/pipeline" },
          });
          await notifyRole("ADMIN", {
            type: "lead_converted",
            title: "New booking 🎉",
            message: `A lead booked in "${project.name}".`,
            data: { href: "/bookings" },
          });
        }
      }
    }
  } catch {
    /* non-fatal */
  }

  const contactDetailsVisible = user.role !== "DEVELOPER" ||
    (leadProject?.developerLeadDetailsEnabled === true && lead.contactConsent === true);
  res.json({
    lead: contactDetailsVisible ? { ...updated, contactDetailsVisible } : {
      ...updated,
      clientName: "Buyer details hidden",
      clientPhone: "",
      clientEmail: null,
      notes: null,
      followUpNotes: null,
      additionalRequirements: null,
      requirement: null,
      contactDetailsVisible: false,
    },
  });
});

export default router;
