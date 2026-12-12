import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { ShieldCheck, BarChart3, MapPin, TrendingUp, PlayCircle, Search } from "lucide-react";
import { SiteNav } from "@/components/SiteNav";
import { TruviMark } from "@/components/TruviMark";
import { VideoBand } from "@/components/landing/VideoBand";
import { api } from "@/lib/api";
import SoldOutBadge from "@/components/SoldOutBadge";
import { useAuthStore } from "@/store/authStore";
import type { Project } from "@/types";

/** Opens the live Ask Truvi assistant (mounted globally in App). */
function openAskTruvi() {
  window.dispatchEvent(new Event("open-ask-truvi"));
}

function scrollToHomepageDemo() {
  document.getElementById("homepage-demo")?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function Reveal({ children }: { children: ReactNode; delay?: number }) {
  return <div>{children}</div>;
}


function Section({
  id,
  children,
  className = "",
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={`relative z-10 mx-auto flex w-full max-w-7xl flex-col justify-center px-4 py-20 sm:px-6 md:px-12 md:py-28 ${className}`}
    >
      {children}
    </section>
  );
}

/* ---------------- Buttons ---------------- */

function GlowButton({
  children,
  variant = "primary",
  href,
  to,
  onClick,
  download,
  target,
}: {
  children: ReactNode;
  variant?: "primary" | "ghost";
  href?: string;
  to?: string;
  onClick?: () => void;
  download?: boolean;
  target?: string;
}) {
  const ghostClass =
    "inline-flex items-center gap-2 rounded-full glass px-6 py-3 text-sm font-medium transition hover:bg-white/10";
  const primaryClass =
    "group relative inline-flex items-center gap-2 overflow-hidden rounded-full px-6 py-3 text-sm font-medium text-white glow-trust";
  const primaryStyle = { background: "linear-gradient(135deg, #11baf3 0%, #1674ef 100%)" };

  const inner =
    variant === "ghost" ? (
      children
    ) : (
      <>
        <span className="relative z-10">{children}</span>
        <span className="relative z-10 transition group-hover:translate-x-1">→</span>
      </>
    );
  const cls = variant === "ghost" ? ghostClass : primaryClass;
  const style = variant === "ghost" ? undefined : primaryStyle;

  if (onClick) {
    return (
      <button onClick={onClick} className={cls} style={style}>
        {inner}
      </button>
    );
  }
  if (to) {
    return (
      <Link to={to} className={cls} style={style}>
        {inner}
      </Link>
    );
  }
  return (
    <a
      href={href ?? "#"}
      className={cls}
      style={style}
      download={download || undefined}
      target={target}
      rel={target ? "noreferrer" : undefined}
    >
      {inner}
    </a>
  );
}

/* ---------------- Content data ---------------- */

const PAIN_CARDS = [
  { title: "Fragmented Data", desc: "Records scattered across portals, brochures, registries and hearsay — never in one place." },
  { title: "Unclear Pricing", desc: "No reliable way to know whether a quoted rate is fair, inflated, or an opportunity." },
  { title: "Hidden Risk", desc: "Litigation, title issues and zoning constraints surface after the decision, not before it." },
  { title: "Broker-led Decisions", desc: "The biggest purchase of a lifetime, guided by whoever has the strongest incentive to close." },
];

const ENGINE_INPUTS = [
  "Property Records",
  "Legal Signals",
  "Market Prices",
  "Infrastructure",
  "Geospatial Data",
  "Buyer Behaviour",
];

const ENGINE_OUTPUTS = [
  "Truvi Score™",
  "Risk Intelligence",
  "Price Intelligence",
  "Growth Potential",
  "Liquidity Signals",
];

const ROTATING_QUESTIONS = [
  "Is this plot overpriced?",
  "What are the risks in this property?",
  "Compare these two locations.",
  "What could this property be worth in 5 years?",
];

const BEFORE_TRUVI = ["Broker opinion", "Multiple portals", "Manual documents", "Guesswork", "Days of research"];
const WITH_TRUVI = ["One property profile", "Truvi Intelligence Engine™ analysis", "Risk Signals™", "Data-backed decision", "Minutes"];

const DEVELOPER_INTEL = [
  { title: "Demand Heatmaps", desc: "Where buyers are actually searching, enquiring and converting — mapped by micro-market." },
  { title: "Pricing Intelligence", desc: "Live rate benchmarks against comparable projects, corridors and circle rates." },
  { title: "Competitor Tracking", desc: "Launches, price moves and absorption of every competing project around yours." },
  { title: "Inventory Signals", desc: "Which configurations move, which stall — across your portfolio and the market's." },
  { title: "Lead Intelligence", desc: "Enquiries scored and tagged by intent, purpose and readiness — not just volume." },
  { title: "Location Opportunity", desc: "Land and corridor opportunities ranked by infrastructure and growth signals." },
];

const FLYWHEEL = ["More Properties", "More Signals", "Better Intelligence", "Better Decisions", "More Users"];

const METHODOLOGY = [
  { n: "01", title: "Data Sources", desc: "Government records, market data, site observations and developer submissions — every input tagged to its origin." },
  { n: "02", title: "Signal Verification", desc: "Each signal is cross-checked against its source. What can't be verified is labelled — never guessed." },
  { n: "03", title: "Intelligence Analysis", desc: "The Truvi Intelligence Engine™ weighs verified signals into risk, price, growth and liquidity intelligence." },
  { n: "04", title: "Confidence Score", desc: "Every output carries a confidence level, so you know how strongly the evidence supports it." },
];

/* ---------- Company profile (from the Truvi Ventures company profile) ---------- */

const COMPANY_VALUES = [
  { k: "Mission", v: "Make Indian real estate transparent through verified intelligence." },
  { k: "Vision", v: "Become India's largest Real Estate Intelligence Platform." },
  { k: "Purpose", v: "Empower buyers, investors, builders and government with trusted information." },
  { k: "North Star", v: "Build India's Real Estate Intelligence Infrastructure." },
  { k: "Values", v: "Transparency, Trust, Technology, Intelligence, Impact." },
];

const ECOSYSTEM = [
  "Home Buyers", "Property Owners", "Investors", "Channel Partners", "Surveyors", "Law Firms",
  "Builders", "Developers", "Banks & NBFCs", "Government Authorities", "Architects", "Technology Partners",
];

const VERIFICATION_STEPS = [
  { n: "01", title: "Property Submission", desc: "Receive property details from verified sources." },
  { n: "02", title: "Document Verification", desc: "Validate ownership, approvals and legal documentation." },
  { n: "03", title: "AI Verification", desc: "AI checks consistency, duplicates and risk indicators." },
  { n: "04", title: "Human Verification", desc: "Expert review for accuracy and authenticity." },
  { n: "05", title: "Quality Assurance", desc: "Final compliance and quality checks." },
  { n: "06", title: "Verified Badge", desc: "The property joins the Truvi verified ecosystem." },
];

const WIN_PILLARS = [
  { title: "Verified Data", desc: "Trusted property information from multiple verified sources." },
  { title: "AI Intelligence", desc: "ML, AI search, recommendation engine and predictive analytics." },
  { title: "Trust Score", desc: "Proprietary scoring combining AI and human verification." },
  { title: "Location Intelligence", desc: "GIS mapping, satellite intelligence and infrastructure analysis." },
  { title: "Builder Intelligence", desc: "Builder reputation, project history and construction quality." },
  { title: "Govt & Enterprise", desc: "RERA, municipal authorities, banks and enterprise APIs." },
  { title: "Scalable Platform", desc: "Cloud-native, API-first, enterprise-ready and future-ready." },
];

const OPPORTUNITY_STATS = [
  { n: "$1.3T+", l: "Indian real estate market opportunity" },
  { n: "500M+", l: "Urban population — rapid urbanization" },
  { n: "800M+", l: "Internet users — growing digital adoption" },
  { n: "AI-First", l: "Next-generation property decisions" },
];

const PARTNER_REASONS = [
  { who: "Government", desc: "Support transparent governance through verified property intelligence." },
  { who: "Builders & Developers", desc: "Increase credibility, visibility and buyer trust." },
  { who: "Banks & Financial Institutions", desc: "Improve valuation accuracy and reduce lending risk." },
  { who: "Investors", desc: "Access reliable market intelligence and smarter investment insights." },
  { who: "Enterprise Clients", desc: "Leverage APIs, analytics and enterprise dashboards." },
  { who: "Home Buyers", desc: "Make confident property decisions using verified information." },
];

const PARTNER_BADGES = ["Trusted Data", "AI Powered", "Enterprise Ready", "Government Ready", "Scalable", "Future Ready"];

/* ---------------- Live showcase data ---------------- */
/* Every showcase number on this page is driven by the platform's real
   Prime Listing and its intelligence profile. The static values below
   are only the fallback for an empty database. */

interface IntelSlim {
  categories: { key: string; verifiedCount: number; totalCount: number }[];
  ai: { confidenceScore: number; riskFlags: string[]; overallStatus: string };
}

export interface Showcase {
  heroQuery: string;
  heroChips: { label: string; value: string; cls: string }[];
  passportTitle: string;
  passportFields: { label: string; value: string }[];
  score: number;
  scoreLabel: string;
  scoreBreakdown: { label: string; value: number }[];
  demoName: string;
  demoSub: string;
  demoRate: string;
  demoScore: number;
  demoSignals: { label: string; value: string; cls: string }[];
}

function useShowcase(): Showcase {
  const [listing, setListing] = useState<Project | null>(null);
  const [intel, setIntel] = useState<IntelSlim | null>(null);

  useEffect(() => {
    api
      .get("/inventory")
      .then((res) => {
        const list: Project[] = res.data.projects ?? [];
        if (list.length === 0) return;
        const prime = list.find((p) => p.isPrimeListing) ?? list[0];
        setListing(prime);
        return api
          .get(`/inventory/${prime._id}/intelligence`)
          .then((r) => setIntel(r.data.intelligence))
          .catch(() => {});
      })
      .catch(() => {}); // fall back to sample content silently
  }, []);

  return deriveShowcase(listing, intel);
}

const GOOD = "border-emerald-400/20 bg-emerald-500/15 text-emerald-300";
const WARN = "border-amber-400/20 bg-amber-500/15 text-amber-300";
const NEUTRAL = "border-white/15 bg-white/10 text-foreground/80";
const TRUST = "border-[var(--trust)]/40 bg-[var(--trust)]/15 text-sky-300";

function deriveShowcase(listing: Project | null, intel: IntelSlim | null): Showcase {
  // Fallback: the sample property shown before any listing exists
  if (!listing) {
    return {
      heroQuery: "Should I buy this plot in Malihabad for ₹1,800/sq ft?",
      heroChips: [
        { label: "Truvi Score™", value: "78 / 100", cls: TRUST },
        { label: "Growth Potential", value: "High", cls: GOOD },
        { label: "Legal Signals", value: "2 detected", cls: WARN },
        { label: "Liquidity", value: "Medium", cls: NEUTRAL },
      ],
      passportTitle: "Residential Plot · Malihabad, Lucknow",
      passportFields: [
        { label: "Property ID", value: "TRV-LKO-004821" },
        { label: "Ownership Signals", value: "Clear · 2 transfers on record" },
        { label: "Legal Risk", value: "Low · no active litigation found" },
        { label: "Price History", value: "₹1,420 → ₹1,850/sq ft (3 yrs)" },
        { label: "Location Score", value: "88 / 100" },
        { label: "Infrastructure Score", value: "84 / 100" },
        { label: "Liquidity Score", value: "75 / 100" },
      ],
      score: 82,
      scoreLabel: "Strong Property",
      scoreBreakdown: [
        { label: "Legal Confidence", value: 91 },
        { label: "Price Fairness", value: 72 },
        { label: "Location", value: 88 },
        { label: "Growth", value: 84 },
        { label: "Liquidity", value: 75 },
      ],
      demoName: "Malihabad, Lucknow",
      demoSub: "Residential plot · Live intelligence sample",
      demoRate: "₹1,850",
      demoScore: 81,
      demoSignals: [
        { label: "Price Fairness", value: "Fair", cls: "text-emerald-300" },
        { label: "5-Year Growth Potential", value: "High", cls: "text-emerald-300" },
        { label: "Liquidity", value: "Medium", cls: "text-amber-300" },
        { label: "Legal Signals™", value: "1 detected", cls: "text-amber-300" },
        { label: "Infrastructure Impact", value: "Positive", cls: "text-emerald-300" },
      ],
    };
  }

  // Per-category verified % from the real intelligence profile
  const pct = (key: string, fallback: number) => {
    const c = intel?.categories.find((x) => x.key === key);
    return c && c.totalCount > 0 ? Math.round((c.verifiedCount / c.totalCount) * 100) : fallback;
  };

  const score = intel?.ai.confidenceScore ?? listing.trustScore ?? 75;
  const scoreLabel = score >= 75 ? "Strong Property" : score >= 55 ? "Promising Property" : "Needs Review";
  const riskCount = intel?.ai.riskFlags.length ?? 0;
  const growth = pct("infrastructure", 80) >= 70 ? "High" : "Medium";
  const liquidityPct = pct("community", 70);
  const liquidity = liquidityPct >= 75 ? "High" : liquidityPct >= 50 ? "Medium" : "Low";
  const rate = listing.minRate ? `₹${listing.minRate.toLocaleString("en-IN")}` : null;
  const priceRange =
    listing.minPrice && listing.maxPrice
      ? `₹${(listing.minPrice / 100000).toFixed(1)} L – ₹${(listing.maxPrice / 100000).toFixed(1)} L`
      : "Being compiled";
  const legalRisk =
    listing.legalRiskLevel === "HIGH" ? "Elevated · records under review"
    : listing.legalRiskLevel === "MEDIUM" ? "Moderate · some checks pending"
    : "Low · no active litigation found";
  const propertyId = `TRV-${listing.city.slice(0, 3).toUpperCase()}-${listing._id.slice(-6).toUpperCase()}`;

  return {
    heroQuery: rate
      ? `Should I buy in ${listing.name}, ${listing.city} at ${rate}/sq ft?`
      : `Should I buy in ${listing.name}, ${listing.city}?`,
    heroChips: [
      { label: "Truvi Score™", value: `${score} / 100`, cls: TRUST },
      { label: "Growth Potential", value: growth, cls: growth === "High" ? GOOD : NEUTRAL },
      { label: "Legal Signals", value: riskCount > 0 ? `${riskCount} detected` : "None found", cls: riskCount > 0 ? WARN : GOOD },
      { label: "Liquidity", value: liquidity, cls: liquidity === "High" ? GOOD : NEUTRAL },
    ],
    passportTitle: `${listing.name} · ${listing.location}, ${listing.city}`,
    passportFields: [
      { label: "Property ID", value: propertyId },
      { label: "Ownership Signals", value: listing.verificationDetails?.titleClearance ? "Clear · title verified" : "Under verification" },
      { label: "Legal Risk", value: legalRisk },
      { label: "Price Range (live units)", value: priceRange },
      { label: "Location Score", value: `${pct("location", 80)} / 100` },
      { label: "Infrastructure Score", value: `${pct("infrastructure", 78)} / 100` },
      { label: "Liquidity Score", value: `${liquidityPct} / 100` },
    ],
    score,
    scoreLabel,
    scoreBreakdown: [
      { label: "Legal Confidence", value: pct("government", 85) },
      { label: "Price Fairness", value: pct("market", 72) },
      { label: "Location", value: pct("location", 82) },
      { label: "Growth", value: pct("infrastructure", 78) },
      { label: "Liquidity", value: liquidityPct },
    ],
    demoName: `${listing.name}`,
    demoSub: `${listing.location}, ${listing.city} · Live intelligence`,
    demoRate: rate ?? "On request",
    demoScore: score,
    demoSignals: [
      { label: "Price Fairness", value: pct("market", 70) >= 60 ? "Fair" : "Review", cls: "text-emerald-300" },
      { label: "5-Year Growth Potential", value: growth, cls: growth === "High" ? "text-emerald-300" : "text-amber-300" },
      { label: "Liquidity", value: liquidity, cls: liquidity === "High" ? "text-emerald-300" : "text-amber-300" },
      { label: "Legal Signals™", value: riskCount > 0 ? `${riskCount} detected` : "None found", cls: riskCount > 0 ? "text-amber-300" : "text-emerald-300" },
      { label: "Infrastructure Impact", value: pct("infrastructure", 75) >= 60 ? "Positive" : "Neutral", cls: "text-emerald-300" },
    ],
  };
}

/* ---------------- Hero: live Ask Truvi demo ---------------- */

function HeroAskDemo({ s }: { s: Showcase }) {
  return (
    <div className="homepage-hero-intelligence-card relative w-full max-w-[710px] text-left">
      <div className="absolute -inset-6 -z-10 opacity-30 blur-3xl" style={{ background: "var(--gradient-aurora)" }} />
      <div className="rounded-2xl glass p-4">
        <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[var(--trust)]/25 text-xs">✦</span>
          <p className="min-w-0 flex-1 text-sm text-foreground/90">{s.heroQuery}</p>
          <motion.span
            className="h-4 w-px shrink-0 bg-white/60"
            animate={{ opacity: [1, 0, 1] }}
            transition={{ duration: 1.1, repeat: Infinity }}
          />
        </div>

        <div className="mt-3">
          <p className="text-[10px] uppercase tracking-[0.18em] text-slate-300">
            Truvi Intelligence Engine™ · analysing signals…
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {s.heroChips.map((chip) => (
              <span
                key={chip.label}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium ${chip.cls}`}
              >
                <span className="opacity-70">{chip.label}</span>
                <span className="font-semibold">{chip.value}</span>
              </span>
            ))}
            <button
              onClick={openAskTruvi}
              className="ml-auto rounded-full bg-foreground px-4 py-1.5 text-[11px] font-semibold text-background transition hover:opacity-90"
            >
              Ask Truvi →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Truvi Intelligence Engine diagram ---------------- */

function EngineDiagram() {
  return (
    <div className="mt-14 grid items-center gap-6 lg:grid-cols-[1fr_auto_1.1fr_auto_1fr]">
      {/* Inputs */}
      <div className="space-y-2.5">
        <p className="mb-3 text-center text-[11px] uppercase tracking-[0.2em] text-muted-foreground lg:text-left">
          Incoming Signals
        </p>
        {ENGINE_INPUTS.map((s) => (
          <div key={s} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 glass px-4 py-2.5">
            <span className="text-sm text-foreground/90">{s}</span>
            <span className="hidden text-[var(--trust)] lg:inline" aria-hidden>→</span>
          </div>
        ))}
      </div>

      {/* Left connector */}
      <div className="hidden justify-center lg:flex">
        <span className="text-2xl text-[var(--trust)]" aria-hidden>⟶</span>
      </div>
      <div className="flex justify-center lg:hidden">
        <span className="text-xl text-[var(--trust)]" aria-hidden>↓</span>
      </div>

      {/* Engine core */}
      <div className="relative rounded-2xl border border-[var(--trust)]/40 px-8 py-10 text-center"
        style={{ background: "linear-gradient(135deg, rgba(59,130,246,0.14), rgba(139,92,246,0.10))" }}>
        <div className="absolute -inset-px rounded-2xl opacity-30" style={{ boxShadow: "0 0 50px var(--trust)" }} />
        <div className="relative">
          <div className="mb-2 flex items-center justify-center gap-2">
            <span className="grid size-7 place-items-center rounded-md bg-gradient-to-br from-[var(--trust)] to-[var(--tech)]">
              <TruviMark size={24} />
            </span>
          </div>
          <p className="font-display text-xl font-semibold text-white md:text-2xl">
            TRUVI INTELLIGENCE ENGINE™
          </p>
          <p className="mt-2 text-xs text-muted-foreground">Ingest · Verify · Weigh · Deliver</p>
          <div className="mx-auto mt-4 h-1 w-24 rounded-full" style={{ background: "var(--gradient-trust)" }} />
        </div>
      </div>

      {/* Right connector */}
      <div className="hidden justify-center lg:flex">
        <span className="text-2xl text-[var(--trust)]" aria-hidden>⟶</span>
      </div>
      <div className="flex justify-center lg:hidden">
        <span className="text-xl text-[var(--trust)]" aria-hidden>↓</span>
      </div>

      {/* Outputs */}
      <div className="space-y-2.5">
        <p className="mb-3 text-center text-[11px] uppercase tracking-[0.2em] text-muted-foreground lg:text-left">
          Intelligence Out
        </p>
        {ENGINE_OUTPUTS.map((s) => (
          <div key={s} className="flex items-center gap-2 rounded-xl border border-[var(--trust)]/25 bg-[var(--trust)]/10 px-4 py-2.5">
            <span className="hidden text-[var(--trust)] lg:inline" aria-hidden>→</span>
            <span className="text-sm font-medium text-white">{s}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Ask Truvi showcase ---------------- */

function AskTruviShowcase() {
  const [qi, setQi] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setQi((i) => (i + 1) % ROTATING_QUESTIONS.length), 3200);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="relative mx-auto w-full max-w-3xl">
      <div className="absolute -inset-8 -z-10 opacity-40 blur-3xl" style={{ background: "var(--gradient-aurora)" }} />
      <div className="rounded-2xl glass p-5 md:p-7">
        {/* Window chrome */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-full bg-[var(--trust)]/20 text-sm">✦</span>
            <div>
              <p className="text-sm font-semibold">Ask Truvi™</p>
              <p className="text-[10px] text-muted-foreground">Property Intelligence · Source-backed</p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-400/20 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">Live</span>
        </div>

        {/* Rotating question */}
        <div className="mt-5 flex justify-end">
          <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--trust)] px-4 py-2.5 text-sm text-white">
            <AnimatePresence mode="wait">
              <motion.span
                key={qi}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.35 }}
                className="inline-block"
              >
                {ROTATING_QUESTIONS[qi]}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>

        {/* Sample grounded answer */}
        <div className="mt-4 max-w-[92%] rounded-2xl rounded-bl-sm bg-white/10 px-4 py-3 text-sm leading-relaxed text-foreground">
          Here's what the available data shows — organised by what is verified, what comes from public
          records, and what still needs confirmation. Nothing is assumed; every point below carries its
          source and date.
          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">✅ Truvi Verified · Updated 30 Jun 2026</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/20 bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">📂 Public Record</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-foreground/70">❓ Needs Verification</span>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <p className="text-[11px] text-muted-foreground">
            Not a chatbot — a property-intelligence assistant grounded in Truvi's data.
          </p>
          <div className="flex items-center gap-2">
            <Link
              to="/ask-truvi"
              className="rounded-full border border-white/15 px-4 py-1.5 text-xs font-medium text-foreground/90 transition hover:bg-white/10"
            >
              Open full chat
            </Link>
            <button
              onClick={openAskTruvi}
              className="rounded-full bg-foreground px-4 py-1.5 text-xs font-medium text-background transition hover:opacity-90"
            >
              Try it now →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Truvi Score ring ---------------- */

function ScoreRing({ score }: { score: number }) {
  const r = 64;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center">
      <svg width="170" height="170" viewBox="0 0 170 170" className="-rotate-90">
        <circle cx="85" cy="85" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="11" />
        <circle
          cx="85" cy="85" r={r} fill="none"
          stroke="url(#scoreGrad)" strokeWidth="11" strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - score / 100)}
        />
        <defs>
          <linearGradient id="scoreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#60a5fa" />
            <stop offset="100%" stopColor="#34d399" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute text-center">
        <p className="font-display text-4xl font-semibold text-white">{score}</p>
        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">/ 100</p>
      </div>
    </div>
  );
}

/* ---------------- Demo property (product proof, live data) ---------------- */

function DemoPropertyCard({ s }: { s: Showcase }) {
  return (
    <div className="relative mx-auto w-full max-w-2xl">
      <div className="absolute -inset-6 -z-10 opacity-25 blur-3xl" style={{ background: "var(--gradient-aurora)" }} />
      <div className="rounded-2xl glass overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
          <div>
            <p className="font-display text-lg font-semibold text-white">{s.demoName}</p>
            <p className="text-xs text-muted-foreground">{s.demoSub}</p>
          </div>
          <div className="text-right">
            <p className="font-display text-xl font-semibold text-white">
              {s.demoRate}
              {s.demoRate.startsWith("₹") && <span className="text-sm text-muted-foreground">/sq ft</span>}
            </p>
            <p className="text-[10px] uppercase tracking-widest text-muted-foreground">Asking rate</p>
          </div>
        </div>

        <div className="flex flex-col gap-6 px-6 py-6 sm:flex-row sm:items-center">
          <div className="flex flex-col items-center gap-1 shrink-0">
            <ScoreRing score={s.demoScore} />
            <p className="text-xs font-medium text-emerald-300">Truvi Score™ · {s.scoreLabel.split(" ")[0]}</p>
          </div>
          <div className="flex-1 space-y-2.5">
            {s.demoSignals.map((sig) => (
              <div key={sig.label} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-2.5">
                <span className="text-sm text-foreground/85">{sig.label}</span>
                <span className={`text-sm font-semibold ${sig.cls}`}>{sig.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-white/10 px-6 py-4 text-center">
          <GlowButton to="/projects">View Full Property Intelligence</GlowButton>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Footer ---------------- */

function Footer() {
  const col = "space-y-2 text-sm text-muted-foreground";
  const head = "mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-foreground/80";
  const link = "block transition hover:text-foreground";
  return (
    <footer className="relative z-10 border-t border-white/5 px-6 py-14 md:px-12">
      <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-5">
        <div className="md:col-span-2">
          <div className="flex items-center gap-2 font-display text-base font-semibold tracking-tight">
            TRUVI
          </div>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
            The intelligence layer for Indian real estate — organising fragmented property information
            into structured, decision-ready intelligence.
          </p>
          <p className="mt-3 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Truvi is a property intelligence platform by Truvi Ventures.
          </p>
        </div>
        <div>
          <p className={head}>Company</p>
          <div className={col}>
            <Link to="/about" className={link}>About</Link>
            <Link to="/join" className={link}>Join Truvi</Link>
            <a href="#about-truvi" className={link}>Company Profile</a>
          </div>
        </div>
        <div>
          <p className={head}>Intelligence</p>
          <div className={col}>
            <a href="#ask-truvi" className={link}>Ask Truvi™</a>
            <Link to="/intelligence" className={link}>Truvi Intelligence Engine™</Link>
            <a href="#truvi-score" className={link}>Truvi Score™</a>
            <a href="#passport" className={link}>Property Passport™</a>
            <Link to="/legal" className={link}>Legal information &amp; verification methodology</Link>
          </div>
        </div>
        <div>
          <p className={head}>Legal</p>
          <div className={col}>
            <Link to="/privacy-policy" className={link}>Privacy Policy</Link>
            <Link to="/terms" className={link}>Terms of Service</Link>
            <Link to="/refund-policy" className={link}>Refund &amp; Cancellation</Link>
            <Link to="/grievance" className={link}>File a grievance</Link>
            <Link to="/legal" className={link}>Verification methodology</Link>
          </div>
        </div>
      </div>
      <div className="mx-auto mt-12 flex max-w-7xl flex-col items-center gap-3 border-t border-white/5 pt-6 text-xs uppercase tracking-[0.2em] text-muted-foreground md:flex-row md:justify-between">
        <div>© {new Date().getFullYear()} Truvi Ventures</div>
        <Link to="/admin/dashboard" className="transition hover:text-foreground">Admin</Link>
      </div>
    </footer>
  );
}

/* ---------------- Live platform stats (real DB counts) ---------------- */
interface PublicStats { verifiedProjects: number; liveProjects: number; developers: number; channelPartners: number; cities: number }

function CountUpNum({ target }: { target: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setN(target); return; }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1100);
      setN(Math.round(target * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return <>{n.toLocaleString("en-IN")}</>;
}

const HOMEPAGE_FEATURES = [
  {
    title: "Verified Projects",
    description: "Approval evidence checked and source-labelled where records are available.",
    Icon: ShieldCheck,
  },
  {
    title: "Market Intelligence",
    description: "Data-backed context for pricing and market decisions.",
    Icon: BarChart3,
  },
  {
    title: "Geo-Analysis",
    description: "Location, connectivity and infrastructure insights.",
    Icon: MapPin,
  },
  {
    title: "Investment Guidance",
    description: "Compare opportunities across plots, villas and projects.",
    Icon: TrendingUp,
  },
];

function HomepageFeatureBand() {
  return (
    <Section className="!py-5 md:!py-7">
      <div className="homepage-feature-grid grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {HOMEPAGE_FEATURES.map(({ title, description, Icon }, index) => (
          <Reveal key={title} delay={index * 0.06}>
            <article className="homepage-feature-card glass flex h-full items-center gap-4 rounded-2xl p-5">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-sky-300/20 bg-sky-400/10 text-sky-200">
                <Icon size={23} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block font-display text-base font-semibold text-white">{title}</span>
                <span className="mt-1 block text-xs leading-relaxed text-slate-300">{description}</span>
              </span>
            </article>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}

function usePublicStats() {
  const [stats, setStats] = useState<PublicStats | null>(null);
  useEffect(() => {
    let active = true;
    api.get("/public/stats")
      .then((r) => { if (active) setStats(r.data); })
      .catch(() => {});
    return () => { active = false; };
  }, []);
  return stats;
}

function publicNetworkTiles(stats: PublicStats) {
  return [
    { label: "Developers", value: stats.developers, suffix: "+" },
    { label: "Projects", value: stats.liveProjects, suffix: "+" },
    { label: "Cities", value: stats.cities, suffix: "" },
    { label: "Verified Projects", value: stats.verifiedProjects, suffix: "" },
  ].filter((tile) => tile.value > 0);
}

function LiveStatsBand({ stats }: { stats: PublicStats | null }) {
  if (!stats) return null;
  const tiles = publicNetworkTiles(stats);
  if (tiles.length === 0) return null;

  return (
    <Section className="homepage-stats-section !py-5 md:!py-6">
      <Reveal>
        <div className="homepage-stats-panel glass">
          {tiles.map((tile, i) => (
            <div key={tile.label} className="homepage-stat-cell tv-fade-up" style={{ animationDelay: `${i * 70}ms` }}>
              <div className="font-display text-2xl font-semibold text-white sm:text-3xl">
                <CountUpNum target={tile.value} />{tile.suffix}
              </div>
              <div className="mt-1 text-[10px] uppercase tracking-[0.15em] text-slate-300">{tile.label}</div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-center text-[10px] text-slate-400/85">Live figures, computed from the Truvi platform.</p>
      </Reveal>
    </Section>
  );
}

/* ---------------- Live project showcase (real developer listings) ---------------- */
interface ShowcaseProject {
  _id: string; name: string; city: string; location: string; developer: string | null;
  isVerified: boolean; listingTier: string; isPrimeListing: boolean; reraNumber: string | null;
  availabilityStatus: "AVAILABLE" | "SOLD_OUT"; coverImageUrl: string | null; minRate: number | null;
}

function LiveProjectsShowcase() {
  const [items, setItems] = useState<ShowcaseProject[] | null>(null);
  useEffect(() => { api.get("/public/projects", { params: { limit: 24 } }).then((r) => setItems(r.data.projects)).catch(() => setItems([])); }, []);
  if (!items || items.length === 0) return null; // hidden until the first project is live

  return (
    <Section id="verified-projects" className="homepage-project-section !py-10 md:!py-12">
      <div className="grid w-full items-center gap-8 lg:grid-cols-[minmax(220px,0.78fr)_minmax(0,2.22fr)] xl:gap-10">
        <div className="max-w-sm">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-sky-200/80">
            Explore our
          </p>
          <Reveal delay={0.1}>
            <h2 className="font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-5xl">
              Explore <span className="text-gradient-trust">Projects</span>
            </h2>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="mt-4 text-sm leading-relaxed text-slate-300 md:text-base">
              Discover handpicked residential plots, villas and premium projects across India.
            </p>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Project listings are submitted by developers and published after Truvi's listing review.
              Each project shows its own information sources and verification status.
            </p>
          </Reveal>
          <Reveal delay={0.25}>
            <div className="mt-7">
              <GlowButton to="/projects">View All Projects</GlowButton>
            </div>
          </Reveal>
        </div>

        <div className="homepage-projects-track w-full">
        {items.map((p, i) => (
          <Reveal key={p._id} delay={i * 0.06}>
            <Link to={`/projects/${p._id}/presentation`} className="homepage-project-card group block h-full overflow-hidden rounded-2xl glass transition hover:border-white/20">
              <div className="relative h-32 overflow-hidden bg-gradient-to-br from-violet-600/25 via-sky-600/15 to-transparent">
                {p.coverImageUrl ? (
                  <img src={p.coverImageUrl} alt={p.name} loading="lazy" decoding="async" className="h-full w-full object-cover transition-opacity duration-300 group-hover:opacity-95" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center p-6 text-center">
                    <span className="font-display text-lg font-semibold text-white/80">{p.name}</span>
                  </div>
                )}
                <div className="absolute left-3 top-3 flex gap-1.5">
                  {p.isVerified && <span className="rounded-full bg-emerald-500/90 px-2 py-0.5 text-[10px] font-semibold text-white">Approval checked</span>}
                  {p.isPrimeListing && <span className="rounded-full bg-amber-400/90 px-2 py-0.5 text-[10px] font-semibold text-black">Prime</span>}
                </div>
                {p.availabilityStatus === "SOLD_OUT" && <SoldOutBadge className="absolute bottom-3 left-3 px-3 py-1.5 text-xs" />}
              </div>
              <div className="p-3">
                <h3 className="font-display text-sm font-semibold text-white">{p.name}</h3>
                <p className="mt-0.5 text-sm text-muted-foreground">{p.location}, {p.city}</p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">{p.developer ? `by ${p.developer}` : " "}</span>
                  {p.minRate && <span className="text-sm font-semibold text-white">₹{p.minRate.toLocaleString("en-IN")}<span className="text-xs font-normal text-muted-foreground">/sq ft</span></span>}
                </div>
              </div>
            </Link>
          </Reveal>
        ))}
      </div>
      </div>
    </Section>
  );
}

/* ================= Landing page ================= */

export default function LandingPage() {
  const showcase = useShowcase();
  const publicStats = usePublicStats();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [projectSearch, setProjectSearch] = useState("");
  // The "Enroll a Developer — earn 2%" banner shows to every signed-in user
  // except Admin/Founder (who have full oversight and don't refer).
  const bannerUser = useAuthStore((s) => s.user);
  const showEnrollBanner = !!bannerUser && bannerUser.role !== "ADMIN";
  // "For Developers" section: shown to everyone EXCEPT signed-in buyers and CPs.
  const showDeveloperSection = !bannerUser || (bannerUser.role !== "BUYER" && bannerUser.role !== "CP");

  function searchProjects(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = projectSearch.trim();
    navigate(term ? `/projects?q=${encodeURIComponent(term)}` : "/projects");
  }

  // Arriving from another page with a hash (e.g. /#ask-truvi) — scroll to it
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => {
      document.querySelector(hash)?.scrollIntoView({ behavior: "auto" });
    }, 150);
    return () => clearTimeout(t);
  }, [hash]);

  useEffect(() => {
    const backdropImage = document.querySelector<HTMLElement>(".landing-page-backdrop__image");
    const pageContent = document.querySelector<HTMLElement>(".landing-page");
    if (!backdropImage || !pageContent) return;

    const supportsScrollTimeline =
      CSS.supports("animation-timeline", "scroll(root block)") &&
      CSS.supports("animation-range", "0% 100%");
    if (supportsScrollTimeline) {
      backdropImage.classList.add("landing-page-backdrop__image--native-scroll");
      return () => backdropImage.classList.remove("landing-page-backdrop__image--native-scroll");
    }

    let frame = 0;
    let lastFrameTime = 0;
    let scrollRange = 1;
    let panDistance = 0;
    let currentOffset = 0;
    let targetOffset = 0;

    const animateBackgroundPan = (timestamp: number) => {
      const elapsed = Math.min(32, lastFrameTime ? timestamp - lastFrameTime : 16);
      lastFrameTime = timestamp;

      // Cap delayed frames so a main-thread pause cannot turn into a visible jump.
      const smoothing = 1 - Math.exp(-elapsed / 65);
      currentOffset += (targetOffset - currentOffset) * smoothing;

      if (Math.abs(targetOffset - currentOffset) < 0.5) {
        currentOffset = targetOffset;
        backdropImage.style.setProperty("--homepage-background-offset", `${currentOffset}px`);
        frame = 0;
        lastFrameTime = 0;
        return;
      }

      backdropImage.style.setProperty("--homepage-background-offset", `${currentOffset}px`);
      frame = window.requestAnimationFrame(animateBackgroundPan);
    };

    const updateBackgroundPan = () => {
      const scrollProgress = Math.min(1, Math.max(0, window.scrollY / scrollRange));
      const compactPanFactor = window.matchMedia("(max-width: 1023px)").matches ? 0.22 : 1;
      targetOffset = -panDistance * compactPanFactor * scrollProgress;
      if (!frame) frame = window.requestAnimationFrame(animateBackgroundPan);
    };

    const measureBackgroundPan = () => {
      scrollRange = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const viewportWidth = backdropImage.parentElement?.clientWidth ?? window.innerWidth;
      panDistance = Math.max(0, backdropImage.offsetWidth - viewportWidth);
      updateBackgroundPan();
    };

    const contentObserver = new ResizeObserver(measureBackgroundPan);
    contentObserver.observe(pageContent);
    window.addEventListener("scroll", updateBackgroundPan, { passive: true });
    window.addEventListener("resize", measureBackgroundPan);
    measureBackgroundPan();

    return () => {
      contentObserver.disconnect();
      window.removeEventListener("scroll", updateBackgroundPan);
      window.removeEventListener("resize", measureBackgroundPan);
      if (frame) window.cancelAnimationFrame(frame);
      backdropImage.style.removeProperty("--homepage-background-offset");
    };
  }, []);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = "TRUVI — The Intelligence Layer for Indian Real Estate";
    const meta = document.querySelector('meta[name="description"]');
    const prevDesc = meta?.getAttribute("content") ?? null;
    if (meta) {
      meta.setAttribute(
        "content",
        "Truvi turns fragmented property data, legal signals, geospatial data and market behaviour into decision-ready real estate intelligence — Truvi Score, risk, value and growth for every property.",
      );
    }
    return () => {
      document.title = prevTitle;
      if (meta && prevDesc !== null) meta.setAttribute("content", prevDesc);
    };
  }, []);

  return (
    <div id="top" className="landing-page relative min-h-screen overflow-x-hidden">
      <div className="landing-page-backdrop" aria-hidden="true">
        <div className="landing-page-backdrop__side-fill" />
        <div className="landing-page-backdrop__image" />
        <div className="landing-page-backdrop__veil" />
      </div>
      <SiteNav transparent />

      <main id="main-content" className="relative z-10">
      {/* ---------- 1 · HERO ---------- */}
      {/* !justify-start: the hero is taller than one screen, so vertical
          centering would push its top underneath the fixed navbar. */}
      <Section className="homepage-hero-section text-left">
        <div className="homepage-hero-inner mx-auto grid w-full items-center gap-8 lg:grid-cols-[minmax(0,1.08fr)_minmax(320px,0.92fr)] lg:gap-6">
          <div className="homepage-hero-copy max-w-[590px]">
            {showEnrollBanner && (
              <Reveal>
                <Link
                  to="/cp/onboard-developers"
                  className="group mb-4 inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-100 shadow-[0_8px_30px_-10px_rgba(16,185,129,0.5)] backdrop-blur transition hover:border-emerald-400/60 hover:bg-emerald-500/15 sm:text-sm"
                >
                  <span aria-hidden>☁️</span>
                  <span><b className="text-emerald-300">Enroll a Developer</b> — earn 2% on every transaction by your referred developer</span>
                  <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
                </Link>
              </Reveal>
            )}
            <Reveal>
              <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-200/20 bg-sky-300/[0.08] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-100">
                <span className="size-1.5 rounded-full bg-sky-300" /> Clearer project decisions
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <h1 className="homepage-hero-title font-display font-medium tracking-tight text-white">
                The <span className="homepage-intelligence-highlight">Intelligence</span> Layer<br />
                for Indian Real Estate.
              </h1>
            </Reveal>
            <Reveal delay={0.25}>
              <p className="homepage-hero-copy-text mt-4 max-w-[520px] text-base leading-relaxed text-slate-200/90 md:text-[17px]">
                Truvi turns property records, legal signals, geospatial data and market behaviour into
                one answer: should you buy, and at what price.
              </p>
            </Reveal>
            <Reveal delay={0.4}>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <GlowButton to="/projects">Explore Projects</GlowButton>
                <button
                  type="button"
                  onClick={scrollToHomepageDemo}
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/5 px-5 py-3 text-sm font-medium text-white transition hover:border-sky-300/55 hover:bg-sky-400/10"
                >
                  <PlayCircle size={18} className="text-sky-200" aria-hidden="true" />
                  Watch Demo
                </button>
              </div>
            </Reveal>
            <Reveal delay={0.48}>
              <form onSubmit={searchProjects} className="mt-4 flex max-w-[550px] items-center gap-2 rounded-full border border-white/15 bg-[#080b12]/75 p-1.5 pl-4 shadow-[0_18px_55px_-34px_rgba(59,130,246,0.6)] backdrop-blur-xl">
                <Search size={17} className="shrink-0 text-sky-200" aria-hidden="true" />
                <label htmlFor="homepage-project-search" className="sr-only">Search projects by name or city</label>
                <input
                  id="homepage-project-search"
                  type="search"
                  value={projectSearch}
                  onChange={(event) => setProjectSearch(event.target.value)}
                  placeholder="Project, city or neighbourhood"
                  className="h-10 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/45"
                />
                <button type="submit" className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--trust)] px-4 text-xs font-semibold text-white transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-200/60">
                  Search <span className="hidden sm:inline">projects</span>
                </button>
              </form>
            </Reveal>
            <Reveal delay={0.52}>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="mr-1 text-white/60">Browse:</span>
                {[
                  ["Apartments", "APARTMENT"],
                  ["Villas", "VILLA"],
                  ["Plots", "PLOT"],
                  ["Commercial", "COMMERCIAL"],
                ].map(([label, category]) => (
                  <Link
                    key={category}
                    to={`/projects?cat=${category}`}
                    className="rounded-full border border-white/20 bg-black/25 px-3 py-1.5 text-white/85 transition hover:border-sky-200/50 hover:bg-sky-400/10 hover:text-white"
                  >
                    {label}
                  </Link>
                ))}
              </div>
            </Reveal>
          </div>

          <div className="homepage-hero-demo">
            <Reveal delay={0.2}>
              <HeroAskDemo s={showcase} />
            </Reveal>
          </div>
        </div>
      </Section>

      {/* ---------- REFERENCE-STYLE CAPABILITIES ---------- */}
      <HomepageFeatureBand />

      {/* ---------- LIVE PLATFORM STATS ---------- */}
      <LiveStatsBand stats={publicStats} />

      {/* ---------- LIVE VERIFIED PROJECTS ---------- */}
      <LiveProjectsShowcase />

      {/* ---------- REAL ESTATE ECOSYSTEM ---------- */}
      <Section className="!py-5 md:!py-8">
        <div className="homepage-ecosystem-strip">
          <div className="shrink-0">
            <p className="text-xs uppercase tracking-[0.2em] text-slate-300">Built for India's</p>
            <p className="font-display text-xl font-semibold text-sky-200">Real Estate Ecosystem</p>
          </div>
          <div className="homepage-ecosystem-labels">
            {["Developers", "Builders", "Channel Partners", "Investors", "Home Buyers", "Banks & NBFCs"].map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </div>
      </Section>

      {/* Original brand motion intro retained below the project showcase. */}
      <div id="homepage-demo" className="relative z-10">
      <VideoBand
        srcMp4="/media/intro.mp4"
        poster="/media/intro-poster.jpg"
        title={<>TRUVI</>}
        subtitle="Know the property before you buy it — a complete real estate smart intelligence platform."
        muted={false}
      />
      </div>

      <>
      {/* ---------- 2 · THE PROBLEM ---------- */}
      <Section id="the-problem">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
            India doesn't have a property discovery problem.{" "}
            <span className="text-gradient-trust">It has a property decision problem.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mt-6 max-w-2xl text-muted-foreground md:text-lg">
            Finding property is easy. Knowing whether it's worth buying — legally clean, fairly
            priced, and likely to grow — is where every buyer is on their own.
          </p>
        </Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {PAIN_CARDS.map((c, i) => (
            <Reveal key={c.title} delay={i * 0.08}>
              <div className="h-full rounded-2xl glass p-6">
                <div className="font-mono text-xs text-muted-foreground">0{i + 1}</div>
                <h3 className="mt-3 font-display text-lg font-medium">{c.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{c.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* ---------- 3 · TRUVI INTELLIGENCE ENGINE ---------- */}
      <Section id="intelligence" className="homepage-intelligence-section">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
            Data goes in. <span className="text-gradient-trust">Intelligence comes out.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mt-6 max-w-2xl text-muted-foreground md:text-lg">
            The Truvi Intelligence Engine™ ingests six signal streams for every property and delivers
            the four things a decision actually needs — score, risk, value and growth.
          </p>
        </Reveal>
        <Reveal delay={0.3}>
          <EngineDiagram />
        </Reveal>
      </Section>

      {/* ---------- 4 · ASK TRUVI ---------- */}
      <Section id="ask-truvi" className="items-center text-center">
        <Reveal delay={0.1}>
          <h2 className="font-display text-3xl font-medium leading-[1.02] sm:text-4xl md:text-6xl lg:text-7xl">
            Ask real estate questions.<br />
            <span className="text-gradient-aurora">Get property intelligence.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mx-auto mt-8 max-w-2xl text-muted-foreground md:text-lg">
            Conversational property search and analysis — grounded in available project data, with source
            labels and review dates shown where they are recorded.
          </p>
        </Reveal>
        <Reveal delay={0.35}>
          <div className="mt-12 w-full">
            <AskTruviShowcase />
          </div>
        </Reveal>
      </Section>

      {/* ---------- 5 · TRUVI PROPERTY PASSPORT ---------- */}
      <Section id="passport">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
            Every property gets a{" "}
            <span className="text-gradient-trust">permanent intelligence profile.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mt-6 max-w-2xl text-muted-foreground md:text-lg">
            Ownership, legal, price and location intelligence — attached to the property itself and
            kept current, so its history never has to be reconstructed again.
          </p>
        </Reveal>
        <Reveal delay={0.3}>
          <div className="mt-12 mx-auto max-w-2xl rounded-2xl border border-white/10 glass overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Truvi Property Passport™</p>
                <p className="mt-1 font-display text-base font-semibold text-white">{showcase.passportTitle}</p>
              </div>
              <TruviMark size={40} className="shrink-0" />
            </div>
            <div className="divide-y divide-white/5">
              {showcase.passportFields.map((f) => (
                <div key={f.label} className="flex items-center justify-between gap-4 px-6 py-3.5">
                  <span className="text-sm text-muted-foreground">{f.label}</span>
                  <span className="text-sm font-medium text-foreground/95 text-right">{f.value}</span>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 px-6 py-4 bg-[var(--trust)]/10">
                <span className="text-sm font-semibold text-white">Truvi Score™</span>
                <span className="font-display text-lg font-semibold text-emerald-300">{showcase.score} / 100</span>
              </div>
            </div>
          </div>
        </Reveal>
      </Section>

      {/* ---------- 6 · TRUVI SCORE ---------- */}
      <Section id="truvi-score">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
            One number that says{" "}
            <span className="text-gradient-trust">what the evidence says.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.25}>
          <div className="mt-12 mx-auto flex w-full max-w-3xl flex-col items-center gap-10 rounded-2xl glass p-8 md:flex-row">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <ScoreRing score={showcase.score} />
              <p className="font-display text-base font-semibold text-white">{showcase.score} / 100</p>
              <p className="text-xs font-medium text-emerald-300">{showcase.scoreLabel}</p>
            </div>
            <div className="w-full flex-1 space-y-4">
              {showcase.scoreBreakdown.map((b) => (
                <div key={b.label}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="text-foreground/85">{b.label}</span>
                    <span className="font-semibold text-white">{b.value}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ background: "var(--gradient-trust)", width: `${b.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </Section>

      {/* ---------- 7 · PRODUCT PROOF: DEMO PROPERTY ---------- */}
      <Section id="demo-property" className="items-center text-center">
        <Reveal delay={0.1}>
          <h2 className="font-display text-3xl font-medium sm:text-4xl md:text-6xl">
            Not features. <span className="text-gradient-aurora">Output.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mx-auto mt-6 max-w-2xl text-muted-foreground md:text-lg">
            This is what Truvi produces for a real property — before you spend a rupee or a weekend on it.
          </p>
        </Reveal>
        <Reveal delay={0.3}>
          <div className="mt-12 w-full">
            <DemoPropertyCard s={showcase} />
          </div>
        </Reveal>
      </Section>

      {/* ---------- 8 · BEFORE / WITH TRUVI ---------- */}
      <Section id="before-after">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
            Days of guesswork,{" "}
            <span className="text-gradient-trust">or minutes of intelligence.</span>
          </h2>
        </Reveal>
        <div className="mt-14 grid gap-5 md:grid-cols-2">
          <Reveal delay={0.15}>
            <div className="h-full rounded-2xl border border-white/10 glass p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Before Truvi</p>
              <div className="mt-5 space-y-3">
                {BEFORE_TRUVI.map((item) => (
                  <div key={item} className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span className="text-red-400/70">✕</span>
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
          <Reveal delay={0.25}>
            <div className="relative h-full rounded-2xl border border-[var(--trust)]/30 glass p-7">
              <div className="absolute inset-x-0 top-0 h-1 rounded-t-2xl" style={{ background: "var(--gradient-trust)" }} />
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--trust)]">With Truvi</p>
              <div className="mt-5 space-y-3">
                {WITH_TRUVI.map((item) => (
                  <div key={item} className="flex items-center gap-3 text-sm text-foreground/95">
                    <span className="text-emerald-400">✓</span>
                    {item}
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </Section>

      {/* ---------- 9 · DEVELOPER INTELLIGENCE (B2B) ---------- */}
      {/* "For Developers" — hidden only for signed-in buyers & CPs. */}
      {showDeveloperSection && (
        <Section id="developer-intelligence">
          <Reveal delay={0.1}>
            <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
              The market, as your{" "}
              <span className="text-gradient-trust">launch dashboard.</span>
            </h2>
          </Reveal>
          <Reveal delay={0.2}>
            <p className="mt-6 max-w-2xl text-muted-foreground md:text-lg">
              The same engine that scores properties for buyers gives developers the demand, pricing and
              competitive intelligence behind every launch decision.
            </p>
          </Reveal>
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {DEVELOPER_INTEL.map((d, i) => (
              <Reveal key={d.title} delay={i * 0.06}>
                <div className="h-full rounded-2xl glass p-6">
                  <h3 className="font-display text-lg font-medium text-[var(--trust)]">{d.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground">{d.desc}</p>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={0.4}>
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <GlowButton to="/signup?role=DEVELOPER">List Your Project on Truvi</GlowButton>
              <Link
                to="/login"
                className="rounded-full border border-white/20 px-6 py-3 text-sm font-semibold text-foreground/90 transition hover:bg-white/5"
              >
                Sign in as Developer
              </Link>
            </div>
          </Reveal>
        </Section>
      )}

      {/* ---------- 11 · DATA MOAT ---------- */}
      <Section id="data-moat" className="items-center text-center">
        <Reveal delay={0.1}>
          <h2 className="font-display text-3xl font-medium sm:text-4xl md:text-6xl">
            Every property analysed{" "}
            <span className="text-gradient-aurora">makes Truvi smarter.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.25}>
          <div className="mt-14 flex flex-wrap items-center justify-center gap-3">
            {FLYWHEEL.map((step) => (
              <span key={step} className="flex items-center gap-3">
                <span className="homepage-flywheel-step rounded-full border border-[var(--trust)]/30 bg-[var(--trust)]/10 px-4 py-2 text-sm font-medium text-white">
                  {step}
                </span>
                <span className="text-[var(--trust)]" aria-hidden>→</span>
              </span>
            ))}
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <span className="text-lg text-[var(--trust)]" aria-hidden>↻</span>
              and the flywheel turns
            </span>
          </div>
        </Reveal>
        <Reveal delay={0.4}>
          <p className="mx-auto mt-10 max-w-2xl text-sm text-muted-foreground md:text-base">
            Truvi isn't a wrapper on a model — it's a compounding property-intelligence dataset.
            Every analysis adds signals no one else has, and every signal makes the next analysis better.
          </p>
        </Reveal>
      </Section>

      {/* ---------- 12 · TRUST & METHODOLOGY ---------- */}
      <Section id="methodology">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-4xl font-medium md:text-6xl">
            How Truvi <span className="text-gradient-trust">thinks.</span>
          </h2>
        </Reveal>
        <div className="mt-14 grid gap-5 md:grid-cols-4">
          {METHODOLOGY.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.1}>
              <div className="relative h-full rounded-2xl glass p-6">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-muted-foreground">{s.n}</span>
                  {i < METHODOLOGY.length - 1 && (
                    <span className="hidden text-[var(--trust)] md:inline" aria-hidden>→</span>
                  )}
                </div>
                <h3 className="mt-3 font-display text-xl font-medium" style={{ color: i === 3 ? "var(--growth)" : "var(--trust)" }}>
                  {s.title}
                </h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal delay={0.5}>
          <div className="mt-10 rounded-2xl border border-white/10 glass p-6">
            <p className="text-sm leading-relaxed text-muted-foreground">
              <span className="font-semibold text-foreground/90">Important:</span> Truvi provides
              decision intelligence, not legal certification or guaranteed investment returns. Where
              data is incomplete, it is labelled — never filled in. Read the full{" "}
              <Link to="/legal#verification-methodology" className="text-sky-300 underline-offset-4 hover:underline">
                verification methodology
              </Link>.
            </p>
          </div>
        </Reveal>
      </Section>

      {/* ================= COMPANY PROFILE ================= */}

      {/* About Truvi Ventures — mission, vision, purpose, values */}
      <Section id="about-truvi">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
            Building India's most trusted{" "}
            <span className="text-gradient-trust">real estate intelligence platform.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mt-6 max-w-3xl text-muted-foreground md:text-lg">
            India's real estate market lacks transparency, verified information and trust. Truvi was
            founded to change that — collecting, verifying, organising and simplifying property
            information using AI, technology and trusted data, so every stakeholder can decide with confidence.
          </p>
        </Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {COMPANY_VALUES.map((c, i) => (
            <Reveal key={c.k} delay={i * 0.06}>
              <div className="h-full rounded-2xl glass p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--trust)]">{c.k}</p>
                <p className="mt-2 text-sm text-foreground/90">{c.v}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* The Truvi ecosystem — every stakeholder */}
      <Section id="ecosystem" className="items-center text-center">
        <Reveal delay={0.1}>
          <h2 className="font-display text-3xl font-medium sm:text-4xl md:text-6xl">
            One platform. Every stakeholder.<br />
            <span className="text-gradient-aurora">One trusted source of truth.</span>
          </h2>
        </Reveal>
        <Reveal delay={0.25}>
          <div className="mt-12 flex flex-wrap items-center justify-center gap-3">
            {ECOSYSTEM.map((s) => (
              <span key={s} className="rounded-full border border-white/12 bg-white/[0.04] px-4 py-2 text-sm font-medium text-foreground/90">
                {s}
              </span>
            ))}
          </div>
        </Reveal>
      </Section>

      {/* The verification engine — 6 steps */}
      <Section id="verification-engine">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
            AI-powered. Human-verified.{" "}
            <span className="text-gradient-trust">Truvi-trusted.</span>
          </h2>
        </Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {VERIFICATION_STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 0.06}>
              <div className="h-full rounded-2xl glass p-6">
                <span className="font-mono text-xs text-muted-foreground">STEP {s.n}</span>
                <h3 className="mt-2 font-display text-lg font-medium text-[var(--trust)]">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* Why Truvi wins — the 7 pillars */}
      <Section id="why-truvi-wins">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
            Seven pillars of a{" "}
            <span className="text-gradient-trust">competitive moat.</span>
          </h2>
        </Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {WIN_PILLARS.map((p, i) => (
            <Reveal key={p.title} delay={i * 0.05}>
              <div className="h-full rounded-2xl glass p-6">
                <h3 className="font-display text-lg font-medium text-[var(--trust)]">{p.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{p.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* India's real-estate opportunity — headline stats */}
      <Section id="opportunity" className="items-center text-center">
        <Reveal delay={0.1}>
          <h2 className="font-display text-3xl font-medium sm:text-4xl md:text-6xl">
            The world's fastest-growing market,{" "}
            <span className="text-gradient-aurora">going digital.</span>
          </h2>
        </Reveal>
        <div className="mt-14 grid w-full gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {OPPORTUNITY_STATS.map((s, i) => (
            <Reveal key={s.l} delay={i * 0.08}>
              <div className="h-full rounded-2xl glass p-6 text-center">
                <p className="font-display text-3xl font-semibold text-gradient-trust">{s.n}</p>
                <p className="mt-2 text-sm text-muted-foreground">{s.l}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </Section>

      {/* Growth roadmap — long-term mission statement */}
      <Section id="roadmap" className="items-center text-center">
        <Reveal delay={0.1}>
          <h2 className="mt-2 max-w-4xl font-display text-3xl font-medium leading-[1.1] sm:text-4xl md:text-5xl">
            Our long-term mission is to build{" "}
            <span className="text-gradient-trust">India's most trusted real estate intelligence infrastructure.</span>
          </h2>
        </Reveal>
      </Section>

      {/* Why partner with Truvi */}
      <Section id="partner">
        <Reveal delay={0.1}>
          <h2 className="max-w-4xl font-display text-3xl font-medium leading-[1.05] sm:text-4xl md:text-6xl">
            Building trust before{" "}
            <span className="text-gradient-trust">every property decision.</span>
          </h2>
        </Reveal>
        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PARTNER_REASONS.map((p, i) => (
            <Reveal key={p.who} delay={i * 0.05}>
              <div className="h-full rounded-2xl glass p-6">
                <h3 className="font-display text-base font-medium text-white">{p.who}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{p.desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal delay={0.4}>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            {PARTNER_BADGES.map((t) => (
              <span key={t} className="homepage-partner-badge inline-flex items-center gap-1.5 rounded-full border border-[var(--trust)]/30 bg-[var(--trust)]/10 px-3 py-1.5 text-xs font-medium text-white">
                <span className="text-emerald-400">✓</span> {t}
              </span>
            ))}
          </div>
        </Reveal>
      </Section>

      {/* ---------- CINEMATIC VISION BAND ---------- */}
      <VideoBand
        srcMp4="/media/vision.mp4"
        poster="/media/vision-poster.jpg"
        title={<>Know the property before you buy it.</>}
        subtitle="One verified source of truth — for every home, plot and project across India."
        overlayPos="center"
        tint={0}
        muted={false}
      />

      </>

      {/* ---------- FINAL CTA ---------- */}
      <Section id="join" className="items-center pb-32 text-left">
        <div className="homepage-closing-cta w-full">
          <div className="homepage-closing-cta__content">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-sky-200/85">The Truvi advantage</p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl font-semibold leading-[1.04] text-white sm:text-4xl md:text-5xl">
              Smarter Real Estate Decisions.<br />
              <span className="text-gradient-trust">Powered by Truvi.</span>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-200/85 md:text-base">
              One intelligence platform for residential plots, villas, apartments and projects across India.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <GlowButton to="/signup">Get Started</GlowButton>
              <GlowButton variant="ghost" onClick={openAskTruvi}>Ask Truvi</GlowButton>
              <GlowButton variant="ghost" to="/projects">Analyse a Property</GlowButton>
            </div>
            <p className="mt-8 border-t border-white/15 pt-5 text-sm text-slate-300">
              Don't search for property. <span className="font-semibold text-white">Understand it.</span>
            </p>
          </div>
        </div>
      </Section>

      </main>
      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  );
}
