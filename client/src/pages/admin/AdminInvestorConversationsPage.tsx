import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Check, Clock3, MessageCircle, MessageSquare,
  Phone, RefreshCw, Send, ShieldCheck, X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useSocketEvent } from "@/lib/socket";

type Conversation = {
  _id: string;
  publicCode: string;
  investorName: string;
  investorEmail: string;
  investorPhone: string;
  investorCity?: string | null;
  profession?: string | null;
  investmentExperience?: string | null;
  preferredGeography?: string | null;
  indicativeCapacity?: string | null;
  preferredHorizon?: string | null;
  preferredContactTime?: string | null;
  topic: string;
  projectName?: string | null;
  status: "WAITING_OWNER" | "WAITING_INVESTOR" | "CLOSED";
  lastMessagePreview: string;
  unreadOwnerCount: number;
  unreadInvestorCount: number;
  lastMessageAt: string;
  createdAt: string;
};

type ConversationMessage = {
  _id: string;
  conversationId: string;
  senderType: "INVESTOR" | "OWNER";
  senderName: string;
  body: string;
  createdAt: string;
};

function dateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
}

function timeOnly(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit" }).format(date);
}

function statusLabel(status: Conversation["status"]) {
  if (status === "WAITING_OWNER") return "Your reply needed";
  if (status === "WAITING_INVESTOR") return "Awaiting investor";
  return "Closed";
}

export default function AdminInvestorConversationsPage() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [compose, setCompose] = useState("");
  const [loading, setLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const response = await api.get("/investor-conversations/admin");
      setConversations(response.data.conversations || []);
      setError("");
    } catch (cause) {
      const failure = cause as { response?: { data?: { error?: string } }; message?: string };
      setError(failure.response?.data?.error || failure.message || "Unable to load investor conversations.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, []);

  const loadThread = useCallback(async (id: string, quiet = false) => {
    if (!quiet) setThreadLoading(true);
    try {
      const response = await api.get("/investor-conversations/admin/" + id + "/messages");
      setMessages(response.data.messages || []);
      setConversations((current) => current.map((item) => item._id === id ? response.data.conversation : item));
    } catch (cause) {
      const failure = cause as { response?: { data?: { error?: string } }; message?: string };
      if (!quiet) toast.error(failure.response?.data?.error || failure.message || "Unable to load this conversation.");
    } finally {
      if (!quiet) setThreadLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
    const timer = window.setInterval(() => void loadConversations(true), 6500);
    return () => window.clearInterval(timer);
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    void loadThread(activeId);
    const timer = window.setInterval(() => void loadThread(activeId, true), 4500);
    return () => window.clearInterval(timer);
  }, [activeId, loadThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  useSocketEvent<{ id?: string; conversationId?: string }>("investor-conversation:new", () => {
    void loadConversations(true);
    toast.info("New investor conversation received");
  });

  useSocketEvent<{ conversationId?: string }>("investor-conversation:message", (event) => {
    void loadConversations(true);
    if (event.conversationId && event.conversationId === activeId) {
      void loadThread(activeId, true);
    } else if (event.conversationId) {
      toast.info("New message in an investor conversation");
    }
  });

  const filtered = conversations.filter((item) => {
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return [item.investorName, item.investorEmail, item.investorPhone, item.publicCode, item.projectName, item.topic]
      .some((value) => (value || "").toLowerCase().includes(query));
  });

  const active = conversations.find((item) => item._id === activeId) || null;
  const investorPreferences = active ? [
    { label: "City", value: active.investorCity },
    { label: "Profession / business", value: active.profession },
    { label: "Investment experience", value: active.investmentExperience },
    { label: "Preferred geography", value: active.preferredGeography },
    { label: "Indicative capacity", value: active.indicativeCapacity },
    { label: "Investment horizon", value: active.preferredHorizon },
    { label: "Contact time", value: active.preferredContactTime },
  ].filter((item) => item.value) : [];

  const sendReply = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activeId || !compose.trim() || sending) return;
    const body = compose.trim();
    setSending(true);
    setCompose("");
    try {
      const response = await api.post("/investor-conversations/admin/" + activeId + "/messages", { body });
      setMessages((current) => [...current.filter((message) => message._id !== response.data.message._id), response.data.message]);
      setConversations((current) => current.map((item) => item._id === activeId ? response.data.conversation : item));
    } catch (cause) {
      setCompose(body);
      const failure = cause as { response?: { data?: { error?: string } }; message?: string };
      toast.error(failure.response?.data?.error || failure.message || "Your reply could not be sent.");
    } finally {
      setSending(false);
    }
  };

  const toggleClosed = async () => {
    if (!active) return;
    const status = active.status === "CLOSED" ? "WAITING_OWNER" : "CLOSED";
    try {
      const response = await api.patch("/investor-conversations/admin/" + active._id + "/status", { status });
      setConversations((current) => current.map((item) => item._id === active._id ? response.data.conversation : item));
      toast.success(status === "CLOSED" ? "Conversation closed" : "Conversation reopened");
    } catch {
      toast.error("Unable to update conversation status.");
    }
  };

  return (
    <main className="min-h-[calc(100vh-5rem)] p-4 text-white sm:p-6 lg:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-blue-300">Investor relations</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Owner conversations</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-white/50">Private, two-way conversations started from Truvi Investor Club. Replies sent here appear in the investor's same chat.</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[.06] px-3 py-2 text-[10px] text-emerald-200"><ShieldCheck size={14} /> Admin-only inbox</div>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</p>}

      <div className="grid min-h-[680px] overflow-hidden rounded-3xl border border-white/10 bg-[#0a1728] shadow-2xl shadow-black/20 lg:grid-cols-[340px_minmax(0,1fr)]">
        <aside className={"flex min-h-[680px] flex-col border-b border-white/10 lg:border-b-0 lg:border-r " + (activeId ? "hidden lg:flex" : "flex")}>
          <div className="border-b border-white/10 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-white">Inbox <span className="ml-1 text-xs font-normal text-white/40">({conversations.length})</span></p>
              <button onClick={() => void loadConversations()} className="grid size-8 place-items-center rounded-lg border border-white/10 text-white/50 transition hover:bg-white/5 hover:text-white" aria-label="Refresh inbox"><RefreshCw size={14} /></button>
            </div>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search investor or reference…" className="mt-3 w-full rounded-xl border border-white/10 bg-[#071321] px-3 py-2.5 text-xs text-white outline-none placeholder:text-white/30 focus:border-blue-400/50" />
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="p-5 text-xs text-white/40">Loading conversations…</div>
            ) : filtered.length === 0 ? (
              <div className="p-7 text-center">
                <MessageSquare size={24} className="mx-auto text-white/25" />
                <p className="mt-3 text-sm text-white/60">No investor conversations yet.</p>
                <p className="mt-1 text-[10px] leading-5 text-white/35">New chats from the Investor Club will appear here.</p>
              </div>
            ) : filtered.map((item) => (
              <button key={item._id} onClick={() => setActiveId(item._id)} className={"w-full border-b border-white/[.06] p-4 text-left transition hover:bg-white/[.04] " + (activeId === item._id ? "bg-blue-500/[.11] shadow-[inset_3px_0_0_#60a5fa]" : "")}>
                <div className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full border border-blue-300/20 bg-blue-500/15 text-sm font-semibold text-blue-100">{item.investorName.charAt(0).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-white">{item.investorName}</span>
                      <span className="shrink-0 text-[9px] text-white/35">{timeOnly(item.lastMessageAt)}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[10px] text-blue-200/70">{item.publicCode} · {item.projectName || item.topic}</span>
                    <span className="mt-1.5 block truncate text-xs text-white/45">{item.lastMessagePreview}</span>
                    <span className="mt-2 flex items-center justify-between gap-2">
                      <span className={"text-[9px] " + (item.status === "WAITING_OWNER" ? "text-amber-300" : item.status === "CLOSED" ? "text-white/30" : "text-emerald-300")}>{statusLabel(item.status)}</span>
                      {item.unreadOwnerCount > 0 && <span className="grid min-w-5 place-items-center rounded-full bg-blue-500 px-1.5 py-0.5 text-[9px] font-bold text-white">{item.unreadOwnerCount}</span>}
                    </span>
                  </span>
                </div>
              </button>
            ))}
          </div>
        </aside>

        <section className={"min-w-0 flex-col " + (activeId ? "flex" : "hidden lg:flex")}>
          {!active ? (
            <div className="flex min-h-[680px] flex-col items-center justify-center p-8 text-center">
              <span className="grid size-16 place-items-center rounded-2xl border border-blue-300/15 bg-blue-500/10 text-blue-200"><MessageCircle size={28} /></span>
              <h2 className="mt-5 text-lg font-semibold text-white">Select an investor conversation</h2>
              <p className="mt-2 max-w-sm text-xs leading-6 text-white/40">Choose an investor from the inbox to read their messages and reply directly as the Truvi owner.</p>
            </div>
          ) : (
            <>
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <button onClick={() => setActiveId(null)} className="grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 text-white/55 lg:hidden" aria-label="Back to conversations"><ArrowLeft size={16} /></button>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full border border-blue-300/20 bg-blue-500/15 text-sm font-semibold text-blue-100">{active.investorName.charAt(0).toUpperCase()}</span>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold text-white">{active.investorName}</h2>
                    <p className="truncate text-[10px] text-white/40">{active.publicCode} · {active.topic}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a href={"mailto:" + active.investorEmail} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-2 text-[10px] text-white/65 transition hover:bg-white/5">Email <span className="hidden sm:inline">{active.investorEmail}</span></a>
                  <a href={"tel:" + active.investorPhone} className="grid size-9 place-items-center rounded-full border border-white/10 text-white/65 transition hover:bg-white/5" aria-label="Call investor"><Phone size={14} /></a>
                  <button onClick={toggleClosed} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-2 text-[10px] text-white/55 transition hover:bg-white/5">{active.status === "CLOSED" ? <Check size={13} /> : <X size={13} />}{active.status === "CLOSED" ? "Reopen" : "Close"}</button>
                </div>
              </header>

              <div className="flex flex-wrap gap-3 border-b border-white/[.06] px-4 py-3 text-[10px] text-white/40 sm:px-6">
                <span>{active.investorEmail}</span><span>{active.investorPhone}</span>{active.projectName && <span>Project · {active.projectName}</span>}
              </div>
              {investorPreferences.length > 0 && (
                <dl className="grid gap-x-5 gap-y-3 border-b border-white/[.06] bg-white/[.02] px-4 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
                  {investorPreferences.map((item) => (
                    <div key={item.label} className="min-w-0">
                      <dt className="text-[9px] font-semibold uppercase tracking-[.13em] text-white/35">{item.label}</dt>
                      <dd className="mt-1 break-words text-xs text-white/75">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              <div className="flex-1 space-y-4 overflow-y-auto bg-[radial-gradient(ellipse_at_top,rgba(37,99,235,.09),transparent_48%)] px-4 py-5 sm:px-6">
                {threadLoading && messages.length === 0 ? <p className="text-center text-xs text-white/40">Loading messages…</p> : messages.map((message) => {
                  const owner = message.senderType === "OWNER";
                  return (
                    <div key={message._id} className={"flex " + (owner ? "justify-end" : "justify-start")}>
                      <div className="max-w-[88%] sm:max-w-[76%]">
                        <p className={"mb-1 px-1 text-[9px] text-white/35 " + (owner ? "text-right" : "")}>{owner ? "You · Truvi Owner" : active.investorName} · {dateTime(message.createdAt)}</p>
                        <div className={"whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-6 " + (owner ? "rounded-br-sm border border-blue-400/20 bg-blue-600/20 text-blue-50" : "rounded-bl-sm border border-white/10 bg-white/[.06] text-white/85")}>{message.body}</div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {active.status === "CLOSED" ? (
                <div className="border-t border-white/10 p-5 text-center text-xs text-white/40">This conversation is closed. Reopen it to reply.</div>
              ) : (
                <form onSubmit={sendReply} className="flex items-end gap-2 border-t border-white/10 bg-black/10 p-3 sm:p-4">
                  <textarea value={compose} onChange={(event) => setCompose(event.target.value)} rows={2} maxLength={2000} placeholder={"Reply to " + active.investorName + "…"} className="min-h-[50px] flex-1 resize-y rounded-xl border border-white/10 bg-[#071321] px-4 py-3 text-sm text-white outline-none placeholder:text-white/30 focus:border-blue-400/50" />
                  <button type="submit" disabled={sending || !compose.trim()} className="grid size-12 shrink-0 place-items-center rounded-xl bg-blue-600 text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Send reply"><Send size={17} /></button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
      <p className="mt-3 flex items-center gap-2 px-1 text-[10px] text-white/30"><Clock3 size={12} /> Investor messages refresh automatically. Owner replies are stored and shown in the same thread.</p>
    </main>
  );
}
