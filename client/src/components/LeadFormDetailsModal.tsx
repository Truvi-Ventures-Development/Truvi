import { useEffect } from "react";
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock3,
  FileText,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";

export type LeadDetailsSubject = {
  _id: string;
  // Buyer CRM fields
  fullName?: string;
  phone?: string;
  email?: string | null;
  status?: string;
  project?: { _id?: string; name?: string; city?: string } | null;
  propertyType?: string | null;
  preferredLocation?: string | null;
  budgetRange?: string | null;
  purchasePurpose?: string | null;
  purchaseTimeline?: string | null;
  requirement?: string | null;
  contactConsent?: boolean;
  consentBasis?: string | null;
  formAnswers?: Record<string, string> | null;
  providerLeadId?: string | null;
  providerPageId?: string | null;
  providerFormId?: string | null;
  providerAdId?: string | null;
  providerAdName?: string | null;
  providerCampaignId?: string | null;
  providerCampaignName?: string | null;
  providerAdsetId?: string | null;
  providerAdsetName?: string | null;
  isDuplicate?: boolean;
  duplicateCount?: number;
  assignedTo?: { _id: string; name: string } | null;
  assignedUsers?: Array<{ _id: string; name: string }>;
  // Central / Employee Lead fields
  leadNo?: number;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string | null;
  projectId?: string | { _id?: string; name?: string } | null;
  projectName?: string | null;
  stage?: string;
  leadTemperature?: string | null;
  preferredPropertyType?: string | null;
  preferredPlotSize?: string | null;
  preferredContactMethod?: string | null;
  siteVisitStatus?: string | null;
  visitDate?: string | null;
  visitTime?: string | null;
  followUpNotes?: string | null;
  additionalRequirements?: string | null;
  notes?: string | null;
  sourceChannel?: string | null;
  contactConsentAt?: string | null;
  consentTextVersion?: string | null;
  referralCode?: string | null;
  assignedEmployees?: Array<{ _id: string; name: string }>;
  // Common fields
  source?: string;
  nextFollowUpAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

function fmtDateTime(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

function prettifyKey(raw: string): string {
  return raw
    .replace(/[_?]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function prettifyEnum(raw?: string | null): string {
  if (!raw) return "—";
  return raw.replaceAll("_", " ");
}

export default function LeadFormDetailsModal({
  lead,
  projectLabel,
  assigneeNames,
  onClose,
}: {
  lead: LeadDetailsSubject | null;
  projectLabel?: string;
  assigneeNames?: string[];
  onClose: () => void;
}) {
  useEffect(() => {
    if (!lead) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lead, onClose]);

  if (!lead) return null;

  const displayName = lead.fullName || lead.clientName || "Buyer Lead";
  const rawPhone = lead.phone || lead.clientPhone || "";
  const cleanPhone = rawPhone.replace(/\D/g, "").slice(-10);
  const displayEmail = lead.email ?? lead.clientEmail ?? null;
  const displayStage = lead.status || lead.stage || "NEW";
  const displayProject =
    projectLabel ||
    lead.project?.name ||
    lead.projectName ||
    (typeof lead.projectId === "object" && lead.projectId?.name ? lead.projectId.name : "") ||
    "General Requirement";

  const displayAssignees = assigneeNames?.length
    ? assigneeNames
    : lead.assignedUsers?.length
      ? lead.assignedUsers.map((u) => u.name)
      : lead.assignedEmployees?.length
        ? lead.assignedEmployees.map((u) => u.name)
        : lead.assignedTo?.name
          ? [lead.assignedTo.name]
          : [];

  const propertyType = lead.propertyType || lead.preferredPropertyType || null;
  const location = lead.preferredLocation || lead.project?.city || null;
  const formAnswerEntries = lead.formAnswers
    ? Object.entries(lead.formAnswers).filter(([, val]) => String(val ?? "").trim() !== "")
    : [];

  const waUrl = cleanPhone
    ? `https://wa.me/91${cleanPhone}?text=${encodeURIComponent(
        `Hello ${displayName}, thank you for your enquiry regarding ${displayProject} with Truvi. I am reaching out with complete project details.`
      )}`
    : "";

  const structuredFields: Array<{ label: string; value: string | null | undefined }> = [
    { label: "Full Name", value: displayName },
    { label: "Phone Number", value: cleanPhone ? `+91 ${cleanPhone}` : rawPhone || "—" },
    { label: "Email Address", value: displayEmail },
    { label: "Project / Site", value: displayProject },
    { label: "Property Type", value: propertyType },
    { label: "Preferred Location / City", value: location },
    { label: "Preferred Plot Size", value: lead.preferredPlotSize },
    { label: "Budget Range", value: lead.budgetRange },
    { label: "Purchase Purpose", value: lead.purchasePurpose ? prettifyEnum(lead.purchasePurpose) : null },
    { label: "Purchase Timeline / Visit Pref", value: lead.purchaseTimeline ? prettifyEnum(lead.purchaseTimeline) : null },
    { label: "Preferred Contact Method", value: lead.preferredContactMethod ? prettifyEnum(lead.preferredContactMethod) : null },
    { label: "Site Visit Status", value: lead.siteVisitStatus ? prettifyEnum(lead.siteVisitStatus) : null },
    {
      label: "Requested Visit Date & Time",
      value: lead.visitDate || lead.visitTime ? [lead.visitDate, lead.visitTime].filter(Boolean).join(" at ") : null,
    },
    { label: "Lead Temperature", value: lead.leadTemperature },
    { label: "Referral Code", value: lead.referralCode },
  ].filter((item) => Boolean(item.value && String(item.value).trim() !== "" && item.value !== "—"));

  const notesBlocks: Array<{ label: string; value: string }> = [
    ...(lead.requirement ? [{ label: "Requirement / Form Details", value: lead.requirement }] : []),
    ...(lead.additionalRequirements ? [{ label: "Additional Requirements", value: lead.additionalRequirements }] : []),
    ...(lead.followUpNotes ? [{ label: "Follow-up Notes", value: lead.followUpNotes }] : []),
    ...(lead.notes && lead.notes !== lead.followUpNotes ? [{ label: "Notes", value: lead.notes }] : []),
  ];

  const hasMetaAttribution = Boolean(
    lead.providerCampaignName ||
      lead.providerAdsetName ||
      lead.providerAdName ||
      lead.providerFormId ||
      lead.providerLeadId ||
      lead.providerPageId ||
      lead.sourceChannel
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="lead-form-details-title"
    >
      <div
        className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-border bg-card text-foreground shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 bg-muted/20">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="lead-form-details-title" className="text-base sm:text-lg font-bold text-foreground truncate">
                {displayName}
              </h2>
              {lead.leadNo && (
                <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
                  TRV-L-{String(lead.leadNo).padStart(6, "0")}
                </span>
              )}
              {lead.isDuplicate && (
                <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold text-purple-400">
                  Repeat x{lead.duplicateCount || 2}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-medium text-sky-400">
                <Building2 size={11} /> {displayProject}
              </span>
              <span className="rounded-md border border-border bg-muted/40 px-2 py-0.5 font-medium">
                {prettifyEnum(displayStage)}
              </span>
              {lead.source && (
                <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5">
                  {lead.source === "META_AD" && <Megaphone size={11} className="text-blue-400" />}
                  {prettifyEnum(lead.source)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close lead details"
            className="shrink-0 rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 1-Tap Quick Contact Actions */}
          {cleanPhone && (
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={`tel:+91${cleanPhone}`}
                className="flex h-10 items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition"
              >
                <Phone size={14} /> Call +91 {cleanPhone}
              </a>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 dark:text-emerald-300 text-xs font-semibold transition"
              >
                <MessageCircle size={14} /> WhatsApp
              </a>
            </div>
          )}

          {/* Original Form Questions & Answers (Raw Form Payload) */}
          {formAnswerEntries.length > 0 && (
            <section className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <FileText size={13} className="text-sky-400" />
                Submitted Form Responses ({formAnswerEntries.length})
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {formAnswerEntries.map(([question, answer]) => (
                  <div
                    key={question}
                    className="rounded-xl border border-border bg-muted/20 p-3 space-y-1"
                  >
                    <p className="text-[11px] font-medium text-muted-foreground">
                      {prettifyKey(question)}
                    </p>
                    <p className="text-xs font-semibold text-foreground whitespace-pre-wrap break-words">
                      {answer}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Structured Buyer & Form Fields */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <MapPin size={13} className="text-sky-400" />
              Lead Profile &amp; Form Details
            </h3>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {structuredFields.map((field) => (
                <div key={field.label} className="rounded-xl border border-border bg-muted/15 px-3 py-2.5">
                  <p className="text-[11px] text-muted-foreground">{field.label}</p>
                  <p className="mt-0.5 text-xs font-semibold text-foreground break-words">
                    {field.value}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Requirements & Notes (Full Untruncated) */}
          {notesBlocks.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Requirements &amp; Notes
              </h3>
              <div className="space-y-2">
                {notesBlocks.map((block) => (
                  <div key={block.label} className="rounded-xl border border-border bg-muted/20 p-3">
                    <p className="text-[11px] font-medium text-muted-foreground">{block.label}</p>
                    <p className="mt-1 text-xs text-foreground whitespace-pre-wrap leading-relaxed">
                      {block.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Meta Ads / Campaign / Source Attribution */}
          {hasMetaAttribution && (
            <section className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Megaphone size={13} className="text-blue-400" />
                Ad &amp; Form Attribution
              </h3>
              <div className="grid gap-2 sm:grid-cols-2 rounded-xl border border-border bg-muted/15 p-3 text-xs">
                {lead.providerCampaignName && (
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Campaign</span>
                    <span className="font-semibold text-foreground">{lead.providerCampaignName}</span>
                  </div>
                )}
                {lead.providerAdsetName && (
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Ad Set</span>
                    <span className="font-semibold text-foreground">{lead.providerAdsetName}</span>
                  </div>
                )}
                {lead.providerAdName && (
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Ad Name</span>
                    <span className="font-semibold text-foreground">{lead.providerAdName}</span>
                  </div>
                )}
                {lead.providerFormId && (
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Form ID</span>
                    <span className="font-mono text-foreground">{lead.providerFormId}</span>
                  </div>
                )}
                {lead.providerLeadId && (
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Meta Lead ID</span>
                    <span className="font-mono text-foreground">{lead.providerLeadId}</span>
                  </div>
                )}
                {lead.sourceChannel && (
                  <div>
                    <span className="text-[11px] text-muted-foreground block">Source Channel</span>
                    <span className="font-semibold text-foreground">{prettifyEnum(lead.sourceChannel)}</span>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Assignment, Consent & Timeline Metadata */}
          <section className="grid gap-2.5 sm:grid-cols-2 rounded-xl border border-border bg-muted/15 p-3.5 text-xs">
            <div className="flex items-start gap-2">
              <UserCheck size={14} className="mt-0.5 shrink-0 text-sky-400" />
              <div>
                <p className="text-[11px] text-muted-foreground">Assigned Team</p>
                <p className="font-semibold text-foreground">
                  {displayAssignees.length > 0 ? displayAssignees.join(", ") : "Unassigned"}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-400" />
              <div>
                <p className="text-[11px] text-muted-foreground">Contact Consent</p>
                <p className="font-semibold text-foreground flex items-center gap-1">
                  {lead.contactConsent ? (
                    <>
                      <CheckCircle2 size={12} className="text-emerald-400" />
                      {lead.consentBasis || "Consent Confirmed"}
                    </>
                  ) : (
                    "Not Recorded"
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Calendar size={14} className="mt-0.5 shrink-0 text-muted-foreground" />
              <div>
                <p className="text-[11px] text-muted-foreground">Submitted / Created</p>
                <p className="font-medium text-foreground">{fmtDateTime(lead.createdAt)}</p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Clock3 size={14} className="mt-0.5 shrink-0 text-amber-400" />
              <div>
                <p className="text-[11px] text-muted-foreground">Next Follow-up</p>
                <p className="font-medium text-foreground">{fmtDateTime(lead.nextFollowUpAt)}</p>
              </div>
            </div>

            {displayEmail && (
              <div className="flex items-start gap-2 sm:col-span-2">
                <Mail size={14} className="mt-0.5 shrink-0 text-muted-foreground" />
                <div>
                  <p className="text-[11px] text-muted-foreground">Email</p>
                  <a href={`mailto:${displayEmail}`} className="font-medium text-sky-400 hover:underline">
                    {displayEmail}
                  </a>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-border px-5 py-3 bg-muted/15">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold hover:bg-muted transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
