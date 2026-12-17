import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/primitives";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, LayoutGrid, Pencil, Check, X } from "lucide-react";
import { formatINR } from "@/lib/utils";

interface ManagedUnit {
  _id: string;
  unitNumber: string;
  type: string;
  areaSqft: number;
  plotSize?: string | null;
  price: number;
  propertyDetails?: Record<string, unknown>;
  status: "AVAILABLE" | "LOCKED" | "RESERVED" | "SOLD";
}
interface CatalogueField {
  key: string; label: string; scope: "PROJECT" | "UNIT";
  type: "text" | "textarea" | "number" | "boolean" | "date" | "select";
  unit?: string; options?: string[]; group: string; required: boolean;
  access: "GUEST" | "REGISTERED" | "PREMIUM" | "INTERNAL";
}
interface PropertyCatalogue {
  sharedFields: CatalogueField[];
  categories: Array<{ id: string; projectType: string; subcategories: Array<{ id: string; fields: CatalogueField[] }> }>;
}
interface UnitsManagerProps { projectId: string; projectType?: string | null; subcategory?: string | null; }

const STATUS_CLS: Record<ManagedUnit["status"], string> = {
  AVAILABLE: "text-green-300",
  LOCKED: "text-amber-300",
  RESERVED: "text-sky-300",
  SOLD: "text-muted-foreground",
};

export default function UnitsManager({ projectId, projectType, subcategory }: UnitsManagerProps) {
  const [units, setUnits] = useState<ManagedUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [unitNumber, setUnitNumber] = useState("");
  const [type, setType] = useState("");
  const [areaSqft, setAreaSqft] = useState("");
  const [plotSize, setPlotSize] = useState("");
  const [price, setPrice] = useState("");
  const [catalogue, setCatalogue] = useState<PropertyCatalogue | null>(null);
  const [unitDetails, setUnitDetails] = useState<Record<string, unknown>>({});

  async function load() {
    try {
      const res = await api.get("/units", { params: { projectId } });
      setUnits(res.data.units);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to load plots");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    api.get("/projects/property-catalog")
      .then((response) => setCatalogue(response.data))
      .catch(() => setCatalogue(null));
  }, []);

  const selectedCategory = catalogue?.categories.find((category) =>
    category.projectType === projectType || category.subcategories.some((item) => item.id === subcategory)
  );
  const selectedSubcategory = selectedCategory?.subcategories.find((item) => item.id === subcategory);
  const unitFields = [...(catalogue?.sharedFields ?? []), ...(selectedSubcategory?.fields ?? [])]
    .filter((field, index, fields) =>
      field.scope === "UNIT" &&
      fields.findIndex((candidate) => candidate.scope === "UNIT" && candidate.key === field.key) === index
    );
  const unitFieldGroups = [...new Set(unitFields.map((field) => field.group))];

  function renderUnitField(
    field: CatalogueField,
    details: Record<string, unknown>,
    onChange: (key: string, value: unknown) => void,
  ) {
    const value = details[field.key];
    const cls = "h-10 w-full rounded-xl border border-white/15 bg-card px-3 text-sm text-white outline-none focus:border-sky-400";
    return (
      <label key={field.key} className="block space-y-1.5 text-xs font-medium text-muted-foreground">
        <span>{field.label}{field.unit ? " (" + field.unit + ")" : ""}{field.required ? " *" : ""}</span>
        {field.type === "boolean" ? (
          <span className="flex h-10 items-center gap-2 rounded-xl border border-white/15 px-3 text-sm">
            <input type="checkbox" checked={value === true} onChange={(event) => onChange(field.key, event.target.checked)} />
            Yes
          </span>
        ) : field.type === "textarea" ? (
          <textarea className={cls + " h-20 py-2"} value={typeof value === "string" ? value : ""} onChange={(event) => onChange(field.key, event.target.value)} />
        ) : field.type === "select" ? (
          <select className={cls} value={typeof value === "string" ? value : ""} onChange={(event) => onChange(field.key, event.target.value)}>
            <option value="">Select…</option>
            {(field.options ?? []).map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        ) : (
          <Input
            className={cls}
            type={field.type === "number" ? "number" : field.type === "date" ? "date" : "text"}
            value={typeof value === "string" || typeof value === "number" ? String(value) : ""}
            onChange={(event) => onChange(field.key, field.type === "number" && event.target.value !== "" ? Number(event.target.value) : event.target.value)}
          />
        )}
      </label>
    );
  }

  async function addUnit(e: React.FormEvent) {
    e.preventDefault();
    const areaNum = Number(areaSqft);
    const priceNum = Number(price);
    if (!unitNumber.trim() || !type.trim() || !(areaNum > 0) || !(priceNum > 0)) {
      toast.error("Fill plot number, type, a positive area and price");
      return;
    }
    const missingUnitFields = unitFields.filter((field) => field.required &&
      (unitDetails[field.key] === undefined || unitDetails[field.key] === null || unitDetails[field.key] === "")
    );
    if (missingUnitFields.length) {
      toast.error("Complete required inventory fields: " + missingUnitFields.map((field) => field.label).join(", "));
      return;
    }
    setAdding(true);
    try {
      const res = await api.post("/units", {
        projectId,
        unitNumber: unitNumber.trim(),
        type: type.trim(),
        areaSqft: areaNum,
        plotSize: plotSize.trim() || undefined,
        price: priceNum,
        propertyDetails: unitDetails,
      });
      setUnits((prev) => [...prev, res.data.unit].sort((a, b) => a.unitNumber.localeCompare(b.unitNumber)));
      setUnitNumber("");
      setType("");
      setAreaSqft("");
      setPlotSize("");
      setPrice("");
      setUnitDetails({});
      toast.success("Inventory item added");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to add plot");
    } finally {
      setAdding(false);
    }
  }

  async function setStatus(unit: ManagedUnit, status: "AVAILABLE" | "RESERVED" | "SOLD") {
    if (status === "SOLD" && !window.confirm(`Mark plot ${unit.unitNumber} as SOLD OUT?`)) return;
    setBusyId(unit._id);
    try {
      const res = await api.patch(`/units/${unit._id}`, { status });
      setUnits((prev) => prev.map((u) => (u._id === unit._id ? res.data.unit : u)));
      toast.success(`${unit.unitNumber} → ${status === "RESERVED" ? "Blocked" : status === "SOLD" ? "sold out" : "available"}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ unitNumber: string; type: string; areaSqft: string; plotSize: string; price: string; propertyDetails: Record<string, unknown> }>({
    unitNumber: "", type: "", areaSqft: "", plotSize: "", price: "", propertyDetails: {},
  });

  function startEdit(u: ManagedUnit) {
    setEditingId(u._id);
    setEdit({
      unitNumber: u.unitNumber,
      type: u.type,
      areaSqft: String(u.areaSqft),
      plotSize: u.plotSize ?? "",
      price: String(u.price),
      propertyDetails: u.propertyDetails ?? {},
    });
  }

  async function saveEdit(u: ManagedUnit) {
    const areaNum = Number(edit.areaSqft);
    const priceNum = Number(edit.price);
    if (!edit.unitNumber.trim() || !edit.type.trim() || !(areaNum > 0) || !(priceNum > 0)) {
      toast.error("Fill plot number, type, a positive area and price");
      return;
    }
    const missingUnitFields = unitFields.filter((field) => field.required &&
      (edit.propertyDetails[field.key] === undefined || edit.propertyDetails[field.key] === null || edit.propertyDetails[field.key] === "")
    );
    if (missingUnitFields.length) {
      toast.error("Complete required inventory fields: " + missingUnitFields.map((field) => field.label).join(", "));
      return;
    }
    setBusyId(u._id);
    try {
      const res = await api.patch(`/units/${u._id}`, {
        unitNumber: edit.unitNumber.trim(),
        type: edit.type.trim(),
        areaSqft: areaNum,
        plotSize: edit.plotSize.trim() || null,
        price: priceNum,
        propertyDetails: edit.propertyDetails,
      });
      setUnits((prev) => prev.map((x) => (x._id === u._id ? res.data.unit : x)));
      setEditingId(null);
      toast.success("Plot updated");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Update failed");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteUnit(unit: ManagedUnit) {
    if (!confirm(`Delete plot ${unit.unitNumber}?`)) return;
    setBusyId(unit._id);
    try {
      await api.delete(`/units/${unit._id}`);
      setUnits((prev) => prev.filter((u) => u._id !== unit._id));
      toast.success("Plot deleted");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Delete failed");
    } finally {
      setBusyId(null);
    }
  }

  const inputCls = "border-white/15 bg-card text-white";

  return (
    <section className="mt-8">
      <h2 className="flex items-center gap-2 text-lg font-medium">
        <LayoutGrid size={17} className="text-[var(--trust)]" /> Plots & Units
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Add every plot/unit with its type, area and price. These appear on the public presentation page and power the 3D master plan.
      </p>

      {/* Add plot */}
      <form onSubmit={addUnit} className="mt-4 rounded-lg border border-white/10 glass p-4">
        <p className="mb-3 text-sm font-medium text-white">Add a plot / unit</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <Label className="text-foreground/90">Plot / Unit no.</Label>
            <Input value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} placeholder="A-101" className={inputCls} />
          </div>
          <div>
            <Label className="text-foreground/90">Type</Label>
            <Input value={type} onChange={(e) => setType(e.target.value)} placeholder="Plot 200 sq.yd / 3BHK" className={inputCls} />
          </div>
          <div>
            <Label className="text-foreground/90">Area (sq.ft)</Label>
            <Input type="number" min="0.01" step="any" value={areaSqft} onChange={(e) => setAreaSqft(e.target.value)} placeholder="1800" className={inputCls} />
          </div>
          <div>
            <Label className="text-foreground/90">Plot size (optional)</Label>
            <Input value={plotSize} onChange={(e) => setPlotSize(e.target.value)} placeholder="30×40 ft / 200 sq.yd" className={inputCls} />
          </div>
          <div>
            <Label className="text-foreground/90">Price (₹)</Label>
            <Input type="number" min="1" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="5500000" className={inputCls} />
          </div>
        </div>
        {unitFields.length > 0 && (
          <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
            <div><p className="text-sm font-medium text-white">Subtype-specific inventory details</p><p className="mt-1 text-xs text-muted-foreground">{selectedCategory?.id} / {subcategory || "Subtype"} · Saved on this individual inventory item.</p></div>
            {unitFieldGroups.map((group) => (
              <div key={group} className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group}</h4>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {unitFields.filter((field) => field.group === group).map((field) => renderUnitField(field, unitDetails, (key, value) => setUnitDetails((current) => ({ ...current, [key]: value }))))}
                </div>
              </div>
            ))}
          </div>
        )}
        <Button type="submit" size="sm" className="mt-3" disabled={adding}>
          {adding ? <Loader2 size={13} className="mr-1.5 animate-spin" /> : <Plus size={13} className="mr-1.5" />}
          Add Plot
        </Button>
      </form>

      {/* List */}
      <div className="mt-4 overflow-x-auto rounded-lg border border-white/10 glass">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-3 font-medium">Plot</th>
              <th className="px-4 py-3 font-medium">Type</th>
              <th className="px-4 py-3 font-medium">Area</th>
              <th className="px-4 py-3 font-medium">Plot size</th>
              <th className="px-4 py-3 font-medium">Price</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Loading…</td></tr>
            ) : units.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">No plots added yet.</td></tr>
            ) : (
              units.map((u) => (
                editingId === u._id ? (
                  <tr key={u._id} className="border-b border-white/5 bg-white/[0.02] last:border-0">
                    <td className="px-4 py-2"><Input value={edit.unitNumber} onChange={(e) => setEdit({ ...edit, unitNumber: e.target.value })} className={`h-8 ${inputCls}`} /></td>
                    <td className="px-4 py-2"><Input value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value })} className={`h-8 ${inputCls}`} /></td>
                    <td className="px-4 py-2"><Input type="number" min="0.01" step="any" value={edit.areaSqft} onChange={(e) => setEdit({ ...edit, areaSqft: e.target.value })} className={`h-8 ${inputCls}`} /></td>
                    <td className="px-4 py-2"><Input value={edit.plotSize} onChange={(e) => setEdit({ ...edit, plotSize: e.target.value })} placeholder="30×40 ft" className={`h-8 ${inputCls}`} /></td>
                    <td className="px-4 py-2"><Input type="number" min="1" value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} className={`h-8 ${inputCls}`} /></td>
                    <td className={`px-4 py-2 font-medium ${STATUS_CLS[u.status]}`}>{u.status === "SOLD" ? "SOLD OUT" : u.status}</td>
                    <td className="px-4 py-2">
                      <div className="flex items-center justify-end gap-2">
                        <button onClick={() => saveEdit(u)} disabled={busyId === u._id} title="Save" className="text-emerald-400/80 hover:text-emerald-400">
                          {busyId === u._id ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                        </button>
                        <button onClick={() => setEditingId(null)} disabled={busyId === u._id} title="Cancel" className="text-muted-foreground hover:text-white">
                          <X size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                <tr key={u._id} className="border-b border-white/5 last:border-0">
                  <td className="px-4 py-3 font-medium text-white">{u.unitNumber}</td>
                  <td className="px-4 py-3 text-foreground/90">{u.type}</td>
                  <td className="px-4 py-3 text-foreground/90">{u.areaSqft.toLocaleString("en-IN")} sq.ft</td>
                  <td className="px-4 py-3 text-foreground/90">{u.plotSize || "—"}</td>
                  <td className="px-4 py-3 text-foreground/90">{formatINR(u.price)}</td>
                  <td className={`px-4 py-3 font-medium ${STATUS_CLS[u.status]}`}>{u.status === "SOLD" ? "SOLD OUT" : u.status}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => startEdit(u)}
                        disabled={busyId === u._id}
                        title="Edit plot"
                        className="text-sky-300/80 hover:text-sky-300"
                      >
                        <Pencil size={14} />
                      </button>
                      {u.status !== "AVAILABLE" && (
                        <Button size="sm" variant="secondary" disabled={busyId === u._id} onClick={() => setStatus(u, "AVAILABLE")}>
                          Available
                        </Button>
                      )}
                      {u.status !== "RESERVED" && u.status !== "SOLD" && (
                        <Button size="sm" variant="secondary" disabled={busyId === u._id} onClick={() => setStatus(u, "RESERVED")}>
                          Block
                        </Button>
                      )}
                      {u.status !== "SOLD" && (
                        <Button size="sm" variant="secondary" disabled={busyId === u._id} onClick={() => setStatus(u, "SOLD")}>
                          Mark Sold Out
                        </Button>
                      )}
                      <button
                        onClick={() => deleteUnit(u)}
                        disabled={busyId === u._id}
                        title="Delete plot"
                        className="text-red-400/70 hover:text-red-400"
                      >
                        {busyId === u._id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                      </button>
                    </div>
                  </td>
                </tr>
                )
              ))
            )}
          </tbody>
        </table>
      </div>
      {editingId && (
        <div className="mt-4 rounded-xl border border-white/10 glass p-4">
          <div className="flex items-center justify-between gap-3">
            <div><p className="text-sm font-semibold text-white">Inventory specifications</p><p className="mt-1 text-xs text-muted-foreground">{units.find((unit) => unit._id === editingId)?.unitNumber} · Update subtype-specific fields, then press the row's Save button.</p></div>
            <Button size="sm" variant="secondary" onClick={() => setEditingId(null)}>Close</Button>
          </div>
          {unitFields.length > 0 ? (
            <div className="mt-4 space-y-3">
              {unitFieldGroups.map((group) => (
                <div key={group} className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group}</h4>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {unitFields.filter((field) => field.group === group).map((field) => renderUnitField(field, edit.propertyDetails, (key, value) => setEdit((current) => ({ ...current, propertyDetails: { ...current.propertyDetails, [key]: value } }))))}
                  </div>
                </div>
              ))}
            </div>
          ) : <p className="mt-3 text-xs text-muted-foreground">This project subtype has no additional unit-level fields.</p>}
        </div>
      )}
    </section>
  );
}
