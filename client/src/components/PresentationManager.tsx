import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { useAuthStore } from "@/store/authStore";
import { toast } from "sonner";
import { Upload, Trash2, FileText, Loader2, ExternalLink, Save, ShieldCheck, Clock, Map as MapIcon, ChevronDown, Images } from "lucide-react";
import { ASSET_SECTIONS, categoryLabel, type AssetSection } from "@/lib/assetCategories";
import { PROJECT_TYPE_OPTIONS } from "@/lib/projectTypes";
import type { Project, ProjectAsset } from "@/types";

/** Categories treated as legal documents — public only after admin verification. */
const LEGAL_CATEGORIES = ["APPROVAL_DOC", "APPROVAL_CERT"];
const MULTI_IMAGE_CATEGORIES = new Set(["GALLERY_IMAGE", "SKETCH_LAYOUT", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"]);
const MEDIA_SOURCE_CATEGORIES = new Set(["GALLERY_IMAGE", "GALLERY_VIDEO", "EXTERIOR_IMAGE", "INTERIOR_IMAGE", "RENDER_3D", "VIEW_360"]);
const IMAGE_FILE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"]);
const VIDEO_FILE_EXTENSIONS = new Set([".mp4", ".webm", ".mov"]);

function isImageFile(file: File): boolean {
  return IMAGE_FILE_EXTENSIONS.has(file.name.slice(file.name.lastIndexOf(".")).toLowerCase());
}

interface Props {
  project: Project;
  onProjectUpdated: (p: Project) => void;
}

const LIST_FIELDS = [
  ["amenities", "Amenities & Facilities", "Clubhouse, Swimming Pool, Gym, Kids Play Area…"],
  ["securityFeatures", "Security (Biometric / CCTV / Smart)", "Biometric entry, 24×7 CCTV surveillance, Boom barriers…"],
  ["smartHomeFeatures", "Smart Home Features", "Video door phone, App-controlled lighting, Smart locks…"],
  ["fireSafetySystems", "Fire Safety Systems", "Sprinklers, Smoke detectors, Fire exits on every floor…"],
  ["greenBuildingFeatures", "Green Building Features", "Rainwater harvesting, Solar panels, EV charging…"],
] as const;

type ListField = (typeof LIST_FIELDS)[number][0];


/** A clear reason for a failed upload, including the ones that never reach
 *  the app (the web server rejecting a large file, a timeout, no network). */
function uploadErrorMessage(err: any): string {
  const status = err?.response?.status;
  const serverMsg = err?.response?.data?.error;
  if (serverMsg) return serverMsg;
  if (status === 413) return "The server rejected this file as too large. Its upload limit (nginx client_max_body_size) needs to be raised to at least 60 MB.";
  if (status === 502 || status === 504) return "The server took too long to receive this file. Try again, or compress the video to make it smaller.";
  if (err?.code === "ECONNABORTED" || err?.code === "ERR_NETWORK") return "Network problem while uploading — check your connection and try again.";
  return status ? `Upload failed (error ${status}).` : "Upload failed — no response from the server.";
}

interface AssetUploadSectionProps {
  section: AssetSection;
  assetCount: number;
  isAdmin: boolean;
  onUpload: (
    category: string,
    title: string,
    files: File[],
    mediaSource: "ACTUAL" | "SAMPLE",
    onProgress: (index: number, percent: number) => void,
  ) => Promise<File[]>;
}

function AssetUploadSection({ section, assetCount, isAdmin, onUpload }: AssetUploadSectionProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useState(section.categories[0].value);
  const [mediaSource, setMediaSource] = useState<"ACTUAL" | "SAMPLE">(section.categories[0].value === "RENDER_3D" ? "SAMPLE" : "ACTUAL");
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [uploadIndex, setUploadIndex] = useState(0);
  const allowsMultipleImages = MULTI_IMAGE_CATEGORIES.has(category);
  const allowsMultipleMedia = category === "VIEW_360";
  const isBrochurePdf = category === "BROCHURE" || category === "PROJECT_LAYOUT_PDF";
  const isImageOnly = ["SKETCH_LAYOUT", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"].includes(category);

  const accept = isBrochurePdf
    ? ".pdf,application/pdf"
    : isImageOnly || allowsMultipleImages
      ? ".jpg,.jpeg,.png,.webp,.gif,.svg,image/*"
      : allowsMultipleMedia
        ? ".jpg,.jpeg,.png,.webp,.gif,.svg,.mp4,.webm,.mov,image/*,video/*"
        : ".pdf,.jpg,.jpeg,.png,.webp,.gif,.svg,.mp4,.webm,.mov,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.dwg,.dxf,.zip";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!files.length || uploading) return;
    setUploading(true);
    setUploadPct(0);
    setUploadIndex(0);
    try {
      const remaining = await onUpload(category, title, files, mediaSource, (index, percent) => {
        setUploadIndex(index);
        setUploadPct(percent);
      });
      setFiles(remaining);
      if (!remaining.length) setTitle("");
      if (fileRef.current) fileRef.current.value = "";
    } finally {
      setUploading(false);
      setUploadIndex(0);
    }
  }

  return (
    <details className="group rounded-xl border border-white/10 glass">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-blue-500/10 text-blue-300">
          <Images size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-white">{section.title}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">{section.description}</span>
        </span>
        <span className="shrink-0 rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-muted-foreground">
          {assetCount} {assetCount === 1 ? "file" : "files"}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-blue-300">
          <Upload size={13} /> Add files
        </span>
        <ChevronDown size={15} className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>

      <form onSubmit={submit} className="border-t border-white/10 p-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <Label className="text-foreground/90">Asset type</Label>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setMediaSource(e.target.value === "RENDER_3D" ? "SAMPLE" : "ACTUAL");
                setFiles([]);
                if (fileRef.current) fileRef.current.value = "";
              }}
              className="mt-1 h-9 w-full rounded-lg border border-white/15 bg-card px-3 text-sm text-white outline-none focus:border-blue-500"
            >
              {section.categories.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </div>
          <div>
            <Label className="text-foreground/90">Title <span className="text-muted-foreground">(optional)</span></Label>
            <Input
              placeholder="Defaults to each file name"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="border-white/15 bg-card text-white"
            />
          </div>
          <div>
            <Label className="text-foreground/90">Files</Label>
            <label className="mt-1 flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-white/20 px-3 text-sm text-muted-foreground transition-colors hover:border-blue-500/50 hover:text-blue-300">
              <Upload size={14} className="shrink-0" />
              <span className="truncate">
                {files.length > 1 ? `${files.length} files selected` : files[0]?.name ?? "Choose files"}
              </span>
              <input
                ref={fileRef}
                type="file"
                multiple={allowsMultipleImages || allowsMultipleMedia}
                accept={accept}
                className="sr-only"
                onChange={(e) => {
                  const selected = Array.from(e.target.files ?? []);
                  const oversized = selected.filter((file) => file.size > 50 * 1024 * 1024);
                  if (oversized.length) {
                    toast.error(`Each file must be 50 MB or smaller: ${oversized.map((file) => file.name).join(", ")}`);
                    e.target.value = "";
                    return;
                  }
                  if (isBrochurePdf && selected.some((file) => !file.name.toLowerCase().endsWith(".pdf"))) {
                    toast.error("Brochures and project layout documents accept PDF files only.");
                    e.target.value = "";
                    return;
                  }
                  if (category === "BROCHURE" && selected.some((file) => file.size > 20 * 1024 * 1024)) {
                    toast.error("Each brochure PDF must be 20 MB or smaller.");
                    e.target.value = "";
                    return;
                  }
                  if (isImageOnly && selected.some((file) => !isImageFile(file))) {
                    toast.error("Choose image files for this photo or layout section.");
                    e.target.value = "";
                    return;
                  }
                  if (allowsMultipleMedia && selected.some((file) => {
                    const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
                    return !IMAGE_FILE_EXTENSIONS.has(ext) && !VIDEO_FILE_EXTENSIONS.has(ext);
                  })) {
                    toast.error("360° views accept images and MP4, WebM, or MOV videos.");
                    e.target.value = "";
                    return;
                  }
                  if (allowsMultipleImages && selected.some((file) => !isImageFile(file))) {
                    toast.error("Choose image files for multi-photo uploads.");
                    e.target.value = "";
                    return;
                  }
                  setFiles(selected);
                }}
              />
            </label>
          </div>
          {MEDIA_SOURCE_CATEGORIES.has(category) && <div>
            <Label className="text-foreground/90">Photo / media source</Label>
            <select value={mediaSource} onChange={(event) => setMediaSource(event.target.value as "ACTUAL" | "SAMPLE")} className="mt-1 h-9 w-full rounded-lg border border-white/15 bg-card px-3 text-sm text-white outline-none focus:border-blue-500">
              <option value="ACTUAL">Actual property photos / footage</option>
              <option value="SAMPLE">Illustrative render / sample</option>
            </select>
          </div>}
        </div>
        {MEDIA_SOURCE_CATEGORIES.has(category) && <p className="mt-2 text-[11px] text-muted-foreground">Label media honestly so buyers can tell completed property photos from proposed or sample visuals.</p>}
        <p className="mt-2 text-[11px] text-muted-foreground">
          {allowsMultipleImages
            ? "Select multiple images together. Each file can be up to 50 MB."
            : allowsMultipleMedia
              ? "Upload one or more 360° images or walkthrough videos, up to 50 MB each."
            : isBrochurePdf
              ? category === "BROCHURE" ? "PDF only, up to 20 MB." : "PDF only, up to 50 MB."
                : "One file per upload. Images, PDF, video, office documents, and CAD files are supported up to 50 MB."}
        </p>
        {LEGAL_CATEGORIES.includes(category) && !isAdmin && (
          <p className="mt-1 text-[11px] text-amber-300">
            Legal documents appear publicly only after a Truvi admin verifies them.
          </p>
        )}
        <Button type="submit" size="sm" className="mt-3" disabled={uploading || !files.length}>
          {uploading ? (
            <><Loader2 size={13} className="mr-1.5 animate-spin" />Uploading {files.length > 1 ? `${uploadIndex} of ${files.length}` : "file"}… {uploadPct}%</>
          ) : files.length > 1 ? `Upload ${files.length} files` : "Upload file"}
        </Button>
      </form>
    </details>
  );
}

export default function PresentationManager({ project, onProjectUpdated }: Props) {
  const isAdmin = useAuthStore((s) => s.user?.role) === "ADMIN";
  const [assets, setAssets] = useState<ProjectAsset[]>([]);
  const [savingInfo, setSavingInfo] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [planningId, setPlanningId] = useState<string | null>(null);

  // Make an uploaded image the project's Master Plan → "View in 3D" then shows
  // the real layout as an interactive board instead of the generated township.
  async function setAsMasterPlan(asset: ProjectAsset) {
    setPlanningId(asset._id);
    try {
      await api.patch(`/projects/${project._id}`, { masterPlanUrl: asset.fileUrl });
      onProjectUpdated({ ...project, masterPlanUrl: asset.fileUrl });
      toast.success("Set as Master Plan — 'View in 3D' now uses this layout");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Could not set master plan");
    } finally {
      setPlanningId(null);
    }
  }
  // Info form
  const [projectType, setProjectType] = useState(project.projectType ?? "");
  const [lists, setLists] = useState<Record<ListField, string>>(() => {
    const init = {} as Record<ListField, string>;
    for (const [field] of LIST_FIELDS) {
      init[field] = (project.presentationInfo?.[field] ?? []).join(", ");
    }
    return init;
  });
  const [connectivity, setConnectivity] = useState(project.presentationInfo?.connectivityNotes ?? "");
  const [progressNote, setProgressNote] = useState(project.presentationInfo?.constructionProgressNote ?? "");
  // One plan per LINE (not comma-separated): Indian prices contain commas
  // (₹1,499 / ₹14,999) which would otherwise split a single plan into two.
  const [paymentPlans, setPaymentPlans] = useState((project.presentationInfo?.paymentPlans ?? []).join("\n"));
  const [offers, setOffers] = useState(project.presentationInfo?.offers ?? "");

  useEffect(() => {
    api
      .get(`/presentation/${project._id}`)
      .then((res) => setAssets(res.data.assets))
      .catch(() => {});
  }, [project._id]);

  async function uploadSectionAssets(
    category: string,
    title: string,
    files: File[],
    mediaSource: "ACTUAL" | "SAMPLE",
    onProgress: (index: number, percent: number) => void,
  ): Promise<File[]> {
    const uploaded: ProjectAsset[] = [];
    const failed: { file: File; error: string }[] = [];
    let successMessage = "";
    for (const [index, file] of files.entries()) {
      const form = new FormData();
      const fileTitle = title.trim();
      const fileBaseName = file.name.replace(/\.[^.]+$/, "");
      form.append("file", file);
      form.append("category", category);
      if (MEDIA_SOURCE_CATEGORIES.has(category)) form.append("mediaSource", mediaSource);
      form.append("title", files.length > 1 && fileTitle ? `${fileTitle} — ${fileBaseName}` : fileTitle || fileBaseName);
      try {
        const res = await api.post(`/presentation/${project._id}/assets`, form, {
          headers: { "Content-Type": "multipart/form-data" },
          onUploadProgress: (ev) => {
            if (ev.total) onProgress(index + 1, Math.round(((index + ev.loaded / ev.total) / files.length) * 100));
          },
        });
        uploaded.push(res.data.asset);
        successMessage = res.data.message || successMessage;
      } catch (err: any) {
        failed.push({ file, error: uploadErrorMessage(err) });
      }
      if (index === files.length - 1) onProgress(index + 1, 100);
    }

    if (uploaded.length) setAssets((prev) => [...uploaded.reverse(), ...prev]);
    if (failed.length) {
      const details = failed.map(({ file, error }) => `${file.name}: ${error}`).join("; ");
      toast.error(`Uploaded ${uploaded.length} of ${files.length}. ${details}`);
    } else {
      toast.success(uploaded.length === 1 ? successMessage || "Asset uploaded" : `${uploaded.length} files uploaded`);
    }
    return failed.map(({ file }) => file);
  }

  async function verifyAsset(asset: ProjectAsset, verified: boolean) {
    setVerifyingId(asset._id);
    try {
      const res = await api.patch(`/presentation/${project._id}/assets/${asset._id}/verify`, { verified });
      setAssets((prev) => prev.map((a) => (a._id === asset._id ? res.data.asset : a)));
      toast.success(verified ? "Document verified — now public" : "Verification removed");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update verification");
    } finally {
      setVerifyingId(null);
    }
  }

  async function deleteAsset(asset: ProjectAsset) {
    if (!confirm(`Delete "${asset.title}"?`)) return;
    setDeletingId(asset._id);
    try {
      await api.delete(`/presentation/${project._id}/assets/${asset._id}`);
      setAssets((prev) => prev.filter((a) => a._id !== asset._id));
      toast.success("Asset deleted");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Delete failed");
    } finally {
      setDeletingId(null);
    }
  }

  async function saveInfo() {
    setSavingInfo(true);
    try {
      const payload: Record<string, unknown> = {
        connectivityNotes: connectivity,
        constructionProgressNote: progressNote,
        paymentPlans: paymentPlans.split("\n").map((s) => s.trim()).filter(Boolean),
        offers,
      };
      if (projectType) payload.projectType = projectType;
      for (const [field] of LIST_FIELDS) {
        payload[field] = lists[field]
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      }
      const res = await api.put(`/presentation/${project._id}/info`, payload);
      onProjectUpdated(res.data.project);
      toast.success("Presentation details saved");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Save failed");
    } finally {
      setSavingInfo(false);
    }
  }

  return (
    <section className="mt-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-medium">Presentation & Technical Information</h2>
        <Link
          to={`/projects/${project._id}/presentation`}
          className="inline-flex items-center gap-1.5 text-sm text-blue-400 hover:underline"
        >
          Preview public presentation <ExternalLink size={13} />
        </Link>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Everything a buyer sees on your project's digital showcase: plans, drawings, 3D views, gallery,
        documents, security systems, and amenities.
      </p>

      {/* ── Structured details ── */}
      <div className="mt-4 rounded-lg border border-white/10 glass p-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label className="text-foreground/90">Project Type</Label>
            <select
              value={projectType}
              onChange={(e) => setProjectType(e.target.value)}
              className="mt-1 h-9 w-full rounded-lg border border-white/15 bg-card px-3 text-sm text-white outline-none focus:border-blue-500"
            >
              <option value="">— Select —</option>
              {PROJECT_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.emoji} {o.label}</option>
              ))}
            </select>
          </div>
          <div>
            <Label className="text-foreground/90">Location & Connectivity Notes</Label>
            <Input
              placeholder="5 min from metro, 20 min from airport…"
              value={connectivity}
              onChange={(e) => setConnectivity(e.target.value)}
              className="border-white/15 bg-card text-white"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {LIST_FIELDS.map(([field, label, placeholder]) => (
            <div key={field}>
              <Label className="text-foreground/90">{label} <span className="text-muted-foreground">(comma-separated)</span></Label>
              <Input
                placeholder={placeholder}
                value={lists[field]}
                onChange={(e) => setLists((prev) => ({ ...prev, [field]: e.target.value }))}
                className="border-white/15 bg-card text-white"
              />
            </div>
          ))}
          <div>
            <Label className="text-foreground/90">Latest Construction Progress Note</Label>
            <Input
              placeholder="Tower A slab work complete, finishing underway…"
              value={progressNote}
              onChange={(e) => setProgressNote(e.target.value)}
              className="border-white/15 bg-card text-white"
            />
          </div>
          <div>
            <Label className="text-foreground/90">Payment Plans <span className="text-muted-foreground">(one per line)</span></Label>
            <textarea
              rows={4}
              placeholder={"A: (Within 60 Days) — ₹1,499/sq.yd\nB: (Within 90 Days) — ₹1,599/sq.yd\nC: (Within 120 Days) — ₹1,699/sq.yd"}
              value={paymentPlans}
              onChange={(e) => setPaymentPlans(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-card px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <Label className="text-foreground/90">Offers</Label>
            <Input
              placeholder="No floor-rise till 5th floor, Free modular kitchen, ₹1L off this month…"
              value={offers}
              onChange={(e) => setOffers(e.target.value)}
              className="border-white/15 bg-card text-white"
            />
          </div>
        </div>

        <Button size="sm" onClick={saveInfo} disabled={savingInfo}>
          {savingInfo ? <Loader2 size={13} className="animate-spin mr-1.5" /> : <Save size={13} className="mr-1.5" />}
          Save Details
        </Button>
      </div>

      {/* ── Structured uploads ── */}
      <div className="mt-5">
        <div className="mb-3">
          <h3 className="text-sm font-medium text-white">Project media &amp; documents</h3>
          <p className="mt-1 text-xs text-muted-foreground">Choose a section to upload files directly into the right part of the listing.</p>
        </div>
        <div className="space-y-2">
          {ASSET_SECTIONS.map((section) => (
            <AssetUploadSection
              key={section.key}
              section={section}
              assetCount={assets.filter((asset) => section.categories.some((item) => item.value === asset.category)).length}
              isAdmin={isAdmin}
              onUpload={uploadSectionAssets}
            />
          ))}
        </div>
      </div>

      {/* ── Grouped asset library ── */}
      <div className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-white">Uploaded project library</h3>
            <p className="mt-1 text-xs text-muted-foreground">Files are grouped by listing section so they are easy to review and manage.</p>
          </div>
          <span className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-muted-foreground">{assets.length} total</span>
        </div>
        <div className="space-y-2">
          {ASSET_SECTIONS.map((section) => {
            const sectionAssets = assets.filter((asset) => section.categories.some((item) => item.value === asset.category));
            if (!sectionAssets.length) return null;
            return (
              <details key={section.key} className="group rounded-xl border border-white/10 glass">
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1 text-sm font-medium text-white">{section.title}</span>
                  <span className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] text-muted-foreground">{sectionAssets.length}</span>
                  <ChevronDown size={15} className="text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="space-y-2 border-t border-white/10 p-3">
                  {sectionAssets.map((asset) => (
          <div key={asset._id} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-black/10 px-4 py-2.5">
            {asset.mimeType.startsWith("image/") ? (
              <img src={asset.fileUrl} alt="" className="size-10 rounded-md object-cover shrink-0" />
            ) : (
              <FileText size={18} className="text-blue-400 shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm text-white truncate">{asset.title}</p>
              <p className="text-[11px] text-muted-foreground truncate">
                {categoryLabel(asset.category)} · {asset.fileName}
              </p>
            </div>
            {LEGAL_CATEGORIES.includes(asset.category) && (
              asset.verified ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-green-800 bg-green-900/40 px-2 py-0.5 text-[10px] font-medium text-green-400">
                  <ShieldCheck size={10} /> Verified
                </span>
              ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-700 bg-amber-900/40 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                  <Clock size={10} /> Pending admin verification
                </span>
              )
            )}
            {isAdmin && LEGAL_CATEGORIES.includes(asset.category) && (
              <Button
                size="sm"
                variant={asset.verified ? "outline" : "primary"}
                disabled={verifyingId === asset._id}
                onClick={() => verifyAsset(asset, !asset.verified)}
                className="shrink-0"
              >
                {verifyingId === asset._id ? "…" : asset.verified ? "Unverify" : "Verify"}
              </Button>
            )}
            {asset.mimeType.startsWith("image/") && ["MASTER_PLAN", "SITE_PLAN", "SKETCH_LAYOUT", "FLOOR_PLAN", "LOCATION_MAP"].includes(asset.category) && (
              project.masterPlanUrl === asset.fileUrl ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-300" title="This image is the 3D master plan">
                  <MapIcon size={11} /> Master Plan
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={planningId === asset._id}
                  onClick={() => setAsMasterPlan(asset)}
                  className="shrink-0"
                  title="Use this layout image as the interactive 3D master plan"
                >
                  {planningId === asset._id ? "…" : <><MapIcon size={12} className="mr-1" /> Set as Master Plan</>}
                </Button>
              )
            )}
            <a href={asset.fileUrl} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-white shrink-0" title="Open">
              <ExternalLink size={14} />
            </a>
            <button
              onClick={() => deleteAsset(asset)}
              disabled={deletingId === asset._id}
              className="text-red-400/70 hover:text-red-400 shrink-0"
              title="Delete"
            >
              {deletingId === asset._id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            </button>
          </div>
                  ))}
                </div>
              </details>
            );
          })}
          {assets.length === 0 && (
            <p className="rounded-lg border border-dashed border-white/10 p-6 text-center text-sm text-muted-foreground">No presentation assets uploaded yet.</p>
          )}
        </div>
      </div>
    </section>
  );
}
