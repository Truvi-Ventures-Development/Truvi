import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { api } from "@/lib/api";
import { Badge, Input, Label } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { formatINR } from "@/lib/utils";
import { isApprovalEvidenceVerified } from "@/lib/approvalEvidence";
import { useSocketEvent } from "@/lib/socket";
import { toast } from "sonner";
import TrustScoreWidget from "@/components/TrustScoreWidget";
import LegalRiskCard from "@/components/LegalRiskCard";
import PriceFairnessMeter from "@/components/PriceFairnessMeter";
import NearbyAmenities from "@/components/NearbyAmenities";
import FloodRiskCard from "@/components/FloodRiskCard";
import CrimeIndexCard from "@/components/CrimeIndexCard";
import FutureAppreciationCard from "@/components/FutureAppreciationCard";
import OwnerHistoryCard from "@/components/OwnerHistoryCard";
import ReraDetailsCard from "@/components/ReraDetailsCard";
import PresentationManager from "@/components/PresentationManager";
import PlotLayoutMap from "@/components/PlotLayoutMap";
import ProjectDetailsEditor from "@/components/ProjectDetailsEditor";
import ProjectProgressEditor from "@/components/ProjectProgressEditor";
import LegalDocsManager from "@/components/LegalDocsManager";
import ProjectSubmitBanner from "@/components/ProjectSubmitBanner";
import ProjectAvailabilityControl from "@/components/ProjectAvailabilityControl";
import type { Project, Unit, Lead } from "@/types";

interface PropertyField {
  key: string;
  label: string;
  scope: "PROJECT" | "UNIT";
  type: "text" | "textarea" | "number" | "boolean" | "date" | "select";
  unit?: string;
  options?: string[];
}
interface PropertyCatalogue {
  categories: Array<{ id: string; label: string; projectType: string; subcategories: Array<{ id: string; minUnitPhotos: number; fields: PropertyField[] }> }>;
  sharedFields: PropertyField[];
  mediaGuidelines?: { imageMaxBytes: number; maximumImagesPerGallery: number; minimumImageWidth: number; minimumImageHeight: number };
}

function UnitAttributeFields({ fields, value, onChange }: {
  fields: PropertyField[];
  value: Record<string, unknown>;
  onChange: (key: string, nextValue: unknown) => void;
}) {
  if (!fields.length) return null;
  return <div className="grid gap-3 border-t border-white/10 pt-3 sm:grid-cols-2">
    {fields.map((field) => <label key={field.key} className="space-y-1 text-xs text-muted-foreground">
      <span>{field.label}{field.unit ? ` (${field.unit})` : ""}</span>
      {field.type === "boolean" ? <span className="flex h-9 items-center gap-2 rounded-lg border border-white/10 px-2 text-foreground">
        <input type="checkbox" checked={value[field.key] === true} onChange={(event) => onChange(field.key, event.target.checked)} /> Yes
      </span> : field.type === "select" ? <select value={String(value[field.key] ?? "")} onChange={(event) => onChange(field.key, event.target.value || undefined)} className="h-9 w-full rounded-lg border border-white/15 bg-card px-2 text-foreground">
        <option value="">Select</option>{(field.options ?? []).map((option) => <option key={option}>{option}</option>)}
      </select> : field.type === "textarea" ? <textarea value={String(value[field.key] ?? "")} onChange={(event) => onChange(field.key, event.target.value || undefined)} className="min-h-16 w-full rounded-lg border border-white/15 bg-card px-2 py-1 text-foreground" /> : <Input type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"} min={field.type === "number" ? "0" : undefined} value={String(value[field.key] ?? "")} onChange={(event) => onChange(field.key, field.type === "number" ? (event.target.value ? Number(event.target.value) : undefined) : event.target.value || undefined)} className="h-9 border-white/15 bg-card text-white" />}
    </label>)}
  </div>;
}

const STATUS_VARIANT: Record<string, "success" | "warning" | "info" | "danger"> = {
  AVAILABLE: "success",
  LOCKED: "warning",
  RESERVED: "info",
  SOLD: "danger",
};

const LEAD_STAGES: Lead["stage"][] = [
  "GENERATED", "ASSIGNED", "CONTACTED", "SITE_VISIT", "NEGOTIATION", "BOOKING", "REGISTRATION", "LOST",
];

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [units, setUnits] = useState<Unit[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [buyerCrmLeadCount, setBuyerCrmLeadCount] = useState(0);
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [unitForm, setUnitForm] = useState({ unitNumber: "", type: "", areaSqft: "", plotSize: "", price: "", propertyDetails: {} as Record<string, unknown> });
  const [catalogue, setCatalogue] = useState<PropertyCatalogue | null>(null);
  const [projectDetails, setProjectDetails] = useState<Record<string, unknown>>({});
  const [savingProjectDetails, setSavingProjectDetails] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function load() {
    const [projectRes, leadsRes, leadSummaryRes] = await Promise.all([
      api.get(`/projects/${id}`),
      api.get("/leads", { params: { projectId: id } }),
      api.get("/projects/lead-summary").catch(() => ({ data: { projects: [] } })),
    ]);
    setProject(projectRes.data.project);
    setProjectDetails(projectRes.data.project.propertyDetails ?? {});
    setUnits(projectRes.data.units);
    setLeads(leadsRes.data.leads);
    const summary = (leadSummaryRes.data.projects ?? []).find((item: { projectId: string }) => item.projectId === id);
    setBuyerCrmLeadCount(summary?.entries?.filter((entry: { kind: string }) => entry.kind === "BUYER_CRM").length ?? 0);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    api.get("/projects/property-catalog").then(({ data }) => setCatalogue(data)).catch(() => {});
  }, []);

  // When arriving from the "Edit" button (…/projects/:id#edit-project), scroll
  // the details editor into view once, after the project has loaded.
  const scrolledRef = useRef(false);
  useEffect(() => {
    if (project && !scrolledRef.current && window.location.hash === "#edit-project") {
      scrolledRef.current = true;
      setTimeout(() => document.getElementById("edit-project")?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    }
  }, [project]);

  // Real-time: a CP locking a unit anywhere reflects here instantly.
  useSocketEvent<{ projectId: string; unit: Unit }>("unit:update", (payload) => {
    if (payload.projectId !== id) return;
    setUnits((prev) => {
      const exists = prev.some((u) => u._id === payload.unit._id);
      return exists ? prev.map((u) => (u._id === payload.unit._id ? payload.unit : u)) : [...prev, payload.unit];
    });
  });

  async function addUnit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post("/units", {
        projectId: id,
        unitNumber: unitForm.unitNumber,
        type: unitForm.type,
        areaSqft: Number(unitForm.areaSqft),
        plotSize: unitForm.plotSize.trim() || undefined,
        price: Number(unitForm.price),
        propertyDetails: unitForm.propertyDetails,
      });
      toast.success("Unit added");
      setUnitForm({ unitNumber: "", type: "", areaSqft: "", plotSize: "", price: "", propertyDetails: {} });
      setShowAddUnit(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to add unit");
    }
  }

  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [unitEdit, setUnitEdit] = useState({ unitNumber: "", type: "", areaSqft: "", plotSize: "", price: "", propertyDetails: {} as Record<string, unknown> });
  const [savingUnit, setSavingUnit] = useState(false);
  const [uploadingUnitPhotos, setUploadingUnitPhotos] = useState(false);
  const [unitPhotoSource, setUnitPhotoSource] = useState<"ACTUAL" | "SAMPLE">("ACTUAL");

  function startEditUnit(u: Unit) {
    setEditingUnitId(u._id);
    setUnitEdit({ unitNumber: u.unitNumber, type: u.type, areaSqft: String(u.areaSqft), plotSize: u.plotSize ?? "", price: String(u.price), propertyDetails: u.propertyDetails ?? {} });
  }

  async function saveUnitEdit(u: Unit) {
    const areaNum = Number(unitEdit.areaSqft);
    const priceNum = Number(unitEdit.price);
    if (!unitEdit.unitNumber.trim() || !unitEdit.type.trim() || !(areaNum > 0) || !(priceNum > 0)) {
      toast.error("Fill unit no., type, a positive area and price");
      return;
    }
    setSavingUnit(true);
    try {
      const res = await api.patch(`/units/${u._id}`, {
        unitNumber: unitEdit.unitNumber.trim(),
        type: unitEdit.type.trim(),
        areaSqft: areaNum,
        plotSize: unitEdit.plotSize.trim() || null,
        price: priceNum,
        propertyDetails: unitEdit.propertyDetails,
      });
      setUnits((prev) => prev.map((x) => (x._id === u._id ? res.data.unit : x)));
      setEditingUnitId(null);
      toast.success("Unit updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update unit");
    } finally {
      setSavingUnit(false);
    }
  }

  async function uploadUnitPhotos(unit: Unit, files: FileList | null) {
    const selected = Array.from(files ?? []);
    if (!selected.length || uploadingUnitPhotos) return;
    const imageLimit = catalogue?.mediaGuidelines?.imageMaxBytes ?? 10 * 1024 * 1024;
    const invalid = selected.filter((file) => !/^image\//.test(file.type) || file.size > imageLimit);
    if (invalid.length) {
      toast.error(`Choose image files up to ${Math.round(imageLimit / (1024 * 1024))} MB each.`);
      return;
    }
    setUploadingUnitPhotos(true);
    let uploaded = 0;
    try {
      for (const file of selected) {
        const form = new FormData();
        form.append("file", file);
        form.append("category", "GALLERY_IMAGE");
        form.append("title", `${unit.unitNumber} — ${file.name.replace(/\.[^.]+$/, "")}`);
        form.append("unitId", unit._id);
        form.append("mediaSource", unitPhotoSource);
        await api.post(`/presentation/${project?._id}/assets`, form, { headers: { "Content-Type": "multipart/form-data" } });
        uploaded += 1;
      }
      toast.success(`${uploaded} unit ${uploaded === 1 ? "photo" : "photos"} uploaded`);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || `Uploaded ${uploaded} of ${selected.length} photos.`);
      await load();
    } finally {
      setUploadingUnitPhotos(false);
    }
  }

  async function saveProjectDetails() {
    if (!project) return;
    setSavingProjectDetails(true);
    try {
      const res = await api.patch(`/projects/${project._id}`, { propertyDetails: projectDetails });
      setProject((current) => current ? { ...current, ...res.data.project, propertyDetails: res.data.project.propertyDetails ?? projectDetails } : current);
      toast.success("Project facts saved");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Could not save project facts");
    } finally {
      setSavingProjectDetails(false);
    }
  }

  async function setUnitStatus(unit: Unit, status: "AVAILABLE" | "RESERVED" | "SOLD") {
    if (status === "SOLD" && !window.confirm(`Mark ${unit.unitNumber} as SOLD OUT?`)) return;
    try {
      const res = await api.patch(`/units/${unit._id}`, { status });
      setUnits((prev) => prev.map((u) => (u._id === unit._id ? res.data.unit : u)));
      toast.success(
        `${unit.unitNumber} → ${status === "RESERVED" ? "Blocked" : status === "AVAILABLE" ? "Available" : "Sold out"}`
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update unit");
    }
  }

  async function uploadBrochure(file: File) {
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploadRes = await api.post("/uploads", formData, { headers: { "Content-Type": "multipart/form-data" } });
      await api.patch(`/projects/${id}`, { brochureUrl: uploadRes.data.url });
      toast.success("Brochure uploaded and linked to this project");
      load();
    } catch {
      toast.error("Upload failed");
    } finally {
      setUploading(false);
    }
  }

  // Upload the project's 2D site plan / master layout — it becomes the 3D map
  // shown to buyers on the project's 3D view (each plot is overlaid live from
  // the units below, green = available, red = booked).
  const [uploadingMap, setUploadingMap] = useState(false);
  async function uploadMasterPlan(file: File) {
    setUploadingMap(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const uploadRes = await api.post("/uploads", formData, { headers: { "Content-Type": "multipart/form-data" } });
      await api.patch(`/projects/${id}`, { masterPlanUrl: uploadRes.data.url });
      toast.success("Layout uploaded — it's now the 3D map for this project");
      load();
    } catch {
      toast.error("Layout upload failed");
    } finally {
      setUploadingMap(false);
    }
  }
  // Save a plot marker's position on the layout (fractions 0–1). Optimistic.
  async function savePlotPosition(unitId: string, x: number, y: number) {
    setUnits((prev) => prev.map((u) => (u._id === unitId ? { ...u, mapX: x, mapY: y } : u)));
    try {
      await api.patch(`/units/${unitId}`, { mapX: x, mapY: y });
    } catch {
      toast.error("Couldn't save plot position");
      load();
    }
  }

  async function removeMasterPlan() {
    if (!confirm("Remove the uploaded layout? The 3D map will fall back to the auto-generated plot view.")) return;
    try {
      await api.patch(`/projects/${id}`, { masterPlanUrl: "" });
      toast.success("Layout removed");
      load();
    } catch {
      toast.error("Failed to remove layout");
    }
  }

  if (!project) return <div className="min-h-screen p-10 text-white">Loading…</div>;

  const category = catalogue?.categories.find((item) => item.id === project.projectType)
    ?? catalogue?.categories.find((item) => item.projectType === project.projectType)
    ?? (["APARTMENT", "VILLA", "PLOTTED"].includes(project.projectType ?? "")
      ? catalogue?.categories.find((item) => item.id === "RESIDENTIAL") : undefined);
  const subcategoryId = project.subcategory ?? (project.projectType === "APARTMENT" ? "APARTMENTS" : project.projectType === "VILLA" ? "VILLAS" : project.projectType === "PLOTTED" ? "RESIDENTIAL_PLOTS" : undefined);
  const unitSubcategory = category?.subcategories.find((item) => item.id === subcategoryId);
  const unitFields = [...(catalogue?.sharedFields ?? []), ...(unitSubcategory?.fields ?? [])]
    .filter((field, index, fields) => field.scope === "UNIT" && fields.findIndex((item) => item.key === field.key && item.scope === field.scope) === index);
  const projectFields = [...(catalogue?.sharedFields ?? []), ...(unitSubcategory?.fields ?? [])]
    .filter((field, index, fields) => field.scope === "PROJECT" && field.key !== "amenities" && fields.findIndex((other) => other.key === field.key) === index);
  const unitPhotoMinimum = unitSubcategory?.minUnitPhotos ?? 3;
  function updateUnitDetails(target: "add" | "edit", key: string, value: unknown) {
    const update = <T extends { propertyDetails: Record<string, unknown> }>(current: T): T => {
      const propertyDetails = { ...current.propertyDetails };
      if (value === undefined || value === "") delete propertyDetails[key];
      else propertyDetails[key] = value;
      return { ...current, propertyDetails };
    };
    if (target === "add") setUnitForm(update);
    else setUnitEdit(update);
  }

  const trustScore = project.trustScore ?? null;
  const legalRisk = project.legalRiskLevel ?? null;
  const floodRisk = project.floodRiskLevel ?? null;
  const crimeIndex = project.crimeIndexLevel ?? null;
  const ownerHistory = project.ownerHistory ?? [];
  const approvalAuthority = project.approvalAuthority ?? "RERA";
  const reraInfo = {
    approvalAuthority,
    reraNumber: project.reraNumber ?? "",
    reraStatus: project.reraStatus ?? ("NOT_REGISTERED" as const),
    reraValidityDate: project.reraValidityDate ?? null,
    reraExemptionVerified: project.verificationDetails?.reraExemptionVerified === true && Boolean(project.verificationDetails?.reraExemptionBasis?.trim()),
    reraExemptionBasis: project.verificationDetails?.reraExemptionBasis,
    verificationSource: project.verificationDetails?.verificationSource ?? "",
    lastVerifiedAt: project.verificationDetails?.lastVerifiedAt ?? null,
    verified: isApprovalEvidenceVerified(project),
  };

  return (
    <main className="min-h-screen p-6 text-white md:p-10">
      <h1 className="text-2xl font-semibold">{project.name}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {project.location}, {project.city} ·{" "}
        <Badge variant={project.approvalStatus === "APPROVED" ? "success" : project.approvalStatus === "DRAFT" ? "default" : "warning"}>
          {project.approvalStatus === "PENDING" ? "IN REVIEW" : project.approvalStatus}
        </Badge>
      </p>
      <div className="mt-4">
        <ProjectAvailabilityControl project={project} onUpdated={setProject} />
      </div>

      {(project.approvalStatus === "DRAFT" || project.approvalStatus === "REJECTED") && (
        <ProjectSubmitBanner project={project} unitCount={units.length} onSubmitted={(p) => setProject((cur) => (cur ? { ...cur, approvalStatus: p.approvalStatus } : cur))} />
      )}

      <div className="mt-6 flex flex-wrap gap-4">
        <TrustScoreWidget score={trustScore} />
        <div className="w-full sm:w-72">
          <LegalRiskCard level={legalRisk} />
        </div>
        <div className="w-full sm:w-72">
          <FloodRiskCard level={floodRisk} />
        </div>
        <div className="w-full sm:w-72">
          <CrimeIndexCard level={crimeIndex} />
        </div>
        <div className="w-full sm:max-w-lg">
          <PriceFairnessMeter projectId={project._id} />
        </div>
        <div className="w-full sm:max-w-lg">
          <FutureAppreciationCard projectId={project._id} forecast={project.appreciationForecast} />
        </div>
        <div className="w-full sm:w-72">
          <OwnerHistoryCard owners={ownerHistory} />
        </div>
        <div className="w-full sm:w-72">
          <ReraDetailsCard info={reraInfo} />
        </div>
      </div>

      <div className="mt-6">
        <NearbyAmenities
          projectId={project._id}
          amenities={project.presentationInfo?.nearbyAmenities}
          editable
          onSaved={(nearbyAmenities) =>
            setProject((p) => (p ? { ...p, presentationInfo: { ...(p.presentationInfo ?? {}), nearbyAmenities } } : p))
          }
        />
      </div>

      {/* Editable commercial details: name/location/RERA/possession/contact/payment plans */}
      <div id="edit-project">
        <ProjectDetailsEditor project={project} onUpdated={setProject} />

        <ProjectProgressEditor project={project} onUpdated={setProject} />
      </div>

      {projectFields.length > 0 && <section className="mt-8 rounded-xl border border-white/10 glass p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">Property facts · {subcategoryId?.replaceAll("_", " ") ?? category?.label}</h2>
            <p className="mt-1 text-xs text-muted-foreground">Category-specific facts for this project. Public visibility follows each field’s account tier.</p>
          </div>
          <Button size="sm" onClick={saveProjectDetails} disabled={savingProjectDetails}>{savingProjectDetails ? "Saving…" : "Save property facts"}</Button>
        </div>
        <div className="mt-3">
          <UnitAttributeFields fields={projectFields} value={projectDetails} onChange={(key, value) => {
            setProjectDetails((current) => {
              const next = { ...current };
              if (value === undefined || value === "") delete next[key];
              else next[key] = value;
              return next;
            });
          }} />
        </div>
      </section>}

      <section className="mt-8">
        <h2 className="text-lg font-medium">Brochure / price list</h2>
        <label className="mt-2 inline-block cursor-pointer rounded-lg border border-white/15 glass px-4 py-2 text-sm hover:border-blue-600">
          {uploading ? "Uploading…" : "Upload PDF"}
          <input
            type="file"
            accept="application/pdf,image/*"
            className="hidden"
            disabled={uploading}
            onChange={(e) => e.target.files?.[0] && uploadBrochure(e.target.files[0])}
          />
        </label>
      </section>

      {/* 3D map / project layout upload — feeds the buyer-facing 3D view. */}
      <section className="mt-8">
        <h2 className="text-lg font-medium">3D map / project layout</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Upload your site plan or master layout (image or PDF). Buyers see it as the project's 3D map, with each plot's
          live status overlaid from your units below — <span className="text-emerald-400">green = available</span>,{" "}
          <span className="text-red-400">red = booked</span>. If you don't upload one, the 3D view auto-generates a plot map from your units.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/15 glass px-4 py-2 text-sm hover:border-blue-600">
            {uploadingMap ? "Uploading…" : project.masterPlanUrl ? "Replace layout" : "Upload layout / map"}
            <input
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              disabled={uploadingMap}
              onChange={(e) => e.target.files?.[0] && uploadMasterPlan(e.target.files[0])}
            />
          </label>
          {project.masterPlanUrl && (
            <>
              <a
                href={`/inventory/${project._id}/3d`}
                className="inline-flex items-center gap-1 rounded-lg border border-blue-600/40 bg-blue-600/10 px-4 py-2 text-sm text-blue-300 hover:bg-blue-600/20"
              >
                Preview 3D map
              </a>
              <button onClick={removeMasterPlan} className="text-sm text-red-300 hover:text-red-200">Remove</button>
            </>
          )}
        </div>
        {project.masterPlanUrl && (
          <div className="mt-4">
            <h3 className="mb-1 text-sm font-medium text-white">Place plots on the layout</h3>
            <p className="mb-2 text-xs text-muted-foreground">
              Drop each plot onto its spot — buyers can then tap it on the map to see the price and book. Positions save automatically.
            </p>
            <PlotLayoutMap
              imageUrl={project.masterPlanUrl}
              units={units}
              editable
              onMove={savePlotPosition}
              formatPrice={formatINR}
            />
          </div>
        )}
      </section>

      <PresentationManager project={project} onProjectUpdated={setProject} />

      <LegalDocsManager projectId={project._id} />

      <section className="mt-8">
        <h2 className="text-lg font-medium">Add a unit</h2>
        {!showAddUnit ? (
          <Button size="sm" className="mt-2" onClick={() => setShowAddUnit(true)}>+ Add unit</Button>
        ) : (
          <form onSubmit={addUnit} className="mt-3 grid grid-cols-2 gap-3 rounded-lg border border-white/10 glass p-4 sm:grid-cols-6">
            <div>
              <Label className="text-foreground/90">Unit #</Label>
              <Input required value={unitForm.unitNumber} onChange={(e) => setUnitForm({ ...unitForm, unitNumber: e.target.value })} className="border-white/15 bg-card text-white" />
            </div>
            <div>
              <Label className="text-foreground/90">Type</Label>
              <Input required placeholder="2BHK" value={unitForm.type} onChange={(e) => setUnitForm({ ...unitForm, type: e.target.value })} className="border-white/15 bg-card text-white" />
            </div>
            <div>
              <Label className="text-foreground/90">Area (sqft)</Label>
              <Input required type="number" min="0.01" step="any" value={unitForm.areaSqft} onChange={(e) => setUnitForm({ ...unitForm, areaSqft: e.target.value })} className="border-white/15 bg-card text-white" />
            </div>
            <div>
              <Label className="text-foreground/90">Plot size (optional)</Label>
              <Input placeholder="30×40 ft / 200 sq.yd" value={unitForm.plotSize} onChange={(e) => setUnitForm({ ...unitForm, plotSize: e.target.value })} className="border-white/15 bg-card text-white" />
            </div>
            <div>
              <Label className="text-foreground/90">Price (₹)</Label>
              <Input required type="number" value={unitForm.price} onChange={(e) => setUnitForm({ ...unitForm, price: e.target.value })} className="border-white/15 bg-card text-white" />
            </div>
            <div className="flex items-end gap-2">
              <Button type="submit" size="sm">Add</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setShowAddUnit(false)}>Cancel</Button>
            </div>
            {unitFields.length > 0 && <div className="col-span-2 rounded-lg border border-white/10 bg-background/20 p-3 sm:col-span-6">
              <p className="mb-2 text-xs font-medium text-white">{subcategoryId?.replaceAll("_", " ")} unit details</p>
              <UnitAttributeFields fields={unitFields} value={unitForm.propertyDetails} onChange={(key, value) => updateUnitDetails("add", key, value)} />
            </div>}
          </form>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-medium">Inventory ({units.length} units) <span className="text-xs text-muted-foreground">— live, updates in real time</span></h2>
        <div className="mt-3 overflow-x-auto rounded-lg border border-white/10">
          <table className="w-full text-sm">
            <thead className="glass text-muted-foreground">
              <tr>
                <th className="p-3 text-left">Unit</th>
                <th className="p-3 text-left">Type</th>
                <th className="p-3 text-left">Area (sqft)</th>
                <th className="p-3 text-left">Plot size</th>
                <th className="p-3 text-left">Price</th>
                <th className="p-3 text-left">Status</th>
                <th className="p-3 text-right">Availability</th>
              </tr>
            </thead>
            <tbody>
              {units.map((u) => (
                editingUnitId === u._id ? (
                  <tr key={u._id} className="border-t border-white/10 bg-white/[0.02]">
                    <td className="p-2"><Input value={unitEdit.unitNumber} onChange={(e) => setUnitEdit({ ...unitEdit, unitNumber: e.target.value })} className="h-8 border-white/15 bg-card text-white" /></td>
                    <td className="p-2"><Input value={unitEdit.type} onChange={(e) => setUnitEdit({ ...unitEdit, type: e.target.value })} className="h-8 border-white/15 bg-card text-white" /></td>
                    <td className="p-2"><Input type="number" min="0.01" step="any" value={unitEdit.areaSqft} onChange={(e) => setUnitEdit({ ...unitEdit, areaSqft: e.target.value })} className="h-8 border-white/15 bg-card text-white" /></td>
                    <td className="p-2"><Input value={unitEdit.plotSize} onChange={(e) => setUnitEdit({ ...unitEdit, plotSize: e.target.value })} placeholder="30×40 ft" className="h-8 border-white/15 bg-card text-white" /></td>
                    <td className="p-2"><Input type="number" value={unitEdit.price} onChange={(e) => setUnitEdit({ ...unitEdit, price: e.target.value })} className="h-8 border-white/15 bg-card text-white" /></td>
                    <td className="p-3"><Badge variant={STATUS_VARIANT[u.status]}>{u.status === "RESERVED" ? "BLOCKED" : u.status === "SOLD" ? "SOLD OUT" : u.status}</Badge></td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1.5">
                        <button onClick={() => saveUnitEdit(u)} disabled={savingUnit} className="rounded-full border border-emerald-700/60 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-900/20 disabled:opacity-50">
                          {savingUnit ? "Saving…" : "Save"}
                        </button>
                        <button onClick={() => setEditingUnitId(null)} disabled={savingUnit} className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-white">
                          Cancel
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                <tr key={u._id} className="border-t border-white/10">
                  <td className="p-3">{u.unitNumber}</td>
                  <td className="p-3">{u.type}</td>
                  <td className="p-3">{u.areaSqft}</td>
                  <td className="p-3">{u.plotSize || "—"}</td>
                  <td className="p-3">{formatINR(u.price)}</td>
                  <td className="p-3"><Badge variant={STATUS_VARIANT[u.status]}>{u.status === "RESERVED" ? "BLOCKED" : u.status}</Badge></td>
                  <td className="p-3">
                    {u.status === "LOCKED" ? (
                      <span className="flex justify-end text-xs text-muted-foreground">CP locked</span>
                    ) : (
                      <div className="flex justify-end gap-1.5">
                        <button onClick={() => startEditUnit(u)} className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:bg-white/5">
                          Edit
                        </button>
                        {u.status !== "AVAILABLE" && (
                          <button onClick={() => setUnitStatus(u, "AVAILABLE")} className="rounded-full border border-green-700/60 px-2.5 py-1 text-[11px] font-medium text-green-300 hover:bg-green-900/20">
                            Available
                          </button>
                        )}
                        {u.status !== "RESERVED" && u.status !== "SOLD" && (
                          <button onClick={() => setUnitStatus(u, "RESERVED")} className="rounded-full border border-sky-700/60 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-900/20">
                            Block
                          </button>
                        )}
                        {u.status !== "SOLD" && (
                          <button onClick={() => setUnitStatus(u, "SOLD")} className="rounded-full border border-red-700/60 px-2.5 py-1 text-[11px] font-medium text-red-300 hover:bg-red-900/20">
                            Mark Sold Out
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
                )
              ))}
              {units.length === 0 && <tr><td colSpan={7} className="p-4 text-center text-muted-foreground">No units added yet.</td></tr>}
            </tbody>
          </table>
        </div>
        {editingUnitId && <div className="mt-3 rounded-lg border border-white/10 glass p-4">
          <h3 className="text-sm font-medium text-white">{unitFields.length ? `Subtype details for ${unitEdit.unitNumber}` : `Unit photos for ${unitEdit.unitNumber}`}</h3>
          {unitFields.length > 0 && <>
            <UnitAttributeFields fields={unitFields} value={unitEdit.propertyDetails} onChange={(key, value) => updateUnitDetails("edit", key, value)} />
            <p className="mt-2 text-[11px] text-muted-foreground">Save this unit in its inventory row above to keep these details.</p>
          </>}
          {(() => {
            const selectedUnit = units.find((unit) => unit._id === editingUnitId);
            if (!selectedUnit) return null;
            return <div className="mt-4 border-t border-white/10 pt-3">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-white">Unit photos <span className="text-muted-foreground">({selectedUnit.assets?.length ?? 0})</span></p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Add genuine photos for this individual unit. Required: {unitPhotoMinimum}+ photos; max {catalogue?.mediaGuidelines?.maximumImagesPerGallery ?? 30}, {Math.round((catalogue?.mediaGuidelines?.imageMaxBytes ?? 10 * 1024 * 1024) / (1024 * 1024))} MB each, at least {catalogue?.mediaGuidelines?.minimumImageWidth ?? 1200} × {catalogue?.mediaGuidelines?.minimumImageHeight ?? 800}px.</p>
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="space-y-1 text-[11px] text-muted-foreground">Photo source
                    <select value={unitPhotoSource} onChange={(event) => setUnitPhotoSource(event.target.value as "ACTUAL" | "SAMPLE")} className="mt-1 block h-9 rounded-lg border border-white/15 bg-card px-2 text-xs text-white">
                      <option value="ACTUAL">Actual</option><option value="SAMPLE">Sample / render</option>
                    </select>
                  </label>
                  <label className="inline-flex cursor-pointer items-center rounded-lg border border-white/15 px-3 py-2 text-xs text-sky-300 hover:bg-white/5">
                    {uploadingUnitPhotos ? "Uploading…" : "Upload unit photos"}
                    <input type="file" accept="image/*" multiple disabled={uploadingUnitPhotos} className="sr-only" onChange={(event) => {
                      void uploadUnitPhotos(selectedUnit, event.currentTarget.files);
                      event.currentTarget.value = "";
                    }} />
                  </label>
                </div>
              </div>
              {!!selectedUnit.assets?.length && <div className="mt-3 flex flex-wrap gap-2">
                {selectedUnit.assets.map((asset) => <a key={asset._id} href={asset.fileUrl} target="_blank" rel="noreferrer" title={asset.title} className="overflow-hidden rounded-md border border-white/10">
                  <img src={asset.fileUrl} alt={asset.title} className="h-14 w-20 object-cover" loading="lazy" />
                </a>)}
              </div>}
            </div>;
          })()}
        </div>}
      </section>

      {/* Leads: aggregate counts only — individual buyer names/numbers are not exposed here. */}
      <section className="mt-10">
        <h2 className="text-lg font-medium">Total enquiries ({leads.length + buyerCrmLeadCount})</h2>
        <p className="mt-1 text-xs text-muted-foreground">{buyerCrmLeadCount} Meta Ads / call enquiries · {leads.length} referral pipeline leads</p>
        <h3 className="mt-4 text-sm font-medium text-muted-foreground">Referral pipeline by stage</h3>
        <div className="mt-3 flex flex-wrap gap-3">
          {LEAD_STAGES.map((stage) => {
            const count = leads.filter((l) => l.stage === stage).length;
            return (
              <div key={stage} className="rounded-lg border border-white/10 glass px-4 py-2 text-center">
                <p className="text-xs text-muted-foreground">{stage.replace(/_/g, " ")}</p>
                <p className="text-lg font-semibold">{count}</p>
              </div>
            );
          })}
        </div>
        {leads.length === 0 && <p className="mt-3 text-sm text-muted-foreground">No leads yet.</p>}
      </section>
    </main>
  );
}
