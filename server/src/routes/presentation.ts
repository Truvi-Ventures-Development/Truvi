import { Router } from "express";
import { zodMessage } from "../lib/validationError";
import multer from "multer";
import path from "path";
import fs from "fs";
import { z } from "zod";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "../config/db";
import {
  projects,
  projectAssets,
  units,
  users,
  employees,
  ASSET_CATEGORIES,
  LEGAL_ASSET_CATEGORIES,
  IProject,
  ProjectType,
  PresentationInfo,
} from "../db/schema";
import { isValidId } from "../lib/ids";
import { hasEmployeePermission } from "../lib/employeeAccess";
import { PROJECT_TYPE_VALUES } from "../lib/validations/inventory";
import { authenticate, requireRole, AuthedRequest } from "../middleware/auth";
import { verifyAccessToken, isExpiredAccessToken } from "../lib/jwt";
import { getEnv } from "../config/env";
import { getPublicUploadDir } from "../config/uploadPaths";
import { scoreImageFile } from "../services/ai/scoreImage";
import { optimizeUploadedImage } from "../services/media/optimizeImage";
import { generateThumbnail } from "../services/media/thumbnail";
import { presentLegalAssetUrl } from "../services/protectedLegalFiles";
import { withoutPrivateProjectFields } from "../lib/projectPrivacy";
import { getPropertyAccessTier } from "../lib/propertyAccess";
import { filterPropertyDetails, resolvePropertyCategoryId } from "../lib/propertySystem";

const router = Router();

// ── Multer: presentation assets accept a much wider set of formats than the
// brochure endpoint — drawings, CAD files, videos, presentations, reports.
function getUploadsDir(): string {
  // Keep project assets, standalone brochures, and /uploads static serving on
  // the same disk directory. Older builds wrote to the repository-level
  // uploads folder; app.ts keeps that folder as a read-only migration fallback.
  return getPublicUploadDir();
}

function getUploadDirsForCleanup(): string[] {
  return Array.from(new Set([
    getUploadsDir(),
    // Preserve cleanup for assets written by older releases before paths were
    // unified. New writes never use this repository-level location.
    path.resolve(__dirname, "../../../uploads"),
  ]));
}

const ALLOWED_EXT = [
  ".pdf", ".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg",
  ".mp4", ".webm", ".mov",
  ".ppt", ".pptx", ".doc", ".docx", ".xls", ".xlsx",
  ".dwg", ".dxf", ".zip",
];

const assetStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    const dir = getUploadsDir();
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `asset-${unique}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const assetUpload = multer({
  storage: assetStorage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB — videos/CAD run large
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_EXT.includes(ext)) cb(null, true);
    else cb(new Error(`File type not allowed. Allowed: ${ALLOWED_EXT.join(", ")}`));
  },
});

function assetFileUrl(filename: string): string {
  const env = getEnv();
  const base = env.publicUrl || "http://localhost:5000";
  return `${base}/uploads/${filename}`;
}

/**
 * Can this request see a non-approved project? Owner and admin can (so a
 * developer can build the presentation before approval); everyone else
 * only sees APPROVED projects. The GET route is public, so auth here is
 * optional — a missing/invalid token just means "anonymous visitor".
 */
function optionalUser(req: AuthedRequest) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  try {
    return verifyAccessToken(token);
  } catch {
    return null;
  }
}

/**
 * True when the request carried a bearer token that is validly signed but
 * expired — the "your session lapsed, refresh and retry" case, as opposed to
 * no token at all or a forged one (both of which stay anonymous → 404).
 */
function hasExpiredToken(req: AuthedRequest): boolean {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  return token ? isExpiredAccessToken(token) : false;
}

async function canEmployeeManageSubmittedProject(project: IProject, userId: string): Promise<boolean> {
  if (String(project.submittedById ?? "") !== userId) return false;
  const [employee] = await getDb().select({
    permissions: employees.permissions,
    status: employees.status,
  }).from(employees)
    .where(and(eq(employees.accountUserId, userId), eq(employees.status, "ACTIVE")))
    .limit(1);
  return Boolean(employee && hasEmployeePermission(employee.permissions, "project.listing.submit"));
}

// ── GET /api/presentation/:id — full presentation profile (public) ─────────
router.get("/:id", async (req: AuthedRequest, res) => {
  if (!isValidId(req.params.id)) return res.status(400).json({ error: "Invalid project id" });

  const db = getDb();
  const [row] = await db
    .select({
      project: projects,
      developer: { _id: users._id, name: users.name, developerProfile: users.developerProfile },
    })
    .from(projects)
    .leftJoin(users, eq(projects.developerId, users._id))
    .where(eq(projects._id, req.params.id));
  if (!row) return res.status(404).json({ error: "Project not found" });

  const project = row.project;
  const propertyViewer = optionalUser(req);
  if (project.approvalStatus !== "APPROVED") {
    const user = propertyViewer;
    const isOwner = user && String(project.developerId) === user.userId;
    const isEmployeeSubmitter = user?.role === "EMPLOYEE" && await canEmployeeManageSubmittedProject(project, user.userId);
    if (!user || (user.role !== "ADMIN" && !isOwner && !isEmployeeSubmitter)) {
      // An admin/owner whose 15-min access token just expired would otherwise
      // be silently downgraded to anonymous and hard-404'd out of their own
      // draft — with no recovery, since the client only refreshes on 401. Ask
      // them to refresh and retry instead. A forged/absent token still 404s, so
      // this never reveals a pending project to someone who was never signed in.
      if (!user && hasExpiredToken(req)) {
        return res.status(401).json({ error: "Session expired — please retry" });
      }
      return res.status(404).json({ error: "Project not found" });
    }
  }

  let assets = await db
    .select()
    .from(projectAssets)
    .where(eq(projectAssets.projectId, project._id))
    .orderBy(asc(projectAssets.category), desc(projectAssets.createdAt));

  // Legal documents (approvals, NOCs, RERA certs) are public ONLY after an
  // admin verifies them. The owner and admins still see the pending ones.
  {
    const viewer = optionalUser(req);
    const isOwner = viewer && String(project.developerId) === viewer.userId;
    const isEmployeeSubmitter = viewer?.role === "EMPLOYEE" && await canEmployeeManageSubmittedProject(project, viewer.userId);
    if (!viewer || (viewer.role !== "ADMIN" && !isOwner && !isEmployeeSubmitter)) {
      assets = assets.filter((a) => a.verified || !LEGAL_ASSET_CATEGORIES.includes(a.category));
    }
  }

  // Public per-unit data powering the interactive 3D master plan: each unit
  // renders as a clickable plot colored by its live status. Prices are
  // already public on the inventory list (minPrice/maxPrice), so exposing
  // the per-unit price here is consistent. Lock ownership stays private.
  const unitRows = await db
    .select({
      _id: units._id,
      unitNumber: units.unitNumber,
      type: units.type,
      areaSqft: units.areaSqft,
      price: units.price,
      status: units.status,
      propertyDetails: units.propertyDetails,
    })
    .from(units)
    .where(eq(units.projectId, project._id))
    .orderBy(asc(units.unitNumber));
  const unitIds = unitRows.map((unit) => unit._id);
  const unitAssets = unitIds.length
    ? await db.select().from(projectAssets)
      .where(and(
        eq(projectAssets.projectId, project._id),
        // Unit media is limited to listing photos; never attach legal files.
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
  const byType: Record<string, number> = {};
  let available = 0;
  let maxUnitNo = 0;
  for (const u of unitRows) {
    byType[u.type] = (byType[u.type] ?? 0) + 1;
    if (u.status === "AVAILABLE") available += 1;
    const m = String(u.unitNumber ?? "").match(/\d+/);
    const n = m ? parseInt(m[0], 10) : 0;
    if (n > maxUnitNo) maxUnitNo = n;
  }
  // Headline total prefers the developer-declared plot/unit count, else the
  // largest numeric unit number entered (developers often put the count there),
  // else the number of individual unit rows actually listed.
  const total =
    typeof project.totalUnits === "number" && project.totalUnits > 0
      ? project.totalUnits
      : maxUnitNo > unitRows.length
        ? maxUnitNo
        : unitRows.length;
  const unitSummary = { total, listed: unitRows.length, available, byType };

  const isProjectOwner = propertyViewer && String(project.developerId) === propertyViewer.userId;
  const isEmployeeEditor = propertyViewer?.role === "EMPLOYEE" && await canEmployeeManageSubmittedProject(project, propertyViewer.userId);
  const internalViewer = propertyViewer?.role === "ADMIN" || isProjectOwner || isEmployeeEditor;
  const accessTier = internalViewer ? "PREMIUM" : await getPropertyAccessTier(db, propertyViewer);
  const categoryId = resolvePropertyCategoryId(project.projectType, project.subcategory);

  res.json({
    project: withoutPrivateProjectFields(
      {
        ...project,
        developerId: row.developer ?? project.developerId,
        propertyDetails: internalViewer
          ? project.propertyDetails
          : filterPropertyDetails(project.propertyDetails, categoryId, project.subcategory, accessTier),
      },
      propertyViewer,
      String(project.developerId),
    ),
    // Pending legal files receive a short-lived URL for authenticated owners/admins.
    assets: assets.filter((asset) => !asset.unitId).map((asset) => ({ ...asset, fileUrl: presentLegalAssetUrl(asset) })),
    unitSummary,
    units: unitRows.map((unit) => ({
      ...unit,
      assets: (unitAssetsById.get(String(unit._id)) ?? []).map((asset) => ({ ...asset, fileUrl: presentLegalAssetUrl(asset) })),
      propertyDetails: internalViewer
        ? unit.propertyDetails
        : filterPropertyDetails(unit.propertyDetails, categoryId, project.subcategory, accessTier),
    })),
  });
});

// ── Mutations below require auth ────────────────────────────────────────────

async function loadOwnedProject(req: AuthedRequest, res: any): Promise<IProject | null> {
  if (!isValidId(req.params.id)) {
    res.status(400).json({ error: "Invalid project id" });
    return null;
  }
  const db = getDb();
  const [project] = await db.select().from(projects).where(eq(projects._id, req.params.id));
  if (!project) {
    res.status(404).json({ error: "Project not found" });
    return null;
  }
  if (req.user!.role === "DEVELOPER" && String(project.developerId) !== req.user!.userId) {
    res.status(403).json({ error: "Not your project" });
    return null;
  }
  if (req.user!.role === "EMPLOYEE") {
    if (!(await canEmployeeManageSubmittedProject(project, req.user!.userId))) {
      res.status(403).json({ error: "You may only manage project drafts submitted by your own employee account." });
      return null;
    }
    if (project.approvalStatus !== "DRAFT") {
      res.status(409).json({ error: "Project assets are locked after submission for Admin review." });
      return null;
    }
  }
  return project;
}

// POST /api/presentation/:id/assets — upload one asset (field name "file")
router.post(
  "/:id/assets",
  authenticate,
  requireRole("DEVELOPER", "ADMIN", "EMPLOYEE"),
  assetUpload.single("file"),
  async (req: AuthedRequest, res) => {
    const project = await loadOwnedProject(req, res);
    if (!project) {
      if (req.file?.path) fs.unlink(req.file.path, () => {});
      return;
    }

    if (!req.file) return res.status(400).json({ error: "No file uploaded" });

    const bodySchema = z.object({
      category: z.enum(ASSET_CATEGORIES),
      title: z.string().min(1, "Title required"),
      description: z.string().optional(),
      unitId: z.string().uuid().optional(),
      mediaSource: z.enum(["ACTUAL", "SAMPLE"]).optional(),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      // Don't orphan the file on validation failure
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: zodMessage(parsed.error), issues: parsed.error.flatten() });
    }

    const mediaSourceCategories = new Set(["GALLERY_IMAGE", "GALLERY_VIDEO", "EXTERIOR_IMAGE", "INTERIOR_IMAGE", "RENDER_3D", "VIEW_360"]);
    if (parsed.data.mediaSource && !mediaSourceCategories.has(parsed.data.category)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: "Actual/sample labels apply to property photos, renders, and walkthrough media only." });
    }

    if (parsed.data.unitId) {
      const [unit] = await getDb().select({ _id: units._id })
        .from(units)
        .where(and(eq(units._id, parsed.data.unitId), eq(units.projectId, project._id)))
        .limit(1);
      if (!unit) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: "Choose a unit that belongs to this project." });
      }
      if (!(["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"] as string[]).includes(parsed.data.category)) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: "Unit media accepts gallery, exterior, or interior photos only." });
      }
      const existing = await getDb().select({ _id: projectAssets._id }).from(projectAssets)
        .where(and(eq(projectAssets.unitId, parsed.data.unitId), inArray(projectAssets.category, ["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"])))
        .limit(30);
      if (existing.length >= 30) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: "A unit can have up to 30 photos." });
      }
    } else if (["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"].includes(parsed.data.category)) {
      const existing = await getDb().select({ _id: projectAssets._id }).from(projectAssets)
        .where(and(
          eq(projectAssets.projectId, project._id),
          isNull(projectAssets.unitId),
          inArray(projectAssets.category, ["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"]),
        ))
        .limit(30);
      if (existing.length >= 30) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: "A project can have up to 30 gallery photos." });
      }
    }

    const extension = path.extname(req.file.originalname).toLowerCase();
    const imageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"]);
    const imageOnlyCategories = new Set(["SKETCH_LAYOUT", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"]);
    const employeeImageExtensions = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
    if (req.user!.role === "EMPLOYEE" && req.file.size > 12 * 1024 * 1024) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: "Employee project photos must be 12 MB or smaller." });
    }
    if (req.user!.role === "EMPLOYEE" &&
        (parsed.data.category !== "GALLERY_IMAGE" || !employeeImageExtensions.has(extension) || !req.file.mimetype.startsWith("image/"))) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: "Employees may only upload project gallery photos while completing their own draft." });
    }
    if (parsed.data.category === "PROJECT_LAYOUT_PDF" && extension !== ".pdf") {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: "Project Layout PDF accepts PDF files only." });
    }
    if (parsed.data.category === "BROCHURE" && (extension !== ".pdf" || req.file.size > 20 * 1024 * 1024)) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: "Brochures must be PDF files up to 20 MB." });
    }
    if (parsed.data.unitId && (!imageExtensions.has(extension) || !req.file.mimetype.startsWith("image/"))) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: "Unit photos must be image files." });
    }
    if (imageOnlyCategories.has(parsed.data.category) && (!imageExtensions.has(extension) || !req.file.mimetype.startsWith("image/"))) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: `${parsed.data.category === "SKETCH_LAYOUT" ? "Project Sketch / Layout Plan" : parsed.data.category === "EXTERIOR_IMAGE" ? "Exterior Photos" : "Interior Photos"} accepts image files only.` });
    }
    if (parsed.data.category === "VIEW_360") {
      const isImage = imageExtensions.has(extension) && req.file.mimetype.startsWith("image/");
      const isVideo = [".mp4", ".webm", ".mov"].includes(extension) && req.file.mimetype.startsWith("video/");
      if (!isImage && !isVideo) {
        fs.unlink(req.file.path, () => {});
        return res.status(400).json({ error: "360° Project View accepts images or MP4, WebM, or MOV videos." });
      }
    }

    // Legal documents uploaded by a developer need admin verification before
    // they appear publicly. Admin uploads (and non-legal categories) go live
    // immediately.
    const isLegal = LEGAL_ASSET_CATEGORIES.includes(parsed.data.category);
    const verified = !isLegal || req.user!.role === "ADMIN";

    // Shrink oversized photos in place before recording their size (best-effort;
    // a non-image or any failure leaves the original file untouched). The file
    // path, name and URL are unchanged, so nothing downstream is affected.
    const optimizedSize = await optimizeUploadedImage(req.file.path, req.file.mimetype);
    // Generate a small thumbnail sibling so listing/search cards load a light
    // preview instead of the full image. Best-effort; the card falls back to
    // the full image if a thumbnail is missing.
    await generateThumbnail(req.file.path, req.file.mimetype);

    const db = getDb();
    const [asset] = await db
      .insert(projectAssets)
      .values({
        projectId: project._id,
        unitId: parsed.data.unitId ?? null,
        category: parsed.data.category,
        mediaSource: parsed.data.mediaSource ?? "UNSPECIFIED",
        title: parsed.data.title,
        description: parsed.data.description,
        fileUrl: assetFileUrl(req.file.filename),
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: optimizedSize,
        uploadedBy: req.user!.userId,
        verified,
      })
      .returning();

    // Auto-score gallery photos with AI vision so the best one becomes the cover.
    // Fire-and-forget — never blocks or fails the upload; unscored images just
    // fall back to the resolution heuristic in the cover queries.
    if (["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"].includes(parsed.data.category) && req.file.mimetype.startsWith("image/")) {
      const assetId = asset._id;
      const { path: filePath, mimetype } = req.file;
      void scoreImageFile(filePath, mimetype).then(async (score) => {
        if (score === null) return;
        try {
          await getDb().update(projectAssets).set({ aiScore: score }).where(eq(projectAssets._id, assetId));
        } catch {
          /* non-fatal */
        }
      });
    }

    res.status(201).json({
      asset: { ...asset, fileUrl: presentLegalAssetUrl(asset) },
      ...(isLegal && !verified
        ? { message: "Legal document uploaded — it will appear publicly after admin verification." }
        : {}),
    });
  },
);

// PATCH /api/presentation/:id/assets/:assetId/verify — admin verifies (or
// un-verifies) a legal document so it becomes publicly visible.
router.patch(
  "/:id/assets/:assetId/verify",
  authenticate,
  requireRole("ADMIN"),
  async (req: AuthedRequest, res) => {
    const project = await loadOwnedProject(req, res);
    if (!project) return;
    if (!isValidId(req.params.assetId)) return res.status(400).json({ error: "Invalid asset id" });

    const verified = req.body?.verified !== false; // default: verify
    const db = getDb();
    const [asset] = await db
      .update(projectAssets)
      .set({ verified })
      .where(and(eq(projectAssets._id, req.params.assetId), eq(projectAssets.projectId, project._id)))
      .returning();
    if (!asset) return res.status(404).json({ error: "Asset not found" });

    res.json({ asset: { ...asset, fileUrl: presentLegalAssetUrl(asset) } });
  },
);

// DELETE /api/presentation/:id/assets/:assetId
router.delete(
  "/:id/assets/:assetId",
  authenticate,
  requireRole("DEVELOPER", "ADMIN", "EMPLOYEE"),
  async (req: AuthedRequest, res) => {
    const project = await loadOwnedProject(req, res);
    if (!project) return;

    if (!isValidId(req.params.assetId)) return res.status(400).json({ error: "Invalid asset id" });
    const db = getDb();
    const [existingAsset] = await db.select().from(projectAssets)
      .where(and(eq(projectAssets._id, req.params.assetId), eq(projectAssets.projectId, project._id)))
      .limit(1);
    if (!existingAsset) return res.status(404).json({ error: "Asset not found" });
    if (req.user!.role === "EMPLOYEE" &&
        (existingAsset.category !== "GALLERY_IMAGE" || String(existingAsset.uploadedBy) !== req.user!.userId)) {
      return res.status(403).json({ error: "Employees may only remove gallery photos they uploaded to their own draft." });
    }
    const [asset] = await db.delete(projectAssets)
      .where(eq(projectAssets._id, existingAsset._id))
      .returning();
    if (!asset) return res.status(404).json({ error: "Asset not found" });

    // Best-effort disk cleanup; basename() guards against path traversal.
    const filename = path.basename(new URL(asset.fileUrl, "http://localhost").pathname);
    for (const directory of getUploadDirsForCleanup()) {
      fs.unlink(path.join(directory, filename), () => {});
    }

    res.json({ ok: true });
  },
);

// PUT /api/presentation/:id/info — structured details (type, amenities, security…)
const infoSchema = z.object({
  projectType: z.enum(PROJECT_TYPE_VALUES).optional(),
  amenities: z.array(z.string()).optional(),
  securityFeatures: z.array(z.string()).optional(),
  smartHomeFeatures: z.array(z.string()).optional(),
  fireSafetySystems: z.array(z.string()).optional(),
  greenBuildingFeatures: z.array(z.string()).optional(),
  connectivityNotes: z.string().optional(),
  constructionProgressNote: z.string().optional(),
  paymentPlans: z.array(z.string()).optional(),
  offers: z.string().optional(),
  nearbyAmenities: z
    .array(
      z.object({
        category: z.enum(["school", "hospital", "transit", "mall", "restaurant"]),
        name: z.string().trim().min(1, "Name required").max(120),
        distance: z.string().trim().max(40).default(""),
      }),
    )
    .max(60)
    .optional(),
});

router.put(
  "/:id/info",
  authenticate,
  requireRole("DEVELOPER", "ADMIN"),
  async (req: AuthedRequest, res) => {
    const project = await loadOwnedProject(req, res);
    if (!project) return;

    const parsed = infoSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: zodMessage(parsed.error), issues: parsed.error.flatten() });

    const { projectType, ...info } = parsed.data;
    const presentationInfo: PresentationInfo = { ...(project.presentationInfo ?? {}), ...info };

    const db = getDb();
    const [updated] = await db
      .update(projects)
      .set({
        presentationInfo,
        ...(projectType ? { projectType: projectType as ProjectType } : {}),
      })
      .where(eq(projects._id, project._id))
      .returning();

    res.json({ project: updated });
  },
);

export default router;
