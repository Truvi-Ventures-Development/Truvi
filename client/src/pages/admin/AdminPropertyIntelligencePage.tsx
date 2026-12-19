import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { getMarketAvailabilityDisplay, isMarketAvailabilityFresh } from "@/lib/marketAvailability";
import { toast } from "sonner";
import { Activity, Building2, CheckCircle2, ClipboardList, Layers3, Loader2, MapPinned, Plus, RefreshCw, ShieldCheck, Warehouse } from "lucide-react";

type ProjectRow = { _id: string; name: string; city?: string | null; projectType?: string | null; subcategory?: string | null };
type CatalogueField = { key: string; label: string; scope: "PROJECT" | "UNIT"; access: "GUEST" | "REGISTERED" | "PREMIUM" | "INTERNAL"; group?: string; unit?: string };
type Category = { id: string; label: string; projectType: string; subcategories: Array<{ id: string; label: string; fields: CatalogueField[] }> };
type AccessTier = "GUEST" | "REGISTERED" | "PREMIUM";
type InventoryRow = { _id: string; unitNumber: string; type: string; areaSqft: number; price: number; monthlyRent?: number | null; marketAvailabilityStatus: string; lastAvailabilityConfirmedAt?: string | null };
type Structure = { phases: any[]; blocks: any[]; components: any[]; inventory: InventoryRow[]; approvals: any[]; verificationHistory: any[] };

const statuses = ["AVAILABLE", "RESERVED", "BOOKED", "SOLD", "ON_HOLD", "UNDER_NEGOTIATION", "LEASED", "OCCUPIED", "NOT_FOR_SALE", "UNVERIFIED"];
const inputClass = "h-10 w-full rounded-xl border border-white/15 bg-black/30 px-3 text-sm text-white outline-none focus:border-sky-400";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm text-white transition hover:border-sky-400/60 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50";
const panelClass = "rounded-2xl border border-white/10 bg-card/60 p-4 shadow-lg";

export default function AdminPropertyIntelligencePage() {
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sharedFields, setSharedFields] = useState<CatalogueField[]>([]);
  const [overview, setOverview] = useState<any>(null);
  const [projectId, setProjectId] = useState("");
  const [structure, setStructure] = useState<Structure | null>(null);
  const [loading, setLoading] = useState(true);
  const [structureLoading, setStructureLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"STRUCTURE" | "INVENTORY" | "LEGAL" | "ACCESS">("STRUCTURE");
  const [phaseName, setPhaseName] = useState("");
  const [phaseCode, setPhaseCode] = useState("");
  const [blockName, setBlockName] = useState("");
  const [blockCode, setBlockCode] = useState("");
  const [blockType, setBlockType] = useState("Tower");
  const [blockFloors, setBlockFloors] = useState("");
  const [blockPhaseId, setBlockPhaseId] = useState("");
  const [componentName, setComponentName] = useState("");
  const [componentCategory, setComponentCategory] = useState("RESIDENTIAL");
  const [componentSubtype, setComponentSubtype] = useState("");
  const [approvalType, setApprovalType] = useState("RERA Registration");
  const [approvalAuthority, setApprovalAuthority] = useState("");
  const [approvalNumber, setApprovalNumber] = useState("");
  const [verificationStatus, setVerificationStatus] = useState("IN_REVIEW");
  const [statusDrafts, setStatusDrafts] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [rentDrafts, setRentDrafts] = useState<Record<string, string>>({});
  const [savingUnitId, setSavingUnitId] = useState<string | null>(null);
  const [accessPreviewCategory, setAccessPreviewCategory] = useState("RESIDENTIAL");
  const [accessPreviewTier, setAccessPreviewTier] = useState<AccessTier>("GUEST");

  const selectedProject = projects.find((item) => item._id === projectId);
  const selectedCategory = categories.find((item) => item.id === componentCategory);
  const previewCategory = categories.find((item) => item.id === accessPreviewCategory);
  const previewFields = [...sharedFields, ...(previewCategory?.subcategories.flatMap((subcategory) => subcategory.fields) ?? [])]
    .filter((field, index, all) => all.findIndex((candidate) => candidate.key === field.key && candidate.scope === field.scope) === index);
  const accessRank: Record<AccessTier, number> = { GUEST: 0, REGISTERED: 1, PREMIUM: 2 };
  const visiblePreviewFields = previewFields.filter((field) => field.access !== "INTERNAL" && accessRank[field.access] <= accessRank[accessPreviewTier]);
  const lockedPreviewFields = previewFields.filter((field) => field.access !== "INTERNAL" && accessRank[field.access] > accessRank[accessPreviewTier]);

  async function loadBootstrap() {
    setLoading(true);
    try {
      const responses = await Promise.all([
        api.get("/property-intelligence/admin/overview"),
        api.get("/admin/projects"),
        api.get("/projects/property-catalog"),
      ]);
      setOverview(responses[0].data);
      const nextProjects = responses[1].data.projects ?? [];
      setProjects(nextProjects);
      setCategories(responses[2].data.categories ?? []);
      setSharedFields(responses[2].data.sharedFields ?? []);
      setProjectId((current) => current || nextProjects[0]?._id || "");
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load property intelligence.");
    } finally {
      setLoading(false);
    }
  }

  async function loadStructure(id = projectId) {
    if (!id) { setStructure(null); return; }
    setStructureLoading(true);
    try {
      const response = await api.get("/property-intelligence/projects/" + id + "/structure");
      const next = response.data as Structure;
      setStructure(next);
      setStatusDrafts(Object.fromEntries((next.inventory ?? []).map((unit) => [unit._id, unit.marketAvailabilityStatus || "UNVERIFIED"])));
      setPriceDrafts(Object.fromEntries((next.inventory ?? []).map((unit) => [unit._id, String(unit.price ?? "")])));
      setRentDrafts(Object.fromEntries((next.inventory ?? []).map((unit) => [unit._id, String(unit.monthlyRent ?? "")])));
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load project structure.");
      setStructure(null);
    } finally {
      setStructureLoading(false);
    }
  }

  useEffect(() => { void loadBootstrap(); }, []);
  useEffect(() => { if (projectId) void loadStructure(projectId); }, [projectId]);

  async function createPhase() {
    if (!projectId || !phaseName.trim()) return;
    setSaving(true);
    try {
      await api.post("/property-intelligence/projects/" + projectId + "/phases", {
        name: phaseName.trim(),
        phaseCode: phaseCode.trim() || undefined,
      });
      setPhaseName(""); setPhaseCode("");
      toast.success("Project phase added.");
      await loadStructure();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not add phase.");
    } finally { setSaving(false); }
  }

  async function createBlock() {
    if (!projectId || !blockName.trim()) return;
    setSaving(true);
    try {
      await api.post("/property-intelligence/projects/" + projectId + "/blocks", {
        phaseId: blockPhaseId || undefined,
        code: blockCode.trim() || undefined,
        name: blockName.trim(),
        blockType,
        floorCount: blockFloors.trim() ? Number(blockFloors) : undefined,
      });
      setBlockName(""); setBlockCode(""); setBlockFloors("");
      toast.success("Block / tower added.");
      await loadStructure();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not add block.");
    } finally { setSaving(false); }
  }

  async function createComponent() {
    if (!projectId || !componentName.trim()) return;
    setSaving(true);
    try {
      await api.post("/property-intelligence/projects/" + projectId + "/components", {
        name: componentName.trim(),
        categoryId: componentCategory,
        subcategoryId: componentSubtype || undefined,
      });
      setComponentName("");
      toast.success("Mixed-use component added.");
      await loadStructure();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not add component.");
    } finally { setSaving(false); }
  }

  async function createApproval() {
    if (!projectId || !approvalType.trim()) return;
    setSaving(true);
    try {
      await api.post("/property-intelligence/projects/" + projectId + "/approvals", {
        approvalType: approvalType.trim(),
        authority: approvalAuthority.trim() || undefined,
        registrationNumber: approvalNumber.trim() || undefined,
      });
      setApprovalAuthority(""); setApprovalNumber("");
      toast.success("Approval record added; it remains unverified until reviewed.");
      await loadStructure();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not add approval.");
    } finally { setSaving(false); }
  }

  async function reviewApproval(approvalId: string, status: "APPROVED" | "REJECTED") {
    setSaving(true);
    try {
      await api.patch("/property-intelligence/projects/" + projectId + "/approvals/" + approvalId + "/review", { status });
      toast.success("Approval review saved.");
      await loadStructure();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not review approval.");
    } finally { setSaving(false); }
  }

  async function saveVerification() {
    if (!projectId) return;
    setSaving(true);
    try {
      await api.post("/property-intelligence/projects/" + projectId + "/verification", {
        newStatus: verificationStatus,
        verificationType: "PROJECT",
        reason: "Reviewed in TRUVI Property Intelligence.",
      });
      toast.success("Verification history updated.");
      await loadStructure();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not save verification.");
    } finally { setSaving(false); }
  }

  async function saveInventory(unit: InventoryRow) {
    setSavingUnitId(unit._id);
    try {
      const requests: Promise<any>[] = [];
      const nextStatus = statusDrafts[unit._id] ?? unit.marketAvailabilityStatus;
      const salePrice = priceDrafts[unit._id]?.trim() ? Number(priceDrafts[unit._id]) : undefined;
      const monthlyRent = rentDrafts[unit._id]?.trim() ? Number(rentDrafts[unit._id]) : undefined;
      const needsAvailabilityReconfirmation = nextStatus === "AVAILABLE" && !isMarketAvailabilityFresh(unit);
      if (nextStatus !== unit.marketAvailabilityStatus || needsAvailabilityReconfirmation) {
        requests.push(api.patch("/property-intelligence/inventory/" + unit._id + "/availability", {
          status: nextStatus,
          reason: needsAvailabilityReconfirmation
            ? "Availability reconfirmed from TRUVI Admin Property Intelligence."
            : "Availability refreshed from TRUVI Admin Property Intelligence.",
        }));
      }
      if ((salePrice !== undefined && salePrice !== unit.price) || (monthlyRent !== undefined && monthlyRent !== (unit.monthlyRent ?? undefined))) {
        requests.push(api.patch("/property-intelligence/inventory/" + unit._id + "/pricing", {
          ...(salePrice !== undefined && salePrice !== unit.price ? { salePrice } : {}),
          ...(monthlyRent !== undefined && monthlyRent !== (unit.monthlyRent ?? undefined) ? { monthlyRent } : {}),
          reason: "Price refreshed from TRUVI Admin Property Intelligence.",
        }));
      }
      if (!requests.length) { toast.info("No inventory changes to save."); return; }
      await Promise.all(requests);
      toast.success("Inventory item updated with history.");
      await loadStructure();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not update inventory.");
    } finally { setSavingUnitId(null); }
  }

  const categoryStats = useMemo(() => {
    const counts = overview?.byCategory ?? {};
    return categories.map((category) => ({
      ...category,
      projectCount: Number(counts[category.projectType] ?? 0),
      subtypeCount: category.subcategories.length,
      fieldCount: category.subcategories.reduce((total, subtype) => total + subtype.fields.length, 0),
    }));
  }, [categories, overview]);

  if (loading) return <main className="min-h-[60vh] p-6 text-muted-foreground">Loading property intelligence…</main>;

  return (
    <main className="space-y-6 p-4 pb-28 text-foreground md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-sky-300">TRUVI data platform</p>
          <h1 className="mt-2 text-2xl font-semibold md:text-3xl">Project & Inventory Intelligence</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">Eight property sectors, subtype-specific facts, project components, live availability, price history, approvals and verification.</p>
        </div>
        <button className={buttonClass} onClick={() => { void loadBootstrap(); if (projectId) void loadStructure(); }}><RefreshCw size={15}/> Refresh</button>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className={panelClass}><p className="text-xs text-muted-foreground">Projects</p><p className="mt-1 text-3xl font-semibold">{overview?.totalProjects ?? 0}</p></div>
        <div className={panelClass}><p className="text-xs text-muted-foreground">Property sectors</p><p className="mt-1 text-3xl font-semibold">{categories.length}</p></div>
        <div className={panelClass}><p className="text-xs text-muted-foreground">Subtype definitions</p><p className="mt-1 text-3xl font-semibold">{categories.reduce((n, item) => n + item.subcategories.length, 0)}</p></div>
        <div className={panelClass}><p className="text-xs text-muted-foreground">Loaded inventory</p><p className="mt-1 text-3xl font-semibold">{structure?.inventory?.length ?? 0}</p></div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {categoryStats.map((category) => (
          <article key={category.id} className={panelClass}>
            <div className="flex items-center justify-between gap-3"><p className="text-sm font-semibold">{category.label}</p><span className="rounded-full border border-white/10 px-2 py-1 text-[10px] text-sky-300">{category.projectCount} projects</span></div>
            <div className="mt-3 flex items-end justify-between"><div><p className="text-2xl font-semibold">{category.subtypeCount}</p><p className="text-[11px] text-muted-foreground">subcategories</p></div><div className="text-right"><p className="text-lg font-semibold">{category.fieldCount}</p><p className="text-[11px] text-muted-foreground">subtype fields</p></div></div>
          </article>
        ))}
      </section>

      <section className={panelClass}>
        <h2 className="text-base font-semibold">Selected project</h2>
        <select className={inputClass + " mt-3 max-w-3xl"} value={projectId} onChange={(event) => setProjectId(event.target.value)}>
          <option value="">Select a project…</option>
          {projects.map((project) => <option key={project._id} value={project._id}>{project.name} — {project.city || "Location pending"} — {project.projectType || "Uncategorised"}</option>)}
        </select>
        {selectedProject && <p className="mt-2 text-xs text-muted-foreground">{selectedProject.projectType} / {selectedProject.subcategory || "Subtype not selected"} · {selectedProject.city || "City pending"}</p>}
      </section>

      <nav className="flex flex-wrap gap-2">
        <button onClick={() => setTab("STRUCTURE")} className={tab === "STRUCTURE" ? buttonClass + " border-sky-400/60 bg-sky-500/10 text-sky-200" : buttonClass}><Layers3 size={15}/> Project structure</button>
        <button onClick={() => setTab("INVENTORY")} className={tab === "INVENTORY" ? buttonClass + " border-sky-400/60 bg-sky-500/10 text-sky-200" : buttonClass}><Warehouse size={15}/> Inventory & pricing</button>
        <button onClick={() => setTab("LEGAL")} className={tab === "LEGAL" ? buttonClass + " border-sky-400/60 bg-sky-500/10 text-sky-200" : buttonClass}><ShieldCheck size={15}/> Legal & verification</button>
        <button onClick={() => setTab("ACCESS")} className={tab === "ACCESS" ? buttonClass + " border-sky-400/60 bg-sky-500/10 text-sky-200" : buttonClass}><Activity size={15}/> Access simulator</button>
      </nav>

      {!projectId ? <section className={panelClass}><p className="text-sm text-muted-foreground">Select a project to manage its structure and inventory.</p></section>
      : structureLoading ? <section className={panelClass}><Loader2 className="animate-spin text-sky-300" size={20}/><p className="mt-2 text-sm text-muted-foreground">Loading project records…</p></section>
      : !structure ? <section className={panelClass}><p className="text-sm text-muted-foreground">Project structure is unavailable.</p></section>
      : tab === "STRUCTURE" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <section className={panelClass}>
            <div className="flex items-center gap-2"><Layers3 size={17} className="text-sky-300"/><h3 className="font-semibold">Phases</h3></div>
            <div className="mt-3 space-y-2">{structure.phases.map((phase) => <div key={phase._id} className="rounded-xl border border-white/10 p-3"><div className="flex justify-between gap-3"><p className="text-sm font-medium">{phase.name}</p><span className="text-xs text-muted-foreground">{phase.status}</span></div><p className="mt-1 text-xs text-muted-foreground">{phase.phaseCode || "No phase code"}</p></div>)}{!structure.phases.length && <p className="text-xs text-muted-foreground">No phases added.</p>}</div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2"><input className={inputClass} placeholder="Phase name" value={phaseName} onChange={(e) => setPhaseName(e.target.value)}/><input className={inputClass} placeholder="Phase code (optional)" value={phaseCode} onChange={(e) => setPhaseCode(e.target.value)}/></div>
            <button className={buttonClass + " mt-2"} onClick={() => void createPhase()} disabled={saving || !phaseName.trim()}><Plus size={14}/> Add phase</button>
          </section>

          <section className={panelClass}>
            <div className="flex items-center gap-2"><MapPinned size={17} className="text-sky-300"/><h3 className="font-semibold">Mixed-use components</h3></div>
            <div className="mt-3 space-y-2">{structure.components.map((component) => <div key={component._id} className="rounded-xl border border-white/10 p-3"><p className="text-sm font-medium">{component.name}</p><p className="mt-1 text-xs text-muted-foreground">{component.categoryId} / {component.subcategoryId || "No subtype"}</p></div>)}{!structure.components.length && <p className="text-xs text-muted-foreground">No component records added yet.</p>}</div>
            <div className="mt-4 grid gap-2"><input className={inputClass} placeholder="Component name" value={componentName} onChange={(e) => setComponentName(e.target.value)}/><select className={inputClass} value={componentCategory} onChange={(e) => { setComponentCategory(e.target.value); setComponentSubtype(""); }}>{categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}</select><select className={inputClass} value={componentSubtype} onChange={(e) => setComponentSubtype(e.target.value)}><option value="">Select subtype (optional)</option>{(selectedCategory?.subcategories ?? []).map((subtype) => <option key={subtype.id} value={subtype.id}>{subtype.label}</option>)}</select></div>
            <button className={buttonClass + " mt-2"} onClick={() => void createComponent()} disabled={saving || !componentName.trim()}><Plus size={14}/> Add component</button>
          </section>

          <section className={panelClass}>
            <div className="flex items-center gap-2"><Building2 size={17} className="text-sky-300"/><h3 className="font-semibold">Blocks / towers</h3></div>
            <div className="mt-3 space-y-2">{structure.blocks.map((block) => <div key={block._id} className="rounded-xl border border-white/10 p-3"><p className="text-sm font-medium">{block.name}</p><p className="mt-1 text-xs text-muted-foreground">{block.blockType || "Block"} · {block.floorCount ?? "—"} floors</p></div>)}{!structure.blocks.length && <p className="text-xs text-muted-foreground">No blocks or towers added yet.</p>}</div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <input className={inputClass} placeholder="Block / tower name" value={blockName} onChange={(e) => setBlockName(e.target.value)}/>
              <input className={inputClass} placeholder="Code (optional)" value={blockCode} onChange={(e) => setBlockCode(e.target.value)}/>
              <select className={inputClass} value={blockType} onChange={(e) => setBlockType(e.target.value)}><option>Tower</option><option>Block</option><option>Building</option><option>Industrial zone</option><option>Warehouse</option><option>Campus block</option></select>
              <input className={inputClass} type="number" min="0" placeholder="Number of floors" value={blockFloors} onChange={(e) => setBlockFloors(e.target.value)}/>
              <select className={inputClass + " sm:col-span-2"} value={blockPhaseId} onChange={(e) => setBlockPhaseId(e.target.value)}><option value="">No phase assigned</option>{structure.phases.map((phase) => <option key={phase._id} value={phase._id}>{phase.name}</option>)}</select>
            </div>
            <button className={buttonClass + " mt-2"} onClick={() => void createBlock()} disabled={saving || !blockName.trim()}><Plus size={14}/> Add block / tower</button>
          </section>

          <section className={panelClass}>
            <div className="flex items-center gap-2"><Activity size={17} className="text-sky-300"/><h3 className="font-semibold">Inventory summary</h3></div>
            <div className="mt-3 grid grid-cols-2 gap-3"><div className="rounded-xl border border-white/10 p-3"><p className="text-2xl font-semibold">{structure.inventory.length}</p><p className="text-xs text-muted-foreground">Units loaded</p></div><div className="rounded-xl border border-white/10 p-3"><p className="text-2xl font-semibold">{structure.inventory.filter((unit) => isMarketAvailabilityFresh(unit)).length}</p><p className="text-xs text-muted-foreground">Available (confirmed in 30 days)</p></div></div>
          </section>
        </div>
      ) : tab === "INVENTORY" ? (
        <section className={panelClass}>
          <div className="flex items-center gap-2"><Warehouse size={17} className="text-sky-300"/><h3 className="font-semibold">Availability and price confirmation</h3></div>
          <p className="mt-1 text-xs text-muted-foreground">Only units marked AVAILABLE and confirmed within the last 30 days count on public project cards. Select AVAILABLE and click Save to confirm or reconfirm it; saving an already-AVAILABLE unit refreshes its confirmation date.</p>
          <div className="mt-4 space-y-3">{structure.inventory.map((unit) => {
            const availability = getMarketAvailabilityDisplay(unit);
            return <div key={unit._id} className="grid gap-3 rounded-xl border border-white/10 p-3 lg:grid-cols-[1fr_180px_150px_150px_auto] lg:items-end">
            <div><p className="text-sm font-semibold">{unit.unitNumber} · {unit.type}</p><p className="mt-1 text-xs text-muted-foreground">{unit.areaSqft} sq ft · ₹{Number(unit.price || 0).toLocaleString("en-IN")}</p><p className="mt-1 text-[10px] text-muted-foreground">Last confirmed: {unit.lastAvailabilityConfirmedAt ? new Date(unit.lastAvailabilityConfirmedAt).toLocaleString("en-IN") : "Never"}</p><span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-[10px] ${availability.className}`}>{availability.label}</span></div>
            <label className="text-[11px] text-muted-foreground">Availability<select className={inputClass} value={statusDrafts[unit._id] ?? "UNVERIFIED"} onChange={(e) => setStatusDrafts((current) => ({ ...current, [unit._id]: e.target.value }))}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
            <label className="text-[11px] text-muted-foreground">Sale price (₹)<input className={inputClass} type="number" min="0" value={priceDrafts[unit._id] ?? ""} onChange={(e) => setPriceDrafts((current) => ({ ...current, [unit._id]: e.target.value }))}/></label>
            <label className="text-[11px] text-muted-foreground">Monthly rent (₹)<input className={inputClass} type="number" min="0" value={rentDrafts[unit._id] ?? ""} onChange={(e) => setRentDrafts((current) => ({ ...current, [unit._id]: e.target.value }))}/></label>
            <button className={buttonClass} disabled={savingUnitId === unit._id} onClick={() => void saveInventory(unit)}>{savingUnitId === unit._id ? <Loader2 size={14} className="animate-spin"/> : <CheckCircle2 size={14}/>} {unit.marketAvailabilityStatus === "AVAILABLE" && !isMarketAvailabilityFresh(unit) ? "Confirm & Save" : "Save"}</button>
            </div>;
          })}
          {!structure.inventory.length && <p className="text-sm text-muted-foreground">No unit-level inventory rows exist for this project yet.</p>}</div>
        </section>
      ) : tab === "ACCESS" ? (
        <section className={panelClass}>
          <div className="flex items-center gap-2"><Activity size={17} className="text-sky-300"/><h3 className="font-semibold">Guest / free / paid field access simulator</h3></div>
          <p className="mt-1 text-xs text-muted-foreground">Preview fields available at each customer tier. Internal-only records remain admin-only and are excluded from customer access.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-muted-foreground">Property sector
              <select className={inputClass} value={accessPreviewCategory} onChange={(e) => setAccessPreviewCategory(e.target.value)}>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">Customer access level
              <select className={inputClass} value={accessPreviewTier} onChange={(e) => setAccessPreviewTier(e.target.value as AccessTier)}>
                <option value="GUEST">Guest (public)</option><option value="REGISTERED">Free login</option><option value="PREMIUM">Paid Buyer Pro</option>
              </select>
            </label>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 p-3"><p className="text-2xl font-semibold">{visiblePreviewFields.length}</p><p className="text-xs text-muted-foreground">Visible fields</p></div>
            <div className="rounded-xl border border-white/10 p-3"><p className="text-2xl font-semibold">{lockedPreviewFields.length}</p><p className="text-xs text-muted-foreground">Locked for this tier</p></div>
            <div className="rounded-xl border border-white/10 p-3"><p className="text-2xl font-semibold">{previewFields.filter((field) => field.access === "INTERNAL").length}</p><p className="text-xs text-muted-foreground">Internal-only (admin)</p></div>
          </div>
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            <div className="rounded-xl border border-white/10 p-3">
              <h4 className="text-sm font-semibold text-emerald-300">Visible fields</h4>
              <div className="mt-2 space-y-2">{visiblePreviewFields.map((field) => <div key={field.scope + field.key} className="flex items-center justify-between gap-3 border-b border-white/5 pb-2 text-xs"><span>{field.label}</span><span className="shrink-0 text-muted-foreground">{field.scope} · {field.access}</span></div>)}{!visiblePreviewFields.length && <p className="text-xs text-muted-foreground">No subtype fields are defined for this sector.</p>}</div>
            </div>
            <div className="rounded-xl border border-white/10 p-3">
              <h4 className="text-sm font-semibold text-amber-300">Locked fields</h4>
              <div className="mt-2 space-y-2">{lockedPreviewFields.map((field) => <div key={field.scope + field.key} className="flex items-center justify-between gap-3 border-b border-white/5 pb-2 text-xs"><span>{field.label}</span><span className="shrink-0 text-muted-foreground">{field.access}</span></div>)}{!lockedPreviewFields.length && <p className="text-xs text-muted-foreground">No additional fields are locked at this tier.</p>}</div>
            </div>
          </div>
        </section>
      ) : tab === "LEGAL" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <section className={panelClass}>
            <div className="flex items-center gap-2"><ShieldCheck size={17} className="text-sky-300"/><h3 className="font-semibold">Regulatory approvals</h3></div>
            <div className="mt-3 space-y-2">{structure.approvals.map((approval) => <div key={approval._id} className="rounded-xl border border-white/10 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold">{approval.approvalType}</p><span className="text-xs text-muted-foreground">{approval.status}</span></div><p className="mt-1 text-xs text-muted-foreground">{approval.authority || "Authority pending"} · {approval.registrationNumber || "Reference pending"}</p>{!approval.verified && <div className="mt-2 flex gap-2"><button className={buttonClass} onClick={() => void reviewApproval(approval._id, "APPROVED")} disabled={saving}>Verify</button><button className={buttonClass} onClick={() => void reviewApproval(approval._id, "REJECTED")} disabled={saving}>Reject</button></div>}</div>)}{!structure.approvals.length && <p className="text-xs text-muted-foreground">No regulatory approval records.</p>}</div>
            <div className="mt-4 grid gap-2"><input className={inputClass} value={approvalType} onChange={(e) => setApprovalType(e.target.value)} placeholder="Approval type (RERA, layout, fire NOC…)"/><input className={inputClass} value={approvalAuthority} onChange={(e) => setApprovalAuthority(e.target.value)} placeholder="Issuing authority"/><input className={inputClass} value={approvalNumber} onChange={(e) => setApprovalNumber(e.target.value)} placeholder="Registration / approval number"/></div>
            <button className={buttonClass + " mt-2"} disabled={saving} onClick={() => void createApproval()}><Plus size={14}/> Add approval record</button>
          </section>

          <section className={panelClass}>
            <div className="flex items-center gap-2"><ClipboardList size={17} className="text-sky-300"/><h3 className="font-semibold">Verification history</h3></div>
            <div className="mt-3 flex flex-wrap gap-2"><select className={inputClass + " max-w-xs"} value={verificationStatus} onChange={(e) => setVerificationStatus(e.target.value)}><option value="IN_REVIEW">In review</option><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option><option value="UNVERIFIED">Unverified</option><option value="EXPIRED">Expired</option></select><button className={buttonClass} disabled={saving} onClick={() => void saveVerification()}>Record status</button></div>
            <div className="mt-3 space-y-2">{structure.verificationHistory.map((entry) => <div key={entry._id} className="rounded-xl border border-white/10 p-3"><div className="flex justify-between gap-3"><p className="text-sm font-semibold">{entry.newStatus}</p><time className="text-[10px] text-muted-foreground">{new Date(entry.reviewedAt).toLocaleString("en-IN")}</time></div><p className="mt-1 text-xs text-muted-foreground">{entry.verificationType} · {entry.reason || "No note"}</p></div>)}{!structure.verificationHistory.length && <p className="text-xs text-muted-foreground">No verification history.</p>}</div>
          </section>
        </div>
      ) : null}
    </main>
  );
}
