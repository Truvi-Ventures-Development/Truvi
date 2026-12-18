import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Activity, ArrowRight, BrainCircuit, CheckCircle2, CircleDashed, Clock3, Search, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { SiteNav } from "@/components/SiteNav";

type EngineStatus = "AVAILABLE" | "PARTIAL" | "PLANNED";
type Engine = {
  id: string;
  name: string;
  description: string;
  capabilities: string[];
  status: EngineStatus;
  readinessNote?: string;
  dataDomains: string[];
};
type Preview = { intent: string[]; engines: Array<Pick<Engine, "id" | "name" | "status" | "description">>; note: string };
type AdvisorResponse = { reply: string; engines: Array<Pick<Engine, "id" | "name" | "status">>; dataCoverage: Record<string, number>; limitations: string[] };

const statusMeta: Record<EngineStatus, { label: string; icon: typeof CheckCircle2; cls: string }> = {
  AVAILABLE: { label: "Available", icon: CheckCircle2, cls: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300" },
  PARTIAL: { label: "Connected · expanding", icon: Activity, cls: "border-sky-400/25 bg-sky-400/10 text-sky-300" },
  PLANNED: { label: "Planned", icon: Clock3, cls: "border-white/15 bg-white/5 text-white/55" },
};

const groups = [
  { title: "Property & Market", ids: ["property", "location", "search", "price", "market"] },
  { title: "People & Business", ids: ["buyer", "developer", "channel-partner", "sales", "transaction"] },
  { title: "Risk, Investment & Delivery", ids: ["investment", "legal", "fraud", "predictive", "construction", "financial", "infrastructure", "feasibility"] },
  { title: "Knowledge & Assistant", ids: ["news", "advisor"] },
];

export default function IntelligencePage() {
  const [engines, setEngines] = useState<Engine[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("Compare property prices, investment potential and legal verification for projects near Lucknow.");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [advisorAnswer, setAdvisorAnswer] = useState<AdvisorResponse | null>(null);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState("");

  useEffect(() => {
    document.title = "TRUVI — Intelligence";
    api.get("/intelligence/engines")
      .then((response) => setEngines(response.data.engines ?? []))
      .catch((error: any) => setLoadError(error?.response?.data?.error || "Sign in to explore the live intelligence engine catalogue."))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => ({
    available: engines.filter((engine) => engine.status === "AVAILABLE").length,
    partial: engines.filter((engine) => engine.status === "PARTIAL").length,
    planned: engines.filter((engine) => engine.status === "PLANNED").length,
  }), [engines]);

  async function routeQuestion() {
    if (!query.trim()) return;
    setPreviewLoading(true);
    setPreviewError("");
    try {
      const response = await api.post("/intelligence/route-preview", { message: query.trim() });
      setPreview(response.data as Preview);
    } catch (error: any) {
      setPreviewError(error?.response?.data?.error || "Could not analyse this question.");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function askAdvisor() {
    if (!query.trim()) return;
    setAdvisorLoading(true);
    setAdvisorError("");
    setAdvisorAnswer(null);
    try {
      const response = await api.post("/intelligence/advisor", { message: query.trim() });
      setAdvisorAnswer(response.data as AdvisorResponse);
    } catch (error: any) {
      setAdvisorError(error?.response?.data?.error || "TRUVI AI Advisor could not answer this question.");
    } finally {
      setAdvisorLoading(false);
    }
  }

  function advisorUrl() {
    return "/ask-truvi";
  }

  return (
    <main className="min-h-screen pb-24 text-white">
      <SiteNav />
      <section className="mx-auto max-w-7xl px-5 pb-10 pt-28 md:px-10 md:pt-36">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-300/10 px-3 py-1 text-xs font-medium text-sky-200">
            <Sparkles size={14} /> TRUVI INTELLIGENCE ECOSYSTEM
          </div>
          <h1 className="font-display text-4xl font-medium leading-[1.05] tracking-tight md:text-6xl">
            Real estate decisions, <span className="text-gradient-trust">backed by intelligence.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground md:text-lg">
            Twenty specialist engines connect property records, buyer needs, market signals, risk checks and business operations through one AI advisor.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link to={advisorUrl()} className="inline-flex items-center gap-2 rounded-xl bg-[var(--trust)] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110">
              <BrainCircuit size={17} /> Open TRUVI AI Advisor <ArrowRight size={16} />
            </Link>
            <a href="#engines" className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-5 py-3 text-sm font-medium text-white/85 hover:bg-white/5">
              Explore 20 engines
            </a>
          </div>
        </motion.div>

        <div className="mt-10 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/5 p-5">
            <p className="text-3xl font-semibold">{loading ? "—" : counts.available}</p>
            <p className="mt-1 text-xs text-emerald-200/80">Available</p>
          </div>
          <div className="rounded-2xl border border-sky-400/20 bg-sky-400/5 p-5">
            <p className="text-3xl font-semibold">{loading ? "—" : counts.partial}</p>
            <p className="mt-1 text-xs text-sky-200/80">Partially connected</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <p className="text-3xl font-semibold">{loading ? "—" : counts.planned}</p>
            <p className="mt-1 text-xs text-white/55">Planned / awaiting data</p>
          </div>
        </div>
        {loadError && <p role="status" className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-sm text-amber-100">{loadError}</p>}
      </section>

      <section className="mx-auto max-w-7xl px-5 py-8 md:px-10">
        <div className="rounded-3xl border border-white/10 bg-white/[0.035] p-5 md:p-7">
          <div className="flex items-center gap-2 text-sm font-semibold"><Search size={17} className="text-sky-300" /> Intelligence routing preview</div>
          <p className="mt-2 text-sm text-muted-foreground">Enter a real-estate question to see which specialist engines the advisor would route it to.</p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row">
            <input value={query} onChange={(event) => setQuery(event.target.value)} maxLength={2000} className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/25 px-4 py-3 text-sm outline-none focus:border-sky-300/60" placeholder="Ask about pricing, legal records, investment…" />
            <button onClick={() => void routeQuestion()} disabled={previewLoading || !query.trim()} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black disabled:opacity-50">
              {previewLoading ? <CircleDashed className="animate-spin" size={16} /> : <Sparkles size={16} />} Analyse question
            </button>
          </div>
          {previewError && <p className="mt-3 text-sm text-rose-300">{previewError}</p>}
          {preview && (
            <div className="mt-5 border-t border-white/10 pt-5">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Matched specialist engines</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {preview.engines.map((engine) => {
                  const meta = statusMeta[engine.status];
                  return <span key={engine.id} className={`rounded-full border px-3 py-1.5 text-xs ${meta.cls}`}>{engine.name} · {meta.label}</span>;
                })}
              </div>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">{preview.note}</p>
              <button onClick={() => void askAdvisor()} disabled={advisorLoading || !query.trim()} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-sky-300/15 px-3 py-2 text-sm text-sky-100 disabled:opacity-50">{advisorLoading ? "Thinking…" : "Ask this question"} <ArrowRight size={15} /></button>
              <Link to={advisorUrl()} className="mt-4 inline-flex items-center gap-2 text-sm text-sky-200 hover:text-white">Continue in AI Advisor <ArrowRight size={15} /></Link>
            </div>
          )}
        {advisorError && <p role="alert" className="mt-3 text-sm text-rose-300">{advisorError}</p>}
          {advisorAnswer && (
            <div className="mt-5 rounded-2xl border border-emerald-300/15 bg-emerald-300/[0.04] p-5">
              <div className="flex items-center gap-2 text-sm font-semibold"><BrainCircuit size={16} className="text-emerald-200" /> TRUVI AI Advisor</div>
              <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-white/85">{advisorAnswer.reply}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {advisorAnswer.engines.map((engine) => <span key={engine.id} className={`rounded-full border px-2.5 py-1 text-[10px] ${statusMeta[engine.status].cls}`}>{engine.name} · {statusMeta[engine.status].label}</span>)}
              </div>
              {advisorAnswer.dataCoverage && <p className="mt-3 text-xs text-white/45">Connected platform records: {Object.entries(advisorAnswer.dataCoverage).map(([key, value]) => `${key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)} ${value}`).join(" · ")}</p>}
              <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-white/45">
                {advisorAnswer.limitations.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}
</div>
      </section>

      <section id="engines" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-8 md:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-200">The intelligence network</p>
            <h2 className="mt-2 font-display text-3xl font-medium md:text-4xl">20 specialist engines. One advisor.</h2>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck size={15} /> Source-aware by design</div>
        </div>
        {loading ? <div className="py-14 text-center text-sm text-muted-foreground">Loading engine catalogue…</div> : (
          <div className="space-y-10">
            {groups.map((group) => (
              <div key={group.title}>
                <h3 className="mb-4 text-sm font-semibold text-white/80">{group.title}</h3>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {group.ids.map((id) => {
                    const engine = engines.find((item) => item.id === id);
                    if (!engine) return null;
                    const meta = statusMeta[engine.status];
                    const StatusIcon = meta.icon;
                    return (
                      <article key={engine.id} className="rounded-2xl border border-white/10 bg-white/[0.025] p-5 transition hover:border-sky-300/30 hover:bg-white/[0.045]">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">{String(engines.indexOf(engine) + 1).padStart(2, "0")}</p>
                            <h4 className="mt-2 font-display text-lg font-medium">{engine.name}</h4>
                          </div>
                          <StatusIcon size={18} className="mt-1 shrink-0 text-white/65" />
                        </div>
                        <p className="mt-3 min-h-[66px] text-sm leading-6 text-muted-foreground">{engine.description}</p>
                        {engine.readinessNote && <p className="mt-2 text-xs leading-5 text-white/45">{engine.readinessNote}</p>}
                        <span className={`mt-4 inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${meta.cls}`}>{meta.label}</span>
                        <div className="mt-4 border-t border-white/10 pt-3">
                          <p className="text-[10px] uppercase tracking-wider text-white/35">Capabilities</p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {engine.capabilities.slice(0, 4).map((capability) => <span key={capability} className="rounded-md bg-white/5 px-2 py-1 text-[10px] text-white/60">{capability.replaceAll("_", " ")}</span>)}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 md:px-10">
        <div className="flex flex-col items-start justify-between gap-5 rounded-3xl border border-sky-300/20 bg-gradient-to-br from-sky-400/10 to-transparent p-6 md:flex-row md:items-center md:p-9">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-200">Your real-estate copilot</p>
            <h2 className="mt-2 font-display text-2xl font-medium md:text-3xl">Ask Truvi. Get a grounded answer.</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">The advisor uses connected Truvi records, makes data gaps visible and avoids inventing approvals, transaction prices or investment returns.</p>
          </div>
          <Link to={advisorUrl()} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black hover:bg-sky-100">Talk to TRUVI AI <ArrowRight size={16} /></Link>
        </div>
      </section>
    </main>
  );
}
