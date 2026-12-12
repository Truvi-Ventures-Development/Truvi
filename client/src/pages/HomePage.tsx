import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Building2, MapPin, Search, ShieldCheck } from "lucide-react";
import { getInventory, peekInventory } from "@/lib/inventoryCache";
import { formatCompactINR } from "@/lib/utils";
import { SiteNav } from "@/components/SiteNav";
import type { Project } from "@/types";

const HOME_CATEGORIES = [
  { label: "Apartments", key: "APARTMENT" },
  { label: "Villas", key: "VILLA" },
  { label: "Plots", key: "PLOT" },
  { label: "Commercial", key: "COMMERCIAL" },
];

export default function HomePage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<Project[]>(() => peekInventory() ?? []);
  const [loading, setLoading] = useState(() => peekInventory() === null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    document.title = "TRUVI — Find Your Next Project";
    getInventory()
      .then(setProjects)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const featured = useMemo(() => projects.slice(0, 6), [projects]);
  const verifiedCount = useMemo(() => projects.filter((project) => project.isVerified).length, [projects]);

  function searchProjects(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = query.trim();
    navigate(term ? `/projects?q=${encodeURIComponent(term)}` : "/projects");
  }

  return (
    <main className="min-h-screen pb-20 text-foreground">
      <SiteNav />

      <section className="px-4 pb-9 pt-[calc(7.5rem+env(safe-area-inset-top))] sm:px-6 md:px-10 md:pb-14 md:pt-36">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] border border-border bg-card/85 px-5 py-8 shadow-[0_35px_100px_-55px_rgba(37,99,235,0.45)] backdrop-blur-xl sm:px-8 sm:py-11 lg:px-12 lg:py-14">
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 size-[28rem] rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.17),transparent_68%)]" />
          <div className="relative grid items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="max-w-3xl">
              <p className="inline-flex items-center gap-2 rounded-full border border-sky-300/20 bg-sky-400/[0.07] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-sky-200 sm:text-xs">
                <span className="size-1.5 rounded-full bg-sky-300" /> Property decisions, with more clarity
              </p>
              <h1 className="mt-5 font-display text-4xl font-medium leading-[1.04] tracking-tight sm:text-5xl lg:text-6xl">
                Find a project that <span className="font-semibold text-[var(--trust)]">feels right.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
                Explore homes, plots and commercial projects with clear locations, project details and available verification information.
              </p>

              <form onSubmit={searchProjects} className="mt-7 flex flex-col gap-2 rounded-2xl border border-border bg-background/40 p-2 sm:flex-row sm:items-center sm:rounded-full sm:pl-5">
                <label htmlFor="home-project-search" className="sr-only">Search projects by name or city</label>
                <Search size={18} className="hidden shrink-0 text-sky-300 sm:block" aria-hidden="true" />
                <input
                  id="home-project-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Project name, city or neighbourhood"
                  className="h-11 min-w-0 flex-1 rounded-full border border-border bg-card/50 px-4 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-[var(--trust)]/45 focus:ring-2 focus:ring-[var(--trust)]/10 sm:border-0 sm:bg-transparent sm:px-0 sm:focus:ring-0"
                />
                <button type="submit" className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[var(--trust)] px-5 text-sm font-semibold text-white shadow-[0_12px_30px_-18px_rgba(59,130,246,0.9)] transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300/60">
                  Search projects <ArrowRight size={15} />
                </button>
              </form>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <span className="mr-1 text-muted-foreground">Browse by type</span>
                {HOME_CATEGORIES.map((category) => (
                  <Link key={category.key} to={`/projects?cat=${category.key}`} className="rounded-full border border-border bg-muted/40 px-3 py-1.5 text-muted-foreground transition hover:border-[var(--trust)]/30 hover:bg-[var(--trust)]/10 hover:text-foreground">
                    {category.label}
                  </Link>
                ))}
              </div>
            </div>

            <aside className="rounded-3xl border border-border bg-muted/35 p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Truvi project collection</p>
                  <p className="mt-2 font-display text-2xl font-semibold text-foreground">Explore with context</p>
                </div>
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-sky-300/20 bg-sky-400/10 text-sky-200"><Building2 size={20} /></span>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-border bg-background/45 p-4">
                  <p className="font-display text-2xl font-semibold text-foreground">{loading ? "—" : projects.length.toLocaleString("en-IN")}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Projects available</p>
                </div>
                <div className="rounded-2xl border border-border bg-background/45 p-4">
                  <p className="font-display text-2xl font-semibold text-foreground">{loading ? "—" : verifiedCount.toLocaleString("en-IN")}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Truvi verified</p>
                </div>
              </div>
              <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-sky-300" />
                Verification labels identify information reviewed by Truvi. Check each project’s details and source notes before making a decision.
              </p>
            </aside>
          </div>
        </div>
      </section>

      <section className="px-4 py-8 sm:px-6 md:px-10 md:py-12">
        <div className="mx-auto max-w-7xl">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-sky-300">A clearer place to start</p>
              <h2 className="mt-2 font-display text-2xl font-medium text-white sm:text-3xl">Projects to explore</h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Compare project locations, asking prices and the information available for each listing.</p>
            </div>
            <Link to="/projects" className="inline-flex items-center gap-1.5 text-sm font-medium text-sky-200 transition hover:text-white">View all projects <ArrowRight size={15} /></Link>
          </div>

          {loading ? (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }, (_, index) => <div key={index} className="tv-skeleton aspect-[1.25] rounded-3xl border border-border" />)}
            </div>
          ) : featured.length > 0 ? (
            <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {featured.map((project) => (
                <Link key={project._id} to={`/projects/${project._id}/presentation`} className="homepage-project-card group overflow-hidden rounded-3xl border border-border bg-card/85">
                  <div className="relative aspect-[1.65] overflow-hidden bg-gradient-to-br from-sky-900/50 via-card to-background">
                    {project.coverImageUrl && <img src={project.coverImageUrl} alt={project.name} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.035]" />}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15" />
                    <div className="absolute left-4 top-4 flex flex-wrap gap-2">
                      {project.isVerified && <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/30 bg-black/55 px-2.5 py-1 text-[10px] font-medium text-emerald-200 backdrop-blur"><ShieldCheck size={11} /> Truvi verified</span>}
                      {project.projectType && <span className="rounded-full border border-white/20 bg-black/50 px-2.5 py-1 text-[10px] text-white/85 backdrop-blur">{project.projectType.replace(/_/g, " ")}</span>}
                    </div>
                    <span className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 text-xs text-white/85"><MapPin size={13} className="text-sky-200" /> {project.location}, {project.city}</span>
                  </div>
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-semibold text-foreground">{project.name}</h3>
                      <ArrowRight size={16} className="mt-1 shrink-0 text-sky-300 transition-transform group-hover:translate-x-1" />
                    </div>
                    <div className="mt-4 flex items-end justify-between gap-3 border-t border-border pt-4">
                      <div>
                        <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Starting price</p>
                        <p className="mt-1 text-sm font-semibold text-foreground">{project.minPrice ? formatCompactINR(project.minPrice) : "Price on request"}</p>
                      </div>
                      <span className="text-xs text-muted-foreground">View project</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-6 rounded-3xl border border-border bg-muted/30 px-6 py-12 text-center">
              <p className="font-display text-xl text-foreground">Project details are being prepared</p>
              <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">Browse the projects page to search the collection or check back soon.</p>
              <Link to="/projects" className="mt-5 inline-flex items-center gap-2 rounded-full bg-[var(--trust)] px-5 py-2.5 text-sm font-semibold text-white">Explore projects <ArrowRight size={15} /></Link>
            </div>
          )}
        </div>
      </section>

      <section className="px-4 py-10 sm:px-6 md:px-10 md:py-14">
        <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-3">
          {[
            { number: "01", title: "Explore", body: "Search by project name, property type or location.", icon: <Search size={18} /> },
            { number: "02", title: "Review", body: "Read the available project details, price and verification notes.", icon: <ShieldCheck size={18} /> },
            { number: "03", title: "Connect", body: "Ask a question or request a visit when you’re ready.", icon: <MapPin size={18} /> },
          ].map((step) => (
            <article key={step.number} className="rounded-2xl border border-border bg-card/75 p-5 sm:p-6">
              <div className="flex items-center justify-between text-sky-200"><span className="text-[10px] font-semibold tracking-[0.2em]">{step.number}</span>{step.icon}</div>
              <h3 className="mt-4 font-display text-xl font-semibold text-foreground">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{step.body}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="border-t border-border px-4 py-8 text-sm text-muted-foreground sm:px-6 md:px-10">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Truvi Ventures. Built for informed property decisions.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Link to="/about" className="transition hover:text-foreground">About</Link>
            <Link to="/terms" className="transition hover:text-foreground">Terms</Link>
            <Link to="/privacy-policy" className="transition hover:text-foreground">Privacy</Link>
            <Link to="/grievance" className="transition hover:text-foreground">Support</Link>
          </div>
        </div>
      </footer>
    </main>
  );
}
