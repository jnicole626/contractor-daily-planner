import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, FilePenLine, LockKeyhole, MapPin, Signature, ThumbsDown } from "lucide-react";
import { acceptPublicChangeOrder, declinePublicChangeOrder, getPublicChangeOrder, type PublicChangeOrder } from "@/lib/operations-actions";

interface ChangeOrderApprovalProps { token: string; }
const money = (cents: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);

export function ChangeOrderApproval({ token }: ChangeOrderApprovalProps) {
  const [order, setOrder] = useState<PublicChangeOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [signatureName, setSignatureName] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineName, setDeclineName] = useState("");
  const [declineReason, setDeclineReason] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    getPublicChangeOrder(token).then((nextOrder) => { if (active) { setOrder(nextOrder); if (nextOrder.acceptedByName) setSignatureName(nextOrder.acceptedByName); } }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load this change order."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [token]);

  const accept = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!signatureName.trim() || !agreed) return;
    setSubmitting(true); setError("");
    try {
      const result = await acceptPublicChangeOrder(token, { signatureName: signatureName.trim(), agreed: true });
      setOrder((current) => current ? { ...current, status: "accepted", acceptedAt: result.acceptedAt, acceptedByName: result.signatureName } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not record change-order approval."); }
    finally { setSubmitting(false); }
  };

  const decline = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSubmitting(true); setError("");
    try {
      const result = await declinePublicChangeOrder(token, { name: declineName.trim() || undefined, reason: declineReason.trim() || undefined });
      setOrder((current) => current ? { ...current, status: "declined", acceptedAt: result.declinedAt } : current);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not record the decline response."); }
    finally { setSubmitting(false); }
  };

  if (loading) return <main className="grid min-h-screen place-items-center bg-[#f3f1eb] p-6"><p className="text-stone-600">Loading change order…</p></main>;
  if (!order) return <main className="grid min-h-screen place-items-center bg-[#f3f1eb] p-6"><section className="max-w-lg rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm"><AlertCircle className="mx-auto mb-3 text-amber-700" size={32} /><h1 className="text-xl font-black">Change order unavailable</h1><p className="mt-2 text-stone-600">{error || "This review link may be invalid or no longer available."}</p></section></main>;
  const open = order.status === "sent" || order.status === "viewed";

  return <main className="min-h-screen bg-[#f3f1eb] px-4 py-8 text-stone-900 sm:px-6"><div className="mx-auto max-w-3xl">
    <header className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-stone-900 px-5 py-4 text-white shadow-lg sm:px-7"><div className="flex items-center gap-3"><div className="rounded-xl bg-emerald-700 p-2.5"><FilePenLine size={22} /></div><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">SoloStone Services</p><h1 className="text-xl font-black">Change order review</h1></div></div><p className="font-mono text-sm">{order.changeOrderNumber}</p></header>
    <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm"><div className="border-b border-stone-200 p-6 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-900">Additional work</span><h2 className="mt-3 text-3xl font-black tracking-tight">{order.title}</h2><p className="mt-3 flex items-center gap-2 text-sm text-stone-600"><MapPin size={16} />{order.propertyAddress}</p><p className="mt-1 text-sm text-stone-600">{order.jobNumber} · {order.jobTitle}</p></div><div className="min-w-48 rounded-xl bg-amber-50 p-4 text-right"><p className="text-xs font-bold uppercase tracking-wider text-amber-950">Additional fixed price</p><p className="mt-1 text-3xl font-black text-amber-950">{money(order.fixedPriceCents, order.currency)}</p></div></div></div>
      <div className="space-y-6 p-6 sm:p-8"><section><h3 className="font-extrabold">Work added</h3><p className="mt-2 whitespace-pre-wrap leading-7 text-stone-700">{order.description}</p></section><section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950"><p className="font-extrabold">Approval required before this additional work proceeds</p><p className="mt-1">This change order adds {money(order.fixedPriceCents, order.currency)} to the job at a fixed price. The work is separate from the original agreed scope.</p></section>
      {order.status === "accepted" ? <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950"><div className="flex items-center gap-2 font-extrabold"><CheckCircle2 size={20} />Change order approved</div><p className="mt-2 text-sm">Approved by {order.acceptedByName || "the customer"}{order.acceptedAt ? ` on ${new Date(order.acceptedAt).toLocaleString("en-US")}` : ""}.</p></div> : order.status === "declined" ? <div role="status" className="rounded-xl border border-stone-300 bg-stone-100 p-5"><div className="flex items-center gap-2 font-extrabold"><ThumbsDown size={20} />Change order declined</div><p className="mt-2 text-sm text-stone-600">This response has been recorded. Please contact SoloStone Services with questions.</p></div> : <>{!declineOpen ? <form onSubmit={(event) => void accept(event)} className="space-y-4 rounded-2xl border-2 border-emerald-200 p-5 sm:p-6"><div><h3 className="flex items-center gap-2 text-lg font-black"><Signature size={20} className="text-emerald-800" />Approve this change order</h3><p className="mt-1 text-sm text-stone-600">Sign below to approve this additional work and its fixed price.</p></div><label className="block text-sm font-semibold">Full name — electronic signature <span className="text-red-700">*</span><input required minLength={2} maxLength={180} autoComplete="name" value={signatureName} onChange={(event) => setSignatureName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-3 font-serif text-xl italic focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100" placeholder="Type your full name" /></label><label className="flex items-start gap-3 rounded-xl bg-stone-50 p-3 text-sm leading-6"><input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 h-4 w-4 accent-emerald-700" /><span>I reviewed the added work and approve this change order at the stated fixed price.</span></label>{error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-900"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</p>}<button type="submit" disabled={!open || submitting || !agreed || signatureName.trim().length < 2} className="w-full rounded-xl bg-emerald-700 px-5 py-3.5 font-extrabold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{submitting ? "Recording approval…" : "Approve and sign change order"}</button><button type="button" onClick={() => { setDeclineOpen(true); setError(""); }} disabled={submitting} className="w-full text-sm font-semibold text-stone-600 underline underline-offset-4 hover:text-stone-900">Decline this change order</button><p className="flex items-center justify-center gap-1.5 text-center text-xs text-stone-500"><LockKeyhole size={13} />Your signature name and approval time are recorded.</p></form> : <form onSubmit={(event) => void decline(event)} className="space-y-4 rounded-2xl border border-stone-300 p-5 sm:p-6"><div><h3 className="flex items-center gap-2 text-lg font-black"><ThumbsDown size={20} />Decline change order</h3><p className="mt-1 text-sm text-stone-600">You may include your name and reason; both are optional.</p></div><label className="block text-sm font-semibold">Your name<input maxLength={180} value={declineName} onChange={(event) => setDeclineName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" /></label><label className="block text-sm font-semibold">Reason<textarea maxLength={2000} rows={3} value={declineReason} onChange={(event) => setDeclineReason(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" /></label>{error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-900"><AlertCircle size={17} />{error}</p>}<div className="flex flex-wrap gap-3"><button type="submit" disabled={submitting || !open} className="rounded-xl bg-stone-900 px-5 py-3 font-extrabold text-white disabled:opacity-50">{submitting ? "Recording response…" : "Record decline"}</button><button type="button" disabled={submitting} onClick={() => setDeclineOpen(false)} className="rounded-xl border border-stone-300 px-5 py-3 font-bold hover:bg-stone-50">Back to approval</button></div></form>}</>}</div>
    </section>
  </div></main>;
}
