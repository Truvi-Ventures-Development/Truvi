import { Download } from "lucide-react";
import { toast } from "sonner";
import { categoryLabel } from "@/lib/assetCategories";
import type { Project, ProjectAsset } from "@/types";
import { listedCompanyName } from "@/lib/projectCompany";

interface ProjectPdfUnit {
  unitNumber: string;
  type: string;
  areaSqft: number;
  plotSize?: string | null;
  price: number;
  status: string;
}

interface ProjectUnitSummary {
  total: number;
  listed?: number;
  available: number;
  byType?: Record<string, number>;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value, window.location.origin);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function formatDate(value?: string | Date | null): string {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function formatMoney(value?: number | null): string {
  return typeof value === "number" && Number.isFinite(value)
    ? new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value)
    : "Not provided";
}

function projectReportHtml({
  project,
  assets,
  units,
  unitSummary,
}: {
  project: Project;
  assets: ProjectAsset[];
  units: ProjectPdfUnit[];
  unitSummary?: ProjectUnitSummary | null;
}): string {
  const info = project.presentationInfo;
  const companyName = listedCompanyName(project.developerId) || "Company not listed";
  const imageAssets = assets.filter((asset) => asset.mimeType.startsWith("image/") && safeUrl(asset.fileUrl));
  const documentAssets = assets.filter((asset) => !asset.mimeType.startsWith("image/"));
  const prices = units.map((unit) => unit.price).filter((price) => Number.isFinite(price) && price > 0);
  const priceRange = prices.length
    ? `${formatMoney(Math.min(...prices))}${Math.min(...prices) !== Math.max(...prices) ? ` - ${formatMoney(Math.max(...prices))}` : ""}`
    : "Contact the developer for current pricing";

  const detailRows: Array<[string, unknown]> = [
    ["Project type", project.projectType?.replaceAll("_", " ") || "Not provided"],
    ["Listed company", companyName],
    ["Location", [project.location, project.city].filter(Boolean).join(", ") || "Not provided"],
    ["Availability", project.availabilityStatus === "SOLD_OUT" ? "Sold out" : "Available; confirm current inventory"],
    ["Planned possession", formatDate(project.possessionDate)],
    ["Truvi Score", typeof project.truviScore === "number" ? `${project.truviScore}/100` : "Not provided"],
    ["Total plots / units", unitSummary?.total ?? project.totalUnits ?? units.length],
    ["Units listed with details", unitSummary?.listed ?? units.length],
    ["Available units (latest data)", project.availabilityStatus === "SOLD_OUT" ? 0 : unitSummary?.available ?? "Not provided"],
    ["Indicative price range", priceRange],
    ["Approval authority", project.approvalAuthority?.replaceAll("_", " ") || "Not provided"],
    ["Registration / approval reference", project.reraNumber || "Not provided"],
    ["RERA status", project.reraStatus?.replaceAll("_", " ") || "Not provided"],
    ["RERA validity", formatDate(project.reraValidityDate)],
    ["Legal risk indicator", project.legalRiskLevel || "Not provided"],
    ["Flood risk indicator", project.floodRiskLevel || "Not provided"],
    ["Crime index indicator", project.crimeIndexLevel || "Not provided"],
    ["Evidence review", project.verificationDetails?.approvalVerified || project.verificationDetails?.reraVerified ? "Relevant evidence marked as reviewed by Truvi; check the source and date below" : "Not marked as independently verified by Truvi"],
    ["Truvi site visit", project.teamSiteVisited ? "Recorded as visited by the Truvi team" : "No Truvi team site visit recorded"],
    ["Construction status", project.constructionStatus?.replaceAll("_", " ") || "Not provided"],
    ["Construction progress", typeof project.constructionProgress === "number" ? `${project.constructionProgress}%` : "Not provided"],
    ["Last evidence review", formatDate(project.verificationDetails?.lastVerifiedAt)],
  ];

  const row = (label: string, value: unknown) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value ?? "Not provided")}</td></tr>`;
  const listSection = (title: string, values?: string[] | null) => {
    const items = (values ?? []).map((value) => value.trim()).filter(Boolean);
    return items.length ? `<section><h2>${escapeHtml(title)}</h2><ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul></section>` : "";
  };
  const plainSection = (title: string, value?: string | null) => value?.trim()
    ? `<section><h2>${escapeHtml(title)}</h2><p>${escapeHtml(value).replaceAll("\n", "<br>")}</p></section>`
    : "";
  const nearby = info?.nearbyAmenities?.length
    ? `<section><h2>Nearby amenities</h2><table><thead><tr><th>Category</th><th>Name</th><th>Distance</th></tr></thead><tbody>${info.nearbyAmenities.map((amenity) => `<tr><td>${escapeHtml(amenity.category)}</td><td>${escapeHtml(amenity.name)}</td><td>${escapeHtml(amenity.distance)}</td></tr>`).join("")}</tbody></table></section>`
    : "";

  const inventory = units.length
    ? `<section><h2>Unit and plot inventory</h2><p class="muted">Inventory is a snapshot and may change. Confirm a unit's current status and price before making a decision.</p><table><thead><tr><th>Unit / plot</th><th>Type</th><th>Area (sq.ft)</th><th>Plot size</th><th>Price</th><th>Status</th></tr></thead><tbody>${units.map((unit) => `<tr><td>${escapeHtml(unit.unitNumber)}</td><td>${escapeHtml(unit.type)}</td><td>${escapeHtml(unit.areaSqft.toLocaleString("en-IN"))}</td><td>${escapeHtml(unit.plotSize || "Not provided")}</td><td>${escapeHtml(formatMoney(unit.price))}</td><td>${escapeHtml(unit.status.replaceAll("_", " "))}</td></tr>`).join("")}</tbody></table></section>`
    : `<section><h2>Unit and plot inventory</h2><p>Individual unit details have not been published. ${unitSummary?.total ? `${escapeHtml(unitSummary.total)} plots / units are declared for this project.` : "Contact the developer for current inventory."}</p></section>`;

  const imageGallery = imageAssets.length
    ? `<section class="gallery-section"><h2>Project images and plans</h2><div class="gallery">${imageAssets.map((asset) => `<figure><img src="${escapeHtml(safeUrl(asset.fileUrl))}" alt="${escapeHtml(asset.title)}"><figcaption><b>${escapeHtml(asset.title)}</b><span>${escapeHtml(categoryLabel(asset.category))}${asset.description ? ` - ${escapeHtml(asset.description)}` : ""}</span></figcaption></figure>`).join("")}</div></section>`
    : "";

  const files = documentAssets.length
    ? `<section><h2>Brochures, videos and supporting files</h2><table><thead><tr><th>Title</th><th>Category</th><th>File</th><th>Review status</th></tr></thead><tbody>${documentAssets.map((asset) => {
      const url = safeUrl(asset.fileUrl);
      const link = url ? `<a href="${escapeHtml(url)}">Open file</a>` : "";
      return `<tr><td>${escapeHtml(asset.title)}${asset.description ? `<br><span class="muted">${escapeHtml(asset.description)}</span>` : ""}</td><td>${escapeHtml(categoryLabel(asset.category))}</td><td>${link || escapeHtml(asset.fileName)}</td><td>${asset.verified ? "Verified for display" : "Not verified"}</td></tr>`;
    }).join("")}</tbody></table></section>`
    : "";

  const milestones = project.milestones?.length
    ? `<section><h2>Construction milestones</h2><table><thead><tr><th>Milestone</th><th>Target date</th><th>Status</th></tr></thead><tbody>${project.milestones.map((milestone) => `<tr><td>${escapeHtml(milestone.label)}</td><td>${escapeHtml(formatDate(milestone.targetDate))}</td><td>${milestone.done ? "Complete" : "Planned"}</td></tr>`).join("")}</tbody></table></section>`
    : "";

  const ownership = project.ownerHistory?.length
    ? `<section><h2>Ownership history</h2><table><thead><tr><th>Owner record</th><th>Period</th></tr></thead><tbody>${project.ownerHistory.map((entry) => `<tr><td>${escapeHtml(entry.ownerLabel)}</td><td>${escapeHtml(entry.startYear)} - ${escapeHtml(entry.endYear ?? "Present")}</td></tr>`).join("")}</tbody></table></section>`
    : "";
  const forecast = project.appreciationForecast
    ? `<section><h2>Indicative appreciation outlook</h2><p>${escapeHtml(project.appreciationForecast.fiveYearPct)}% five-year estimate${project.appreciationForecast.outlook ? ` (${escapeHtml(project.appreciationForecast.outlook)} outlook)` : ""}. This is an estimate, not a guarantee or investment advice.</p>${project.appreciationForecast.note ? `<p>${escapeHtml(project.appreciationForecast.note)}</p>` : ""}</section>`
    : "";

  const paymentPlans = project.paymentPlans?.length
    ? `<ul>${project.paymentPlans.map((plan) => `<li><b>${escapeHtml(plan.name)}</b>${plan.description ? ` - ${escapeHtml(plan.description)}` : ""}</li>`).join("")}</ul>`
    : "";
  const docs = safeUrl("/terms") ?? "/terms";
  const privacy = safeUrl("/privacy") ?? "/privacy";
  const projectUrl = safeUrl(`/projects/${encodeURIComponent(project._id)}`) ?? window.location.href;
  const logoUrl = new URL("/brand/logo-512.jpg", window.location.origin).href;
  const projectLinks = [
    ["Brochure", project.brochureUrl],
    ["Price list", project.priceListUrl],
    ["Master plan", project.masterPlanUrl],
    ["3D project view", project.threeDModelUrl],
  ].flatMap(([label, value]) => {
    const url = safeUrl(value);
    return url ? [[label, url] as const] : [];
  });
  const printStylesheet = new URL("/project-summary-print.css", window.location.origin).href;
  const generatedAt = new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(project.name)} - Truvi Project Summary</title><link rel="stylesheet" href="${escapeHtml(printStylesheet)}"></head><body><div class="toolbar"><button id="project-pdf-print" type="button">Save as PDF / Print</button><span>In the print dialog, choose "Save as PDF" to download this report.</span></div><main>
    <header class="masthead"><div><div class="brand-lockup"><img class="brand-logo" src="${escapeHtml(logoUrl)}" alt="Truvi Ventures logo"><span class="brand-name">TRUVI VENTURES</span></div><p class="kicker">Project summary</p><h1>${escapeHtml(project.name)}</h1><p class="location">${escapeHtml([project.location, project.city].filter(Boolean).join(", "))}</p></div><div class="generated">Prepared ${escapeHtml(generatedAt)}<br>Data shown as published on Truvi</div></header>
    <div class="badges"><span class="badge">${escapeHtml(project.projectType?.replaceAll("_", " ") || "Property project")}</span><span class="badge">${project.isVerified ? "Truvi Verified listing" : "Listing published on Truvi"}</span><span class="badge">${project.availabilityStatus === "SOLD_OUT" ? "Sold out" : "Availability may change"}</span></div>
    ${project.description ? `<p class="intro">${escapeHtml(project.description)}</p>` : ""}
    <section><h2>Project overview</h2><table><tbody>${detailRows.map(([label, value]) => row(label, value)).join("")}</tbody></table>${project.verificationDetails?.verificationSource ? `<p><b>Evidence source recorded:</b> ${escapeHtml(project.verificationDetails.verificationSource)}</p>` : ""}${project.verificationDetails?.notes ? `<p><b>Verification note:</b> ${escapeHtml(project.verificationDetails.notes)}</p>` : ""}</section>
    ${plainSection("Offers and updates", info?.offers)}
    ${paymentPlans ? `<section><h2>Payment plans</h2>${paymentPlans}</section>` : ""}
    ${listSection("Payment plan notes", info?.paymentPlans)}
    ${listSection("Amenities", info?.amenities)}
    ${listSection("Security features", info?.securityFeatures)}
    ${listSection("Smart home features", info?.smartHomeFeatures)}
    ${listSection("Fire safety systems", info?.fireSafetySystems)}
    ${listSection("Green building features", info?.greenBuildingFeatures)}
    ${plainSection("Connectivity", info?.connectivityNotes)}
    ${nearby}
    ${plainSection("Construction update", info?.constructionProgressNote)}
    ${milestones}
    ${ownership}
    ${forecast}
    ${inventory}
    ${imageGallery}
    ${files}
    ${projectLinks.length ? `<section><h2>Project resources</h2><ul>${projectLinks.map(([label, url]) => `<li><a href="${escapeHtml(url)}">${escapeHtml(label)}</a></li>`).join("")}</ul></section>` : ""}
    <section><h2>Truvi terms and property information - short summary</h2><div class="callout"><p>Truvi provides real-estate information and verification tools to help with research; they are not legal, financial or investment advice and do not guarantee a property's value, approval, title, returns or availability.</p><p>Project facts, approvals, prices, inventory and availability may change. Confirm current details and original documents with the developer and relevant authorities, and complete independent legal/title due diligence before you pay or sign. Statutory rights remain unaffected.</p><p>This summary is for convenience and does not replace the full <a href="${escapeHtml(docs)}">Truvi Terms of Service</a> or <a href="${escapeHtml(privacy)}">Privacy Policy</a>.</p></div></section>
    <p class="links"><b>Project page:</b> <a href="${escapeHtml(projectUrl)}">${escapeHtml(projectUrl)}</a> &nbsp; | &nbsp; <b>Full terms:</b> <a href="${escapeHtml(docs)}">${escapeHtml(docs)}</a></p>
    <div class="footer"><span>TRUVI VENTURES - Project information report</span><span>Generated ${escapeHtml(generatedAt)}</span></div>
  </main></body></html>`;
}

export default function ProjectPdfDownloadButton({
  project,
  assets,
  units,
  unitSummary,
  className = "",
}: {
  project: Project;
  assets: ProjectAsset[];
  units: ProjectPdfUnit[];
  unitSummary?: ProjectUnitSummary | null;
  className?: string;
}) {
  function openReport() {
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) {
      toast.error("Allow pop-ups for Truvi to create your project PDF.");
      return;
    }
    reportWindow.opener = null;
    reportWindow.document.open();
    reportWindow.document.write(projectReportHtml({ project, assets, units, unitSummary }));
    reportWindow.document.close();
    reportWindow.document.getElementById("project-pdf-print")?.addEventListener("click", () => reportWindow.print());

    let printStarted = false;
    const printWhenReady = () => {
      if (printStarted || reportWindow.closed) return;
      printStarted = true;
      const imageWaits = Array.from(reportWindow.document.images).map((image) => {
        if (image.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
          window.setTimeout(resolve, 8000);
        });
      });
      const stylesheetWaits = Array.from(reportWindow.document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).map((stylesheet) => {
        if (stylesheet.sheet) return Promise.resolve();
        return new Promise<void>((resolve) => {
          stylesheet.addEventListener("load", () => resolve(), { once: true });
          stylesheet.addEventListener("error", () => resolve(), { once: true });
          window.setTimeout(resolve, 5000);
        });
      });
      void Promise.all([...imageWaits, ...stylesheetWaits]).then(() => {
        if (reportWindow.closed) return;
        window.setTimeout(() => {
          reportWindow.focus();
          reportWindow.print();
        }, 250);
      });
    };
    reportWindow.addEventListener("load", printWhenReady, { once: true });
    window.setTimeout(printWhenReady, 100);
  }

  return (
    <button
      type="button"
      onClick={openReport}
      className={`inline-flex w-fit items-center gap-2 rounded-full border border-sky-300/40 bg-sky-500/10 px-4 py-2.5 text-sm font-semibold text-sky-100 transition hover:bg-sky-500/20 ${className}`}
      title="Opens the print dialog. Choose Save as PDF to download the project details, media and short Truvi terms summary."
    >
      <Download size={15} /> Save project PDF
    </button>
  );
}
