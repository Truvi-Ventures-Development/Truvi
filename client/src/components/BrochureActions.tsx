import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { FileText, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import BrochureViewer from "@/components/BrochureViewer";

interface BrochureMeta {
  exists: boolean;
  fileAvailable?: boolean;
  fileName?: string;
  sizeBytes?: number;
}

/**
 * "View Brochure" / "Download Brochure" actions shown on a project/listing page.
 * The buttons only render once an admin has uploaded a brochure. Viewing opens
 * the embedded viewer; download streams the original PDF with a friendly name.
 */
export default function BrochureActions({ projectId, projectName, brochureUrl, className = "" }: { projectId: string; projectName: string; brochureUrl?: string | null; className?: string }) {
  const [meta, setMeta] = useState<BrochureMeta | null>(null);
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [lookupFailed, setLookupFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setMeta(null);
    setLookupFailed(false);
    api
      .get(`/projects/${projectId}/brochure`)
      .then((res) => { if (!cancelled) setMeta(res.data); })
      .catch(() => { if (!cancelled) setLookupFailed(true); });
    return () => { cancelled = true; };
  }, [projectId, retry]);

  async function download() {
    setDownloading(true);
    try {
      const res = await api.get(`/projects/${projectId}/brochure/download`, { responseType: "blob" });
      const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `Truvi_${(projectName || "Project").replace(/[^a-zA-Z0-9]+/g, "_")}_Brochure.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err: any) {
      const status = err?.response?.status;
      toast.error(status === 401
        ? "Please sign in to download the brochure."
        : status === 404
          ? "This brochure is unavailable. Please ask the project team to upload it again."
          : "Could not download the brochure. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  const legacyUrl = brochureUrl?.trim();
  const brochureButtons = (directUrl?: string) => (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      {directUrl ? (
        <>
          <a href={directUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-[var(--trust)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--trust)]/85">
            <FileText size={16} /> View Brochure
          </a>
          <a href={directUrl} download className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.08]">
            <Download size={15} /> Download
          </a>
        </>
      ) : (
        <>
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-[var(--trust)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--trust)]/85">
            <FileText size={16} /> View Brochure
          </button>
          <button onClick={download} disabled={downloading} className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/[0.08] disabled:opacity-60">
            {downloading ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Download
          </button>
        </>
      )}
    </div>
  );
  const unavailable = (message: string, canRetry = false) => (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button type="button" disabled title={message} className="inline-flex cursor-not-allowed items-center gap-2 rounded-full bg-[var(--trust)]/35 px-4 py-2.5 text-sm font-semibold text-white/55">
        <FileText size={16} /> View Brochure
      </button>
      <button type="button" disabled title={message} className="inline-flex cursor-not-allowed items-center gap-2 rounded-full border border-white/10 bg-white/[0.025] px-4 py-2.5 text-sm font-semibold text-white/45">
        <Download size={15} /> Download
      </button>
      <span className="text-sm text-white/55">{message}</span>
      {canRetry && <button type="button" onClick={() => setRetry((value) => value + 1)} className="text-sm text-sky-300 underline underline-offset-2 hover:text-white">Retry</button>}
    </div>
  );

  if (lookupFailed) {
    if (legacyUrl) return brochureButtons(legacyUrl);
    return unavailable("Couldn’t check the brochure right now.", true);
  }
  if (!meta) return null;
  if (!meta.exists) {
    if (legacyUrl) return brochureButtons(legacyUrl);
    return unavailable("No brochure has been uploaded for this project yet.");
  }
  if (meta.fileAvailable === false) {
    if (legacyUrl) return brochureButtons(legacyUrl);
    return unavailable("The brochure file is missing from storage. Please contact Truvi to restore it.");
  }

  return (
    <>
      {brochureButtons()}
      {open && <BrochureViewer projectId={projectId} projectName={projectName} onClose={() => setOpen(false)} />}
    </>
  );
}
