import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight, ChevronRight, LockKeyhole, MessageCircle,
  Plus, Send, ShieldCheck, Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";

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

function OwnerScene() {
  return (
    <div className="relative h-[310px] overflow-hidden border-b border-white/10 sm:h-[390px] lg:h-[440px]">
      <svg viewBox="0 0 1440 520" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Illustrated Truvi owner welcoming an investor into a real-estate consultation lounge" className="absolute inset-0 h-full w-full">
        <defs>
          <linearGradient id="truviSceneSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0b2544" />
            <stop offset=".6" stopColor="#284d78" />
            <stop offset="1" stopColor="#e0a16e" />
          </linearGradient>
          <linearGradient id="truviSceneGlass" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8db8d8" stopOpacity=".14" />
            <stop offset="1" stopColor="#08192d" stopOpacity=".92" />
          </linearGradient>
          <linearGradient id="truviSceneDesk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#344e6b" />
            <stop offset="1" stopColor="#101f34" />
          </linearGradient>
          <linearGradient id="truviSceneSuit" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#253f61" />
            <stop offset="1" stopColor="#071326" />
          </linearGradient>
          <filter id="truviSceneGlow"><feGaussianBlur stdDeviation="18" /></filter>
          <pattern id="truviWindowGrid" width="54" height="45" patternUnits="userSpaceOnUse">
            <path d="M0 0H54M0 0V45" stroke="#9fc5e4" strokeOpacity=".18" strokeWidth="2" />
            <rect x="8" y="8" width="30" height="22" fill="#f6c88f" opacity=".17" />
          </pattern>
        </defs>
        <rect width="1440" height="520" fill="#071426" />
        <rect width="1440" height="380" fill="url(#truviSceneSky)" />
        <circle cx="410" cy="250" r="125" fill="#f8b77c" opacity=".18" filter="url(#truviSceneGlow)" />
        <rect x="55" y="28" width="1310" height="350" rx="12" fill="url(#truviSceneGlass)" stroke="#9bc0e0" strokeOpacity=".3" strokeWidth="4" />
        <rect x="55" y="28" width="1310" height="350" fill="url(#truviWindowGrid)" opacity=".75" />
        <g fill="#0b1b31" opacity=".94">
          <path d="M55 320V205h75v-65h78v180Z" />
          <path d="M175 320V164h50v-84h92v240Z" />
          <path d="M305 320V210h64V115h76v205Z" />
          <path d="M420 320V165h54V95h93v225Z" />
          <path d="M555 320V212h50V125h90v195Z" />
          <path d="M680 320V182h68V65h95v255Z" />
          <path d="M832 320V220h50v-92h74v192Z" />
          <path d="M940 320V165h65V88h93v232Z" />
          <path d="M1090 320V212h56v-118h102v226Z" />
          <path d="M1240 320V180h55v-60h70v200Z" />
        </g>
        <g fill="#a8c9e6" opacity=".35">
          {Array.from({ length: 60 }, (_, i) => <rect key={i} x={80 + (i % 12) * 103} y={150 + Math.floor(i / 12) * 34} width="20" height="12" rx="2" />)}
        </g>
        <path d="M0 373H1440V520H0Z" fill="#0a1829" />
        <path d="M0 388C280 360 490 405 720 383S1170 363 1440 394V520H0Z" fill="#142a43" opacity=".8" />
        <g opacity=".75">
          <path d="M70 35V375M690 28V375M1364 28V375" stroke="#9db9d4" strokeOpacity=".25" strokeWidth="5" />
          <path d="M40 374H1400" stroke="#d6e4f0" strokeOpacity=".25" strokeWidth="3" />
        </g>
        <g transform="translate(95 210)">
          <path d="M0 125V55l30-20 12-40 25 16 18-25 22 22 22-8 16 30 20 14v81Z" fill="#102c29" />
          <path d="M31 125Q44 56 91 24Q128 5 157 125" fill="#1a5549" />
          <path d="M55 125Q68 56 96 43Q119 31 137 125" fill="#26705d" />
          <path d="M82 125V90" stroke="#b58d65" strokeWidth="8" />
          <path d="M12 126H178" stroke="#8b7058" strokeWidth="10" />
        </g>
        <g transform="translate(0 0)">
          <path d="M0 425Q360 400 700 420T1440 410V520H0Z" fill="url(#truviSceneDesk)" />
          <path d="M0 424Q360 398 700 419T1440 408" fill="none" stroke="#8eb6d8" strokeOpacity=".4" strokeWidth="3" />
          <path d="M320 465H865l80 35H245Z" fill="#091729" stroke="#91a8be" strokeOpacity=".25" strokeWidth="2" />
          <path d="M405 457l155-21 150 21-155 17Z" fill="#bac7d0" opacity=".8" />
          <path d="M430 454l120-16 122 16-120 13Z" fill="#47735c" opacity=".75" />
          <path d="M450 452l27-8 28 8-29 4Z" fill="#d8e7cf" />
          <rect x="1020" y="436" width="170" height="7" rx="3" fill="#d4a46f" opacity=".5" />
          <path d="M1115 435v-40h3v40" stroke="#c1a17a" strokeWidth="4" />
          <path d="M1103 395q13-22 27 0" fill="#336f62" />
        </g>
        <motion.g animate={{ y: [0, -3, 0] }} transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}>
          <g transform="translate(950 8)">
            <ellipse cx="270" cy="486" rx="190" ry="21" fill="#020912" opacity=".55" />
            <path d="M128 220Q122 161 168 142Q214 125 285 139Q365 148 390 226L409 472H82Z" fill="url(#truviSceneSuit)" stroke="#5e7896" strokeWidth="3" />
            <path d="M214 172L253 152 302 171 279 246 238 246Z" fill="#eef3f6" />
            <path d="M213 176L243 205 229 293 195 259Z" fill="#152b46" />
            <path d="M299 176L267 205 282 293 320 252Z" fill="#152b46" />
            <path d="M245 201l22 0-6 31-9 17-13-18Z" fill="#3d73ad" />
            <path d="M246 132v-28h56v32" fill="#b77f61" />
            <path d="M206 67Q207 15 269 15Q334 16 337 83L325 151Q309 186 270 184Q229 180 212 142Z" fill="#b97856" />
            <path d="M204 88Q185 32 231 9Q261-7 307 9Q351 24 345 83Q326 63 317 46Q284 69 234 64Q220 64 204 88Z" fill="#172033" />
            <path d="M207 96Q187 70 195 51Q200 35 212 39" fill="#172033" />
            <path d="M331 89Q354 67 347 46" stroke="#172033" strokeWidth="13" strokeLinecap="round" />
            <path d="M237 101q9-6 19 0M289 101q10-6 20 0" stroke="#172033" strokeWidth="5" strokeLinecap="round" />
            <path d="M239 116q8 8 16 0M293 116q8 8 16 0" stroke="#172033" strokeWidth="4" strokeLinecap="round" />
            <path d="M263 116q-8 20 5 22" fill="none" stroke="#8b4f3f" strokeWidth="3" strokeLinecap="round" />
            <path d="M247 150Q272 166 298 148" fill="none" stroke="#753d36" strokeWidth="5" strokeLinecap="round" />
            <path d="M203 188Q164 202 147 254L120 352Q118 371 136 375Q155 378 165 360L225 271" fill="#b97856" />
            <path d="M330 190Q372 203 386 257L413 334Q421 354 405 363Q389 371 379 351L337 278" fill="#b97856" />
            <path d="M121 362Q110 377 127 385L151 387Q165 383 164 368" fill="#b97856" />
            <path d="M385 350Q393 373 416 371Q435 364 423 346" fill="#b97856" />
            <path d="M182 231Q155 244 135 302" fill="none" stroke="#6483a6" strokeWidth="3" opacity=".8" />
            <path d="M348 233Q371 250 390 308" fill="none" stroke="#6483a6" strokeWidth="3" opacity=".8" />
          </g>
        </motion.g>
      </svg>
      <div className="absolute inset-0 bg-gradient-to-r from-[#061323]/35 via-transparent to-[#061323]/10" />
      <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/15 bg-[#08182b]/70 px-3 py-2 text-[9px] font-semibold uppercase tracking-[.2em] text-white/70 backdrop-blur-lg sm:left-8 sm:top-7">
        <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,.75)]" />
        The Truvi consultation lounge
      </div>
      <div className="absolute bottom-5 left-5 max-w-xs text-xs leading-5 text-white/65 sm:bottom-8 sm:left-8">
        A private space to explore projects, ask questions and speak with Truvi.
      </div>
    </div>
  );
}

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
    setFirstMessage("");
    setPrivacyAccepted(false);
    setError("");
  };

  const ownerLine = mode === "INTRO"
    ? "Welcome to Truvi Ventures. Tell me what you are exploring, and we'll take it one step at a time."
    : "Good. Let's make this conversation useful. Choose a project if you have one in mind, then tell me a little about what you'd like to discuss.";

  return (
    <section id="register" className="scroll-mt-24 bg-[#061323] px-4 py-12 text-white sm:px-7 sm:py-16 lg:px-10 lg:py-20">
      <div className="mx-auto max-w-7xl overflow-hidden rounded-[2rem] border border-white/10 bg-[#08182a] shadow-[0_35px_100px_-45px_rgba(0,0,0,.85)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-7">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full border border-[#60a5fa]/35 bg-[#2563eb]/15 text-[#93c5fd]"><MessageCircle size={19} /></span>
            <div>
              <p className="text-sm font-semibold text-white">TRUVI · Owner's Room</p>
              <p className="text-[9px] font-semibold uppercase tracking-[.19em] text-white/40">Private investor conversation</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[.07] px-3 py-1.5 text-[10px] text-emerald-200">
            <LockKeyhole size={12} /> Private & secure
          </div>
        </div>

        <OwnerScene />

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
                    <p className="mb-3 text-[9px] font-semibold uppercase tracking-[.18em] text-white/40">Choose your conversation</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {TOPICS.map((item, index) => (
                        <motion.button key={item.value} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * .035 }} onClick={() => { setTopic(item.value); setMode("DETAILS"); }} className="group flex min-h-14 items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.035] px-4 py-3 text-left text-xs font-medium text-white/80 transition hover:border-[#60a5fa]/45 hover:bg-[#2563eb]/10 hover:text-white">
                          <span>{item.label}</span><ChevronRight size={15} className="shrink-0 text-[#60a5fa] transition group-hover:translate-x-1" />
                        </motion.button>
                      ))}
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
                      </div>
                      <label className="block text-xs text-white/65">Your first message to the owner *
                        <textarea required rows={3} maxLength={2000} value={firstMessage} onChange={(event) => setFirstMessage(event.target.value)} placeholder="Tell the owner what you would like to understand or discuss…" className="mt-2 w-full resize-y rounded-xl border border-white/15 bg-[#071426] px-3 py-3 text-sm leading-6 text-white outline-none placeholder:text-white/30 focus:border-[#60a5fa]/60" />
                      </label>
                      <label className="flex items-start gap-3 text-[10px] leading-5 text-white/50">
                        <input type="checkbox" required checked={privacyAccepted} onChange={(event) => setPrivacyAccepted(event.target.checked)} className="mt-1 size-4 shrink-0 accent-[#3b82f6]" />
                        <span>I acknowledge the <Link className="text-[#93c5fd] underline" to="/privacy-policy">Privacy Policy</Link> and consent to Truvi using these details to respond to this conversation.</span>
                      </label>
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
