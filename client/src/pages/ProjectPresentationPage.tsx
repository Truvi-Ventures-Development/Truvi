import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  ArrowLeft, Building2, MapPin, ShieldCheck, FingerprintPattern, Video, Flame, Leaf, Box, Eye,
  Home, FileText, Download, X, ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Camera, CalendarPlus,
} from "lucide-react";
import { LayoutGrid, CalendarClock } from "lucide-react";
import { Navigation } from "lucide-react";
import { ASSET_SECTIONS, categoryLabel, PROJECT_TYPE_LABELS } from "@/lib/assetCategories";
import { formatINR } from "@/lib/utils";
import { haversineKm, formatDistance } from "@/lib/geo";
import { useLocationStore } from "@/store/locationStore";
import PublicLegalDocs from "@/components/PublicLegalDocs";
import ListingIntelligence from "@/components/ListingIntelligence";
import BrochureActions from "@/components/BrochureActions";
import ProjectPdfDownloadButton from "@/components/ProjectPdfDownloadButton";
import CallDeveloperButton from "@/components/CallDeveloperButton";
import ProjectComments from "@/components/ProjectComments";
import ShareProjectButton from "@/components/ShareProjectButton";
import ProjectLocationMap from "@/components/ProjectLocationMap";
import NearbyAmenities from "@/components/NearbyAmenities";
import type { Project, ProjectAsset } from "@/types";
import SoldOutBadge from "@/components/SoldOutBadge";
import AddLeadModal, { type SiteVisitDraft } from "@/components/leads/AddLeadModal";
import { formatProjectLocation } from "@/lib/projectLocation";

function fmtDate(v?: string | null): string | null {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

const IMAGE_MIMES = /^image\//;
const VIDEO_MIMES = /^video\//;

interface PresentationUnit {
  _id: string;
  unitNumber: string;
  type: string;
  areaSqft: number;
  price: number;
  status: "AVAILABLE" | "LOCKED" | "RESERVED" | "SOLD";
  propertyDetails?: Record<string, unknown>;
  assets?: ProjectAsset[];
}

function propertyLabel(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").replace(/^./, (letter) => letter.toUpperCase());
}

function propertyValue(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") return null;
  return String(value);
}
interface UnitSummary {
  total: number;
  available: number;
  byType: Record<string, number>;
}

const UNIT_STATUS_META: Record<PresentationUnit["status"], { label: string; cls: string }> = {
  AVAILABLE: { label: "Available", cls: "bg-green-900/40 text-green-300 border-green-700/60" },
  LOCKED: { label: "On hold", cls: "bg-amber-900/40 text-amber-300 border-amber-700/60" },
  RESERVED: { label: "Reserved", cls: "bg-sky-900/40 text-sky-300 border-sky-700/60" },
  SOLD: { label: "SOLD OUT", cls: "bg-red-600/90 text-white border-red-300/50" },
};

function formatSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ── Zoomable lightbox for drawings/plans/images ─────────────────────────── */
function Lightbox({
  images, index, onClose, onNavigate,
}: {
  images: ProjectAsset[];
  index: number;
  onClose: () => void;
  onNavigate: (i: number) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const asset = images[index];

  useEffect(() => setZoom(1), [index]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && index > 0) onNavigate(index - 1);
      if (e.key === "ArrowRight" && index < images.length - 1) onNavigate(index + 1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, images.length, onClose, onNavigate]);

  if (!asset) return null;

  return (
    <div className="fixed inset-0 z-[110] flex flex-col bg-black/90 backdrop-blur-sm">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-white truncate">{asset.title}</p>
          <p className="text-xs text-muted-foreground">{categoryLabel(asset.category)}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.5))} title="Zoom out" className="rounded-lg border border-white/20 p-2 text-white hover:bg-white/10">
            <ZoomOut size={15} />
          </button>
          <span className="text-xs text-muted-foreground w-10 text-center">{Math.round(zoom * 100)}%</span>
          <button onClick={() => setZoom((z) => Math.min(4, z + 0.5))} title="Zoom in" className="rounded-lg border border-white/20 p-2 text-white hover:bg-white/10">
            <ZoomIn size={15} />
          </button>
          <a href={asset.fileUrl} download target="_blank" rel="noreferrer" title="Download" className="rounded-lg border border-white/20 p-2 text-white hover:bg-white/10">
            <Download size={15} />
          </a>
          <button onClick={onClose} title="Close" className="rounded-lg border border-white/20 p-2 text-white hover:bg-white/10">
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Image viewport — scrollable when zoomed */}
      <div className="flex-1 overflow-auto flex items-center justify-center p-4" onClick={onClose}>
        <img
          src={asset.fileUrl}
          alt={asset.title}
          onClick={(e) => e.stopPropagation()}
          className="transition-transform duration-200 select-none max-h-full"
          style={{ transform: `scale(${zoom})`, transformOrigin: "center center", cursor: zoom > 1 ? "grab" : "zoom-in" }}
          onDoubleClick={() => setZoom((z) => (z >= 2 ? 1 : z + 1))}
        />
      </div>

      {/* Prev / next */}
      {index > 0 && (
        <button onClick={() => onNavigate(index - 1)} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-white/20 bg-black/50 p-2.5 text-white hover:bg-white/10">
          <ChevronLeft size={18} />
        </button>
      )}
      {index < images.length - 1 && (
        <button onClick={() => onNavigate(index + 1)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-white/20 bg-black/50 p-2.5 text-white hover:bg-white/10">
          <ChevronRight size={18} />
        </button>
      )}
    </div>
  );
}

/* ── Feature chip list (amenities, security, fire safety, …) ─────────────── */
function FeatureBlock({
  icon, title, items, note,
}: {
  icon: React.ReactNode;
  title: string;
  items?: string[];
  note?: string;
}) {
  if ((!items || items.length === 0) && !note) return null;
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.02] glass p-5 transition-colors hover:border-white/20">
      <p className="flex items-center gap-2.5 text-sm font-semibold text-white">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--trust)]/12 text-[var(--trust)]">{icon}</span>
        {title}
      </p>
      {items && items.length > 0 && (
        <div className="mt-3.5 flex flex-wrap gap-2">
          {items.map((item) => (
            // rounded-lg (not -full) so a long, sentence-length item reads as a
            // tidy block instead of ballooning into an ellipse "blob".
            <span key={item} className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-left text-xs leading-relaxed text-foreground/90">
              {item}
            </span>
          ))}
        </div>
      )}
      {note && <p className="mt-3.5 text-sm leading-relaxed text-foreground/75">{note}</p>}
    </div>
  );
}

/* ── Hero image carousel ──────────────────────────────────────────────────
   A full-width, auto-playing, swipeable banner of the project's photos, shown
   at the very top so the page opens like a real property listing. Tapping an
   image opens the zoomable lightbox. */
function HeroCarousel({ images, onOpen }: { images: ProjectAsset[]; onOpen: (img: ProjectAsset) => void }) {
  const [i, setI] = useState(0);
  const n = images.length;
  const touch = useRef<{ x: number; active: boolean }>({ x: 0, active: false });
  const paused = useRef(false);

  useEffect(() => { if (i >= n && n > 0) setI(0); }, [n, i]);
  useEffect(() => {
    if (n <= 1) return;
    const id = setInterval(() => { if (!paused.current) setI((p) => (p + 1) % n); }, 4000);
    return () => clearInterval(id);
  }, [n]);

  if (n === 0) return null;
  const go = (next: number) => setI(((next % n) + n) % n);

  return (
    <div
      className="relative mt-4 h-64 w-full min-w-0 max-w-full overflow-hidden rounded-3xl border border-white/10 bg-[#0a0d14] sm:h-[420px] md:h-[520px] lg:h-[600px]"
      onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, active: true }; paused.current = true; }}
      onTouchEnd={(e) => {
        if (touch.current.active) {
          const dx = e.changedTouches[0].clientX - touch.current.x;
          if (dx < -40) go(i + 1); else if (dx > 40) go(i - 1);
        }
        touch.current.active = false; paused.current = false;
      }}
    >
      <div className="flex h-full w-full min-w-0 max-w-full transition-transform duration-500 ease-out" style={{ transform: `translateX(-${i * 100}%)` }}>
        {images.map((img, idx) => {
          // Only the current slide and its neighbours load; the rest wait.
          const near = Math.abs(idx - i) <= 1 || (i === 0 && idx === n - 1) || (i === n - 1 && idx === 0);
          return (
            <button key={img._id} onClick={() => onOpen(img)} className="relative h-full w-full min-w-0 max-w-full shrink-0 overflow-hidden" title="Click to view & zoom">
              {near && (
                <>
                  {/* Whole photo, never cropped or stretched; a soft blurred
                      copy of the same photo fills the empty sides. */}
                  <img src={img.fileUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
                  <img src={img.fileUrl} alt={img.title} decoding="async" className="relative h-full w-full object-contain" />
                </>
              )}
              {img.mediaSource && img.mediaSource !== "UNSPECIFIED" && <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2.5 py-1 text-[10px] font-medium text-white/90">
                {img.mediaSource === "SAMPLE" ? "Illustrative / sample visual" : "Actual property media"}
              </span>}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/40 to-transparent" />
            </button>
          );
        })}
      </div>

      {n > 1 && (
        <>
          <button onClick={() => go(i - 1)} aria-label="Previous image" className="absolute left-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/70">
            <ChevronLeft size={18} />
          </button>
          <button onClick={() => go(i + 1)} aria-label="Next image" className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur transition hover:bg-black/70">
            <ChevronRight size={18} />
          </button>
          {/* Dots only for short galleries; long ones use the "2 / 104" counter. */}
          {n <= 12 && <div className="absolute inset-x-0 bottom-2.5 flex items-center justify-center gap-1.5">
            {images.map((_, idx) => (
              <button key={idx} onClick={() => go(idx)} aria-label={`Go to image ${idx + 1}`} className={`h-1.5 rounded-full transition-all ${idx === i ? "w-5 bg-white" : "w-1.5 bg-white/40"}`} />
            ))}
          </div>}
          <span className="absolute right-3 top-3 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white/90">{i + 1} / {n}</span>
        </>
      )}
    </div>
  );
}

/* ── Main page ────────────────────────────────────────────────────────────── */
export default function ProjectPresentationPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null>(null);
  const [assets, setAssets] = useState<ProjectAsset[]>([]);
  const [units, setUnits] = useState<PresentationUnit[]>([]);
  const [unitSummary, setUnitSummary] = useState<UnitSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [lightbox, setLightbox] = useState<{ images: ProjectAsset[]; index: number } | null>(null);
  const [leadModalOpen, setLeadModalOpen] = useState(false);
  const [siteVisitDraft, setSiteVisitDraft] = useState<SiteVisitDraft | undefined>();
  const coords = useLocationStore((s) => s.coords);
  const requestVisitorLocation = useLocationStore((s) => s.request);
  const locationStatus = useLocationStore((s) => s.status);
  const distanceKm =
    coords && project && typeof project.lat === "number" && typeof project.lng === "number"
      ? haversineKm(coords, { lat: project.lat, lng: project.lng })
      : null;

  useEffect(() => {
    api
      .get(`/presentation/${id}`)
      .then((res) => {
        setProject(res.data.project);
        setAssets(res.data.assets);
        setUnits(res.data.units ?? []);
        setUnitSummary(res.data.unitSummary ?? null);
      })
      .catch((err: any) => toast.error(err?.response?.data?.error || "Failed to load presentation"))
      .finally(() => setLoading(false));
    // Count this visit (fire-and-forget).
    api.post(`/inventory/${id}/view`).catch(() => null);
  }, [id]);

  useEffect(() => {
    const state = location.state as { resumeSiteVisit?: boolean; siteVisitDraft?: SiteVisitDraft } | null;
    if (!project || !state?.resumeSiteVisit) return;
    setSiteVisitDraft(state.siteVisitDraft);
    setLeadModalOpen(true);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate, project]);

  const bySection = useMemo(() => {
    const map = new Map<string, ProjectAsset[]>();
    for (const section of ASSET_SECTIONS) {
      const catValues = section.categories.map((c) => c.value);
      const items = assets.filter((a) => catValues.includes(a.category));
      if (items.length > 0) map.set(section.key, items);
    }
    return map;
  }, [assets]);

  // Every photo across all categories, for the hero banner at the top —
  // gallery photos and renders first, plans and document scans after.
  const heroImages = useMemo(() => {
    const rank = (a: ProjectAsset) => (["GALLERY_IMAGE", "EXTERIOR_IMAGE", "INTERIOR_IMAGE"].includes(a.category) ? 0 : /RENDER|ARCHITECTURE|VIEW_360/.test(a.category) ? 1 : 2);
    return assets
      .filter((a) => IMAGE_MIMES.test(a.mimeType))
      .map((a, idx) => ({ a, idx }))
      .sort((x, y) => rank(x.a) - rank(y.a) || x.idx - y.idx)
      .map(({ a }) => a);
  }, [assets]);

  useEffect(() => {
    document.title = project ? `TRUVI — ${project.name} | Projects` : "TRUVI — Projects";
    return () => { document.title = "TRUVI"; };
  }, [project?.name]);

  if (loading) return <div className="min-h-screen p-10 text-white">Loading presentation…</div>;
  if (!project) {
    return (
      <main className="min-h-screen p-10 text-white">
        <p className="text-muted-foreground">Presentation not found.</p>
        <Link to="/projects" className="mt-3 inline-block text-sm text-blue-400 hover:underline">← Back to Projects</Link>
      </main>
    );
  }

  const listedCompanyName = typeof project.developerId === "object"
    ? project.developerId.companyName?.trim() || project.developerId.developerProfile?.companyName?.trim() || null
    : null;
  const info = project.presentationInfo;
  const knownPrices = units.map((unit) => unit.price).filter((price) => Number.isFinite(price) && price > 0);
  const priceFrom = project.minPrice ?? (knownPrices.length ? Math.min(...knownPrices) : null);
  const totalUnits = unitSummary?.total ?? project.totalUnits ?? project.plotCount ?? units.length;
  const availableUnits = project.availabilityStatus === "SOLD_OUT" ? 0 : unitSummary?.available ?? project.availableUnits;
  const propertyDetails = project.propertyDetails ?? {};
  const projectFacts = Object.entries(propertyDetails).filter(([key, value]) => key !== "amenities" && propertyValue(value) !== null);
  const amenityDetails = propertyDetails.amenities && typeof propertyDetails.amenities === "object"
    ? Object.entries(propertyDetails.amenities as Record<string, { status?: string; monthlyCharge?: number }>) : [];
  const projectSections = [
    { id: "overview", label: "Overview" },
    { id: "location", label: "Location" },
    ...((info || project.projectType) ? [{ id: "features", label: "Highlights" }] : []),
    ...(units.length > 0 ? [{ id: "project-availability", label: "Availability" }] : []),
    ...(assets.length > 0 ? [{ id: "project-gallery", label: "Project gallery" }] : []),
  ];

  function openLightbox(images: ProjectAsset[], asset: ProjectAsset) {
    setLightbox({ images, index: images.indexOf(asset) });
  }

  function renderAsset(asset: ProjectAsset, sectionImages: ProjectAsset[]) {
    if (IMAGE_MIMES.test(asset.mimeType)) {
      return (
        <button
          key={asset._id}
          onClick={() => openLightbox(sectionImages, asset)}
          className="group relative overflow-hidden rounded-xl border border-white/10 text-left"
          title="Click to view & zoom"
        >
          <img src={asset.fileUrl} alt={asset.title} loading="lazy" className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-105" />
          {asset.mediaSource && asset.mediaSource !== "UNSPECIFIED" && <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-1 text-[9px] font-medium text-white/90">
            {asset.mediaSource === "SAMPLE" ? "Sample visual" : "Actual property photo"}
          </span>}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3 pt-8">
            <p className="text-xs font-medium text-white truncate">{asset.title}</p>
            <p className="text-[10px] text-white/60">{categoryLabel(asset.category)}</p>
          </div>
          <span className="absolute right-2 top-2 rounded-full bg-black/50 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
            <ZoomIn size={13} />
          </span>
        </button>
      );
    }
    if (VIDEO_MIMES.test(asset.mimeType)) {
      return (
        <div key={asset._id} className="overflow-hidden rounded-xl border border-white/10">
          <video controls preload="metadata" className="aspect-video w-full bg-black">
            <source src={asset.fileUrl} type={asset.mimeType} />
          </video>
          <div className="p-3">
            <p className="text-xs font-medium text-white truncate">{asset.title}</p>
            <p className="text-[10px] text-muted-foreground">{categoryLabel(asset.category)}{asset.mediaSource === "SAMPLE" ? " · Illustrative / sample" : asset.mediaSource === "ACTUAL" ? " · Actual property media" : ""}</p>
          </div>
        </div>
      );
    }
    // Non-visual: downloadable card
    return (
      <a
        key={asset._id}
        href={asset.fileUrl}
        download={asset.fileName}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-3 rounded-xl border border-white/10 glass p-4 hover:border-blue-500/50 transition-colors"
      >
        <FileText size={20} className="text-blue-400 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-white truncate">{asset.title}</p>
          <p className="text-[11px] text-muted-foreground truncate">
            {categoryLabel(asset.category)} · {asset.fileName} · {formatSize(asset.sizeBytes)}
          </p>
        </div>
        <Download size={15} className="text-muted-foreground shrink-0" />
      </a>
    );
  }

  return (
    <main className="truvi-inventory-surface min-h-screen min-w-0 max-w-full overflow-x-clip p-4 pb-28 text-white sm:p-6 md:p-10">
      {lightbox && (
        <Lightbox
          images={lightbox.images}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onNavigate={(i) => setLightbox((lb) => (lb ? { ...lb, index: i } : lb))}
        />
      )}
      {leadModalOpen && project.availabilityStatus !== "SOLD_OUT" && (
        <AddLeadModal
          project={{
            _id: project._id,
            name: project.name,
            location: project.location,
            city: project.city,
          }}
          initialDraft={siteVisitDraft}
          onClose={() => setLeadModalOpen(false)}
        />
      )}

      <div className="mx-auto max-w-[1440px]">
        <Link to="/projects" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-white">
          <ArrowLeft size={14} /> Back to Projects
        </Link>

        {/* Large, image-led project opening with a compact media counter. */}
        <div className="relative">
          <HeroCarousel images={heroImages} onOpen={(img) => openLightbox(heroImages, img)} />
          {project.availabilityStatus === "SOLD_OUT" && (
            <div className="absolute left-4 top-4 z-20 sm:left-6 sm:top-6">
              <SoldOutBadge className="px-4 py-2 text-sm" />
            </div>
          )}
        </div>

        {/* Project overview */}
        <section id="overview" className="mt-5 scroll-mt-28 rounded-3xl border border-white/10 bg-[#0a0d14]/85 p-5 sm:p-7 lg:p-8">
          <div className="grid gap-6 lg:grid-cols-[1fr_0.78fr] lg:items-start">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-sky-300">Truvi Projects</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {project.projectType && (
                  <span className="rounded-full border border-[var(--trust)]/50 bg-[var(--trust)]/15 px-3 py-1 text-xs font-medium text-[var(--trust)]">
                    {PROJECT_TYPE_LABELS[project.projectType] ?? project.projectType}
                  </span>
                )}
                {project.isVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-green-800 bg-green-900/40 px-2.5 py-1 text-xs font-medium text-green-400">
                    <ShieldCheck size={12} /> Truvi verified
                  </span>
                )}
                {project.availabilityStatus === "SOLD_OUT" && <SoldOutBadge className="px-3 py-1" />}
              </div>
              <h1 className="mt-4 break-words font-display text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl lg:text-5xl">
                {project.name}
              </h1>
              <p className="mt-3 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2 text-sm text-muted-foreground">
                <MapPin size={14} className="shrink-0 text-sky-300" />
                <span className="min-w-0 break-words">{formatProjectLocation(project.location, project.city)}</span>
                {distanceKm != null && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-200">
                    <Navigation size={11} /> {formatDistance(distanceKm)} away
                  </span>
                )}
              </p>
              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/55">
                {listedCompanyName && <span className="inline-flex items-center gap-1.5"><Building2 size={13} /> by {listedCompanyName}</span>}
                {project.possessionDate && (
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <CalendarClock size={13} /> Possession {new Date(project.possessionDate).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5"><Eye size={13} /> {(project.viewCount ?? 0).toLocaleString("en-IN")} views</span>
              </div>
              {project.description && (
                <p className="mt-5 max-w-3xl whitespace-pre-line text-sm leading-7 text-foreground/75 sm:text-[15px]">
                  {project.description}
                </p>
              )}
              {projectFacts.length > 0 && <dl className="mt-5 grid gap-2 sm:grid-cols-2">
                {projectFacts.map(([key, value]) => <div key={key} className="rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2">
                  <dt className="text-[10px] uppercase tracking-wide text-white/45">{propertyLabel(key)}</dt>
                  <dd className="mt-0.5 text-sm text-foreground/90">{propertyValue(value)}</dd>
                </div>)}
              </dl>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 rounded-2xl border border-white/10 bg-white/[0.035] p-4 sm:p-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/45">Price from</p>
                <p className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">{priceFrom ? formatINR(priceFrom) : "Price on request"}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Project status</p>
                <p className={`mt-1.5 text-sm font-semibold ${project.availabilityStatus === "SOLD_OUT" ? "text-red-200" : "text-emerald-300"}`}>
                  {project.availabilityStatus === "SOLD_OUT" ? "Sold out" : "Available"}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Plots / units</p>
                <p className="mt-1.5 text-sm font-semibold text-white">{totalUnits > 0 ? totalUnits.toLocaleString("en-IN") : "Contact for details"}</p>
                {availableUnits != null && <p className="mt-0.5 text-xs text-white/50">{availableUnits.toLocaleString("en-IN")} available</p>}
              </div>
            </div>
          </div>

          {project.availabilityStatus === "SOLD_OUT" && (
            <p role="status" className="mt-5 w-fit rounded-xl border border-red-400/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-200">
              This project is currently sold out.
            </p>
          )}
          {amenityDetails.length > 0 && <div className="mt-5 border-t border-white/10 pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-white/55">Amenities &amp; delivery status</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {amenityDetails.map(([id, detail]) => <span key={id} className="rounded-full border border-white/10 bg-white/[0.035] px-3 py-1 text-xs text-foreground/85">
                {propertyLabel(id)} · {detail.status?.replaceAll("_", " ") ?? "Status pending"}{detail.monthlyCharge != null ? ` · ₹${detail.monthlyCharge.toLocaleString("en-IN")}` : ""}
              </span>)}
            </div>
          </div>}
          <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-white/10 pt-5">
            <ProjectPdfDownloadButton project={project} assets={assets} units={units} unitSummary={unitSummary} />
            <Link
              to={`/projects/${project._id}/3d`}
              className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/[0.035] px-5 py-2.5 text-sm font-medium text-white/85 transition hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
            >
              <Box size={15} /> 3D project view
            </Link>
            <ShareProjectButton
              project={project}
              className="inline-flex w-fit items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-5 py-2.5 text-sm font-medium text-emerald-200 transition-all hover:border-emerald-400/60 hover:bg-emerald-500/20"
            />
            {project.availabilityStatus !== "SOLD_OUT" && (
              <button
                type="button"
                onClick={() => { setSiteVisitDraft(undefined); setLeadModalOpen(true); }}
                className="inline-flex w-fit items-center gap-2 rounded-full bg-gradient-to-r from-[var(--trust)] to-[#2563eb] px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:brightness-110"
              >
                <CalendarPlus size={15} /> Book a site visit
              </button>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.07] pt-4">
            <BrochureActions projectId={project._id} projectName={project.name} brochureUrl={project.brochureUrl} />
            <CallDeveloperButton projectId={project._id} />
          </div>
        </section>

        <nav aria-label="Project sections" className="mt-4 flex gap-1.5 overflow-x-auto rounded-2xl border border-white/10 bg-[#0a0d14]/85 p-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {projectSections.map((section) => (
            <a key={section.id} href={`#${section.id}`} className="shrink-0 rounded-full px-4 py-2.5 text-sm text-white/65 transition hover:bg-white/[0.06] hover:text-white">
              {section.label}
            </a>
          ))}
        </nav>
      </div>

      {project.availabilityStatus !== "SOLD_OUT" && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#080b12]/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-lg sm:hidden">
          <button
            type="button"
            onClick={() => {
              setSiteVisitDraft(undefined);
              setLeadModalOpen(true);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--trust)] to-[#2563eb] py-3 text-sm font-semibold text-white"
          >
            <CalendarPlus size={16} /> Book a site visit
          </button>
        </div>
      )}

      {/* Truvi Score & verification intelligence */}
      <div className="mx-auto max-w-[1440px]">
        <section className="mt-8 max-w-3xl">
          <ListingIntelligence projectId={project._id} />
        </section>

        <section id="location" className="mt-10 scroll-mt-28">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-sky-300">Explore the neighbourhood</p>
              <h2 className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">Location &amp; directions</h2>
              <p className="mt-1 text-sm text-white/55">{formatProjectLocation(project.location, project.city)}</p>
            </div>
          </div>
          <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-sky-400/20 bg-sky-500/[0.045] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-sky-300">Distance from your location</p>
              {distanceKm != null ? (
                <>
                  <p className="mt-1 text-lg font-semibold text-white">{formatDistance(distanceKm)}</p>
                  <p className="mt-0.5 text-[11px] text-white/45">Approximate straight-line distance. Open Google Maps directions for the actual road route, distance and travel time.</p>
                </>
              ) : (
                <p className="mt-1 text-sm text-white/65">Allow location access to calculate your approximate distance to this project.</p>
              )}
            </div>
            <button
              type="button"
              onClick={async () => {
                const current = await requestVisitorLocation(true);
                if (!current) toast.error("Location could not be accessed. Allow location permission in your browser and try again.");
              }}
              disabled={locationStatus === "loading"}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-4 py-2.5 text-xs font-semibold text-sky-100 transition hover:bg-sky-500/20 disabled:cursor-wait disabled:opacity-50"
            >
              <Navigation size={14} />
              {locationStatus === "loading" ? "Finding your location…" : coords ? "Refresh my distance" : "Use my location"}
            </button>
          </div>
          <ProjectLocationMap project={project} originCoords={coords} />
          <div className="mt-4 flex justify-end">
            <Link
              to={`/projects/${project._id}/3d`}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/10 px-5 py-2.5 text-sm font-medium text-sky-200 transition hover:bg-sky-500/20"
            >
              <Box size={15} /> View 3D project plan
            </Link>
          </div>
        </section>

      {/* Features & facilities */}
      {(info || project.projectType) && (
        <section id="features" className="mt-10 scroll-mt-28">
          <h2 className="font-display text-2xl font-semibold text-white">Features, Security &amp; Facilities</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <FeatureBlock icon={<Home size={15} />} title="Amenities & Facilities" items={info?.amenities} />
            <FeatureBlock icon={<FingerprintPattern size={15} />} title="Security Systems" items={info?.securityFeatures} />
            <FeatureBlock icon={<Camera size={15} />} title="Smart Home Features" items={info?.smartHomeFeatures} />
            <FeatureBlock icon={<Flame size={15} />} title="Fire Safety Systems" items={info?.fireSafetySystems} />
            <FeatureBlock icon={<Leaf size={15} />} title="Green Building Features" items={info?.greenBuildingFeatures} />
            <FeatureBlock icon={<MapPin size={15} />} title="Location & Connectivity" note={info?.connectivityNotes} />
          </div>
          {info?.constructionProgressNote && (
            <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-900/10 p-5">
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                <Video size={15} /> Latest Construction Progress
              </p>
              <p className="mt-2 text-sm text-foreground/90">{info.constructionProgressNote}</p>
            </div>
          )}
        </section>
      )}

      {/* Nearby amenities — only when the developer/admin has curated real ones */}
      {info?.nearbyAmenities && info.nearbyAmenities.length > 0 && (
        <section className="mt-8">
          <NearbyAmenities projectId={project._id} amenities={info.nearbyAmenities} />
        </section>
      )}

      {/* Possession · Payment plans · Offers.
          The developer's direct sales contact is intentionally NOT shown here —
          buyers and channel partners route through Truvi first, so we never
          expose the developer's phone/email on the public project page. */}
      {(fmtDate(project.possessionDate) || info?.paymentPlans?.length || info?.offers) && (
        <section className="mt-8 grid gap-4 sm:grid-cols-2">
          {fmtDate(project.possessionDate) && (
            <div className="rounded-2xl border border-white/10 glass p-4">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Possession</p>
              <p className="mt-1 text-lg font-semibold text-white">{fmtDate(project.possessionDate)}</p>
            </div>
          )}
          {!!info?.paymentPlans?.length && (
            <div className="rounded-2xl border border-white/10 glass p-4">
              <p className="text-xs uppercase tracking-widest text-muted-foreground">Payment Plans</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {info.paymentPlans.map((pl, i) => (
                  <span key={i} className="rounded-full border border-white/12 bg-white/5 px-3 py-1 text-xs text-white/85">{pl}</span>
                ))}
              </div>
            </div>
          )}
          {info?.offers && (
            <div className="rounded-2xl border border-emerald-500/25 bg-emerald-900/10 p-4">
              <p className="text-xs uppercase tracking-widest text-emerald-300">Current Offers</p>
              <p className="mt-1 text-sm text-foreground/90">{info.offers}</p>
            </div>
          )}
        </section>
      )}

      <PublicLegalDocs projectId={project._id} />

      {/* Plots & availability */}
      {units.length > 0 && (
        <section id="project-availability" className="mt-10 scroll-mt-28">
          <h2 className="flex items-center gap-2 text-lg font-medium">
            <LayoutGrid size={17} className="text-[var(--trust)]" />
            Plots & Availability <span className="text-xs text-muted-foreground">({units.length})</span>
          </h2>

          {unitSummary && (
            <div className="mt-3 flex flex-wrap gap-2">
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-foreground/90">
                Total: <span className="font-semibold text-white">{unitSummary.total}</span>
              </span>
              <span className="rounded-full border border-green-700/60 bg-green-900/30 px-3 py-1 text-xs text-green-300">
                {project.availabilityStatus === "SOLD_OUT" ? "Bookable" : "Available"}: <span className="font-semibold">{project.availabilityStatus === "SOLD_OUT" ? 0 : unitSummary.available}</span>
              </span>
              {Object.entries(unitSummary.byType).map(([type, count]) => (
                <span key={type} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-foreground/90">
                  {type}: <span className="font-semibold text-white">{count}</span>
                </span>
              ))}
            </div>
          )}

          <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10 glass">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-white/10 text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Plot</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Area (sq.ft)</th>
                  <th className="px-4 py-3 font-medium">Price</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Property details</th>
                  <th className="px-4 py-3 font-medium">Photos</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => {
                  const meta = UNIT_STATUS_META[u.status];
                  return (
                    <tr key={u._id} className="border-b border-white/5 last:border-0">
                      <td className="px-4 py-3 font-medium text-white">{u.unitNumber}</td>
                      <td className="px-4 py-3 text-foreground/90">{u.type}</td>
                      <td className="px-4 py-3 text-foreground/90">{u.areaSqft.toLocaleString("en-IN")}</td>
                      <td className="px-4 py-3 text-foreground/90">{formatINR(u.price)}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-foreground/70">
                        {Object.entries(u.propertyDetails ?? {}).filter(([, value]) => propertyValue(value) !== null).slice(0, 4).map(([key, value]) => `${propertyLabel(key)}: ${propertyValue(value)}`).join(" · ") || "—"}
                      </td>
                      <td className="px-4 py-3">
                        {u.assets?.[0] ? <a href={u.assets[0].fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-xs text-sky-300 hover:text-sky-200">
                          <img src={u.assets[0].fileUrl} alt={u.assets[0].title} loading="lazy" className="h-10 w-14 rounded-md object-cover" />
                          {u.assets.length > 1 && <span>+{u.assets.length - 1}</span>}
                        </a> : <span className="text-xs text-muted-foreground">—</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Asset sections */}
      <div id="project-gallery" className="scroll-mt-28">
        {ASSET_SECTIONS.map((section) => {
          const items = bySection.get(section.key);
          if (!items) return null;
          const sectionImages = items.filter((a) => IMAGE_MIMES.test(a.mimeType));
          return (
            <section key={section.key} className="mt-10">
              <h2 className="flex items-center gap-2 text-lg font-medium">
                {section.title} <span className="text-xs text-muted-foreground">({items.length})</span>
                {items.length > 1 && <span className="ml-1 text-[11px] font-normal text-white/40">swipe →</span>}
              </h2>
              {/* Horizontal, swipeable card carousel (was a static grid). */}
              <div
                role="region"
                aria-label={`${section.title} media gallery`}
                tabIndex={0}
                className="mt-3 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {items.map((asset) => (
                  <div key={asset._id} className="w-64 shrink-0 snap-start sm:w-72">
                    {renderAsset(asset, sectionImages)}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {assets.length === 0 && units.length === 0 && (
        <div className="mt-10 rounded-2xl border border-white/10 glass p-10 text-center">
          <p className="text-sm text-muted-foreground">
            No presentation materials have been published for this project yet.
          </p>
        </div>
      )}

      {/* Per-listing discussion — channel partners & team (names stay private) */}
      <ProjectComments projectId={project._id} />
      </div>
    </main>
  );
}
