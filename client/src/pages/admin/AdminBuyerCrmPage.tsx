import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Activity,
  AlertCircle,
  BarChart3,
  Bot,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileSpreadsheet,
  Flame,
  Download,
  Headset,
  HelpCircle,
  Layers,
  Loader2,
  Megaphone,
  MessageCircle,
  Phone,
  Play,
  Pause,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import SectionInfoTooltip from "@/components/admin/SectionInfoTooltip";
import LeadFormDetailsModal from "@/components/LeadFormDetailsModal";

type Source = "META_AD" | "GOOGLE_AD" | "TELECALLER" | "WHATSAPP" | "WEBSITE" | "CUSTOMER_REFERRAL" | "OTHER";
type Status =
  | "NEW"
  | "CONTACTED"
  | "QUALIFIED"
  | "SITE_VISIT_SCHEDULED"
  | "SITE_VISIT_COMPLETED"
  | "BOOKING_TOKEN"
  | "CONVERTED"
  | "LOST";

type Project = { _id: string; name: string; city: string; location: string };
type Staff = { _id: string; name: string; role: string };

type CsvImportHistoryRecord = {
  _id: string;
  filename: string;
  fileSizeBytes: number;
  totalRows: number;
  inserted: number;
  duplicates: number;
  skipped: number;
  attributed: number;
  unassigned: number;
  aiCallsRequested: boolean;
  aiCallsQueued: number;
  projectId: string | null;
  createdAt: string;
  uploadedByName: string | null;
};

type Lead = {
  _id: string;
  buyerUserId: string | null;
  fullName: string;
  phone: string;
  email: string | null;
  source: Source;
  status: Status;
  project: { _id: string; name: string; city: string } | null;
  propertyType: string | null;
  preferredLocation: string | null;
  budgetRange: string | null;
  purchasePurpose: string | null;
  purchaseTimeline: string | null;
  requirement: string | null;
  contactConsent: boolean;
  contactConsentAt: string | null;
  consentBasis: string | null;
  interestLevel?: string | null;
  followUpRequired?: boolean;
  followUpReason?: string | null;
  lastAiCallSummary?: string | null;
  lastCallOutcome?: string | null;
  aiAttemptCount?: number;
  formAnswers?: Record<string, string> | null;
  nextFollowUpAt: string | null;
  assignedTo: { _id: string; name: string } | null;
  assignedToIds?: string[];
  assignedUsers?: Array<{ _id: string; name: string }>;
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
  createdAt: string;
  updatedAt: string;
};

type MetaMapping = {
  _id: string;
  formId: string;
  formName: string | null;
  adId: string | null;
  adName: string | null;
  campaignId: string | null;
  campaignName: string | null;
  projectId: string;
  isActive: boolean;
  createdAt: string;
  project: { _id: string; name: string; city: string } | null;
};

type Buyer = {
  _id: string;
  name: string;
  email: string;
  phone: string | null;
  disabled: boolean;
  createdAt: string;
  requirements: number;
  platformLeads: number;
  crmLeads: number;
};

type BuyerInterests = {
  requirements: Array<{
    _id: string;
    title: string;
    propertyType: string;
    city: string;
    location: string;
    minBudget: number | null;
    maxBudget: number;
    purpose: string | null;
    timeline: string;
    details: string | null;
    status: string;
    createdAt: string;
  }>;
  listingEnquiries: Array<{
    _id: string;
    projectId: string;
    projectName: string | null;
    projectCity: string | null;
    stage: string;
    requirement: string | null;
    budgetRange: string | null;
    purchasePurpose: string | null;
    purchaseTimeline: string | null;
    createdAt: string;
  }>;
  crmEnquiries: Array<{
    _id: string;
    source: string;
    status: string;
    projectName: string | null;
    preferredLocation: string | null;
    propertyType: string | null;
    budgetRange: string | null;
    requirement: string | null;
    contactConsent: boolean;
    createdAt: string;
  }>;
};

type ActivityRow = { _id: string; type: string; content: string; createdAt: string; actor: string | null };
type Summary = {
  leads: {
    total: number;
    new: number;
    projectInterests: number;
    unassigned: number;
    broaderRequirements: number;
    followUpsDue: number;
    siteVisitsScheduled?: number;
    siteVisitsCompleted?: number;
    bookingTokens?: number;
    converted?: number;
    duplicates?: number;
  };
  registeredBuyers: number;
  bySource: Array<{ source: string; total: number }>;
  distinctCampaigns?: string[];
  distinctAds?: string[];
  metaAdsConfigured: boolean;
  metaAdsConfig?: {
    configured: boolean;
    hasVerifyToken: boolean;
    hasAppSecret: boolean;
    hasAccessToken: boolean;
    graphVersion: string;
  };
  userPermissions?: {
    isAdmin: boolean;
    canReadAssigned: boolean;
    canReadSite: boolean;
    canUpdateStatus: boolean;
    canCreateActivity: boolean;
  };
};

const SOURCES: Array<{ value: Source; label: string }> = [
  { value: "META_AD", label: "Meta Ad (Facebook / Instagram)" },
  { value: "TELECALLER", label: "Telecaller" },
  { value: "GOOGLE_AD", label: "Google Ad" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "WEBSITE", label: "Website Form" },
  { value: "CUSTOMER_REFERRAL", label: "Customer Referral" },
  { value: "OTHER", label: "Other" },
];

const STATUSES: Array<{ value: Status; label: string; tone: string }> = [
  { value: "NEW", label: "New", tone: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  { value: "CONTACTED", label: "Contacted", tone: "bg-purple-500/10 text-purple-300 border-purple-500/20" },
  { value: "QUALIFIED", label: "Qualified", tone: "bg-cyan-500/10 text-cyan-300 border-cyan-500/20" },
  { value: "SITE_VISIT_SCHEDULED", label: "Visit Scheduled", tone: "bg-amber-500/10 text-amber-300 border-amber-500/20" },
  { value: "SITE_VISIT_COMPLETED", label: "Visit Completed", tone: "bg-teal-500/10 text-teal-300 border-teal-500/20" },
  { value: "BOOKING_TOKEN", label: "Booking Token Received", tone: "bg-indigo-500/10 text-indigo-300 border-indigo-500/20" },
  { value: "CONVERTED", label: "Converted / Won", tone: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20" },
  { value: "LOST", label: "Lost / Closed", tone: "bg-rose-500/10 text-rose-300 border-rose-500/20" },
];

const sourceLabel = (source: string) => SOURCES.find((item) => item.value === source)?.label ?? source.replace(/_/g, " ");
const statusItem = (status: string) => STATUSES.find((item) => item.value === status) ?? { value: status as Status, label: status, tone: "bg-white/10 text-white" };
const dateLabel = (value: string) => new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const dateTimeLabel = (value: string) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const dateTimeInputValue = (value: string | null) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

type CallTranscriptMessage = { speaker: "AI" | "User" | "Transcript"; text: string };

/**
 * Bolna returns the transcript as text. When its text contains speaker-prefixed
 * lines, present those turns as an AI/User conversation. Otherwise keep the
 * provider transcript verbatim rather than guessing who said each sentence.
 */
function parseCallTranscript(value: string): CallTranscriptMessage[] {
  const lines = value.replace(/\r/g, "").split("\n");
  const messages: CallTranscriptMessage[] = [];
  const speakerLine = /^\s*(assistant|ai|agent|bot|user|customer|caller|buyer)\s*[:：]\s*(.*)$/i;
  let current: CallTranscriptMessage | null = null;
  let preface = "";
  let hasSpeakerLabels = false;

  for (const line of lines) {
    const match = line.match(speakerLine);
    if (match) {
      hasSpeakerLabels = true;
      if (current) messages.push(current);
      const role = match[1].toLowerCase();
      current = {
        speaker: ["assistant", "ai", "agent", "bot"].includes(role) ? "AI" : "User",
        text: match[2].trim(),
      };
    } else if (current) {
      current.text += current.text ? `\n${line}` : line;
    } else if (line.trim()) {
      preface += preface ? `\n${line}` : line;
    }
  }

  if (!hasSpeakerLabels) return [];
  if (preface.trim()) messages.unshift({ speaker: "Transcript", text: preface.trim() });
  if (current) messages.push(current);
  return messages.filter((message) => message.text.trim());
}

function downloadCallTranscript(call: CallDetail): void {
  if (!call.transcript?.trim()) return;
  const messages = parseCallTranscript(call.transcript);
  const transcriptText = messages.length
    ? messages.map((message) => `${message.speaker}:\n${message.text}`).join("\n\n")
    : call.transcript;
  const content = [
    "Truvi AI Call Transcript",
    `Call ID: ${call.id}`,
    call.aiSummary ? `AI Summary: ${call.aiSummary}` : null,
    "",
    transcriptText,
  ].filter((line): line is string => line !== null).join("\n");
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `truvi-call-transcript-${call.id.replace(/[^a-zA-Z0-9_-]/g, "")}.txt`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fieldClass = "w-full rounded-xl border border-white/10 bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-sky-400";
const panelClass = "rounded-2xl border border-white/10 bg-card";

function generateWhatsAppGreeting(buyerName: string, projectName?: string | null): string {
  const site = projectName?.trim() ? projectName : "our premier residential developments";
  return `Hello ${buyerName || "there"}, thank you for your enquiry regarding ${site} with Truvi. I am reaching out to provide complete site plans, pricing details, and answer any questions. When is a convenient time for a brief call?`;
}

interface CallRow {
  id: string;
  projectId: string | null;
  buyerCrmLeadId: string | null;
  employeeId: string | null;
  projectName: string | null;
  leadName: string | null;
  employeeName: string | null;
  developerName: string | null;
  cpName: string | null;
  status: string;
  provider: string;
  aiSummary: string | null;
  hasTranscript: boolean;
  virtualNumber: string | null;
  durationSec: number | null;
  startedAt: string | null;
  endedAt: string | null;
  hasRecording: boolean;
  createdAt: string | null;
}

type CallAutomationSnapshot = {
  settings: { autoCallNewLeads: boolean; workingStart: string; workingEnd: string; timezone: string };
  config: { configured: boolean; bolnaConfigured: boolean; webhookConfigured: boolean; missing: string[] };
  pendingJobs: number;
  failedJobs: number;
  neverCalledEligibleCount?: number;
  neverCalledMissingConsentCount?: number;
  followUpLeads: Array<{
    _id: string;
    fullName: string;
    status: string;
    interestLevel: string;
    followUpReason: string | null;
    lastAiCallSummary: string | null;
    nextFollowUpAt: string | null;
    contactConsent: boolean;
    contactConsentAt: string | null;
    projectName: string | null;
    assignedToId: string | null;
  }>;
};

type CallDetail = {
  id: string;
  aiSummary: string | null;
  transcript: string | null;
  extractedData: Record<string, unknown> | null;
};

const CALL_STATUSES = ["", "CONNECTED", "COMPLETED", "IN_PROGRESS", "RINGING", "INITIATED", "MISSED", "NO_ANSWER", "BUSY", "FAILED", "CANCELED"];

const blankForm = () => ({
  fullName: "", phone: "", email: "", source: "META_AD" as Source, projectId: "", propertyType: "", preferredLocation: "",
  budgetRange: "", purchasePurpose: "", purchaseTimeline: "", requirement: "", nextFollowUpAt: "", assignedToIds: [] as string[],
  contactConsent: false, consentBasis: "",
});

function leadAssignees(row: Lead): Array<{ _id: string; name: string }> {
  if (row.assignedUsers && row.assignedUsers.length > 0) return row.assignedUsers;
  if (row.assignedTo) return [row.assignedTo];
  return [];
}

export default function AdminBuyerCrmPage({ defaultTab }: { defaultTab?: "pipeline" | "buyers" | "calls" } = {}) {
  const [searchParams] = useSearchParams();
  const initialTab = defaultTab || (searchParams.get("tab") as any) || "pipeline";
  const [tab, setTab] = useState<"pipeline" | "buyers" | "calls">(initialTab);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [rows, setRows] = useState<Lead[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [source, setSource] = useState("");
  const [projectId, setProjectId] = useState("");
  const [campaign, setCampaign] = useState("");
  const [isDuplicate, setIsDuplicate] = useState("");
  const [assignedToFilter, setAssignedToFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState(blankForm);
  const [saving, setSaving] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  const [activities, setActivities] = useState<ActivityRow[]>([]);
  const [activityText, setActivityText] = useState("");
  const [activityType, setActivityType] = useState<"CALL" | "WHATSAPP" | "NOTE">("CALL");

  // Calls state
  const [callRows, setCallRows] = useState<CallRow[]>([]);
  const [callAutomation, setCallAutomation] = useState<CallAutomationSnapshot | null>(null);
  const [automationLoading, setAutomationLoading] = useState(false);
  const [automationSaving, setAutomationSaving] = useState(false);
  const [aiQueueingLeadId, setAiQueueingLeadId] = useState<string | null>(null);
  const [queueingNeverCalled, setQueueingNeverCalled] = useState(false);
  const [callDetail, setCallDetail] = useState<CallDetail | null>(null);
  const [callDetailLoadingId, setCallDetailLoadingId] = useState<string | null>(null);
  const callTranscriptMessages = useMemo(
    () => callDetail?.transcript ? parseCallTranscript(callDetail.transcript) : [],
    [callDetail?.transcript],
  );
  const [callLoading, setCallLoading] = useState(false);
  const [callStatus, setCallStatus] = useState("");
  const [callFrom, setCallFrom] = useState("");
  const [callTo, setCallTo] = useState("");
  const [callSearch, setCallSearch] = useState("");
  const [dialingLeadId, setDialingLeadId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingRec, setLoadingRec] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioCallIdRef = useRef<string | null>(null);
  const playbackBusyRef = useRef(false);
  const playbackRequestRef = useRef(false);

  const loadCalls = useCallback(async (options: { silent?: boolean } = {}) => {
    if (!options.silent) setCallLoading(true);
    try {
      const params: Record<string, string> = {};
      if (callStatus) params.status = callStatus;
      if (callFrom) params.from = callFrom;
      if (callTo) params.to = callTo;
      const res = await api.get("/admin/calls", { params });
      setCallRows(res.data.calls ?? []);
    } catch {
      // Keep the existing call list visible if a background refresh fails.
    } finally {
      if (!options.silent) setCallLoading(false);
    }
  }, [callStatus, callFrom, callTo]);

  const loadCallAutomation = useCallback(async (options: { silent?: boolean } = {}) => {
    if (!options.silent) setAutomationLoading(true);
    try {
      const res = await api.get("/admin/calls/automation");
      setCallAutomation(res.data);
    } catch {
      // Non-admin CRM views do not have access to the autonomous-call controls.
    } finally {
      if (!options.silent) setAutomationLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === "calls") {
      void loadCalls();
      void loadCallAutomation();
    }
  }, [tab, loadCalls, loadCallAutomation]);

  useEffect(() => {
    if (tab !== "calls") return;
    const refreshId = window.setInterval(() => {
      // Do not replace the call table with a loading state while audio is
      // downloading or playing. Background refreshes are intentionally silent.
      if (playbackBusyRef.current || playbackRequestRef.current) return;
      void loadCalls({ silent: true });
      void loadCallAutomation({ silent: true });
    }, 15_000);
    return () => window.clearInterval(refreshId);
  }, [tab, loadCalls, loadCallAutomation]);

  useEffect(() => () => {
    const audio = audioRef.current;
    if (audio) {
      audio.onplay = null;
      audio.onpause = null;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioRef.current = null;
    audioUrlRef.current = null;
    audioCallIdRef.current = null;
    playbackBusyRef.current = false;
    playbackRequestRef.current = false;
  }, []);

  async function setAutoCalling(enabled: boolean) {
    setAutomationSaving(true);
    try {
      const res = await api.patch("/admin/calls/automation", { autoCallNewLeads: enabled });
      setCallAutomation((current) => current ? { ...current, settings: res.data.settings, config: res.data.config } : current);
      toast.success(enabled ? "Automatic calls enabled for new consented leads." : "Automatic calls paused.");
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not update the automatic-calling setting.");
    } finally {
      setAutomationSaving(false);
    }
  }

  async function queueAiCall(leadId: string) {
    setAiQueueingLeadId(leadId);
    try {
      const res = await api.post(`/admin/leads/${leadId}/ai-call`);
      toast.success(res.data.message || "AI call queued for the next allowed calling time.");
      await Promise.all([loadCallAutomation(), loadCalls()]);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not queue this AI call.");
    } finally {
      setAiQueueingLeadId(null);
    }
  }

  async function queueNeverCalledLeadsBatch() {
    setQueueingNeverCalled(true);
    try {
      const res = await api.post("/admin/calls/automation/queue-never-called", { limit: 100 });
      toast.success(res.data.message || `Queued ${res.data.queued ?? 0} never-called lead(s).`);
      if (res.data.skippedInvalidOrClosed > 0 || res.data.failed > 0) {
        toast.error(`Skipped invalid/closed: ${res.data.skippedInvalidOrClosed ?? 0}, failed: ${res.data.failed ?? 0}.`);
      }
      await Promise.all([loadCallAutomation(), loadCalls(), loadLeads()]);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not queue never-called leads.");
    } finally {
      setQueueingNeverCalled(false);
    }
  }

  async function completeAiFollowUp(leadId: string) {
    try {
      await api.post(`/buyer-crm/admin/leads/${leadId}/follow-up/complete`);
      toast.success("Follow-up marked complete.");
      await loadCallAutomation();
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not complete this follow-up.");
    }
  }

  async function loadCallDetail(callId: string) {
    setCallDetailLoadingId(callId);
    try {
      const res = await api.get(`/admin/calls/${callId}`);
      setCallDetail(res.data.call);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load the AI call transcript.");
    } finally {
      setCallDetailLoadingId(null);
    }
  }

  async function playRecording(id: string) {
    const currentAudio = audioRef.current;
    if (currentAudio && audioCallIdRef.current === id) {
      if (currentAudio.paused) {
        playbackBusyRef.current = true;
        try {
          await currentAudio.play();
          setPlayingId(id);
        } catch {
          playbackBusyRef.current = false;
          toast.error("Couldn't resume this recording. Try loading it again.");
        }
      } else {
        currentAudio.pause();
        playbackBusyRef.current = false;
        setPlayingId(null);
      }
      return;
    }

    // Ignore double-clicks while a recording request is already in flight.
    if (playbackRequestRef.current) return;
    playbackRequestRef.current = true;
    playbackBusyRef.current = true;
    setLoadingRec(id);

    try {
      // Dispose the previous audio and its object URL before loading another.
      if (audioRef.current) {
        audioRef.current.onplay = null;
        audioRef.current.onpause = null;
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
        audioRef.current.load();
      }
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      audioRef.current = null;
      audioUrlRef.current = null;
      audioCallIdRef.current = null;
      setPlayingId(null);

      const res = await api.get(`/admin/calls/${id}/recording`, { responseType: "blob" });
      if (!(res.data instanceof Blob) || res.data.size === 0) {
        throw new Error("The recording response was empty.");
      }

      const url = URL.createObjectURL(res.data);
      const audio = new Audio(url);
      audio.preload = "auto";
      audioRef.current = audio;
      audioUrlRef.current = url;
      audioCallIdRef.current = id;

      audio.onplay = () => {
        playbackBusyRef.current = true;
        setPlayingId(id);
      };
      audio.onpause = () => {
        if (audioRef.current !== audio) return;
        playbackBusyRef.current = false;
        setPlayingId(null);
      };
      audio.onended = () => {
        if (audioRef.current !== audio) return;
        playbackBusyRef.current = false;
        setPlayingId(null);
        audioRef.current = null;
        audioCallIdRef.current = null;
        audioUrlRef.current = null;
        URL.revokeObjectURL(url);
      };
      audio.onerror = () => {
        if (audioRef.current !== audio) return;
        playbackBusyRef.current = false;
        setPlayingId(null);
        audioRef.current = null;
        audioCallIdRef.current = null;
        audioUrlRef.current = null;
        URL.revokeObjectURL(url);
        toast.error("The recording could not be decoded by the browser.");
      };

      await audio.play();
      setPlayingId(id);
    } catch (err: any) {
      playbackBusyRef.current = false;
      toast.error(err?.response?.data?.error || err?.message || "Couldn't stream the recording");
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      audioRef.current = null;
      audioUrlRef.current = null;
      audioCallIdRef.current = null;
    } finally {
      playbackRequestRef.current = false;
      setLoadingRec(null);
    }
  }

  const filteredCalls = useMemo(() => {
    const q = callSearch.trim().toLowerCase();
    if (!q) return callRows;
    return callRows.filter((r) =>
      [r.projectName, r.leadName, r.employeeName, r.developerName, r.cpName].some((n) => (n ?? "").toLowerCase().includes(q))
    );
  }, [callRows, callSearch]);

  // Registered Buyers State
  const [buyerQuery, setBuyerQuery] = useState("");
  const [buyerPage, setBuyerPage] = useState(1);
  const [buyerTotal, setBuyerTotal] = useState(0);
  const [expandedBuyerId, setExpandedBuyerId] = useState<string | null>(null);
  const [buyerInterests, setBuyerInterests] = useState<BuyerInterests | null>(null);
  const [loadingBuyerInterests, setLoadingBuyerInterests] = useState(false);

  // Meta Mappings Modal State
  const [showMappings, setShowMappings] = useState(false);
  const [mappings, setMappings] = useState<MetaMapping[]>([]);
  const [loadingMappings, setLoadingMappings] = useState(false);
  const [mappingForm, setMappingForm] = useState({ formId: "", formName: "", campaignName: "", adName: "", projectId: "" });
  const [savingMapping, setSavingMapping] = useState(false);
  const [editingMappingId, setEditingMappingId] = useState<string | null>(null);
  const [mappingEditForm, setMappingEditForm] = useState({ campaignName: "", adName: "", projectId: "" });
  const [savingMappingEdit, setSavingMappingEdit] = useState(false);
  const [reattributingLeads, setReattributingLeads] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  // Meta Leads CSV Import State
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvProjectId, setCsvProjectId] = useState("");
  const [queueCsvAiCalls, setQueueCsvAiCalls] = useState(false);
  const [importingCsv, setImportingCsv] = useState(false);
  const [showCsvHistory, setShowCsvHistory] = useState(false);
  const [csvImports, setCsvImports] = useState<CsvImportHistoryRecord[]>([]);
  const [loadingCsvImports, setLoadingCsvImports] = useState(false);
  const [downloadingCsvId, setDownloadingCsvId] = useState<string | null>(null);
  const [showMetaConfigHelp, setShowMetaConfigHelp] = useState(false);

  // Bulk Selection & Action State
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAssignees, setBulkAssignees] = useState<string[]>([]);
  const [bulkAssignMode, setBulkAssignMode] = useState<"replace" | "add">("replace");
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [bulkStatusVal, setBulkStatusVal] = useState("");
  const [bulkLoading, setBulkLoading] = useState(false);

  // Per-lead Multi-Employee Assign Modal
  const [assignModalLead, setAssignModalLead] = useState<Lead | null>(null);
  const [assignModalIds, setAssignModalIds] = useState<string[]>([]);
  const [assignModalSearch, setAssignModalSearch] = useState("");
  const [assignModalBusy, setAssignModalBusy] = useState(false);

  const loadSetup = useCallback(async () => {
    try {
      const [summaryRes, projectsRes] = await Promise.all([
        api.get("/buyer-crm/admin/summary"),
        api.get("/buyer-crm/admin/projects"),
      ]);
      setSummary(summaryRes.data);
      setProjects(projectsRes.data.projects ?? []);

      // Staff list is only accessible to Admin
      if (summaryRes.data?.userPermissions?.isAdmin ?? true) {
        try {
          const staffRes = await api.get("/buyer-crm/admin/staff");
          setStaff(staffRes.data.staff ?? []);
        } catch {
          // Non-admins ignore staff failure
        }
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load buyer CRM.");
    }
  }, []);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get("/buyer-crm/admin/leads", {
        params: {
          page,
          limit: 30,
          q: query.trim() || undefined,
          status: status || undefined,
          source: source || undefined,
          projectId: projectId || undefined,
          campaign: campaign || undefined,
          isDuplicate: isDuplicate || undefined,
          assignedTo: assignedToFilter || undefined,
        },
      });
      setRows(response.data.leads ?? []);
      setTotal(response.data.total ?? 0);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load buyer leads.");
    } finally {
      setLoading(false);
    }
  }, [page, query, status, source, projectId, campaign, isDuplicate, assignedToFilter]);

  const loadBuyers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get("/buyer-crm/admin/buyers", {
        params: { page: buyerPage, limit: 50, q: buyerQuery.trim() || undefined },
      });
      setBuyers(response.data.buyers ?? []);
      setBuyerTotal(response.data.total ?? 0);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load registered buyers.");
    } finally {
      setLoading(false);
    }
  }, [buyerPage, buyerQuery]);

  const loadMappings = useCallback(async () => {
    setLoadingMappings(true);
    try {
      const res = await api.get("/buyer-crm/admin/meta-mappings");
      setMappings(res.data.mappings ?? []);
    } catch {
      toast.error("Could not load Meta ad form mappings.");
    } finally {
      setLoadingMappings(false);
    }
  }, []);

  useEffect(() => { void loadSetup(); }, [loadSetup]);
  useEffect(() => {
    if (tab === "pipeline") void loadLeads();
    else void loadBuyers();
  }, [tab, loadLeads, loadBuyers]);

  useEffect(() => { setPage(1); }, [query, status, source, projectId, campaign, isDuplicate, assignedToFilter]);
  useEffect(() => { setBuyerPage(1); }, [buyerQuery]);

  useEffect(() => {
    setSelectedIds([]);
  }, [page, query, status, source, projectId, campaign, isDuplicate, assignedToFilter]);

  const isAllSelected = rows.length > 0 && rows.every((r) => selectedIds.includes(r._id));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(rows.map((r) => r._id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  async function handleBulkAssign() {
    if (!selectedIds.length) {
      toast.error("Please select at least one lead.");
      return;
    }
    if (!bulkAssignees.length && bulkAssignMode === "add") {
      toast.error("Select at least one employee to add.");
      return;
    }
    setBulkLoading(true);
    try {
      const res = await api.patch("/buyer-crm/admin/leads/bulk-assign", {
        leadIds: selectedIds,
        assignedToIds: bulkAssignees,
        mode: bulkAssignMode,
      });
      toast.success(
        bulkAssignees.length
          ? `${res.data.count || selectedIds.length} lead(s) assigned to ${bulkAssignees.length} staff member(s).`
          : `${res.data.count || selectedIds.length} lead(s) unassigned.`
      );
      setSelectedIds([]);
      setBulkAssignees([]);
      setBulkAssignOpen(false);
      await Promise.all([loadLeads(), loadSetup()]);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Bulk assignment failed.");
    } finally {
      setBulkLoading(false);
    }
  }

  function openAssignModal(lead: Lead) {
    const existingIds = leadAssignees(lead).map((u) => u._id);
    setAssignModalLead(lead);
    setAssignModalIds(existingIds);
    setAssignModalSearch("");
  }

  async function saveAssignModal() {
    if (!assignModalLead) return;
    setAssignModalBusy(true);
    try {
      await api.patch(`/buyer-crm/admin/leads/${assignModalLead._id}`, {
        assignedToIds: assignModalIds,
      });
      toast.success(
        assignModalIds.length
          ? `Assigned to ${assignModalIds.length} team member(s).`
          : "All assignees removed from lead."
      );
      setAssignModalLead(null);
      setAssignModalIds([]);
      await Promise.all([loadLeads(), loadSetup()]);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not update lead assignees.");
    } finally {
      setAssignModalBusy(false);
    }
  }

  async function handleBulkStatus() {
    if (!selectedIds.length) {
      toast.error("Please select at least one lead.");
      return;
    }
    if (!bulkStatusVal) {
      toast.error("Please select a status stage.");
      return;
    }
    setBulkLoading(true);
    try {
      const res = await api.patch("/buyer-crm/admin/leads/bulk-status", {
        leadIds: selectedIds,
        status: bulkStatusVal,
      });
      toast.success(`${res.data.count || selectedIds.length} lead(s) updated successfully.`);
      setSelectedIds([]);
      setBulkStatusVal("");
      await Promise.all([loadLeads(), loadSetup()]);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Bulk status update failed.");
    } finally {
      setBulkLoading(false);
    }
  }

  async function handleBulkQueueAiCalls() {
    if (!selectedIds.length) return;
    if (selectedIds.length > 100) {
      toast.error("Queue at most 100 leads per batch.");
      return;
    }
    if (!window.confirm(`Queue AI calls for up to ${selectedIds.length} selected leads that have recorded contact consent? Calls are staggered and scheduled only during the configured calling window.`)) return;
    setBulkLoading(true);
    try {
      const response = await api.post("/admin/leads/ai-call/bulk", { leadIds: selectedIds });
      const result = response.data;
      toast.success(`AI call queue: ${result.queued} queued from ${result.requested} selected leads.`);
      const skipped = result.skippedConsent + result.skippedAlreadyCalledOrQueued + result.skippedInvalidOrClosed + result.skippedConfiguration + result.notFound + result.failed;
      if (skipped > 0) {
        toast.error(`Skipped ${skipped}: no consent ${result.skippedConsent}, already called/queued ${result.skippedAlreadyCalledOrQueued}, invalid/closed ${result.skippedInvalidOrClosed}, config missing ${result.skippedConfiguration}, not found ${result.notFound}, failed ${result.failed}.`);
      }
      setSelectedIds([]);
      setTab("calls");
      await Promise.all([loadCallAutomation(), loadCalls()]);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not queue the selected AI calls.");
    } finally {
      setBulkLoading(false);
    }
  }

  const maxPage = Math.max(1, Math.ceil(total / 30));
  const buyerMaxPage = Math.max(1, Math.ceil(buyerTotal / 50));
  const setFormField = <K extends keyof ReturnType<typeof blankForm>>(key: K, value: ReturnType<typeof blankForm>[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function createLead(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.projectId && !form.requirement.trim() && !form.propertyType.trim() && !form.preferredLocation.trim() && !form.budgetRange.trim()) {
      toast.error("Choose a project or add details about the buyer's requirement.");
      return;
    }
    if (!form.contactConsent) {
      toast.error("Confirm the buyer agreed to be contacted.");
      return;
    }
    setSaving(true);
    try {
      await api.post("/buyer-crm/admin/leads", {
        ...form,
        email: form.email.trim() || undefined,
        projectId: form.projectId || undefined,
        nextFollowUpAt: form.nextFollowUpAt ? new Date(form.nextFollowUpAt).toISOString() : undefined,
        assignedToIds: form.assignedToIds.length ? form.assignedToIds : undefined,
      });
      toast.success("Buyer saved to the pipeline.");
      setForm(blankForm());
      setShowCreate(false);
      setTab("pipeline");
      await Promise.all([loadLeads(), loadSetup()]);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not save the buyer.");
    } finally {
      setSaving(false);
    }
  }

  async function updateLead(id: string, patch: Record<string, unknown>) {
    try {
      await api.patch(`/buyer-crm/admin/leads/${id}`, patch);
      toast.success("Lead updated.");
      await Promise.all([loadLeads(), loadSetup()]);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not update this buyer lead.");
    }
  }

  async function toggleHistory(id: string) {
    if (expandedId === id) { setExpandedId(null); return; }
    setExpandedId(id);
    setActivityText("");
    try {
      const response = await api.get(`/buyer-crm/admin/leads/${id}/activities`);
      setActivities(response.data.activities ?? []);
    } catch {
      toast.error("Could not load the lead activity history.");
    }
  }

  async function toggleBuyerInterests(id: string) {
    if (expandedBuyerId === id) { setExpandedBuyerId(null); return; }
    setExpandedBuyerId(id);
    setBuyerInterests(null);
    setLoadingBuyerInterests(true);
    try {
      const response = await api.get(`/buyer-crm/admin/buyers/${id}/interests`);
      setBuyerInterests(response.data);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load this buyer's interests.");
    } finally {
      setLoadingBuyerInterests(false);
    }
  }

  async function logActivity(id: string) {
    if (activityText.trim().length < 2) {
      toast.error("Add a short activity or conversation note.");
      return;
    }
    try {
      await api.post(`/buyer-crm/admin/leads/${id}/activities`, { type: activityType, content: activityText.trim() });
      setActivityText("");
      const response = await api.get(`/buyer-crm/admin/leads/${id}/activities`);
      setActivities(response.data.activities ?? []);
      await loadLeads();
      toast.success("Activity logged.");
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not add activity.");
    }
  }

  async function startLeadCall(id: string) {
    setDialingLeadId(id);
    try {
      const response = await api.post(`/buyer-crm/admin/leads/${id}/call`);
      toast.success(response.data.message || "Call started. Answer your phone to connect with the buyer.");
      if (expandedId === id) {
        const activityResponse = await api.get(`/buyer-crm/admin/leads/${id}/activities`);
        setActivities(activityResponse.data.activities ?? []);
      }
      if (tab === "calls") await loadCalls();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Could not start the call.");
    } finally {
      setDialingLeadId(null);
    }
  }

  async function handleCreateMapping(e: React.FormEvent) {
    e.preventDefault();
    if (!mappingForm.formId.trim()) {
      toast.error("Form ID is required.");
      return;
    }
    if (!mappingForm.projectId) {
      toast.error("Select a project to attribute leads to.");
      return;
    }
    setSavingMapping(true);
    try {
      await api.post("/buyer-crm/admin/meta-mappings", mappingForm);
      toast.success("Meta ad form linked to project.");
      setMappingForm({ formId: "", formName: "", campaignName: "", adName: "", projectId: "" });
      await loadMappings();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to create mapping.");
    } finally {
      setSavingMapping(false);
    }
  }

  async function toggleMappingStatus(id: string, current: boolean) {
    try {
      await api.patch(`/buyer-crm/admin/meta-mappings/${id}`, { isActive: !current });
      toast.success("Mapping updated.");
      await loadMappings();
    } catch {
      toast.error("Could not toggle mapping status.");
    }
  }

  function startEditingMapping(mapping: MetaMapping) {
    setEditingMappingId(mapping._id);
    setMappingEditForm({
      campaignName: mapping.campaignName ?? "",
      adName: mapping.adName ?? "",
      projectId: mapping.projectId,
    });
  }

  async function saveMappingEdits(id: string) {
    if (!mappingEditForm.projectId) {
      toast.error("Select a project for this Meta mapping.");
      return;
    }
    setSavingMappingEdit(true);
    try {
      await api.patch(`/buyer-crm/admin/meta-mappings/${id}`, {
        campaignName: mappingEditForm.campaignName.trim() || null,
        adName: mappingEditForm.adName.trim() || null,
        projectId: mappingEditForm.projectId,
      });
      setEditingMappingId(null);
      toast.success("Campaign and project mapping updated.");
      await loadMappings();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Could not update the Meta mapping.");
    } finally {
      setSavingMappingEdit(false);
    }
  }

  async function reattributeUnassignedLeads() {
    setReattributingLeads(true);
    try {
      const response = await api.post("/buyer-crm/admin/reattribute-unassigned");
      const { assigned = 0, remaining = 0 } = response.data;
      toast.success(`Linked ${assigned} leads to clear project matches. ${remaining} still need a project match.`);
      await Promise.all([loadLeads(), loadSetup()]);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Could not match unassigned Meta leads.");
    } finally {
      setReattributingLeads(false);
    }
  }

  async function deleteMapping(id: string) {
    if (!window.confirm("Remove this Meta form mapping?")) return;
    try {
      await api.delete(`/buyer-crm/admin/meta-mappings/${id}`);
      toast.success("Mapping removed.");
      await loadMappings();
    } catch {
      toast.error("Could not delete mapping.");
    }
  }

  async function syncPastLeads(mappingId: string, label: string) {
    setSyncingId(mappingId);
    try {
      const res = await api.post(`/buyer-crm/admin/meta-mappings/${mappingId}/sync`);
      const { inserted, duplicates, totalFetched } = res.data;
      toast.success(
        `Successfully synced ${inserted} past leads from Meta for "${label}"! (${duplicates} duplicates skipped, ${totalFetched} total scanned)`
      );
      await Promise.all([loadLeads(), loadSetup()]);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to sync past leads from Meta.");
    } finally {
      setSyncingId(null);
    }
  }


  async function loadCsvImportHistory(showError = false) {
    setLoadingCsvImports(true);
    try {
      const response = await api.get("/buyer-crm/admin/csv-imports", { params: { limit: 50 } });
      setCsvImports(response.data.imports ?? []);
    } catch (error: any) {
      if (showError) toast.error(error?.response?.data?.error || "Could not load CSV import history.");
    } finally {
      setLoadingCsvImports(false);
    }
  }

  async function handleDownloadCsvImport(record: CsvImportHistoryRecord) {
    setDownloadingCsvId(record._id);
    try {
      const response = await api.get(`/buyer-crm/admin/csv-imports/${record._id}/download`, { responseType: "blob" });
      const blobUrl = window.URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = record.filename || "truvi-leads.csv";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not download the original CSV file.");
    } finally {
      setDownloadingCsvId(null);
    }
  }

  async function handleCsvImport(e: React.FormEvent) {
    e.preventDefault();
    if (!csvFile) {
      toast.error("Please select a Meta Ads CSV file to upload.");
      return;
    }
    setImportingCsv(true);
    try {
      const formData = new FormData();
      formData.append("file", csvFile);
      if (csvProjectId) formData.append("projectId", csvProjectId);
      formData.append("queueConsentedLeads", queueCsvAiCalls ? "true" : "false");

      const res = await api.post("/buyer-crm/admin/import-leads-csv", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const { inserted, duplicates, totalRows, attributed = 0, unassigned = 0, aiCalls, historySaved } = res.data;
      toast.success(
        `CSV import complete! Added ${inserted} leads; ${attributed} linked to projects and ${unassigned} left unassigned (${duplicates} duplicates out of ${totalRows} rows).`
      );
      if (aiCalls?.requested) {
        const skippedConsentCount = aiCalls.skippedNoConsent ?? aiCalls.skippedConsent ?? 0;
        toast.success(`AI calling queue: ${aiCalls.queued} queued; ${skippedConsentCount} skipped without recorded consent.`);
      }
      if (aiCalls?.skippedConfiguration > 0) {
        toast.error(`AI calling is not configured. Missing: ${(aiCalls.configurationMissing ?? []).join(", ") || "server calling configuration"}.`);
      }
      if (aiCalls?.skippedBatchLimit > 0) {
        toast.error(`${aiCalls.skippedBatchLimit} consented lead(s) were not queued because one CSV batch is limited to 100 calls.`);
      }
      if (!aiCalls?.requested && aiCalls && (aiCalls.skippedAutomaticCallsDisabled || aiCalls.skippedHistoricalAutomatic)) {
        toast.error(
          `No automatic calls queued: ${aiCalls.skippedAutomaticCallsDisabled} skipped because automatic calling is paused; ${aiCalls.skippedHistoricalAutomatic} are historical leads. Select leads and use the bulk Queue AI calls action for a reviewed batch.`
        );
      }
      setCsvFile(null);
      setQueueCsvAiCalls(false);
      setShowCsvImport(false);
      await Promise.all([loadLeads(), loadSetup(), loadCsvImportHistory()]);
      setShowCsvHistory(true);
      if (historySaved === false) toast.error("Leads were imported, but the original CSV could not be saved to Import History.");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to import Meta CSV leads.");
    } finally {
      setImportingCsv(false);
    }
  }

  const sourceCounts = useMemo(() => new Map((summary?.bySource ?? []).map((row) => [row.source, row.total])), [summary]);
  const crm = summary?.leads;
  const isAdmin = summary?.userPermissions?.isAdmin ?? true;
  const aiCallRows = callRows.filter((row) => row.provider === "bolna");
  const websiteCallRows = callRows.filter((row) => row.provider !== "bolna");

  return (
    <main className="buyer-crm min-h-screen space-y-5 bg-background p-4 text-foreground sm:p-6 md:p-8">
      {/* Top Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.2em] text-sky-400">
            <Headset size={14} /> Real Estate Lead Engine
          </p>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-semibold sm:text-3xl">Lead Management & Buyer CRM</h1>
            <SectionInfoTooltip
              title="Unified Lead Management"
              content="Complete enterprise workspace integrating buyer CRM pipeline, Meta Ads attribution, click-to-call telephony logs, and registered buyer directories."
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Direct integration with Facebook & Instagram Instant Forms. Leads segregated by project/site.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <>
              <button
                onClick={() => {
                  setShowMappings(true);
                  void loadMappings();
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-sm font-medium text-sky-300 hover:bg-sky-500/20"
              >
                <Settings size={14} /> Site / Form Mappings
              </button>
              <button
                onClick={() => setShowCsvImport(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3.5 py-2 text-sm font-medium text-purple-300 hover:bg-purple-500/20"
              >
                <Upload size={14} /> Import Meta CSV
              </button>
            </>
          )}
          <button
            onClick={() => { void Promise.all([loadSetup(), tab === "pipeline" ? loadLeads() : loadBuyers()]); }}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm hover:bg-white/5"
          >
            <RefreshCw size={14} /> Refresh
          </button>
          {isAdmin && (
            <button
              onClick={() => setShowCreate((open) => !open)}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500"
            >
              <Plus size={15} /> Add Lead
            </button>
          )}
        </div>
      </header>

      {/* KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Metric label="Total Leads" value={crm?.total} hint="All sources" icon={<Activity size={16} />} />
        <Metric label="New Leads" value={crm?.new} hint="Pending first contact" icon={<Flame size={16} />} tone="amber" />
        <Metric label="Site Visits" value={(crm?.siteVisitsScheduled ?? 0) + (crm?.siteVisitsCompleted ?? 0)} hint={`${crm?.siteVisitsCompleted ?? 0} completed`} icon={<Building2 size={16} />} tone="teal" />
        <Metric label="Booking Tokens" value={crm?.bookingTokens} hint="Token / Advance paid" icon={<Tag size={16} />} tone="indigo" />
        <Metric label="Converted" value={crm?.converted} hint="Deals closed" icon={<BarChart3 size={16} />} tone="green" />
        <Metric label="Repeat Leads" value={crm?.duplicates} hint="Repeated form submissions" icon={<Layers size={16} />} tone="purple" />
      </section>

      {/* Meta Webhook Status Bar */}
      <section className={`${panelClass} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 grid size-9 place-items-center rounded-xl ${summary?.metaAdsConfigured ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>
            <ShieldCheck size={18} />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <p className="font-semibold">Meta Lead Ads Integration</p>
              <button
                type="button"
                onClick={() => setShowMetaConfigHelp(true)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-medium transition hover:opacity-85 ${
                  summary?.metaAdsConfigured
                    ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
                    : "bg-amber-400/10 text-amber-300 border border-amber-400/20"
                }`}
              >
                {summary?.metaAdsConfigured ? (
                  <>
                    <CheckCircle2 size={11} /> Live Webhook Active
                  </>
                ) : (
                  <>
                    <AlertCircle size={11} /> Config Required (Click to view)
                  </>
                )}
              </button>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Webhook: <code>/api/webhooks/meta-leads</code>. Form leads stream directly with attribution and WhatsApp routing.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          {SOURCES.map((item) =>
            sourceCounts.get(item.value) ? (
              <span key={item.value} className="rounded-full border border-white/10 bg-white/[0.02] px-2.5 py-1 text-muted-foreground">
                {item.label}: <strong className="text-foreground">{sourceCounts.get(item.value)}</strong>
              </span>
            ) : null
          )}
          {!summary?.metaAdsConfigured && (
            <button
              type="button"
              onClick={() => setShowMetaConfigHelp(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
            >
              <HelpCircle size={13} /> Fix Meta Sync & Setup Guide
            </button>
          )}
          {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setShowCsvHistory(true);
              void loadCsvImportHistory(true);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/20"
          >
            <FileSpreadsheet size={13} /> CSV Import History
          </button>
          )}
          <button
            type="button"
            onClick={() => setShowCsvImport(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-xs font-medium text-purple-300 hover:bg-purple-500/20"
          >
            <Upload size={13} /> Upload Leads via CSV (Instant)
          </button>
        </div>
      </section>

      {/* Manual Lead Creation Form */}
      {showCreate && (
        <section className={`${panelClass} p-4 sm:p-5 border-sky-500/30`}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-lg">Add Buyer Lead</h2>
              <p className="mt-1 text-xs text-muted-foreground">Manually log an inbound call, walk-in, WhatsApp inquiry, or external campaign lead.</p>
            </div>
            <button onClick={() => setShowCreate(false)} aria-label="Close form" className="rounded-full border border-white/15 p-1.5 hover:bg-white/10">
              <X size={15} />
            </button>
          </div>
          <form onSubmit={(event) => void createLead(event)} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-xs text-muted-foreground">
              Buyer name *
              <input required minLength={2} maxLength={100} value={form.fullName} onChange={(e) => setFormField("fullName", e.target.value)} className={`${fieldClass} mt-1`} placeholder="Full name" />
            </label>
            <label className="text-xs text-muted-foreground">
              10-Digit Mobile *
              <input required value={form.phone} onChange={(e) => setFormField("phone", e.target.value)} className={`${fieldClass} mt-1`} placeholder="e.g. 9876543210" inputMode="tel" />
            </label>
            <label className="text-xs text-muted-foreground">
              Email (optional)
              <input type="email" value={form.email} onChange={(e) => setFormField("email", e.target.value)} className={`${fieldClass} mt-1`} placeholder="name@example.com" />
            </label>
            <label className="text-xs text-muted-foreground">
              Lead source
              <select value={form.source} onChange={(e) => setFormField("source", e.target.value as Source)} className={`${fieldClass} mt-1`}>
                {SOURCES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              Interested Site / Project
              <select value={form.projectId} onChange={(e) => setFormField("projectId", e.target.value)} className={`${fieldClass} mt-1`}>
                <option value="">No specific project (General requirement)</option>
                {projects.map((project) => (
                  <option key={project._id} value={project._id}>{project.name} ({project.city})</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              Property type
              <input value={form.propertyType} onChange={(e) => setFormField("propertyType", e.target.value)} className={`${fieldClass} mt-1`} placeholder="Plot, 2BHK, 3BHK, Villa…" />
            </label>
            <label className="text-xs text-muted-foreground">
              Preferred Location
              <input value={form.preferredLocation} onChange={(e) => setFormField("preferredLocation", e.target.value)} className={`${fieldClass} mt-1`} placeholder="Locality or Sector" />
            </label>
            <label className="text-xs text-muted-foreground">
              Budget range
              <input value={form.budgetRange} onChange={(e) => setFormField("budgetRange", e.target.value)} className={`${fieldClass} mt-1`} placeholder="e.g. ₹50–75 Lakhs" />
            </label>
            <label className="text-xs text-muted-foreground">
              Purpose
              <select value={form.purchasePurpose} onChange={(e) => setFormField("purchasePurpose", e.target.value)} className={`${fieldClass} mt-1`}>
                <option value="">Not recorded</option>
                <option value="SELF_USE">Self-Use (End User)</option>
                <option value="INVESTMENT">Investment</option>
                <option value="UNDECIDED">Undecided</option>
              </select>
            </label>
            <label className="text-xs text-muted-foreground">
              Timeline
              <select value={form.purchaseTimeline} onChange={(e) => setFormField("purchaseTimeline", e.target.value)} className={`${fieldClass} mt-1`}>
                <option value="">Not recorded</option>
                <option value="IMMEDIATE">Immediate (Within 30 days)</option>
                <option value="WITHIN_3_MONTHS">Within 3 Months</option>
                <option value="3_TO_6_MONTHS">3–6 Months</option>
                <option value="6_TO_12_MONTHS">6–12 Months</option>
                <option value="MORE_THAN_12_MONTHS">More than a year</option>
              </select>
            </label>
            {isAdmin && (
              <div className="text-xs text-muted-foreground sm:col-span-2">
                <span>Assign to Staff (1 or more)</span>
                <div className="mt-1 flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-background/70 p-2 max-h-28 overflow-y-auto">
                  {staff.map((person) => {
                    const checked = form.assignedToIds.includes(person._id);
                    return (
                      <button
                        key={person._id}
                        type="button"
                        onClick={() =>
                          setFormField(
                            "assignedToIds",
                            checked
                              ? form.assignedToIds.filter((id) => id !== person._id)
                              : [...form.assignedToIds, person._id]
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                          checked
                            ? "border-sky-400 bg-sky-500/20 text-sky-200"
                            : "border-white/10 bg-white/5 text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {checked ? "✓ " : ""}{person.name} ({person.role})
                      </button>
                    );
                  })}
                  {staff.length === 0 && <span className="text-[11px] text-muted-foreground">No active staff available</span>}
                </div>
              </div>
            )}
            <label className="text-xs text-muted-foreground">
              Next follow-up date & time
              <input type="datetime-local" value={form.nextFollowUpAt} onChange={(e) => setFormField("nextFollowUpAt", e.target.value)} className={`${fieldClass} mt-1`} />
            </label>
            <label className="text-xs text-muted-foreground sm:col-span-2 xl:col-span-4">
              Requirement & Inquiry Notes
              <textarea maxLength={1200} value={form.requirement} onChange={(e) => setFormField("requirement", e.target.value)} rows={2} className={`${fieldClass} mt-1 resize-y`} placeholder="What did the buyer inquire about? Specific unit size, amenities, or financing details." />
            </label>
            <div className="sm:col-span-2 xl:col-span-4 rounded-xl border border-sky-400/20 bg-sky-400/[0.04] p-3">
              <label className="flex items-start gap-2 text-xs">
                <input type="checkbox" checked={form.contactConsent} onChange={(e) => setFormField("contactConsent", e.target.checked)} className="mt-0.5" />
                <span>
                  <strong className="text-foreground">Contact consent granted</strong>
                  <span className="mt-0.5 block text-muted-foreground">Buyer consented to receiving property details and updates via call and WhatsApp.</span>
                </span>
              </label>
              <input required minLength={4} maxLength={300} value={form.consentBasis} onChange={(e) => setFormField("consentBasis", e.target.value)} className={`${fieldClass} mt-2`} placeholder="Consent record (e.g. Meta Instant Form submission, verbal consent during call)" />
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2 xl:col-span-4">
              <button type="button" onClick={() => setShowCreate(false)} className="rounded-xl border border-white/15 px-4 py-2 text-sm hover:bg-white/5">Cancel</button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-60">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Save Lead
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Site Tabs Navigation: "hr ads hr site ka lead alag alag show ho" */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sites & Projects View</p>
          <span className="text-xs text-muted-foreground">{total} total matching</span>
        </div>
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
          <button
            onClick={() => setProjectId("")}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
              projectId === ""
                ? "bg-sky-500 text-white shadow-md shadow-sky-500/20"
                : "border border-white/10 bg-white/[0.02] text-muted-foreground hover:bg-white/5"
            }`}
          >
            All Sites ({summary?.leads.total ?? 0})
          </button>
          {projects.map((p) => (
            <button
              key={p._id}
              onClick={() => setProjectId(p._id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                projectId === p._id
                  ? "bg-sky-500 text-white shadow-md shadow-sky-500/20"
                  : "border border-white/10 bg-white/[0.02] text-muted-foreground hover:bg-white/5"
              }`}
            >
              <Building2 size={12} />
              {p.name}
            </button>
          ))}
          <button
            onClick={() => setProjectId("GENERAL")}
            className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
              projectId === "GENERAL"
                ? "bg-sky-500 text-white shadow-md shadow-sky-500/20"
                : "border border-white/10 bg-white/[0.02] text-muted-foreground hover:bg-white/5"
            }`}
          >
            Broader Requirements ({summary?.leads.broaderRequirements ?? 0})
          </button>
          {isAdmin && (
            <>
              <button
                onClick={() => setProjectId("UNASSIGNED")}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  projectId === "UNASSIGNED"
                    ? "bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20"
                    : "border border-amber-500/20 bg-amber-500/[0.04] text-amber-200 hover:bg-amber-500/10"
                }`}
              >
                Unassigned Leads ({summary?.leads.unassigned ?? 0})
              </button>
              <button
                onClick={() => void reattributeUnassignedLeads()}
                disabled={reattributingLeads || !(summary?.leads.unassigned ?? 0)}
                title="Only links leads with an exact Meta mapping or a unique approved-project match."
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] px-3 py-1.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {reattributingLeads ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                {reattributingLeads ? "Matching…" : "Match clear projects"}
              </button>
            </>
          )}
        </div>
      </section>

      {/* Main Tabs */}
      <nav className="flex gap-2 border-b border-white/10">
        <button
          onClick={() => setTab("pipeline")}
          className={`border-b-2 px-3 py-2 text-sm font-semibold transition ${
            tab === "pipeline" ? "border-sky-400 text-sky-300" : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Meta & CRM Pipeline ({total})
        </button>
        {isAdmin && (
          <button
            onClick={() => setTab("buyers")}
            className={`border-b-2 px-3 py-2 text-sm font-semibold transition ${
              tab === "buyers" ? "border-sky-400 text-sky-300" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Registered App Buyers ({summary?.registeredBuyers ?? 0})
          </button>
        )}
        <button
          onClick={() => setTab("calls")}
          className={`border-b-2 px-3 py-2 text-sm font-semibold transition ${
            tab === "calls" ? "border-sky-400 text-sky-300" : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Call Logs & Recordings ({callRows.length})
        </button>
      </nav>

      {tab === "pipeline" ? (
        <>
          {/* Filters Bar */}
          <section className={`${panelClass} grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-6`}>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className={`${fieldClass} pl-9`}
                placeholder="Search name, phone, email, ad, need…"
              />
            </div>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={fieldClass}>
              <option value="">All Stages</option>
              {STATUSES.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
            <select value={source} onChange={(e) => setSource(e.target.value)} className={fieldClass}>
              <option value="">All Sources</option>
              {SOURCES.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
            {isAdmin && (
              <select value={assignedToFilter} onChange={(e) => setAssignedToFilter(e.target.value)} className={fieldClass}>
                <option value="">All Employees</option>
                {staff.map((person) => (
                  <option key={person._id} value={person._id}>{person.name}</option>
                ))}
              </select>
            )}
            <select value={campaign} onChange={(e) => setCampaign(e.target.value)} className={fieldClass}>
              <option value="">All Campaigns</option>
              {(summary?.distinctCampaigns ?? []).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select value={isDuplicate} onChange={(e) => setIsDuplicate(e.target.value)} className={fieldClass}>
              <option value="">All Submissions</option>
              <option value="true">Repeat Leads Only</option>
              <option value="false">Unique Leads Only</option>
            </select>
          </section>

          {loading ? (
            <Loading />
          ) : rows.length === 0 ? (
            <div className={`${panelClass} p-12 text-center text-sm text-muted-foreground`}>
              No buyer leads match the active filters.
            </div>
          ) : (
            <>
              {/* Bulk Action Bar when leads are selected */}
              {selectedIds.length > 0 && (
                <aside aria-label="Bulk actions bar" className="sticky top-20 z-30 mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-500/30 bg-sky-950/95 p-3 shadow-xl backdrop-blur-md">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500 text-xs font-bold text-white shadow">
                      {selectedIds.length}
                    </span>
                    <span className="text-xs font-semibold text-sky-100">
                      {selectedIds.length} {selectedIds.length === 1 ? "lead" : "leads"} selected
                    </span>
                    <button
                      type="button"
                      onClick={clearSelection}
                      className="text-[11px] text-sky-300 underline underline-offset-2 hover:text-white transition"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isAdmin && staff.length > 0 && (
                      <div className="relative flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBulkAssignOpen((o) => !o)}
                          className="rounded-xl border border-white/15 bg-background/90 px-3 py-1.5 text-xs text-foreground hover:border-sky-400 transition"
                        >
                          {bulkAssignees.length
                            ? `${bulkAssignees.length} Employee${bulkAssignees.length > 1 ? "s" : ""} selected`
                            : "Select Employees (1 or more)…"}
                        </button>
                        <select
                          aria-label="Bulk assignment mode"
                          value={bulkAssignMode}
                          onChange={(e) => setBulkAssignMode(e.target.value as "replace" | "add")}
                          className="rounded-xl border border-white/15 bg-background/90 px-2.5 py-1.5 text-xs text-foreground outline-none"
                        >
                          <option value="replace">Set exact</option>
                          <option value="add">Add to existing</option>
                        </select>
                        <button
                          type="button"
                          disabled={bulkLoading || (!bulkAssignees.length && bulkAssignMode === "add")}
                          onClick={() => void handleBulkAssign()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-md hover:bg-sky-400 disabled:opacity-50 transition"
                        >
                          <UserCheck size={13} />
                          {bulkAssignees.length ? "Assign Selected" : "Unassign All"}
                        </button>

                        {bulkAssignOpen && (
                          <div className="absolute left-0 top-full mt-2 z-50 w-72 rounded-xl border border-white/15 bg-slate-900 p-2.5 shadow-2xl space-y-1.5">
                            <div className="flex items-center justify-between pb-1 border-b border-white/10">
                              <span className="text-[11px] font-semibold text-muted-foreground">Choose 1 or more employees</span>
                              <button type="button" onClick={() => setBulkAssignOpen(false)} className="text-muted-foreground hover:text-foreground">
                                <X size={13} />
                              </button>
                            </div>
                            <div className="max-h-52 overflow-y-auto space-y-1">
                              {staff.map((person) => {
                                const checked = bulkAssignees.includes(person._id);
                                return (
                                  <label
                                    key={person._id}
                                    className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-white/5 cursor-pointer"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        setBulkAssignees((prev) =>
                                          e.target.checked
                                            ? Array.from(new Set([...prev, person._id]))
                                            : prev.filter((id) => id !== person._id)
                                        )
                                      }
                                      className="h-3.5 w-3.5 rounded accent-sky-500"
                                    />
                                    <span className="truncate">{person.name}</span>
                                    <span className="ml-auto text-[10px] text-muted-foreground">{person.role}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        disabled={bulkLoading}
                        onClick={() => void handleBulkQueueAiCalls()}
                        title="Queues only selected leads with recorded contact consent; historical CSV dates do not block an explicit admin queue."
                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/30 bg-violet-400/10 px-3 py-1.5 text-xs font-semibold text-violet-100 hover:bg-violet-400/20 disabled:opacity-50 transition"
                      >
                        <Bot size={13} />
                        {bulkLoading ? "Queueing…" : "Queue AI calls"}
                      </button>
                    )}
                    <div className="flex items-center gap-1.5">
                      <select
                        value={bulkStatusVal}
                        onChange={(e) => setBulkStatusVal(e.target.value)}
                        className="rounded-xl border border-white/15 bg-background/90 px-3 py-1.5 text-xs text-foreground outline-none focus:border-sky-400"
                      >
                        <option value="">Update Pipeline Stage…</option>
                        {STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>
                            {s.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={bulkLoading || !bulkStatusVal}
                        onClick={() => void handleBulkStatus()}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-white/15 disabled:opacity-50 transition"
                      >
                        Change Stage
                      </button>
                    </div>
                  </div>
                </aside>
              )}

              {/* Mobile View */}
              <section className="space-y-3 lg:hidden">
                {rows.map((row) => (
                  <LeadCard
                    key={row._id}
                    row={row}
                    isAdmin={isAdmin}
                    selected={selectedIds.includes(row._id)}
                    onToggleSelect={() => toggleSelectOne(row._id)}
                    onAssign={() => openAssignModal(row)}
                    onViewDetails={() => setDetailLead(row)}
                    expanded={expandedId === row._id}
                    onStatus={(val) => void updateLead(row._id, { status: val })}
                    onHistory={() => void toggleHistory(row._id)}
                  >
                    {expandedId === row._id && (
                      <ActivityPanel
                        row={row}
                        isAdmin={isAdmin}
                        staff={staff}
                        activities={activities}
                        note={activityText}
                        setNote={setActivityText}
                        type={activityType}
                        setType={setActivityType}
                        onLog={() => void logActivity(row._id)}
                        onUpdate={(patch) => void updateLead(row._id, patch)}
                      />
                    )}
                  </LeadCard>
                ))}
              </section>

              {/* Desktop Table View */}
              <section className={`${panelClass} hidden overflow-x-auto lg:block`}>
                <table className="w-full min-w-[1150px] text-left text-sm">
                  <thead className="border-b border-white/10 text-[11px] uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="w-10 p-3 text-center">
                        <input
                          type="checkbox"
                          aria-label="Select all leads on current page"
                          checked={isAllSelected}
                          onChange={toggleSelectAll}
                          className="h-4 w-4 rounded border-white/20 bg-white/5 text-sky-500 accent-sky-500 focus:ring-sky-400 cursor-pointer"
                        />
                      </th>
                      <th className="p-3">Buyer & Contact</th>
                      <th className="p-3">Site / Project</th>
                      <th className="p-3">Meta Ad & Campaign</th>
                      <th className="p-3">Budget & Requirements</th>
                      <th className="p-3">Pipeline Stage</th>
                      <th className="p-3">Actions</th>
                      <th className="p-3">Activity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {rows.map((row) => (
                      <Fragment key={row._id}>
                        <tr
                          onClick={(e) => {
                            if ((e.target as HTMLElement).closest("a, button, input, select, label")) return;
                            setDetailLead(row);
                          }}
                          className={`align-top cursor-pointer hover:bg-muted/40 transition ${selectedIds.includes(row._id) ? "bg-sky-500/[0.07]" : ""}`}
                        >
                          {/* Selection Checkbox */}
                          <td className="w-10 p-3 text-center">
                            <input
                              type="checkbox"
                              aria-label={`Select ${row.fullName}`}
                              checked={selectedIds.includes(row._id)}
                              onChange={() => toggleSelectOne(row._id)}
                              className="h-4 w-4 rounded border-white/20 bg-white/5 text-sky-500 accent-sky-500 focus:ring-sky-400 cursor-pointer"
                            />
                          </td>

                          {/* Buyer & Contact */}
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setDetailLead(row)}
                                className="font-semibold text-foreground hover:text-sky-400 hover:underline text-left transition"
                              >
                                {row.fullName}
                              </button>
                              {row.isDuplicate && (
                                <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold text-purple-300">
                                  Repeat x{row.duplicateCount || 2}
                                </span>
                              )}
                              {row.buyerUserId && (
                                <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">App</span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                              <span className="inline-flex items-center gap-1 text-sky-400">
                                <Phone size={11} />
                                {row.phone}
                              </span>
                              {row.email && <span className="text-muted-foreground">{row.email}</span>}
                            </div>
                            <p className="mt-1 text-[11px] text-muted-foreground">{dateLabel(row.createdAt)}</p>
                          </td>

                          {/* Site / Project */}
                          <td className="p-3">
                            {row.project ? (
                              <div>
                                <span className="inline-flex items-center gap-1 rounded-lg border border-sky-500/20 bg-sky-500/10 px-2.5 py-1 text-xs font-semibold text-sky-300">
                                  <Building2 size={12} />
                                  {row.project.name}
                                </span>
                                <p className="mt-1 text-[11px] text-muted-foreground">{row.project.city}</p>
                              </div>
                            ) : (
                              <span className="inline-flex rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-muted-foreground">
                                General Requirement
                              </span>
                            )}
                            {(() => {
                              const assignees = leadAssignees(row);
                              return (
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                                  {assignees.length > 0 ? (
                                    <>
                                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                      <span>Owner{assignees.length > 1 ? "s" : ""}:</span>
                                      {assignees.map((u) => (
                                        <span key={u._id} className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[11px] font-medium text-foreground">
                                          {u.name}
                                        </span>
                                      ))}
                                    </>
                                  ) : (
                                    <>
                                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-400" />
                                      <span className="font-semibold italic text-amber-400/90">Unassigned</span>
                                    </>
                                  )}
                                  {isAdmin && (
                                    <button
                                      type="button"
                                      onClick={() => openAssignModal(row)}
                                      className="rounded-md border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/20 transition"
                                    >
                                      {assignees.length ? "Edit" : "+ Assign"}
                                    </button>
                                  )}
                                </div>
                              );
                            })()}
                          </td>

                          {/* Meta Ad & Campaign */}
                          <td className="p-3 max-w-[220px]">
                            {row.source === "META_AD" ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center gap-1 rounded-md border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-300">
                                  <Megaphone size={11} /> Meta Ad
                                </span>
                                {row.providerCampaignName && (
                                  <p className="truncate text-xs font-medium text-foreground" title={row.providerCampaignName}>
                                    {row.providerCampaignName}
                                  </p>
                                )}
                                {row.providerAdName && (
                                  <p className="truncate text-[11px] text-muted-foreground" title={row.providerAdName}>
                                    Ad: {row.providerAdName}
                                  </p>
                                )}
                                {row.providerFormId && (
                                  <p className="text-[10px] text-muted-foreground">Form: {row.providerFormId}</p>
                                )}
                              </div>
                            ) : (
                              <div>
                                <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-muted-foreground">
                                  {sourceLabel(row.source)}
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Budget & Requirements */}
                          <td className="p-3 max-w-[240px]">
                            {row.budgetRange && (
                              <p className="text-xs font-medium text-emerald-400">Budget: {row.budgetRange}</p>
                            )}
                            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                              {[row.propertyType, row.preferredLocation, row.requirement].filter(Boolean).join(" · ") || "No specific notes"}
                            </p>
                            {row.purchasePurpose && (
                              <p className="mt-1 text-[10px] text-muted-foreground">Purpose: {row.purchasePurpose}</p>
                            )}
                          </td>

                          {/* Pipeline Stage */}
                          <td className="p-3">
                            <select
                              aria-label={`Status for ${row.fullName}`}
                              value={row.status}
                              onChange={(e) => void updateLead(row._id, { status: e.target.value })}
                              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none ${statusItem(row.status).tone}`}
                            >
                              {STATUSES.map((item) => (
                                <option key={item.value} value={item.value} className="bg-background text-foreground">
                                  {item.label}
                                </option>
                              ))}
                            </select>
                            {row.nextFollowUpAt && (
                              <p className="mt-1 text-[11px] text-muted-foreground flex items-center gap-1">
                                <Clock3 size={11} /> {dateTimeLabel(row.nextFollowUpAt)}
                              </p>
                            )}
                            {(row.interestLevel && row.interestLevel !== "UNKNOWN" || row.lastCallOutcome || (row.aiAttemptCount ?? 0) > 0) && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {row.interestLevel && row.interestLevel !== "UNKNOWN" && (
                                  <span
                                    className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                                      row.interestLevel === "HOT"
                                        ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                                        : row.interestLevel === "WARM"
                                          ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
                                          : row.interestLevel === "NOT_INTERESTED"
                                            ? "border-rose-400/30 bg-rose-400/10 text-rose-200"
                                            : "border-white/10 bg-white/5 text-muted-foreground"
                                    }`}
                                  >
                                    {row.interestLevel.replace(/_/g, " ")}
                                  </span>
                                )}
                                {row.lastCallOutcome && (
                                  <span className="rounded-full border border-sky-400/25 bg-sky-400/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-200">
                                    {row.lastCallOutcome.replace(/_/g, " ")}
                                  </span>
                                )}
                                {(row.aiAttemptCount ?? 0) > 0 && (
                                  <span className="rounded-full border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                    {row.aiAttemptCount} AI {row.aiAttemptCount === 1 ? "call" : "calls"}
                                  </span>
                                )}
                              </div>
                            )}
                            {row.lastAiCallSummary && (
                              <p className="mt-1 line-clamp-2 max-w-[200px] text-[10px] text-muted-foreground" title={row.lastAiCallSummary}>
                                {row.lastAiCallSummary}
                              </p>
                            )}
                          </td>

                          {/* Actions: One-click WhatsApp & Call */}
                          <td className="p-3">
                            <div className="flex flex-col gap-1.5">
                              <a
                                href={`https://wa.me/91${row.phone}?text=${encodeURIComponent(
                                  generateWhatsAppGreeting(row.fullName, row.project?.name)
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 transition"
                              >
                                <MessageCircle size={12} /> WhatsApp
                              </a>
                              <button
                                type="button"
                                onClick={() => void startLeadCall(row._id)}
                                disabled={dialingLeadId === row._id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-muted-foreground hover:bg-white/10 disabled:cursor-wait disabled:opacity-60 transition"
                              >
                                {dialingLeadId === row._id ? <Loader2 size={11} className="animate-spin" /> : <Phone size={11} />}
                                {dialingLeadId === row._id ? "Starting…" : "Call"}
                              </button>
                              {isAdmin && row.contactConsent && (
                                <button
                                  type="button"
                                  onClick={() => void queueAiCall(row._id)}
                                  disabled={aiQueueingLeadId === row._id || !row.contactConsentAt || !callAutomation?.config.configured}
                                  title={!row.contactConsentAt ? "Re-record the buyer's permission before calling" : callAutomation?.config.missing.length ? `Complete server setup: ${callAutomation.config.missing.join(", ")}` : "Queue a consented AI-assisted call"}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/25 bg-violet-400/10 px-2.5 py-1 text-xs text-violet-200 hover:bg-violet-400/20 disabled:cursor-not-allowed disabled:opacity-50 transition"
                                >
                                  {aiQueueingLeadId === row._id ? <Loader2 size={11} className="animate-spin" /> : <Bot size={11} />}
                                  AI call
                                </button>
                              )}
                            </div>
                          </td>

                          {/* Activity / Follow-up */}
                          <td className="p-3">
                            <div className="flex flex-col gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDetailLead(row)}
                                className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/20 transition"
                              >
                                Details
                              </button>
                              <button
                                onClick={() => void toggleHistory(row._id)}
                                className="rounded-lg border border-white/15 px-3 py-1.5 text-xs hover:bg-white/5"
                              >
                                {expandedId === row._id ? "Close" : "History"}
                              </button>
                            </div>
                          </td>
                        </tr>

                        {expandedId === row._id && (
                          <tr key={`${row._id}-expanded`}>
                            <td colSpan={8} className="bg-white/[.02] p-4">
                              <ActivityPanel
                                row={row}
                                isAdmin={isAdmin}
                                staff={staff}
                                activities={activities}
                                note={activityText}
                                setNote={setActivityText}
                                type={activityType}
                                setType={setActivityType}
                                onLog={() => void logActivity(row._id)}
                                onUpdate={(patch) => void updateLead(row._id, patch)}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </section>

              <Pager page={page} totalPages={maxPage} total={total} onPage={setPage} />
            </>
          )}
        </>
      ) : tab === "buyers" ? (
        /* Registered Buyers Tab */
        <>
          <div className="relative max-w-xl">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={buyerQuery}
              onChange={(e) => setBuyerQuery(e.target.value)}
              className={`${fieldClass} pl-9`}
              placeholder="Search registered buyer name, phone, email…"
            />
          </div>
          {loading ? (
            <Loading />
          ) : buyers.length === 0 ? (
            <div className={`${panelClass} p-10 text-center text-sm text-muted-foreground`}>
              No registered buyer accounts found.
            </div>
          ) : (
            <>
              <section className={`${panelClass} overflow-x-auto`}>
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="border-b border-white/10 text-[11px] uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="p-3">Buyer</th>
                      <th className="p-3">Registered</th>
                      <th className="p-3">App Requirements</th>
                      <th className="p-3">Listing Enquiries</th>
                      <th className="p-3">CRM Enquiries</th>
                      <th className="p-3">Account Status</th>
                      <th className="p-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {buyers.map((buyer) => (
                      <Fragment key={buyer._id}>
                        <tr className="hover:bg-muted/40 transition">
                          <td className="p-3">
                            <p className="font-medium">{buyer.name}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {buyer.email}
                              {buyer.phone ? ` · ${buyer.phone}` : ""}
                            </p>
                          </td>
                          <td className="p-3 text-xs text-muted-foreground">{dateLabel(buyer.createdAt)}</td>
                          <td className="p-3 font-semibold">{buyer.requirements}</td>
                          <td className="p-3 font-semibold">{buyer.platformLeads}</td>
                          <td className="p-3 font-semibold">{buyer.crmLeads}</td>
                          <td className="p-3">
                            <span className={`rounded-full px-2 py-1 text-[10px] ${buyer.disabled ? "bg-rose-500/10 text-rose-300" : "bg-emerald-500/10 text-emerald-300"}`}>
                              {buyer.disabled ? "Disabled" : "Active"}
                            </span>
                          </td>
                          <td className="p-3">
                            <button
                              onClick={() => void toggleBuyerInterests(buyer._id)}
                              className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs hover:bg-white/5"
                            >
                              {expandedBuyerId === buyer._id ? "Hide" : "View"}
                            </button>
                          </td>
                        </tr>
                        {expandedBuyerId === buyer._id && (
                          <tr key={`${buyer._id}-interests`}>
                            <td colSpan={7} className="bg-white/[.02] p-4">
                              {loadingBuyerInterests ? <Loading /> : <BuyerInterestDetails data={buyerInterests} />}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
              </section>
              <Pager page={buyerPage} totalPages={buyerMaxPage} total={buyerTotal} onPage={setBuyerPage} />
            </>
          )}
        </>
      ) : (
        /* Native Calls & Telephony Tab */
        <div className="space-y-4">
          {isAdmin && callAutomation && (
            <section className={`${panelClass} space-y-4 p-4`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Bot size={17} className="text-violet-300" />
                    <h3 className="text-sm font-semibold">AI lead calling</h3>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] ${callAutomation.settings.autoCallNewLeads ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200" : "border-white/10 bg-white/5 text-muted-foreground"}`}>
                      {callAutomation.settings.autoCallNewLeads ? "Automatic calls on" : "Paused"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    New leads with recorded permission only · {callAutomation.settings.workingStart}–{callAutomation.settings.workingEnd} IST · up to 2 automatic retries (2h gap if unanswered, 30m for temporary errors).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void setAutoCalling(!callAutomation.settings.autoCallNewLeads)}
                  disabled={automationSaving || (!callAutomation.settings.autoCallNewLeads && !callAutomation.config.configured)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${callAutomation.settings.autoCallNewLeads ? "border border-rose-400/25 bg-rose-400/10 text-rose-200 hover:bg-rose-400/20" : "bg-primary text-primary-foreground hover:opacity-90"}`}
                >
                  {automationSaving ? "Saving…" : callAutomation.settings.autoCallNewLeads ? "Pause automatic calls" : "Enable automatic calls"}
                </button>
              </div>

              {!callAutomation.config.configured && (
                <div className="rounded-xl border border-amber-400/20 bg-amber-400/[0.05] p-3 text-xs">
                  <p className="font-semibold text-amber-200">Calling provider setup is incomplete. No AI calls can be placed yet.</p>
                  <p className="mt-1 text-muted-foreground">Add these server environment settings, set the Bolna webhook to <code className="text-foreground">/api/calls/webhook/bolna?token=YOUR_TELEPHONY_WEBHOOK_TOKEN</code>, then restart the server:</p>
                  <p className="mt-1 font-mono text-[11px] text-amber-100">{callAutomation.config.missing.join(" · ")}</p>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Queue</p>
                  <p className="mt-1 text-lg font-semibold">{callAutomation.pendingJobs} pending <span className="text-sm font-normal text-muted-foreground">· {callAutomation.failedJobs} failed</span></p>
                </div>
                <div className="rounded-xl border border-violet-400/20 bg-violet-400/[0.04] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Never AI-called (older leads)</p>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-lg font-semibold text-violet-100">{callAutomation.neverCalledEligibleCount ?? 0} <span className="text-xs font-normal text-muted-foreground">eligible</span></p>
                    <button
                      type="button"
                      onClick={() => void queueNeverCalledLeadsBatch()}
                      disabled={queueingNeverCalled || !callAutomation.config.configured || (callAutomation.neverCalledEligibleCount ?? 0) === 0}
                      className="rounded-lg border border-violet-400/30 bg-violet-400/15 px-2.5 py-1 text-[11px] font-semibold text-violet-100 hover:bg-violet-400/25 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {queueingNeverCalled ? "Queueing…" : "Call never-called (up to 100)"}
                    </button>
                  </div>
                  {(callAutomation.neverCalledMissingConsentCount ?? 0) > 0 && (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {callAutomation.neverCalledMissingConsentCount} other never-called lead(s) need recorded consent before calling.
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Safety</p>
                  <p className="mt-1 text-xs text-muted-foreground">Calls require recorded buyer consent and a valid Indian mobile. Calls outside the allowed hours wait until the next window.</p>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Interested buyers needing follow-up</h4>
                  <button type="button" onClick={() => void loadCallAutomation()} disabled={automationLoading} className="text-xs text-sky-300 hover:text-sky-200">Refresh</button>
                </div>
                {callAutomation.followUpLeads.length ? (
                  <div className="overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full min-w-[720px] text-left text-xs">
                      <thead className="border-b border-white/10 text-[10px] uppercase tracking-wide text-muted-foreground">
                        <tr><th className="p-2.5">Buyer</th><th className="p-2.5">Interest</th><th className="p-2.5">Follow-up</th><th className="p-2.5">Next action</th></tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {callAutomation.followUpLeads.map((lead) => {
                          const hasConsent = lead.contactConsent && Boolean(lead.contactConsentAt);
                          return (
                            <tr key={lead._id}>
                              <td className="p-2.5"><p className="font-medium">{lead.fullName}</p><p className="mt-0.5 text-muted-foreground">{lead.projectName || "General requirement"}</p></td>
                              <td className="p-2.5">{lead.interestLevel}</td>
                              <td className="max-w-sm p-2.5 text-muted-foreground">{lead.followUpReason || lead.lastAiCallSummary || "Follow-up requested"}</td>
                              <td className="p-2.5">
                                <div className="flex flex-wrap gap-1.5">
                                  <button type="button" onClick={() => void queueAiCall(lead._id)} disabled={!hasConsent || !callAutomation.config.configured || aiQueueingLeadId === lead._id} title={!hasConsent ? "A recorded contact permission is required" : undefined} className="rounded-lg border border-violet-400/25 bg-violet-400/10 px-2.5 py-1.5 text-violet-100 hover:bg-violet-400/20 disabled:cursor-not-allowed disabled:opacity-45">
                                    {aiQueueingLeadId === lead._id ? "Queueing…" : hasConsent ? "Queue AI call" : "Consent missing"}
                                  </button>
                                  <button type="button" onClick={() => void completeAiFollowUp(lead._id)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-muted-foreground hover:bg-white/5">Done</button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="rounded-xl border border-dashed border-white/10 p-4 text-xs text-muted-foreground">No AI-qualified buyers are waiting for follow-up.</p>}
              </div>
            </section>
          )}

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className={`${panelClass} p-4`}>
                <p className="text-2xl font-bold">{aiCallRows.length}</p>
                <p className="text-xs text-muted-foreground mt-1">Total Bolna AI Calls</p>
              </div>
              <div className={`${panelClass} p-4`}>
                <p className="text-2xl font-bold text-emerald-400">
                  {aiCallRows.filter((r) => ["CONNECTED", "COMPLETED", "IN_PROGRESS"].includes(r.status)).length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">AI Connected</p>
              </div>
              <div className={`${panelClass} p-4`}>
                <p className="text-2xl font-bold text-amber-400">
                  {aiCallRows.filter((r) => ["MISSED", "NO_ANSWER", "BUSY"].includes(r.status)).length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">AI Missed / Busy</p>
              </div>
              <div className={`${panelClass} p-4`}>
                <p className="text-2xl font-bold text-rose-400">
                  {aiCallRows.filter((r) => ["FAILED", "CANCELED"].includes(r.status)).length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">AI Failed</p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Separate manual website calls (Exotel): <span className="font-semibold text-foreground">{websiteCallRows.length}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                value={callSearch}
                onChange={(e) => setCallSearch(e.target.value)}
                placeholder="Search project / caller / recipient…"
                className={`${fieldClass} pl-9 w-64`}
              />
            </div>
            <select
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value)}
              className={fieldClass}
            >
              {CALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s || "All Call Statuses"}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={callFrom}
              onChange={(e) => setCallFrom(e.target.value)}
              className={fieldClass}
            />
            <input
              type="date"
              value={callTo}
              onChange={(e) => setCallTo(e.target.value)}
              className={fieldClass}
            />
            <button
              onClick={() => void loadCalls()}
              disabled={callLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/10 text-xs font-semibold hover:bg-white/5"
            >
              <RefreshCw size={13} className={callLoading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          <div className={`${panelClass} overflow-x-auto`}>
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="border-b border-white/10 text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3">Project / Lead</th>
                  <th className="p-3">Caller</th>
                  <th className="p-3">Recipient</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Duration</th>
                  <th className="p-3">Timestamp</th>
                  <th className="p-3">Recording</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {callLoading ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-xs text-muted-foreground">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-primary" />
                      Loading call logs…
                    </td>
                  </tr>
                ) : filteredCalls.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-xs text-muted-foreground">
                      No call records found.
                    </td>
                  </tr>
                ) : (
                  filteredCalls.map((c) => (
                    <tr key={c.id} className="hover:bg-muted/30 transition">
                      <td className="p-3 font-medium">
                        <p>{c.projectName || <span className="text-muted-foreground">—</span>}</p>
                        {c.leadName && <p className="mt-1 text-xs text-muted-foreground">Buyer: {c.leadName}</p>}
                        {c.aiSummary && <p className="mt-1 max-w-sm text-[11px] font-normal text-muted-foreground">{c.aiSummary}</p>}
                        <button type="button" onClick={() => void loadCallDetail(c.id)} disabled={callDetailLoadingId === c.id} className="mt-1 text-[11px] font-medium text-sky-300 hover:text-sky-200 disabled:opacity-50">
                          {callDetailLoadingId === c.id ? "Loading call details…" : callDetail?.id === c.id ? "Refresh call details" : c.hasTranscript ? "View transcript" : "View call details"}
                        </button>
                      </td>
                      <td className="p-3">{c.employeeName || c.cpName || "Staff"}</td>
                      <td className="p-3">{c.leadName || c.developerName || "Lead / Developer"}</td>
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              ["CONNECTED", "COMPLETED"].includes(c.status)
                                ? "bg-emerald-500"
                                : ["FAILED", "CANCELED"].includes(c.status)
                                ? "bg-rose-500"
                                : "bg-amber-500"
                            }`}
                          />
                          {c.status}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-xs">
                        {c.durationSec ? `${Math.floor(c.durationSec / 60)}:${String(c.durationSec % 60).padStart(2, "0")}` : "—"}
                      </td>
                      <td className="p-3 text-xs text-muted-foreground">
                        {c.startedAt ? new Date(c.startedAt).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }) : "—"}
                      </td>
                      <td className="p-3">
                        {c.hasRecording ? (
                          <button
                            onClick={() => void playRecording(c.id)}
                            disabled={loadingRec === c.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/10 text-xs font-medium hover:bg-white/10"
                          >
                            {loadingRec === c.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : playingId === c.id ? (
                              <Pause size={12} />
                            ) : (
                              <Play size={12} />
                            )}
                            {playingId === c.id ? "Pause" : "Play"}
                          </button>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {c.status === "COMPLETED"
                              ? "No recording returned"
                              : c.status === "CALL_DISCONNECTED"
                                ? "Finalizing…"
                                : ["QUEUED", "INITIATED", "RINGING", "IN_PROGRESS"].includes(c.status)
                                  ? "Awaiting call"
                                  : "Unavailable"}
                          </span>
                        )}
                        {c.hasTranscript && (
                          <button
                            type="button"
                            onClick={() => void loadCallDetail(c.id)}
                            disabled={callDetailLoadingId === c.id}
                            className="mt-2 block text-xs font-medium text-sky-300 hover:text-sky-200 disabled:opacity-50"
                          >
                            {callDetailLoadingId === c.id ? "Loading text…" : "View text"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {callDetail && (
            <section className={`${panelClass} space-y-3 p-4`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">AI call notes & full transcript</h3>
                  <p className="mt-1 text-[11px] text-muted-foreground">Conversation text returned by Bolna for this call.</p>
                </div>
                <div className="flex items-center gap-2">
                  {callDetail.transcript?.trim() && (
                    <button
                      type="button"
                      onClick={() => downloadCallTranscript(callDetail)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/20"
                    >
                      <Download size={13} /> Download transcript (.txt)
                    </button>
                  )}
                  <button type="button" onClick={() => setCallDetail(null)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs hover:bg-white/5">Close</button>
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">AI summary</p>
                <p className="whitespace-pre-wrap text-sm text-muted-foreground">{callDetail.aiSummary || "AI summary is not available yet. Refresh after Bolna marks the call completed."}</p>
              </div>
              {callDetail.transcript?.trim() ? (
                callTranscriptMessages.length > 0 ? (
                  <div className="max-h-[30rem] space-y-3 overflow-y-auto rounded-xl border border-white/10 bg-black/20 p-3">
                    {callTranscriptMessages.map((message, index) => (
                      <div key={index} className={`flex ${message.speaker === "AI" ? "justify-end" : "justify-start"}`}>
                        <div className={`max-w-[92%] rounded-xl border p-3 ${message.speaker === "AI" ? "border-violet-400/20 bg-violet-400/10" : message.speaker === "User" ? "border-sky-400/20 bg-sky-400/10" : "border-white/10 bg-white/[0.03]"}`}>
                          <p className={`mb-1 text-[10px] font-bold uppercase tracking-wide ${message.speaker === "AI" ? "text-violet-300" : message.speaker === "User" ? "text-sky-300" : "text-muted-foreground"}`}>{message.speaker}</p>
                          <p className="whitespace-pre-wrap text-xs leading-relaxed text-foreground">{message.text}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <pre className="max-h-[30rem] overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-black/20 p-3 text-xs leading-relaxed text-muted-foreground">{callDetail.transcript}</pre>
                )
              ) : (
                <p className="rounded-xl border border-dashed border-white/10 p-4 text-xs text-muted-foreground">Transcript is not available yet. It is saved after Bolna finalizes the execution.</p>
              )}
              {callDetail.extractedData && Object.keys(callDetail.extractedData).length > 0 && (
                <details className="text-xs">
                  <summary className="cursor-pointer text-sky-300">Structured call answers</summary>
                  <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-black/20 p-3 text-muted-foreground">{JSON.stringify(callDetail.extractedData, null, 2)}</pre>
                </details>
              )}
            </section>
          )}
        </div>
      )}

      {/* Meta Form Mappings Modal Dialog */}
      {showMappings && createPortal(
        <div
          role="presentation"
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-4"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="meta-form-mappings-title"
            className="my-auto w-full max-w-5xl max-h-[min(90dvh,900px)] overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-background p-4 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div>
                <h2 className="text-lg font-semibold flex items-center gap-2">
                  <Settings size={18} className="text-sky-400" />
                  <span id="meta-form-mappings-title">Meta Ad Form to Site / Project Mappings</span>
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Map Facebook & Instagram Instant Form IDs and Campaign names directly to projects for automatic lead attribution.
                </p>
              </div>
              <button
                onClick={() => setShowMappings(false)}
                className="rounded-full border border-white/10 p-1.5 hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>

            {/* Create Mapping Form */}
            <form onSubmit={(e) => void handleCreateMapping(e)} className="my-5 rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Link New Form / Ad</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <label className="text-xs text-muted-foreground">
                  Form ID *
                  <input
                    required
                    value={mappingForm.formId}
                    onChange={(e) => setMappingForm((s) => ({ ...s, formId: e.target.value }))}
                    className={`${fieldClass} mt-1`}
                    placeholder="e.g. 104829104829102"
                  />
                </label>
                <label className="text-xs text-muted-foreground">
                  Form Name (optional)
                  <input
                    value={mappingForm.formName}
                    onChange={(e) => setMappingForm((s) => ({ ...s, formName: e.target.value }))}
                    className={`${fieldClass} mt-1`}
                    placeholder="e.g. Godrej Emerald 3BHK Launch"
                  />
                </label>
                <label className="text-xs text-muted-foreground">
                  Link to Project / Site *
                  <select
                    required
                    value={mappingForm.projectId}
                    onChange={(e) => setMappingForm((s) => ({ ...s, projectId: e.target.value }))}
                    className={`${fieldClass} mt-1`}
                  >
                    <option value="">Select an approved site</option>
                    {projects.map((p) => (
                      <option key={p._id} value={p._id}>{p.name} ({p.city})</option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-muted-foreground">
                  Campaign Name (recommended for CSV attribution)
                  <input
                    value={mappingForm.campaignName}
                    onChange={(e) => setMappingForm((s) => ({ ...s, campaignName: e.target.value }))}
                    className={`${fieldClass} mt-1`}
                    placeholder="e.g. Q4_Diwali_Plots_Campaign"
                  />
                </label>
                <label className="text-xs text-muted-foreground">
                  Ad Name (optional)
                  <input
                    value={mappingForm.adName}
                    onChange={(e) => setMappingForm((s) => ({ ...s, adName: e.target.value }))}
                    className={`${fieldClass} mt-1`}
                    placeholder="e.g. Video_Walkthrough_01"
                  />
                </label>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={savingMapping}
                    className="w-full rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                  >
                    {savingMapping ? "Linking…" : "Link Form to Site"}
                  </button>
                </div>
              </div>
            </form>

            {/* Mappings Table */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Active Form Mappings</h3>
              {loadingMappings ? (
                <Loading />
              ) : mappings.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">No form mappings created yet.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/10 bg-white/[0.02] text-muted-foreground">
                      <tr>
                        <th className="p-2.5">Form ID / Name</th>
                        <th className="p-2.5">Linked Site / Project</th>
                        <th className="p-2.5">Campaign / Ad Filter</th>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {mappings.map((m) => (
                        <tr key={m._id} className="hover:bg-white/[0.02]">
                          <td className="p-2.5 font-medium">
                            <p className="font-semibold">{m.formName || "Untitled Form"}</p>
                            <code className="text-[10px] text-muted-foreground">{m.formId}</code>
                          </td>
                          <td className="p-2.5">
                            {editingMappingId === m._id ? (
                              <select
                                aria-label={`Project for ${m.formName || m.formId}`}
                                value={mappingEditForm.projectId}
                                onChange={(e) => setMappingEditForm((s) => ({ ...s, projectId: e.target.value }))}
                                className={`${fieldClass} min-w-44 px-2 py-1 text-xs`}
                              >
                                <option value="">Select project</option>
                                {projects.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                              </select>
                            ) : (
                              <>
                                <span className="rounded-md border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-300">
                                  {m.project?.name ?? "Linked Project"}
                                </span>
                                <p className="text-[10px] text-muted-foreground mt-0.5">{m.project?.city}</p>
                              </>
                            )}
                          </td>
                          <td className="p-2.5 text-muted-foreground">
                            {editingMappingId === m._id ? (
                              <div className="min-w-48 space-y-1.5">
                                <input
                                  aria-label={`Campaign name for ${m.formName || m.formId}`}
                                  value={mappingEditForm.campaignName}
                                  onChange={(e) => setMappingEditForm((s) => ({ ...s, campaignName: e.target.value }))}
                                  className={`${fieldClass} px-2 py-1 text-xs`}
                                  placeholder="Exact Meta campaign name"
                                />
                                <input
                                  aria-label={`Ad name for ${m.formName || m.formId}`}
                                  value={mappingEditForm.adName}
                                  onChange={(e) => setMappingEditForm((s) => ({ ...s, adName: e.target.value }))}
                                  className={`${fieldClass} px-2 py-1 text-xs`}
                                  placeholder="Exact Meta ad name (optional)"
                                />
                              </div>
                            ) : (
                              <>
                                {m.campaignName && <p>Campaign: {m.campaignName}</p>}
                                {m.adName && <p>Ad: {m.adName}</p>}
                                {!m.campaignName && !m.adName && <span>—</span>}
                              </>
                            )}
                          </td>
                          <td className="p-2.5">
                            <button
                              onClick={() => void toggleMappingStatus(m._id, m.isActive)}
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                m.isActive ? "bg-emerald-500/10 text-emerald-300" : "bg-rose-500/10 text-rose-300"
                              }`}
                            >
                              {m.isActive ? "Active" : "Inactive"}
                            </button>
                          </td>
                          <td className="p-2.5">
                            <div className="flex items-center gap-2">
                              {editingMappingId === m._id ? (
                                <>
                                  <button
                                    onClick={() => void saveMappingEdits(m._id)}
                                    disabled={savingMappingEdit}
                                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-sky-500 disabled:opacity-50"
                                  >
                                    {savingMappingEdit ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                                    Save
                                  </button>
                                  <button
                                    onClick={() => setEditingMappingId(null)}
                                    disabled={savingMappingEdit}
                                    className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] hover:bg-white/5"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => startEditingMapping(m)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-white/5 hover:text-foreground"
                                  title="Edit campaign or project attribution"
                                >
                                  <Pencil size={12} /> Edit
                                </button>
                              )}
                              <button
                                onClick={() => void syncPastLeads(m._id, m.formName || m.formId)}
                                disabled={syncingId === m._id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/20 disabled:opacity-50"
                                title="Fetch past leads from Meta Graph API for this form"
                              >
                                {syncingId === m._id ? (
                                  <Loader2 size={12} className="animate-spin" />
                                ) : (
                                  <RefreshCw size={12} />
                                )}
                                Sync Past Leads
                              </button>
                              <button
                                onClick={() => void deleteMapping(m._id)}
                                className="rounded-lg p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-400"
                                title="Delete mapping"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                onClick={() => setShowMappings(false)}
                className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/5"
              >
                Close
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* Meta Leads CSV Import Modal Dialog */}
      {showCsvImport && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="csv-import-modal-title"
            className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-background p-4 shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:p-6"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <h2 id="csv-import-modal-title" className="text-lg font-semibold flex items-center gap-2">
                  <FileSpreadsheet size={18} className="text-purple-400" />
                  Import Historical Meta Leads (CSV)
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Upload exported CSV leads from Meta Ads Manager / Business Suite. We automatically parse columns, deduplicate phone numbers, and map them to the selected project site.
                </p>
              </div>
              <button
                onClick={() => {
                  setShowCsvImport(false);
                  setCsvFile(null);
                  setQueueCsvAiCalls(false);
                }}
                className="rounded-full border border-white/10 p-1.5 hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={(e) => void handleCsvImport(e)} className="mt-5 min-h-0 space-y-4 overflow-y-auto overscroll-contain pr-1">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Meta Leads CSV File *
                </label>
                <div className="relative rounded-xl border border-dashed border-white/20 bg-white/[0.02] p-4 text-center hover:bg-white/[0.04]">
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    required
                    onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                    className="absolute inset-0 size-full cursor-pointer opacity-0"
                  />
                  <div className="flex flex-col items-center justify-center gap-1.5 text-xs">
                    <Upload size={22} className="text-purple-400" />
                    {csvFile ? (
                      <span className="font-medium text-foreground">{csvFile.name} ({(csvFile.size / 1024).toFixed(1)} KB)</span>
                    ) : (
                      <>
                        <span className="font-medium text-foreground">Click or drag & drop Meta CSV file here</span>
                        <span className="text-[10px] text-muted-foreground">Exported from Meta Business Suite / Instant Forms</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Attribute to Project / Site (optional)
                </label>
                <select
                  value={csvProjectId}
                  onChange={(e) => setCsvProjectId(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Auto-detect from Form ID / Campaign mapping (or General Lead)</option>
                  {projects.map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.name} ({p.city})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  If no project is selected, Truvi uses the form ID, an exact campaign/ad mapping, or a unique project name in the campaign. Ambiguous or missing matches appear under Unassigned Leads.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3 text-[11px] text-muted-foreground space-y-1.5">
                <p className="font-semibold text-foreground">Field Validation & Parsing Rules:</p>
                <p>• <strong className="text-foreground">Required fields:</strong> <code>full_name</code>, <code>phone_number</code>, <code>email_id</code> (rows missing these will be skipped).</p>
                <p>• <strong className="text-foreground">Supported form fields:</strong> <code>city</code>, <code>kab_aap_site_visit_karna_chahenge?</code>, <code>aap_kitne_size_ka_plot_prefer_karenge?</code>, <code>aapka_approximate_budget_kya_hai?</code>.</p>
                <p>• <strong className="text-foreground">Contact permission:</strong> AI calls require a consent column such as <code>contact_consent</code>, <code>consent_to_contact</code>, or <code>marketing_consent</code> with an explicit Yes / True / 1 / Agree value.</p>
                <p>• <strong className="text-foreground">Historical imports:</strong> Old CSV submission dates are not auto-called. Use the explicit queue option below for opted-in leads only.</p>
                <p>• <strong className="text-foreground">Missing optional values:</strong> If plot size, budget, city, or visit timing are blank or missing, the lead will still upload successfully.</p>
                <p>• <strong className="text-foreground">Smart deduplication:</strong> Leads with matching phone numbers update the existing contact without duplicating.</p>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-violet-400/25 bg-violet-400/[0.06] p-3">
                <input
                  type="checkbox"
                  checked={queueCsvAiCalls}
                  onChange={(event) => setQueueCsvAiCalls(event.target.checked)}
                  className="mt-0.5 size-4 accent-violet-500"
                />
                <span className="space-y-1">
                  <span className="block text-xs font-semibold text-foreground">Queue AI calls for CSV leads with recorded contact consent</span>
                  <span className="block text-[11px] leading-5 text-muted-foreground">This is a one-time admin action for this import. Leads without explicit consent are never called. Up to 100 calls are queued, staggered by 90 seconds, and scheduled only within the configured calling hours. Bolna and HTTPS webhook configuration must be complete.</span>
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setShowCsvImport(false);
                    setCsvFile(null);
                  }}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importingCsv || !csvFile}
                  className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50"
                >
                  {importingCsv ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                  {importingCsv ? "Importing Leads…" : "Import Leads"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )}


      {/* Original CSV files and import outcomes (admin-only endpoints). */}
      {showCsvHistory && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm">
          <div className="w-full max-w-5xl max-h-[90vh] overflow-hidden rounded-2xl border border-white/10 bg-background shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-white/10 p-5">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                  <FileSpreadsheet size={19} className="text-sky-400" /> CSV Import History
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Original uploaded files and import results. Files are available only to Truvi admins.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadCsvImportHistory(true)}
                  disabled={loadingCsvImports}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs hover:bg-white/5 disabled:opacity-50"
                >
                  <RefreshCw size={13} className={loadingCsvImports ? "animate-spin" : ""} /> Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setShowCsvHistory(false)}
                  aria-label="Close CSV import history"
                  className="rounded-full border border-white/10 p-1.5 hover:bg-white/10"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="max-h-[calc(90vh-90px)] overflow-y-auto p-5">
              <p className="mb-4 rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-3 text-[11px] leading-5 text-muted-foreground">
                Imports made before CSV Import History was added are not listed because Truvi did not retain their original files. New uploads will be saved here.
              </p>
              {loadingCsvImports && !csvImports.length ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                  <Loader2 size={16} className="animate-spin" /> Loading import history…
                </div>
              ) : csvImports.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/15 p-10 text-center">
                  <FileSpreadsheet size={28} className="mx-auto mb-2 text-muted-foreground" />
                  <p className="text-sm font-medium">No CSV uploads recorded yet</p>
                  <p className="mt-1 text-xs text-muted-foreground">Upload a CSV from Buyer CRM and it will appear here.</p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[820px] text-left text-xs">
                    <thead className="bg-white/[0.04] text-[10px] uppercase tracking-wide text-muted-foreground">
                      <tr>
                        <th className="px-3 py-3">File / Uploaded</th>
                        <th className="px-3 py-3">Rows</th>
                        <th className="px-3 py-3">Added</th>
                        <th className="px-3 py-3">Duplicates</th>
                        <th className="px-3 py-3">Skipped</th>
                        <th className="px-3 py-3">AI calls</th>
                        <th className="px-3 py-3 text-right">Original file</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {csvImports.map((record) => (
                        <tr key={record._id} className="align-middle">
                          <td className="px-3 py-3">
                            <p className="max-w-[250px] truncate font-semibold text-foreground" title={record.filename}>{record.filename}</p>
                            <p className="mt-1 text-[10px] text-muted-foreground">
                              {new Date(record.createdAt).toLocaleString("en-IN")} · {(record.fileSizeBytes / 1024).toFixed(1)} KB
                            </p>
                            {record.uploadedByName && <p className="mt-0.5 text-[10px] text-muted-foreground">By {record.uploadedByName}</p>}
                          </td>
                          <td className="px-3 py-3 tabular-nums">{record.totalRows}</td>
                          <td className="px-3 py-3 font-semibold text-emerald-300 tabular-nums">{record.inserted}</td>
                          <td className="px-3 py-3 tabular-nums">{record.duplicates}</td>
                          <td className="px-3 py-3 tabular-nums">{record.skipped}</td>
                          <td className="px-3 py-3 tabular-nums">
                            {record.aiCallsRequested ? `${record.aiCallsQueued} queued` : "Not requested"}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDownloadCsvImport(record)}
                              disabled={downloadingCsvId === record._id}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-2 font-medium text-sky-300 hover:bg-sky-500/20 disabled:cursor-wait disabled:opacity-50"
                            >
                              {downloadingCsvId === record._id ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                              Download CSV
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-3 text-[10px] text-muted-foreground">Showing the latest {csvImports.length} imports (up to 50).</p>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* Meta Configuration & Sync Help Modal */}
      {showMetaConfigHelp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-white/10 bg-background p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div>
                <h2 className="text-lg font-semibold flex items-center gap-2 text-foreground">
                  <ShieldCheck size={20} className={summary?.metaAdsConfigured ? "text-emerald-400" : "text-amber-400"} />
                  Meta Lead Ads Sync Status & Setup Guide
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Understand why "Config Required" appears, how Facebook API sync works, and how to import your leads immediately.
                </p>
              </div>
              <button
                onClick={() => setShowMetaConfigHelp(false)}
                className="rounded-full border border-white/10 p-1.5 hover:bg-white/10 text-muted-foreground"
              >
                <X size={16} />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {/* Live Status Cards */}
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                  Environment Variables Status (Server / Render)
                </p>
                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between rounded-lg border border-white/5 bg-background p-2.5">
                    <div>
                      <code className="font-semibold text-foreground">META_LEADS_ACCESS_TOKEN</code>
                      <p className="text-[11px] text-muted-foreground">Required to fetch past leads and verify live lead details from Facebook Graph API.</p>
                    </div>
                    {summary?.metaAdsConfig?.hasAccessToken ? (
                      <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 size={12} /> Configured
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300">
                        <AlertCircle size={12} /> Missing
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-white/5 bg-background p-2.5">
                    <div>
                      <code className="font-semibold text-foreground">META_LEADS_VERIFY_TOKEN</code>
                      <p className="text-[11px] text-muted-foreground">Required for Meta webhook challenge verification on <code>/api/webhooks/meta-leads</code>.</p>
                    </div>
                    {summary?.metaAdsConfig?.hasVerifyToken ? (
                      <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 size={12} /> Configured
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300">
                        <AlertCircle size={12} /> Missing
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between rounded-lg border border-white/5 bg-background p-2.5">
                    <div>
                      <code className="font-semibold text-foreground">META_LEADS_APP_SECRET</code>
                      <p className="text-[11px] text-muted-foreground">Required to verify SHA256 signatures of incoming lead notifications.</p>
                    </div>
                    {summary?.metaAdsConfig?.hasAppSecret ? (
                      <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
                        <CheckCircle2 size={12} /> Configured
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-full bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300">
                        <AlertCircle size={12} /> Missing
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Instant Solution Banner */}
              <div className="rounded-xl border border-purple-500/30 bg-purple-500/10 p-4">
                <div className="flex items-start gap-3">
                  <div className="rounded-lg bg-purple-500/20 p-2 text-purple-300 mt-0.5">
                    <FileSpreadsheet size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-purple-200">Abhi leads import karni hain? Use Instant CSV Import!</h3>
                    <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                      Agar aapke paas Meta API credentials abhi nahi hain, to aapko wait karne ki zaroorat nahi hai:
                    </p>
                    <ol className="mt-2 list-decimal list-inside text-xs text-muted-foreground space-y-1">
                      <li><strong>Meta Ads Manager / Business Suite</strong> par jaayein &gt; All Tools &gt; Instant Forms.</li>
                      <li>Apne active ad form ke saamne <strong>Download Leads (CSV)</strong> par click karein.</li>
                      <li>Dashboard me <strong>"Import Meta CSV"</strong> button par click karke wo file upload kar dein.</li>
                    </ol>
                    <button
                      onClick={() => {
                        setShowMetaConfigHelp(false);
                        setShowCsvImport(true);
                      }}
                      className="mt-3 inline-flex items-center gap-2 rounded-lg bg-purple-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-purple-500"
                    >
                      <Upload size={13} /> Open CSV Import Now
                    </button>
                  </div>
                </div>
              </div>

              {/* Instructions for Live Automatic Sync */}
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-xs space-y-3">
                <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                  <Settings size={15} className="text-sky-400" />
                  Live Sync & Webhook Setup Steps (Permanent Integration)
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  Permanent live sync ke liye ye 3 variables aapko apne <strong>Render Dashboard</strong> (Environment tab) me ya server ki <code>.env</code> file me add karne hote hain:
                </p>
                <div className="rounded-lg border border-white/10 bg-black/40 p-3 space-y-2 font-mono text-[11px]">
                  <p><span className="text-sky-400">META_LEADS_ACCESS_TOKEN</span>=<span className="text-muted-foreground">EAA... (Facebook Page Access Token)</span></p>
                  <p><span className="text-sky-400">META_LEADS_VERIFY_TOKEN</span>=<span className="text-muted-foreground">any_custom_secret_passphrase</span></p>
                  <p><span className="text-sky-400">META_LEADS_APP_SECRET</span>=<span className="text-muted-foreground">meta_app_secret_from_app_dashboard</span></p>
                </div>
                <div className="space-y-1.5 text-muted-foreground">
                  <p>1. <strong>developers.facebook.com</strong> par jaakar apna Meta App kholein.</p>
                  <p>2. <strong>Webhooks</strong> me Callback URL daalein: <code>https://&lt;your-domain&gt;/api/webhooks/meta-leads</code> aur Verify Token me wahi password daalein jo aapne <code>META_LEADS_VERIFY_TOKEN</code> me set kiya hai.</p>
                  <p>3. <strong>leadgen</strong> field subscribe karein aur Graph API Explorer se Page Access Token generate karein.</p>
                  <p>4. Save karte hi status automatically <strong>"Live Webhook Active"</strong> ho jayega aur Meta API sync chalne lagega!</p>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setShowMetaConfigHelp(false)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold hover:bg-white/5"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Employee Lead Assignment Modal */}
      {assignModalLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900/95 p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                  <UserCheck size={16} className="text-sky-400" />
                  Assign Employees
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {assignModalLead.fullName} · {assignModalLead.phone}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalLead(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-white/10 hover:text-foreground"
              >
                <X size={16} />
              </button>
            </div>

            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                value={assignModalSearch}
                onChange={(e) => setAssignModalSearch(e.target.value)}
                placeholder="Search employee name…"
                className={`${fieldClass} pl-8`}
              />
            </div>

            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {staff
                .filter((person) =>
                  !assignModalSearch.trim() ||
                  person.name.toLowerCase().includes(assignModalSearch.trim().toLowerCase()) ||
                  person.role.toLowerCase().includes(assignModalSearch.trim().toLowerCase())
                )
                .map((person) => {
                  const checked = assignModalIds.includes(person._id);
                  return (
                    <label
                      key={person._id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs cursor-pointer transition ${
                        checked
                          ? "border-sky-500/40 bg-sky-500/10 text-foreground"
                          : "border-white/10 bg-white/[0.02] text-muted-foreground hover:bg-white/5"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setAssignModalIds((prev) =>
                              e.target.checked
                                ? Array.from(new Set([...prev, person._id]))
                                : prev.filter((id) => id !== person._id)
                            )
                          }
                          className="h-4 w-4 rounded accent-sky-500"
                        />
                        <span className="font-medium text-foreground truncate">{person.name}</span>
                      </span>
                      <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px]">
                        {person.role}
                      </span>
                    </label>
                  );
                })}
              {staff.length === 0 && (
                <p className="py-6 text-center text-xs text-muted-foreground">No active staff accounts found.</p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setAssignModalIds([])}
                className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
              >
                Clear all ({assignModalIds.length} selected)
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalLead(null)}
                  className="rounded-xl border border-white/15 px-3.5 py-2 text-xs font-semibold hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={assignModalBusy}
                  onClick={() => void saveAssignModal()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {assignModalBusy && <Loader2 size={13} className="animate-spin" />}
                  Save Assignees
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <LeadFormDetailsModal lead={detailLead} onClose={() => setDetailLead(null)} />
    </main>
  );
}

function Metric({
  label,
  value,
  hint,
  icon,
  tone = "blue",
}: {
  label: string;
  value?: number;
  hint: string;
  icon: React.ReactNode;
  tone?: "blue" | "amber" | "teal" | "indigo" | "green" | "purple";
}) {
  const tones = {
    blue: "text-sky-400",
    amber: "text-amber-400",
    teal: "text-teal-400",
    indigo: "text-indigo-400",
    green: "text-emerald-400",
    purple: "text-purple-400",
  };
  return (
    <div className={`${panelClass} p-3.5`}>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{label}</span>
        <span className={tones[tone]}>{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold text-foreground">{value ?? 0}</p>
      <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function Loading() {
  return (
    <p className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
      <Loader2 size={15} className="animate-spin" /> Loading…
    </p>
  );
}

function Pager({ page, totalPages, total, onPage }: { page: number; totalPages: number; total: number; onPage: (page: number) => void }) {
  return (
    <div className="flex items-center justify-between text-xs text-muted-foreground">
      <span>{total.toLocaleString("en-IN")} records</span>
      <div className="flex items-center gap-2">
        <button disabled={page <= 1} onClick={() => onPage(page - 1)} className="grid size-8 place-items-center rounded-lg border border-white/15 disabled:opacity-35" aria-label="Previous page">
          <ChevronLeft size={15} />
        </button>
        <span>Page {page} of {totalPages}</span>
        <button disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="grid size-8 place-items-center rounded-lg border border-white/15 disabled:opacity-35" aria-label="Next page">
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

function LeadCard({
  row,
  isAdmin,
  selected,
  onToggleSelect,
  onAssign,
  onViewDetails,
  expanded,
  onStatus,
  onHistory,
  children,
}: {
  row: Lead;
  isAdmin?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  onAssign?: () => void;
  onViewDetails?: () => void;
  expanded: boolean;
  onStatus: (status: Status) => void;
  onHistory: () => void;
  children?: React.ReactNode;
}) {
  const assignees = leadAssignees(row);
  return (
    <article
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("a, button, input, select, label")) return;
        onViewDetails?.();
      }}
      className={`${panelClass} cursor-pointer p-4 space-y-3 transition ${selected ? "border-sky-500/50 bg-sky-500/[0.04]" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-3">
          {onToggleSelect && (
            <input
              type="checkbox"
              aria-label={`Select ${row.fullName}`}
              checked={selected}
              onChange={onToggleSelect}
              className="mt-1 h-4 w-4 rounded border-white/20 bg-white/5 text-sky-500 accent-sky-500 focus:ring-sky-400 cursor-pointer"
            />
          )}
          <div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onViewDetails}
                className="font-semibold text-foreground hover:text-sky-400 hover:underline text-left"
              >
                {row.fullName}
              </button>
              {row.isDuplicate && (
                <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[10px] font-semibold text-purple-300">
                  Repeat x{row.duplicateCount || 2}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs">
              <a href={`tel:${row.phone}`} className="inline-flex items-center gap-1 text-sky-400">
                <Phone size={11} /> {row.phone}
              </a>
              {row.email && <span className="text-muted-foreground text-[11px]">{row.email}</span>}
            </div>
          </div>
        </div>
        <div className="text-right space-y-1">
          <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-muted-foreground">
            {sourceLabel(row.source)}
          </span>
          {assignees.length > 0 ? (
            <p className="text-[11px] text-muted-foreground">
              {assignees.map((u) => u.name).join(", ")}
            </p>
          ) : (
            <p className="text-[11px] text-amber-400/90 italic">Unassigned</p>
          )}
          {isAdmin && onAssign && (
            <button
              type="button"
              onClick={onAssign}
              className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500/20 transition"
            >
              {assignees.length ? "Edit Assignees" : "+ Assign Staff"}
            </button>
          )}
        </div>
      </div>

      {/* Project & Ad Badges */}
      <div className="flex flex-wrap gap-2 text-xs">
        {row.project ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 font-medium text-sky-300">
            <Building2 size={11} /> {row.project.name}
          </span>
        ) : (
          <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-muted-foreground">
            General Requirement
          </span>
        )}
        {row.providerCampaignName && (
          <span className="rounded-md border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-blue-300 font-medium">
            {row.providerCampaignName}
          </span>
        )}
        {row.budgetRange && (
          <span className="text-emerald-400 font-medium">Budget: {row.budgetRange}</span>
        )}
      </div>

      {/* Lead Custom Details (City, Plot Size, Site Visit, Requirements) */}
      <div className="space-y-1.5 rounded-xl border border-white/5 bg-white/[0.02] p-2.5 text-xs">
        {row.requirement ? (
          <p className="font-medium text-foreground">{row.requirement}</p>
        ) : (
          <p className="text-muted-foreground italic">No property requirements entered.</p>
        )}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          {row.preferredLocation && (
            <span>📍 City: <strong className="font-semibold text-foreground">{row.preferredLocation}</strong></span>
          )}
          {row.purchaseTimeline && (
            <span>📅 Visit: <strong className="font-semibold text-foreground">{row.purchaseTimeline}</strong></span>
          )}
          {row.propertyType && (
            <span>🏡 Type: <strong className="font-semibold text-foreground">{row.propertyType}</strong></span>
          )}
        </div>
      </div>

      {/* Status & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3">
        <select
          value={row.status}
          onChange={(e) => onStatus(e.target.value as Status)}
          className={`rounded-lg border px-2 py-1 text-xs font-medium outline-none ${statusItem(row.status).tone}`}
        >
          {STATUSES.map((item) => (
            <option key={item.value} value={item.value} className="bg-background text-foreground">
              {item.label}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5">
          {onViewDetails && (
            <button
              type="button"
              onClick={onViewDetails}
              className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-300"
            >
              Details
            </button>
          )}
          <a
            href={`https://wa.me/91${row.phone}?text=${encodeURIComponent(
              generateWhatsAppGreeting(row.fullName, row.project?.name)
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300"
          >
            <MessageCircle size={12} /> WhatsApp
          </a>
          <button
            onClick={onHistory}
            className="rounded-lg border border-white/15 px-2.5 py-1 text-xs hover:bg-white/5"
          >
            {expanded ? "Close" : "History"}
          </button>
        </div>
      </div>

      {expanded && <div className="border-t border-white/10 pt-3">{children}</div>}
    </article>
  );
}

function ActivityPanel({
  row,
  isAdmin,
  staff,
  activities,
  note,
  setNote,
  type,
  setType,
  onLog,
  onUpdate,
}: {
  row: Lead;
  isAdmin: boolean;
  staff: Staff[];
  activities: ActivityRow[];
  note: string;
  setNote: (value: string) => void;
  type: "CALL" | "WHATSAPP" | "NOTE";
  setType: (value: "CALL" | "WHATSAPP" | "NOTE") => void;
  onLog: () => void;
  onUpdate: (patch: Record<string, unknown>) => void;
}) {
  const [followUp, setFollowUp] = useState(dateTimeInputValue(row.nextFollowUpAt));
  const [assigneeIds, setAssigneeIds] = useState<string[]>(() => leadAssignees(row).map((u) => u._id));
  const [callingState, setCallingState] = useState<"IDLE" | "CONNECTING" | "STARTED">("IDLE");
  const [callDisposition, setCallDisposition] = useState("INTERESTED");

  useEffect(() => {
    setFollowUp(dateTimeInputValue(row.nextFollowUpAt));
    setAssigneeIds(leadAssignees(row).map((u) => u._id));
  }, [row._id, row.nextFollowUpAt, row.assignedTo?._id, row.assignedToIds?.join(",")]);

  async function handleCallNow() {
    setCallingState("CONNECTING");
    try {
      const response = await api.post(`/buyer-crm/admin/leads/${row._id}/call`);
      setCallingState("STARTED");
      toast.success(response.data.message || "Call started. Answer your phone to connect with the buyer.");
    } catch (err: any) {
      setCallingState("IDLE");
      toast.error(err?.response?.data?.error || "Could not start the call.");
    }
  }

  function handleSaveCallOutcome() {
    const logContent = `Call outcome: ${callDisposition.replace(/_/g, " ")}. ${note.trim() ? "Note: " + note.trim() : ""}`;
    setNote(logContent);
    setType("CALL");
    setTimeout(() => {
      onLog();
      setCallingState("IDLE");
      toast.success("Call outcome and disposition logged.");
    }, 100);
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(280px,1fr)_minmax(300px,1fr)]">
      <div>
        {/* Click to Call Telephony Bar */}
        <div className="mb-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                <Phone size={14} />
              </div>
              <div>
                <p className="text-xs font-semibold">{row.phone}</p>
                <p className="text-[10px] text-muted-foreground">
                  {callingState === "IDLE" ? "Call through Truvi website" : callingState === "CONNECTING" ? "Starting call…" : "Answer your phone, then record the outcome"}
                </p>
              </div>
            </div>
            {callingState !== "STARTED" ? (
              <button
                type="button"
                onClick={() => void handleCallNow()}
                disabled={callingState === "CONNECTING"}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-wait disabled:opacity-60 transition"
              >
                <Phone size={12} /> {callingState === "CONNECTING" ? "Starting…" : "Call Now"}
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <select
                  value={callDisposition}
                  onChange={(e) => setCallDisposition(e.target.value)}
                  className="rounded-lg border border-white/10 bg-background px-2 py-1 text-xs"
                >
                  <option value="INTERESTED">Interested</option>
                  <option value="SITE_VISIT_SCHEDULED">Visit Scheduled</option>
                  <option value="FOLLOW_UP_REQUIRED">Follow-up Required</option>
                  <option value="NOT_REACHABLE">Not Reachable</option>
                  <option value="BUSY">Busy</option>
                  <option value="INVALID_NUMBER">Invalid Number</option>
                  <option value="LOST">Lost</option>
                </select>
                <button
                  type="button"
                  onClick={handleSaveCallOutcome}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500 transition"
                >
                  Save Outcome
                </button>
                <button
                  type="button"
                  onClick={() => setCallingState("IDLE")}
                  className="rounded-lg border border-white/10 px-2 py-1 text-xs hover:bg-white/5"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Activity & Call History</h3>
        {activities.length ? (
          <ol className="max-h-52 space-y-2 overflow-y-auto pr-1">
            {activities.map((activity) => (
              <li key={activity._id} className="rounded-lg border border-white/10 bg-white/[0.015] p-2.5">
                <p className="text-xs font-semibold">
                  {activity.type.replace(/_/g, " ")} · {activity.actor ?? "System"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground whitespace-pre-wrap">{activity.content}</p>
                <p className="mt-1 text-[10px] text-muted-foreground">{dateTimeLabel(activity.createdAt)}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-muted-foreground">No follow-up notes recorded.</p>
        )}

        <div className="mt-3 flex gap-2">
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="rounded-lg border border-white/10 bg-background px-2 text-xs text-foreground">
            <option value="CALL">Call</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="NOTE">Note</option>
          </select>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={`${fieldClass} min-w-0`}
            placeholder="Outcome or next step…"
            maxLength={1200}
          />
          <button onClick={onLog} className="rounded-lg bg-sky-600 px-3 text-xs font-semibold text-white hover:bg-sky-500">
            Log
          </button>
        </div>
      </div>

      <div className="grid content-start gap-2 sm:grid-cols-2">
        <label className="text-xs text-muted-foreground">
          Next follow-up
          <input
            type="datetime-local"
            value={followUp}
            onChange={(e) => setFollowUp(e.target.value)}
            className={`${fieldClass} mt-1`}
          />
        </label>
        {isAdmin && (
          <div className="text-xs text-muted-foreground sm:col-span-2">
            <span>Assigned to ({assigneeIds.length} selected)</span>
            <div className="mt-1 flex flex-wrap gap-1.5 rounded-xl border border-white/10 bg-background/60 p-2 max-h-28 overflow-y-auto">
              {staff.map((person) => {
                const checked = assigneeIds.includes(person._id);
                return (
                  <button
                    key={person._id}
                    type="button"
                    onClick={() =>
                      setAssigneeIds((prev) =>
                        checked ? prev.filter((id) => id !== person._id) : [...prev, person._id]
                      )
                    }
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                      checked
                        ? "border-sky-400 bg-sky-500/20 text-sky-200"
                        : "border-white/10 bg-white/5 text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {checked ? "✓ " : ""}{person.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <button
          onClick={() =>
            onUpdate({
              nextFollowUpAt: followUp ? new Date(followUp).toISOString() : null,
              ...(isAdmin ? { assignedToIds: assigneeIds } : {}),
            })
          }
          className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold hover:bg-white/5 sm:col-span-2"
        >
          Save follow-up &amp; assignees
        </button>
        <div className="text-[10px] text-muted-foreground sm:col-span-2 space-y-1">
          <p>Consent: {row.contactConsent ? row.consentBasis || "Confirmed" : "Not confirmed"}</p>
          {row.providerFormId && <p>Meta Form ID: {row.providerFormId}</p>}
          {row.providerAdName && <p>Meta Ad: {row.providerAdName}</p>}
          {row.providerCampaignName && <p>Meta Campaign: {row.providerCampaignName}</p>}
        </div>
      </div>
    </div>
  );
}

function BuyerInterestDetails({ data }: { data: BuyerInterests | null }) {
  if (!data) return <p className="text-sm text-muted-foreground">No interest details available.</p>;
  const currency = (value: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
  const hasInterests = data.requirements.length + data.listingEnquiries.length + data.crmEnquiries.length > 0;
  if (!hasInterests) return <p className="text-sm text-muted-foreground">This buyer has no saved requirements or listing enquiries yet.</p>;

  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Broader requirements ({data.requirements.length})
        </h3>
        {data.requirements.length ? (
          <ul className="space-y-2">
            {data.requirements.map((item) => (
              <li key={item._id} className="rounded-xl border border-white/10 bg-background p-3">
                <p className="font-medium">{item.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.propertyType} · {item.location}, {item.city}</p>
                <p className="mt-1 text-xs">
                  Budget: {item.minBudget == null ? "up to " : `${currency(item.minBudget)} – `}{currency(item.maxBudget)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{item.purpose || "Purpose not recorded"} · {item.timeline} · {item.status}</p>
                {item.details && <p className="mt-2 whitespace-pre-wrap text-xs text-muted-foreground">{item.details}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No broader requirements.</p>
        )}
      </section>
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          App listing enquiries ({data.listingEnquiries.length})
        </h3>
        {data.listingEnquiries.length ? (
          <ul className="space-y-2">
            {data.listingEnquiries.map((item) => (
              <li key={item._id} className="rounded-xl border border-white/10 bg-background p-3">
                <p className="font-medium">{item.projectName || "Project listing"}{item.projectCity ? ` · ${item.projectCity}` : ""}</p>
                <p className="mt-1 text-xs text-muted-foreground">{item.stage.replace(/_/g, " ")}{item.budgetRange ? ` · ${item.budgetRange}` : ""}</p>
                {(item.requirement || item.purchasePurpose || item.purchaseTimeline) && (
                  <p className="mt-1 text-xs text-muted-foreground">{[item.requirement, item.purchasePurpose, item.purchaseTimeline].filter(Boolean).join(" · ")}</p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No listing enquiries.</p>
        )}
      </section>
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Team / ad enquiries ({data.crmEnquiries.length})
        </h3>
        {data.crmEnquiries.length ? (
          <ul className="space-y-2">
            {data.crmEnquiries.map((item) => (
              <li key={item._id} className="rounded-xl border border-white/10 bg-background p-3">
                <p className="font-medium">{item.projectName || item.preferredLocation || item.propertyType || "General enquiry"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{sourceLabel(item.source)} · {item.status}{item.budgetRange ? ` · ${item.budgetRange}` : ""}</p>
                {item.requirement && <p className="mt-1 text-xs text-muted-foreground">{item.requirement}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">No team or ad enquiries.</p>
        )}
      </section>
    </div>
  );
}
