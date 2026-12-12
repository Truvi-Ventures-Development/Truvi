import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { getInventory, peekInventory } from "@/lib/inventoryCache";
import { toast } from "sonner";
import {
  Search, Star, ShieldCheck, MapPin, ArrowRight, Heart,
  MessageCircle, SlidersHorizontal, X, Eye, Navigation, Plus,
} from "lucide-react";
import VisitorGateModal from "@/components/VisitorGateModal";
import ListingIntelligence from "@/components/ListingIntelligence";
import MediaCarousel from "@/components/MediaCarousel";
import { shareProjectOnWhatsApp } from "@/components/ShareProjectButton";
import WhatsAppGlyph from "@/components/WhatsAppGlyph";
import { SiteNav } from "@/components/SiteNav";
import { formatCompactINR } from "@/lib/utils";
import { haversineKm, formatDistance } from "@/lib/geo";
import { useLocationStore } from "@/store/locationStore";
import type { Project, ProjectType } from "@/types";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import AddLeadModal from "@/components/leads/AddLeadModal";
import OfferDetailsModal, { OfferBadge } from "@/components/leads/OfferDetailsModal";
import { LEAD_CREATOR_ROLES, type PublicOffer } from "@/components/leads/inventoryLeadShared";
import SoldOutBadge from "@/components/SoldOutBadge";

const WA_NUMBER = "917054280101";

/* ── Category filter (kept for the Saved view + ?cat= deep links) ───────────── */
type CategoryKey = "ALL" | "SAVED" | "APARTMENT" | "VILLA" | "PLOT" | "COMMERCIAL" | "LAND";

function matchesCategory(type: ProjectType | undefined, cat: CategoryKey): boolean {
  if (cat === "ALL" || cat === "SAVED") return true;
  const t = type ?? "";
  switch (cat) {
    case "APARTMENT": return t === "APARTMENT" || t === "RESIDENTIAL" || t === "MIXED";
    case "VILLA": return t === "VILLA";
    case "PLOT": return t === "PLOTTED";
    case "COMMERCIAL": return t === "COMMERCIAL" || t === "INDUSTRIAL";
    case "LAND": return t === "LAND";
    default: return true;
  }
}

const TYPE_LABEL: Record<string, string> = {
  APARTMENT: "Apartment", VILLA: "Villa", PLOTTED: "Plot", COMMERCIAL: "Commercial",
  INDUSTRIAL: "Industrial", LAND: "Land", MIXED: "Mixed-use", RESIDENTIAL: "Residential",
};

type SortKey = "RECOMMENDED" | "PRICE_LOW" | "PRICE_HIGH" | "TRUST";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "RECOMMENDED", label: "Recommended" },
  { key: "PRICE_LOW", label: "Price: Low to High" },
  { key: "PRICE_HIGH", label: "Price: High to Low" },
  { key: "TRUST", label: "Trust Score" },
];

/* ── Shortlist (localStorage, scoped PER ACCOUNT) ───────────────────────────
   Saving requires an account. The saved list is keyed strictly by the signed-in
   user's id, so switching accounts on the same device never shows one account's
   saves under another — and once you log out, you have NO saved list (the
   feature belongs to the account, not the device). There is deliberately no
   "guest" bucket: a signed-out visitor sees an empty Saved tab. */
const shortlistKey = (userId: string) => `truvi-shortlist:${userId}`;
function loadShortlist(userId?: string | null): Set<string> {
  if (!userId) return new Set(); // signed out → nothing saved
  try {
    return new Set(JSON.parse(localStorage.getItem(shortlistKey(userId)) || "[]"));
  } catch {
    return new Set();
  }
}

const CATEGORY_KEYS = new Set<CategoryKey>(["ALL", "SAVED", "APARTMENT", "VILLA", "PLOT", "COMMERCIAL", "LAND"]);
const CATEGORY_FILTERS: { key: CategoryKey; label: string }[] = [
  { key: "ALL", label: "All properties" },
  { key: "APARTMENT", label: "Apartments" },
  { key: "VILLA", label: "Villas" },
  { key: "PLOT", label: "Plots" },
  { key: "COMMERCIAL", label: "Commercial" },
  { key: "LAND", label: "Land" },
  { key: "SAVED", label: "Saved" },
];

export default function InventoryPage() {
  const [params, setParams] = useSearchParams();
  // Derived from the URL so switching the bottom "Saved" tab (?cat=SAVED) takes
  // effect even while this page is already mounted.
  const urlCat = params.get("cat") as CategoryKey | null;
  const category: CategoryKey = urlCat && CATEGORY_KEYS.has(urlCat) ? urlCat : "ALL";
  const [projects, setProjects] = useState<Project[]>(() => peekInventory() ?? []);
  const [search, setSearch] = useState(() => params.get("q") ?? "");
  const [sort, setSort] = useState<SortKey>("RECOMMENDED");
  const [nearMe, setNearMe] = useState(params.get("near") === "1");
  const [loading, setLoading] = useState(() => peekInventory() === null);
  const [showGate, setShowGate] = useState(false);
  const { user } = useAuth();
  // The signed-in user's id — read both keys: /auth/me returns `_id` while a
  // freshly-logged-in session may carry `id`. Missing this made saving fail
  // right after login ("Please log in to save").
  const uid = user ? (user._id ?? (user as unknown as { id?: string }).id ?? null) : null;
  const [saved, setSaved] = useState<Set<string>>(() => loadShortlist(uid));
  const [scoreProject, setScoreProject] = useState<Project | null>(null);
  // "+" Add Lead (Buyer / Channel Partner / Ambassador) and Special Offers.
  const [leadProject, setLeadProject] = useState<Project | null>(null);
  const [offerProject, setOfferProject] = useState<Project | null>(null);
  const [offers, setOffers] = useState<PublicOffer[]>([]);
  const canAddLead = !!user && (LEAD_CREATOR_ROLES as readonly string[]).includes(user.role);
  const navigate = useNavigate();
  const coords = useLocationStore((s) => s.coords);
  const locStatus = useLocationStore((s) => s.status);
  const requestLocation = useLocationStore((s) => s.request);

  function selectCategory(next: CategoryKey) {
    setParams((current) => {
      const updated = new URLSearchParams(current);
      if (next === "ALL") updated.delete("cat");
      else updated.set("cat", next);
      return updated;
    }, { replace: true });
  }

  // One-time cleanup: earlier builds stored signed-out saves in a shared
  // "guest" bucket, which is why a saved property could linger after logout on
  // this device. Remove it so those stale saves disappear for good.
  useEffect(() => {
    try { localStorage.removeItem("truvi-shortlist:guest"); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    document.title = "TRUVI — Inventory";
    getInventory()
      .then((list) => setProjects(list))
      .catch((err: any) => {
        // Only alarm the user when there's genuinely nothing to show. If we
        // already have a (possibly cached) list on screen, a background refresh
        // failure shouldn't pop a scary "Failed to load" toast over a working
        // page.
        if (peekInventory() === null) {
          toast.error(err?.response?.data?.error || "Failed to load inventory");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  // Live offers the viewer is eligible for (the server filters by role/dates).
  useEffect(() => {
    api.get("/offers/active").then((res) => setOffers(res.data.offers ?? [])).catch(() => setOffers([]));
  }, [user?.role]);
  const offerByProject = useMemo(() => {
    const m = new Map<string, PublicOffer>();
    // A project-wide offer is the one shown on the card; else a unit offer.
    for (const o of offers) if (!o.unitId && !m.has(o.projectId)) m.set(o.projectId, o);
    for (const o of offers) if (!m.has(o.projectId)) m.set(o.projectId, o);
    return m;
  }, [offers]);

  function openAddLead(project: Project) {
    if (!user) {
      toast.error("Sign in to add a lead or book a site visit.");
      navigate("/login");
      return;
    }
    setOfferProject(null);
    setLeadProject(project);
  }

  useEffect(() => {
    if (!user && localStorage.getItem("truvi-welcome-seen")) {
      const t = setTimeout(() => setShowGate(true), 800);
      return () => clearTimeout(t);
    }
  }, [user]);

  // Toggle "Near Me" — when switching on, get a location fix first and tell the
  // user if it's unavailable, so the button never silently does nothing.
  async function toggleNearMe() {
    const next = !nearMe;
    setNearMe(next);
    if (next) {
      const c = coords ?? (await requestLocation());
      if (!c) toast.error("Turn on location access to sort properties nearest to you.");
    }
  }

  // Reload the shortlist whenever the signed-in account changes (login, logout
  // or switching users) so each account only ever sees its own saved projects.
  useEffect(() => {
    setSaved(loadShortlist(uid));
  }, [uid]);

  const toggleSaved = (id: string) => {
    // Saving is an account feature — a signed-out visitor cannot save (so a
    // save can never leak across accounts or survive logout on a shared device).
    if (!uid) {
      toast.error("Please log in to save properties.");
      return;
    }
    setSaved((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try { localStorage.setItem(shortlistKey(uid), JSON.stringify([...next])); } catch { /* ignore */ }
      return next;
    });
  };

  const priceOf = (p: Project) => p.minPrice ?? (p.minRate ? p.minRate * 1000 : Number.POSITIVE_INFINITY);
  const distOf = (p: Project) =>
    coords && typeof p.lat === "number" && typeof p.lng === "number"
      ? haversineKm(coords, { lat: p.lat, lng: p.lng })
      : Number.POSITIVE_INFINITY;
  // The Truvi Score shown on each card (falls back to the legacy trust_score).
  const scoreOf = (p: Project) => (p as { truviScore?: number }).truviScore ?? p.trustScore ?? 0;

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = projects.filter((p) => {
      if (q && !(p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q) || p.location.toLowerCase().includes(q))) return false;
      if (category === "SAVED") return saved.has(p._id);
      return matchesCategory(p.projectType, category);
    });
    list = [...list].sort((a, b) => {
      // "Near Me" overrides other sorting — nearest first (unlocated last).
      if (nearMe && coords) return distOf(a) - distOf(b);
      if (sort === "PRICE_LOW") return priceOf(a) - priceOf(b);
      if (sort === "PRICE_HIGH") return priceOf(b) - priceOf(a);
      // Use the score actually shown on the card (truviScore), not the legacy
      // trust_score DB column which is almost always null.
      if (sort === "TRUST") return scoreOf(b) - scoreOf(a);
      // Recommended: Prime first, then Truvi Score.
      if (a.isPrimeListing && !b.isPrimeListing) return -1;
      if (!a.isPrimeListing && b.isPrimeListing) return 1;
      return scoreOf(b) - scoreOf(a);
    });
    return list;
  }, [projects, search, category, sort, saved, nearMe, coords]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {showGate && !user && <VisitorGateModal onClose={() => setShowGate(false)} />}

      <SiteNav />

      <main className="truvi-inventory-surface min-h-screen px-4 pb-28 pt-[calc(7.5rem+env(safe-area-inset-top))] text-white sm:px-6 md:px-10 md:pt-32">
        <div className="mx-auto max-w-[1320px]">
          {/* Editorial title + search create a calmer, more deliberate first view. */}
          <section className="relative isolate overflow-hidden rounded-[28px] border border-white/10 bg-[linear-gradient(125deg,rgba(20,25,33,0.9),rgba(10,14,20,0.76)_58%,rgba(15,24,34,0.82))] px-5 py-7 shadow-[0_26px_80px_rgba(0,0,0,0.22)] sm:rounded-[34px] sm:px-8 sm:py-9 lg:px-12 lg:py-12">
            <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 -z-10 size-[28rem] rounded-full bg-[radial-gradient(circle,rgba(184,157,104,0.16),transparent_68%)]" />
            <div className="grid items-end gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
              <div className="max-w-2xl">
                <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-[#d4c39a] sm:text-xs">
                  <span className="h-px w-8 bg-[#d4c39a]/70" /> Truvi verified collection
                </p>
                <h1 className="mt-4 max-w-2xl font-display text-[2.65rem] font-medium leading-[1.04] tracking-[-0.035em] text-white sm:text-5xl lg:text-[3.7rem]">
                  Find a place <span className="text-[#e2d2aa]">worth owning.</span>
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-6 text-white/65 sm:text-base sm:leading-7">
                  Explore considered projects with verified details, live availability, and a real team ready to help.
                </p>
              </div>

              <div className="rounded-[22px] border border-white/10 bg-black/25 p-3 backdrop-blur-xl sm:p-4">
                <label htmlFor="inventory-search" className="mb-2 block px-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/45">
                  Search the collection
                </label>
                <div className="relative">
                  <Search size={18} strokeWidth={1.8} className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-[#d4c39a]" />
                  <input
                    id="inventory-search"
                    type="search"
                    placeholder="Project, city or neighbourhood"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-12 w-full rounded-[15px] border border-white/10 bg-white/[0.055] pl-11 pr-11 text-sm text-white placeholder:text-white/35 outline-none transition focus:border-[#d4c39a]/55 focus:bg-white/[0.075] focus:ring-2 focus:ring-[#d4c39a]/10"
                  />
                  {search && (
                    <button onClick={() => setSearch("")} aria-label="Clear search" className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-white/55 transition hover:bg-white/10 hover:text-white">
                      <X size={15} />
                    </button>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 px-1">
                  <p className="text-xs text-white/45">Search across locations and projects</p>
                  <button
                    onClick={toggleNearMe}
                    aria-pressed={nearMe}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition ${nearMe ? "bg-[#d4c39a] text-[#171713]" : "border border-white/12 bg-white/[0.04] text-white/75 hover:bg-white/[0.09]"}`}
                  >
                    <Navigation size={13} className={nearMe && locStatus === "loading" ? "animate-pulse" : ""} />
                    {nearMe ? "Nearest" : "Near me"}
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Simple category navigation keeps the collection easy to scan. */}
          <nav aria-label="Property categories" className="mt-8 overflow-x-auto border-b border-white/10 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <div className="flex min-w-max items-center gap-1.5 pb-3">
              {CATEGORY_FILTERS.map((filter) => {
                const active = category === filter.key;
                return (
                  <button
                    key={filter.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectCategory(filter.key)}
                    className={`rounded-full px-4 py-2.5 text-sm transition ${active ? "bg-[#e2d2aa] font-semibold text-[#191813] shadow-[0_6px_20px_rgba(0,0,0,0.18)]" : "border border-transparent text-white/60 hover:border-white/10 hover:bg-white/[0.045] hover:text-white"}`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>
          </nav>

          <section className="mt-6" aria-label="Property results">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-white/40">
                  {category === "SAVED" ? "Your collection" : "Explore Truvi projects"}
                </p>
                <h2 className="mt-1 font-display text-xl font-medium text-white sm:text-2xl">
                  {category === "SAVED" ? "Saved properties" : "Places to make your own"}
                </h2>
                <p className="mt-1 text-xs text-white/45 sm:text-sm">
                  Showing {results.length} of {projects.length} propert{projects.length === 1 ? "y" : "ies"}
                  {search.trim() ? ` for “${search.trim()}”` : ""}
                </p>
              </div>
              <label className="inline-flex h-11 items-center gap-2 rounded-full border border-white/12 bg-white/[0.035] px-4 text-xs text-white/75 transition focus-within:border-[#d4c39a]/45">
                <SlidersHorizontal size={14} aria-hidden="true" className="text-[#d4c39a]" />
                <span className="sr-only">Sort properties</span>
                <select
                  id="inventory-sort-select"
                  name="sort"
                  aria-label="Sort properties"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortKey)}
                  className="bg-transparent outline-none [&>option]:bg-[#0a0d14]"
                >
                  {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select>
              </label>
            </div>

            {loading ? (
              <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }, (_, index) => <div key={index} className="aspect-[0.91] animate-pulse rounded-[26px] border border-white/[0.07] bg-white/[0.035]" />)}
              </div>
            ) : results.length === 0 ? (
              <div className="mt-10 rounded-[24px] border border-white/10 bg-white/[0.025] px-5 py-14 text-center">
                <p className="font-display text-xl text-white">{category === "SAVED" ? "Your shortlist is waiting" : "No properties found"}</p>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-white/55">
                  {category === "SAVED"
                    ? user ? "Save a property with the heart button and it will appear here." : "Sign in to keep a private shortlist of properties you like."
                    : "Try another location or clear your search to see more of the collection."}
                </p>
                {search && <button onClick={() => setSearch("")} className="mt-5 rounded-full border border-[#d4c39a]/35 px-4 py-2 text-xs font-semibold text-[#e2d2aa] transition hover:bg-[#d4c39a]/10">Clear search</button>}
              </div>
            ) : (
              <>
                <h2 className="sr-only">Property listings</h2>
                <div className="mt-5 grid items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-3 xl:gap-6">
                  {results.map((project) => (
                    <ListingCard
                      key={project._id}
                      project={project}
                      isPrime={!!project.isPrimeListing}
                      saved={saved.has(project._id)}
                      onToggleSaved={() => toggleSaved(project._id)}
                      onOpenScore={() => setScoreProject(project)}
                      offer={offerByProject.get(project._id) ?? null}
                      onOpenOffer={() => setOfferProject(project)}
                      onAddLead={!user || canAddLead ? () => openAddLead(project) : undefined}
                    />
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      {/* Truvi Score breakdown — opens as a popup right on the inventory page. */}
      {scoreProject && (
        <ScoreModal project={scoreProject} onClose={() => setScoreProject(null)} />
      )}

      {offerProject && offerByProject.get(offerProject._id) && (
        <OfferDetailsModal
          offer={offerByProject.get(offerProject._id)!}
          projectName={offerProject.name}
          onClose={() => setOfferProject(null)}
          onAddLead={!user || canAddLead ? () => openAddLead(offerProject) : undefined}
        />
      )}

      {leadProject && (
        <AddLeadModal
          project={leadProject}
          offer={offerByProject.get(leadProject._id) ?? null}
          onClose={() => setLeadProject(null)}
        />
      )}
    </>
  );
}

/* ── Truvi Score popup (opened from a card's score badge) ──────────────────── */
function ScoreModal({ project, onClose }: { project: Project; onClose: () => void }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[#0a0d14]/97 shadow-2xl backdrop-blur-xl sm:rounded-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sky-300/80">Truvi Score</p>
            <p className="truncate font-display text-sm font-semibold text-white">{project.name}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid size-8 shrink-0 place-items-center rounded-full border border-white/15 text-white/80 hover:bg-white/10">
            <X size={16} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-4">
          <ListingIntelligence projectId={project._id} />
          <Link
            to={`/inventory/${project._id}/presentation`}
            onClick={onClose}
            className="mt-4 flex items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.08]"
          >
            Open full listing <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ── Marketplace listing card (99acres / MagicBricks style, Truvi dark) ─────── */

function priceBadge(project: Project): string {
  if (project.minPrice) return formatCompactINR(project.minPrice);
  if (project.minRate) return `₹${project.minRate.toLocaleString("en-IN")}/sq ft`;
  return "Price on request";
}

function ListingCard({
  project, isPrime, saved, onToggleSaved, onOpenScore, offer, onOpenOffer, onAddLead,
}: {
  project: Project;
  isPrime: boolean;
  saved: boolean;
  onToggleSaved: () => void;
  onOpenScore: () => void;
  offer: PublicOffer | null;
  onOpenOffer: () => void;
  /** Opens the Add Lead form; absent for roles that don't add leads. */
  onAddLead?: () => void;
}) {
  const navigate = useNavigate();
  const coords = useLocationStore((s) => s.coords);
  const distanceKm =
    coords && typeof project.lat === "number" && typeof project.lng === "number"
      ? haversineKm(coords, { lat: project.lat, lng: project.lng })
      : null;

  const devName = typeof project.developerId === "object" ? (project.developerId as any).name : null;
  const typeLabel = project.projectType ? TYPE_LABEL[project.projectType] : null;
  const possessionYear = project.possessionDate ? new Date(project.possessionDate).getFullYear() : null;

  const waText = encodeURIComponent(
    `Hi Truvi Ventures, I'm interested in ${project.name} at ${project.location}, ${project.city}. Please share the details.`,
  );

  return (
    <div
      className={`group relative min-w-0 rounded-[24px] border bg-[#0a0d14] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_55px_rgba(0,0,0,0.32)] ${isPrime ? "border-[#d4c39a]/35 hover:border-[#d4c39a]/65" : "border-white/10 hover:border-white/20"}`}
    >
      <div className="flex h-full flex-col overflow-hidden rounded-[23px] bg-[#0a0d14]">
        {/* Media carousel (images + videos) → details */}
        <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#111720]">
          <MediaCarousel
            media={project.media}
            fallback={project.coverImageUrl}
            alt={project.name}
            onOpen={() => navigate(`/inventory/${project._id}/presentation`)}
            className="absolute inset-0 h-full w-full"
            thumb
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-black/25" />
          {project.availabilityStatus === "SOLD_OUT" && (
          <SoldOutBadge className="pointer-events-none absolute bottom-3 left-3 z-10 px-3.5 py-1.5 text-xs" />
          )}

          {/* Top badges */}
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
            {isPrime && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#f4e5ba]/35 bg-[#17150f]/85 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#f1dfb3] shadow-lg backdrop-blur">
                <Star size={9} fill="currentColor" /> Prime
              </span>
            )}
          </div>

          {/* Shortlist heart */}
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggleSaved(); }}
            title={saved ? "Remove from shortlist" : "Add to shortlist"}
            aria-label={saved ? "Remove from shortlist" : "Add to shortlist"}
            className="absolute right-3 top-3 z-10 grid size-9 place-items-center rounded-full border border-white/20 bg-black/50 text-white backdrop-blur transition hover:bg-black/70"
          >
            <Heart size={16} className={saved ? "fill-rose-400 text-rose-400" : ""} />
          </button>

          {/* Price + distance + verified on the media */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4 sm:p-5">
            <div className="min-w-0 rounded-xl border border-white/15 bg-black/45 px-3.5 py-2 backdrop-blur-md">
              <span className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-white/65">Starting from</span>
              <span className="mt-0.5 block truncate font-display text-lg font-semibold leading-tight text-white drop-shadow sm:text-xl">
                {priceBadge(project)}
              </span>
            </div>
            <div className="flex flex-col items-end gap-1">
              {distanceKm != null && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/55 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur">
                  <Navigation size={10} /> {formatDistance(distanceKm)}
                </span>
              )}
              {project.isVerified && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-black/55 px-2.5 py-1 text-[11px] font-medium text-emerald-300 backdrop-blur">
                  <ShieldCheck size={11} /> Verified
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Body → details */}
        <Link to={`/inventory/${project._id}/presentation`} className="block flex-1">
          <div className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="min-w-0 line-clamp-2 font-display text-lg font-semibold leading-snug text-white transition-colors group-hover:text-[#f0e2be]">{project.name}</h2>
              {(() => {
                const score = project.truviScore ?? project.trustScore;
                if (typeof score !== "number") return null;
                // Tapping the badge opens the Truvi Score breakdown popup in place.
                return (
                  <button
                    type="button"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); onOpenScore(); }}
                    className="inline-flex shrink-0 flex-col items-center rounded-xl border border-[#d4c39a]/25 bg-[#d4c39a]/[0.07] px-2.5 py-1.5 leading-none text-[#e7d9b5] transition hover:bg-[#d4c39a]/[0.13]"
                    title="Truvi Score — tap to see why"
                  >
                    <span className="text-[8px] font-semibold uppercase tracking-[0.14em] text-[#d4c39a]/75">Truvi Score</span>
                    <span className="mt-0.5 font-display text-sm font-bold text-white">{score}</span>
                  </button>
                );
              })()}
            </div>
            <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-white/55">
              <MapPin size={12} className="shrink-0 text-[#d4c39a]" />
              <span className="min-w-0 truncate">{project.location}, {project.city}{devName ? ` · ${devName}` : ""}</span>
            </p>

            {/* Meta chips */}
            <div className="mt-4 flex flex-wrap gap-1.5 text-[10px] text-white/70">
              {typeLabel && <span className="rounded-full border border-white/10 bg-white/[0.035] px-2.5 py-1">{typeLabel}</span>}
              {possessionYear && <span className="rounded-full border border-white/10 bg-white/[0.035] px-2.5 py-1">Possession {possessionYear}</span>}
              {(() => {
                // Server-computed: declared total → largest unit number entered →
                // counted rows. Label as "plots" for plotted/land projects.
                const count = project.plotCount ?? project.totalUnits ?? project.unitCount ?? 0;
                if (count <= 0) return null;
                const noun = project.projectType === "PLOTTED" || project.projectType === "LAND" ? "plots" : "units";
                return <span className="rounded-full border border-white/10 bg-white/[0.035] px-2.5 py-1">{count} {noun}</span>;
              })()}
              {(project.unitCount ?? 0) > 0 && (
                <span className={`rounded-full border px-2.5 py-1 ${project.availabilityStatus === "SOLD_OUT" ? "border-red-400/30 bg-red-500/10 text-red-200" : "border-emerald-400/25 bg-emerald-500/10 text-emerald-200"}`}>
                  {project.availabilityStatus === "SOLD_OUT" ? "Project sold out" : `${project.availableUnits ?? 0} available`}
                </span>
              )}
              {typeof project.viewCount === "number" && project.viewCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.035] px-2.5 py-1"><Eye size={10} /> {project.viewCount}</span>
              )}
            </div>

            {offer && <OfferBadge offer={offer} onOpen={onOpenOffer} />}
          </div>
        </Link>

        {/* Actions row */}
        <div className="mt-auto flex items-center gap-2 border-t border-white/[0.08] p-3.5">
          <a
            href={`https://wa.me/${WA_NUMBER}?text=${waText}`}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#d4c39a]/30 bg-[#d4c39a]/[0.09] py-2.5 text-xs font-semibold text-[#f0e2be] transition hover:border-[#d4c39a]/55 hover:bg-[#d4c39a]/[0.15]"
          >
            <MessageCircle size={14} /> Contact
          </a>
          <Link
            to={`/inventory/${project._id}/presentation`}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/12 bg-white/[0.025] py-2.5 text-xs font-semibold text-white/80 transition hover:bg-white/[0.07] hover:text-white"
          >
            View <ArrowRight size={13} />
          </Link>
          {onAddLead && project.availabilityStatus !== "SOLD_OUT" && (
            <button
              onClick={(e) => { e.preventDefault(); e.stopPropagation(); onAddLead(); }}
              title="Add lead / book a site visit"
              aria-label="Add lead"
              className="grid size-10 shrink-0 place-items-center rounded-xl border border-[var(--trust)]/45 bg-[var(--trust)]/15 text-sky-100 transition hover:bg-[var(--trust)]/25"
            >
              <Plus size={18} strokeWidth={2.4} />
            </button>
          )}
          {project.availabilityStatus === "SOLD_OUT" && (
            <span className="px-2 text-[10px] font-semibold text-red-200">This project is currently sold out.</span>
          )}
          <button
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); shareProjectOnWhatsApp(project); }}
            title="Share on WhatsApp"
            aria-label="Share on WhatsApp"
            className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#25D366]/35 bg-[#25D366]/10 transition hover:bg-[#25D366]/20"
          >
            <WhatsAppGlyph size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}
