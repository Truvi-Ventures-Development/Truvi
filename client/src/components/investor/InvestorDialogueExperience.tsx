import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight, LockKeyhole, MessageCircle,
  Plus, Send, ShieldCheck, Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import InvestorClubWorld from "@/components/investor/InvestorClubWorld";

type ProjectOption = {
  _id: string;
  name: string;
  city?: string | null;
};

type InvestorConversation = {
  _id: string;
  publicCode: string;
  investorName: string;
  topic: string;
  projectName?: string | null;
  status: "WAITING_OWNER" | "WAITING_INVESTOR" | "CLOSED";
  lastMessageAt: string;
};

type ConversationMessage = {
  _id: string;
  conversationId: string;
  senderType: "INVESTOR" | "OWNER";
  senderName: string;
  body: string;
  createdAt: string;
};

type Props = {
  projects: ProjectOption[];
  projectsLoaded: boolean;
};

const STORAGE_KEY = "truvi.investor.activeConversation";

const TOPICS = [
  { label: "I want to explore a Truvi project", value: "Explore a Truvi project" },
  { label: "I want to discuss investment opportunities", value: "Discuss investment opportunities" },
  { label: "I have land for a joint venture", value: "Land acquisition or joint venture" },
  { label: "I am exploring a funding partnership", value: "Funding or development partnership" },
  { label: "I want to understand the project structure", value: "Understand the project structure" },
  { label: "I would like a private meeting", value: "Arrange a private meeting" },
] as const;

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit" }).format(date);
}

export default function InvestorDialogueExperience({ projects, projectsLoaded }: Props) {
  const [mode, setMode] = useState<"INTRO" | "DETAILS" | "CHAT">("INTRO");
  const [topic, setTopic] = useState<string>(TOPICS[0].value);
  const [projectId, setProjectId] = useState("");
  const [investorName, setInvestorName] = useState("");
  const [investorEmail, setInvestorEmail] = useState("");
  const [investorPhone, setInvestorPhone] = useState("");
  const [investorCity, setInvestorCity] = useState("");
  const [profession, setProfession] = useState("");
  const [investmentExperience, setInvestmentExperience] = useState("");
  const [preferredGeography, setPreferredGeography] = useState("");
  const [indicativeCapacity, setIndicativeCapacity] = useState("");
  const [preferredHorizon, setPreferredHorizon] = useState("");
  const [preferredContactTime, setPreferredContactTime] = useState("");
  const [firstMessage, setFirstMessage] = useState("");
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [conversation, setConversation] = useState<InvestorConversation | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [compose, setCompose] = useState("");
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const refreshConversation = useCallback(async (id: string, quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const response = await api.get("/investor-conversations/" + id + "/messages", { withCredentials: true });
      setConversation(response.data.conversation);
      setMessages(response.data.messages || []);
      setLastUpdated(new Date());
      setError("");
      return true;
    } catch (cause) {
      const failure = cause as { response?: { status?: number; data?: { error?: string } } };
      if (failure.response?.status === 404) {
        localStorage.removeItem(STORAGE_KEY);
        setConversation(null);
        setMessages([]);
        setMode("INTRO");
      } else if (!quiet) {
        setError(failure.response?.data?.error || "We couldn't reconnect to this conversation. Please retry.");
      }
      return false;
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const savedId = localStorage.getItem(STORAGE_KEY);
    if (!savedId) return;
    void refreshConversation(savedId).then((ok) => {
      if (ok) setMode("CHAT");
    });
  }, [refreshConversation]);

  useEffect(() => {
    if (mode !== "CHAT" || !conversation?._id) return;
    const timer = window.setInterval(() => {
      void refreshConversation(conversation._id, true);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [mode, conversation?._id, refreshConversation]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, mode]);

  const startConversation = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (!privacyAccepted) {
      setError("Please acknowledge the Privacy Policy before starting the conversation.");
      return;
    }
    setStarting(true);
    try {
      const response = await api.post("/investor-conversations", {
        investorName,
        investorEmail,
        investorPhone,
        investorCity,
        profession,
        investmentExperience,
        preferredGeography,
        indicativeCapacity,
        preferredHorizon,
        preferredContactTime,
        topic,
        projectId: projectId || null,
        firstMessage,
        privacyNoticeAcknowledged: true,
      }, { withCredentials: true });
      const next = response.data.conversation as InvestorConversation;
      localStorage.setItem(STORAGE_KEY, next._id);
      setConversation(next);
      setMode("CHAT");
      await refreshConversation(next._id, true);
    } catch (cause) {
      const failure = cause as { response?: { status?: number; data?: { error?: string } }; message?: string };
      setError(failure.response?.data?.error || failure.message || "We couldn't start your conversation. Please try again.");
    } finally {
      setStarting(false);
    }
  };

  const sendMessage = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!conversation || !compose.trim() || sending || conversation.status === "CLOSED") return;
    const body = compose.trim();
    setSending(true);
    setError("");
    setCompose("");
    try {
      const response = await api.post("/investor-conversations/" + conversation._id + "/messages", { body }, { withCredentials: true });
      setMessages((current) => [...current.filter((message) => message._id !== response.data.message._id), response.data.message]);
      setConversation(response.data.conversation);
      setLastUpdated(new Date());
    } catch (cause) {
      setCompose(body);
      const failure = cause as { response?: { data?: { error?: string } }; message?: string };
      setError(failure.response?.data?.error || failure.message || "Your message could not be sent. Please retry.");
    } finally {
      setSending(false);
    }
  };

  const startNewConversation = () => {
    localStorage.removeItem(STORAGE_KEY);
    setConversation(null);
    setMessages([]);
    setMode("INTRO");
    setTopic(TOPICS[0].value);
    setProjectId("");
    setInvestorName("");
    setInvestorEmail("");
    setInvestorPhone("");
    setInvestorCity("");
    setProfession("");
    setInvestmentExperience("");
    setPreferredGeography("");
    setIndicativeCapacity("");
    setPreferredHorizon("");
    setPreferredContactTime("");
    setFirstMessage("");
    setPrivacyAccepted(false);
    setError("");
  };

  const ownerLine = mode === "INTRO"
    ? "Welcome to the Truvi Investor Club. Explore the space and meet the people who can help you take the conversation forward."
    : "Good. Let's make this conversation useful. Choose a project if you have one in mind, then tell me a little about what you'd like to discuss.";

  return (
    <section id="register" className="scroll-mt-24 bg-[#061323] px-4 py-12 text-white sm:px-7 sm:py-16 lg:px-10 lg:py-20">
      <div className="mx-auto mb-8 max-w-7xl">
        <p className="text-[11px] font-semibold uppercase tracking-[.24em] text-[#60a5fa]">Investor interest</p>
        <h2 className="mt-3 font-display text-3xl font-medium leading-tight tracking-[-.035em] text-white sm:text-4xl">Become part of the Truvi Investor Network.</h2>
        <p className="mt-3 max-w-3xl text-sm leading-7 text-white/60 sm:text-base">Register your interest to receive information about our real estate investment ecosystem, upcoming opportunities, and investor network.</p>
      </div>
      <div className="mx-auto max-w-7xl overflow-hidden rounded-[2rem] border border-white/10 bg-[#08182a] shadow-[0_35px_100px_-45px_rgba(0,0,0,.85)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full border border-[#60a5fa]/35 bg-[#2563eb]/15 text-[#93c5fd]"><MessageCircle size={19} /></span>
            <div>
              <p className="text-sm font-semibold text-white">TRUVI · Investor Club</p>
              <p className="text-[9px] font-semibold uppercase tracking-[.19em] text-white/40">Private investor conversation</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[.07] px-3 py-1.5 text-[10px] text-emerald-200">
            <LockKeyhole size={12} /> Private & secure
          </div>
        </div>

        {mode !== "CHAT" && <InvestorClubWorld onStartConversation={(nextTopic) => { setTopic(nextTopic); setMode("DETAILS"); }} />}

        <div className="relative z-10 -mt-2 px-3 pb-4 sm:px-6 sm:pb-7">
          <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#0b1b30]/95 shadow-2xl backdrop-blur-xl sm:rounded-3xl">
            <div className="flex items-center gap-2 border-b border-white/10 bg-white/[.035] px-4 py-3 sm:px-6">
              <span className="rounded-md bg-[#2563eb] px-3 py-1.5 text-[9px] font-bold uppercase tracking-[.15em] text-white">Truvi Owner</span>
              <span className="text-[10px] text-white/40">{mode === "CHAT" ? conversation?.publicCode : "A guided introduction"}</span>
              {mode === "CHAT" && conversation && (
                <span className={"ml-auto inline-flex items-center gap-1.5 text-[10px] " + (conversation.status === "WAITING_OWNER" ? "text-amber-200" : conversation.status === "CLOSED" ? "text-white/40" : "text-emerald-200")}>
                  <span className={"size-1.5 rounded-full " + (conversation.status === "WAITING_OWNER" ? "bg-amber-300" : conversation.status === "CLOSED" ? "bg-white/30" : "bg-emerald-400")} />
                  {conversation.status === "WAITING_OWNER" ? "Waiting for owner reply" : conversation.status === "WAITING_INVESTOR" ? "Owner has replied" : "Conversation closed"}
                </span>
              )}
            </div>

            {mode === "CHAT" && conversation ? (
              <div className="grid min-h-[510px] lg:grid-cols-[minmax(0,1fr)_270px]">
                <div className="flex min-h-[510px] flex-col">
                  <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-6" aria-live="polite">
                    {messages.map((message) => {
                      const investor = message.senderType === "INVESTOR";
                      return (
                        <div key={message._id} className={"flex " + (investor ? "justify-end" : "justify-start")}>
                          <div className={"max-w-[88%] sm:max-w-[78%] " + (investor ? "items-end" : "items-start")}>
                            <p className={"mb-1 px-1 text-[9px] font-semibold uppercase tracking-[.13em] " + (investor ? "text-right text-[#93c5fd]" : "text-[#9db5ce]")}>{investor ? "You" : "Truvi Owner"} · {formatTime(message.createdAt)}</p>
                            <div className={"rounded-2xl px-4 py-3 text-sm leading-6 shadow-lg " + (investor ? "rounded-br-sm border border-[#60a5fa]/25 bg-[#1d4ed8]/25 text-white" : "rounded-bl-sm border border-white/10 bg-white/[.07] text-white/90")}>{message.body}</div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={bottomRef} />
                    {loading && messages.length === 0 && <p className="text-center text-xs text-white/45">Reconnecting to your private conversation…</p>}
                  </div>
                  {error && <p role="alert" className="mx-4 mb-2 rounded-xl border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-200 sm:mx-6">{error}</p>}
                  <form onSubmit={sendMessage} className="border-t border-white/10 bg-black/10 p-3 sm:p-4">
                    {conversation.status === "CLOSED" ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-white/55">This conversation has been closed by Truvi.</p>
                        <button type="button" onClick={startNewConversation} className="rounded-full bg-[#2563eb] px-4 py-2 text-xs font-semibold text-white">Start a new conversation</button>
                      </div>
                    ) : (
                      <div className="flex items-end gap-2">
                        <textarea value={compose} onChange={(event) => setCompose(event.target.value)} rows={2} maxLength={2000} placeholder="Write your message to the Truvi owner…" className="min-h-[50px] flex-1 resize-y rounded-2xl border border-white/15 bg-[#071426] px-4 py-3 text-sm text-white outline-none placeholder:text-white/35 focus:border-[#60a5fa]/60" />
                        <button type="submit" disabled={sending || !compose.trim()} className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#2563eb] text-white transition hover:bg-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-40" aria-label="Send message">
                          <Send size={18} />
                        </button>
                      </div>
                    )}
                    <p className="mt-2 px-1 text-[9px] leading-4 text-white/35">Your messages are stored privately in this conversation. Replies from Truvi appear here automatically.</p>
                  </form>
                </div>
                <aside className="hidden border-l border-white/10 bg-white/[.025] p-5 lg:block">
                  <p className="text-[9px] font-semibold uppercase tracking-[.18em] text-white/40">Conversation details</p>
                  <p className="mt-4 text-sm font-semibold text-white">{conversation.publicCode}</p>
                  <p className="mt-1 text-xs leading-5 text-white/50">{conversation.topic}</p>
                  {conversation.projectName && <p className="mt-4 rounded-xl border border-white/10 bg-white/[.04] p-3 text-xs text-white/70">Project · {conversation.projectName}</p>}
                  <div className="mt-6 rounded-xl border border-[#60a5fa]/20 bg-[#2563eb]/10 p-3">
                    <p className="text-xs font-semibold text-[#bfdbfe]">Owner replies</p>
                    <p className="mt-2 text-[10px] leading-5 text-white/55">This thread is connected to Truvi's private owner inbox. New replies are checked automatically every few seconds.</p>
                  </div>
                  <button onClick={startNewConversation} className="mt-6 inline-flex items-center gap-2 text-xs text-white/45 transition hover:text-white"><Plus size={14} /> Start another conversation</button>
                  {lastUpdated && <p className="mt-5 text-[9px] text-white/30">Updated {formatTime(lastUpdated.toISOString())}</p>}
                </aside>
              </div>
            ) : (
              <div className="p-4 sm:p-6 lg:p-8">
                <div className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#2563eb]/20 text-[#93c5fd]"><Sparkles size={15} /></span>
                  <motion.div key={mode + topic} initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl rounded-2xl rounded-tl-sm border border-white/10 bg-white/[.07] px-4 py-3 text-sm leading-6 text-white/90 sm:px-5 sm:py-4">
                    {mode === "INTRO" ? ownerLine : "Thank you for sharing that. Let's get a few details so the owner can reply to you in this same private conversation."}
                  </motion.div>
                </div>

                {mode === "INTRO" ? (
                  <div className="mt-6 pl-0 sm:pl-11">
                    <div className="rounded-2xl border border-[#d7ad69]/20 bg-[#d7ad69]/[.06] px-4 py-4">
                      <p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#e5c58c]">Explore the club</p>
                      <p className="mt-2 text-sm leading-6 text-white/75">Move through the Investor Club, approach a person or venue, and press <b className="text-white">E</b> to interact. You can also tap any character or venue marker. Each conversation is routed to the right Truvi team.</p>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={startConversation} className="mt-6 grid gap-5 lg:grid-cols-[.78fr_1.22fr]">
                    <div className="space-y-4 pl-0 sm:pl-11">
                      <div className="rounded-2xl border border-[#60a5fa]/20 bg-[#2563eb]/10 p-4">
                        <p className="text-[9px] font-semibold uppercase tracking-[.18em] text-[#93c5fd]">Your selected topic</p>
                        <p className="mt-2 text-sm font-semibold text-white">{topic}</p>
                        <button type="button" onClick={() => setMode("INTRO")} className="mt-3 text-[10px] text-[#bfdbfe] underline underline-offset-4">Change topic</button>
                      </div>
                      <label className="block text-xs text-white/65">
                        Project (optional)
                        <select value={projectId} onChange={(event) => setProjectId(event.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none focus:border-[#60a5fa]/60">
                          <option value="">{projectsLoaded ? "General discussion / not sure yet" : "Loading approved projects…"}</option>
                          {projects.map((project) => <option key={project._id} value={project._id}>{project.name}{project.city ? " · " + project.city : ""}</option>)}
                        </select>
                      </label>
                      <div className="rounded-xl border border-white/10 bg-white/[.035] p-4">
                        <p className="flex items-center gap-2 text-xs font-semibold text-[#bfdbfe]"><ShieldCheck size={15} /> Private owner inbox</p>
                        <p className="mt-2 text-[10px] leading-5 text-white/50">Your first message opens a private thread. Only authorised Truvi admins can read and reply to this conversation.</p>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-xs text-white/65">Your name *
                          <input required maxLength={120} autoComplete="name" value={investorName} onChange={(event) => setInvestorName(event.target.value)} placeholder="Full name" className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#60a5fa]/60" />
                        </label>
                        <label className="block text-xs text-white/65">Mobile number *
                          <input required maxLength={20} autoComplete="tel" value={investorPhone} onChange={(event) => setInvestorPhone(event.target.value)} placeholder="+91 98765 43210" className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#60a5fa]/60" />
                        </label>
                        <label className="block text-xs text-white/65 sm:col-span-2">Email address *
                          <input required type="email" maxLength={254} autoComplete="email" value={investorEmail} onChange={(event) => setInvestorEmail(event.target.value)} placeholder="name@example.com" className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#60a5fa]/60" />
                        </label>
                        <label className="block text-xs text-white/65">City <span className="text-white/35">(optional)</span>
                          <input maxLength={120} autoComplete="address-level2" value={investorCity} onChange={(event) => setInvestorCity(event.target.value)} placeholder="Your city" className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#60a5fa]/60" />
                        </label>
                        <label className="block text-xs text-white/65">Profession / business <span className="text-white/35">(optional)</span>
                          <input maxLength={120} autoComplete="organization-title" value={profession} onChange={(event) => setProfession(event.target.value)} placeholder="Profession or business" className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#60a5fa]/60" />
                        </label>
                        <label className="block text-xs text-white/65">Investment experience <span className="text-white/35">(optional)</span>
                          <select value={investmentExperience} onChange={(event) => setInvestmentExperience(event.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none focus:border-[#60a5fa]/60">
                            <option value="">Select experience</option><option>New to real estate investing</option><option>Some experience</option><option>Experienced investor</option><option>Prefer to discuss</option>
                          </select>
                        </label>
                        <label className="block text-xs text-white/65">Preferred investment geography <span className="text-white/35">(optional)</span>
                          <input maxLength={160} value={preferredGeography} onChange={(event) => setPreferredGeography(event.target.value)} placeholder="Cities, states or regions" className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-[#60a5fa]/60" />
                        </label>
                        <label className="block text-xs text-white/65">Indicative investment capacity <span className="text-white/35">(optional)</span>
                          <select value={indicativeCapacity} onChange={(event) => setIndicativeCapacity(event.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none focus:border-[#60a5fa]/60">
                            <option value="">Prefer not to say</option><option>Below ₹25 lakh</option><option>₹25–50 lakh</option><option>₹50 lakh–₹1 crore</option><option>₹1–5 crore</option><option>Above ₹5 crore</option><option>Prefer to discuss</option>
                          </select>
                        </label>
                        <label className="block text-xs text-white/65">Preferred investment horizon <span className="text-white/35">(optional)</span>
                          <select value={preferredHorizon} onChange={(event) => setPreferredHorizon(event.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none focus:border-[#60a5fa]/60">
                            <option value="">Select a horizon</option><option>Under 1 year</option><option>1–3 years</option><option>3–5 years</option><option>Over 5 years</option><option>Not decided</option>
                          </select>
                        </label>
                        <label className="block text-xs text-white/65 sm:col-span-2">Preferred contact time <span className="text-white/35">(optional)</span>
                          <select value={preferredContactTime} onChange={(event) => setPreferredContactTime(event.target.value)} className="mt-2 w-full rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm text-white outline-none focus:border-[#60a5fa]/60">
                            <option value="">No preference</option><option>Morning</option><option>Afternoon</option><option>Evening</option>
                          </select>
                        </label>
                      </div>
                      <label className="block text-xs text-white/65">Your first message to the owner *
                        <textarea required rows={3} maxLength={2000} value={firstMessage} onChange={(event) => setFirstMessage(event.target.value)} placeholder="Tell the owner what you would like to understand or discuss…" className="mt-2 w-full resize-y rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm leading-6 text-white outline-none placeholder:text-white/30 focus:border-[#60a5fa]/60" />
                      </label>
                      <label className="flex items-start gap-3 text-[10px] leading-5 text-white/50">
                        <input type="checkbox" required checked={privacyAccepted} onChange={(event) => setPrivacyAccepted(event.target.checked)} className="mt-1 size-4 shrink-0 accent-[#3b82f6]" />
                        <span>I acknowledge the <Link className="text-[#93c5fd] underline" to="/privacy-policy">Privacy Policy</Link> and consent to Truvi using these details to respond to this conversation and investor-interest enquiry.</span>
                      </label>
                      <p className="text-[9px] leading-5 text-white/40">Submitting this form only registers your interest. It does not constitute an offer, investment application, allotment, or commitment. Any investment, where legally permitted, will be subject to eligibility checks, applicable regulatory requirements, disclosures, and definitive documentation.</p>
                      {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-3 py-2 text-xs text-rose-200">{error}</p>}
                      <div className="flex flex-wrap items-center gap-3">
                        <button type="button" onClick={() => setMode("INTRO")} className="rounded-full border border-white/15 px-5 py-3 text-xs font-semibold text-white/65 transition hover:bg-white/5">Back</button>
                        <button type="submit" disabled={starting} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#2563eb] px-6 py-3 text-xs font-semibold text-white transition hover:bg-[#1d4ed8] disabled:cursor-not-allowed disabled:opacity-50">
                          {starting ? "Opening private chat…" : "Enter the conversation"} <ArrowRight size={15} />
                        </button>
                      </div>
                      <p className="text-[9px] leading-4 text-white/30">Discussion only. No investment offer or commitment is created by starting a chat.</p>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
