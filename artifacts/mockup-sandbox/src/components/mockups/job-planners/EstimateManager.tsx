import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Mail, Plus, RefreshCw, RotateCcw, ShieldOff } from "lucide-react";
import {
  getManagedEstimates,
  getEstimateVersions,
  revokeEstimateApproval,
  sendSavedEstimateByEmail,
  type ManagedEstimate,
  type EstimateVersionHistoryItem,
} from "@/lib/estimate-actions";

const money = (cents: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
const statusLabel = (status: string) => status.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const statusTone = (status: string) => status === "accepted" ? "bg-emerald-100 text-emerald-900" : status === "sent" || status === "viewed" ? "bg-blue-100 text-blue-900" : status === "declined" || status === "expired" || status === "revoked" ? "bg-amber-100 text-amber-900" : "bg-stone-100 text-stone-700";

export function EstimateManager() {
  const [estimates, setEstimates] = useState<ManagedEstimate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [historyVersions, setHistoryVersions] = useState<EstimateVersionHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      setEstimates(await getManagedEstimates());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load estimates.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
  const navigate = (path: string) => { window.location.href = `${basePath}${path}`; };

  const resend = async (estimate: ManagedEstimate) => {
    setBusyId(estimate.estimateId);
    setMessage("");
    setError("");
    try {
      const result = await sendSavedEstimateByEmail(estimate.estimateId);
      setMessage(`Estimate ${result.estimateNumber} was emailed to ${result.sentTo}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not resend the estimate email.");
    } finally {
      setBusyId(null);
    }
  };

  const revoke = async (estimate: ManagedEstimate) => {
    if (!window.confirm(`Revoke the customer approval link for ${estimate.estimateNumber}? The link will stop working.`)) return;
    setBusyId(estimate.estimateId);
    setMessage("");
    setError("");
    try {
      await revokeEstimateApproval(estimate.estimateId);
      setMessage(`Approval link for ${estimate.estimateNumber} was revoked.`);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not revoke the approval link.");
    } finally {
      setBusyId(null);
    }
  };

  const toggleHistory = async (estimateId: string) => {
    if (historyFor === estimateId) { setHistoryFor(null); return; }
    setHistoryFor(estimateId); setHistoryLoading(true); setHistoryVersions([]); setError("");
    try { setHistoryVersions(await getEstimateVersions(estimateId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load estimate history."); }
    finally { setHistoryLoading(false); }
  };

  return (
    <main className="min-h-screen bg-[#f3f1eb] px-4 py-10 text-stone-900 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-800">SoloStone Services</p><h1 className="mt-2 text-3xl font-black">Estimate inbox</h1><p className="mt-2 max-w-2xl text-sm text-stone-600">Find drafts, see customer responses, resend an approval email, or close an outstanding approval link.</p></div>
          <div className="flex gap-2"><button type="button" onClick={() => void reload()} className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-bold"><RefreshCw size={16} />Refresh</button><button type="button" onClick={() => navigate("/estimates/new")} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white"><Plus size={17} />New estimate</button></div>
        </header>

        {message && <p role="status" className="mt-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><CheckCircle2 size={17} />{message}</p>}
        {error && <p role="alert" className="mt-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"><AlertCircle size={17} />{error}</p>}
        {isLoading ? <p className="mt-8 text-stone-600">Loading estimates…</p> : estimates.length === 0 ? (
          <section className="mt-8 rounded-2xl border border-stone-200 bg-white p-10 text-center"><FileText className="mx-auto text-emerald-800" size={30} /><h2 className="mt-3 text-xl font-black">No estimates yet</h2><p className="mt-2 text-sm text-stone-600">Create a fixed-price estimate to get started.</p></section>
        ) : (
          <div className="mt-7 space-y-4">
            {estimates.map((estimate) => {
              const openForApproval = ["sent", "viewed"].includes(estimate.versionStatus);
              const isAccepted = estimate.versionStatus === "accepted";
              const isDraft = estimate.versionStatus === "draft";
              const busy = busyId === estimate.estimateId;
              return (
                <article key={estimate.estimateId} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2"><h2 className="font-mono text-sm font-bold text-stone-500">{estimate.estimateNumber} · v{estimate.versionNumber}</h2><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusTone(estimate.versionStatus)}`}>{statusLabel(estimate.versionStatus)}</span></div>
                      <p className="mt-2 text-xl font-black">{estimate.jobTitle}</p>
                      <p className="mt-1 text-sm text-stone-600">{estimate.customerName}{estimate.customerEmail ? ` · ${estimate.customerEmail}` : ""} · Job {estimate.jobNumber}</p>
                    </div>
                    <p className="text-xl font-black">{money(estimate.totalCents, estimate.currency)}</p>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-100 pt-4">
                    {isDraft ? <button type="button" onClick={() => navigate(`/estimates/${estimate.estimateId}/edit`)} className="rounded-lg bg-stone-800 px-3 py-2 text-sm font-bold text-white">Continue draft</button> : !isAccepted && <button type="button" onClick={() => navigate(`/estimates/${estimate.estimateId}/edit`)} className="rounded-lg bg-stone-800 px-3 py-2 text-sm font-bold text-white"><RotateCcw className="mr-1 inline" size={15} />Create revision</button>}
                    {openForApproval && <button type="button" disabled={busy} onClick={() => void resend(estimate)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-bold disabled:opacity-50"><Mail className="mr-1 inline" size={15} />{busy ? "Sending…" : "Resend email"}</button>}
                    {openForApproval && <button type="button" disabled={busy} onClick={() => void revoke(estimate)} className="rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-800 disabled:opacity-50"><ShieldOff className="mr-1 inline" size={15} />Revoke link</button>}
                    <button type="button" onClick={() => void toggleHistory(estimate.estimateId)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-bold">{historyFor === estimate.estimateId ? "Hide version history" : "Version history"}</button>
                    {isAccepted && <button type="button" onClick={() => navigate(`/jobs/${estimate.jobId}`)} className="rounded-lg border border-emerald-300 px-3 py-2 text-sm font-bold text-emerald-900">Manage approved job</button>}
                  </div>
                  {historyFor === estimate.estimateId && <div className="mt-4 rounded-xl bg-stone-50 p-4"><h3 className="mb-3 text-sm font-black">Version history</h3>{historyLoading ? <p className="text-sm text-stone-500">Loading versions…</p> : <div className="space-y-2">{historyVersions.map((version) => <div key={version.id} className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-stone-200 bg-white p-3"><div><p className="font-mono text-sm font-bold">Version {version.versionNumber} <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] ${statusTone(version.status)}`}>{statusLabel(version.status)}</span></p><p className="mt-1 text-xs text-stone-500">Created {new Date(version.createdAt).toLocaleString("en-US")}{version.sentAt ? ` · Sent ${new Date(version.sentAt).toLocaleString("en-US")}` : ""}</p>{version.acceptedByName && <p className="mt-1 text-xs text-emerald-900">Accepted by {version.acceptedByName}</p>}{version.declineReason && <p className="mt-1 max-w-2xl text-xs text-stone-600">Customer note: {version.declineReason}</p>}</div><p className="font-bold">{money(version.totalCents, version.currency)}</p></div>)}</div>}</div>}
                </article>
              );
            })}
          </div>
        )}
        <footer className="mt-8"><button type="button" onClick={() => navigate("/")} className="text-sm font-semibold text-emerald-900 underline">Back to operations</button></footer>
      </div>
    </main>
  );
}
