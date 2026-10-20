import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, CreditCard, FileText, RefreshCw } from "lucide-react";
import { getInvoice, getInvoices, issueInvoice, recordInvoicePayment, type InvoiceListItem, type InvoicePayment } from "@/lib/operations-actions";

const money = (cents: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);

export function InvoiceManager() {
  const [invoices, setInvoices] = useState<InvoiceListItem[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof getInvoice>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<InvoicePayment["method"]>("check");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");

  const loadList = async () => {
    setLoading(true); setError("");
    try { setInvoices(await getInvoices()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load invoices."); }
    finally { setLoading(false); }
  };
  const loadDetail = async (invoiceId: string) => {
    setSelectedId(invoiceId); setDetail(null); setError("");
    try { setDetail(await getInvoice(invoiceId)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load invoice details."); }
  };
  useEffect(() => { void loadList(); }, []);

  const refresh = async () => { await loadList(); if (selectedId) await loadDetail(selectedId); };
  const issue = async () => {
    if (!detail) return; setWorking(true); setError(""); setSuccess("");
    try { await issueInvoice(detail.invoice.id); setSuccess("Invoice issued."); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Could not issue invoice."); }
    finally { setWorking(false); }
  };
  const payment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!detail) return; setWorking(true); setError(""); setSuccess("");
    try {
      const amountCents = Math.round(Number(amount) * 100);
      if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error("Enter a payment amount greater than zero.");
      await recordInvoicePayment(detail.invoice.id, { amountCents, method, reference: reference.trim() || undefined, notes: notes.trim() || undefined });
      setAmount(""); setReference(""); setNotes(""); setSuccess("Manual payment recorded."); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not record payment."); }
    finally { setWorking(false); }
  };

  return <main className="min-h-screen bg-[#f3f1eb] p-4 text-stone-900 sm:p-6"><div className="mx-auto max-w-6xl">
    <header className="mb-6 rounded-2xl bg-stone-900 px-5 py-5 text-white shadow-lg sm:px-7"><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">Operations</p><h1 className="mt-1 flex items-center gap-2 text-2xl font-black"><FileText />Invoices</h1><p className="mt-1 text-sm text-stone-300">Issue draft invoices and record manual payments without external payment calls.</p></header>
    <div className="mb-4 flex flex-wrap items-center gap-3" aria-live="polite"><button type="button" onClick={() => void refresh()} disabled={loading || working} className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-stone-50 disabled:opacity-50"><RefreshCw size={15} className={loading ? "animate-spin" : ""} />Refresh</button>{success && <p role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-950"><CheckCircle2 size={16} />{success}</p>}{error && <p role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900"><AlertCircle size={16} />{error}</p>}</div>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]"><section className="rounded-2xl border border-stone-200 bg-white shadow-sm"><div className="border-b border-stone-200 p-5"><h2 className="font-black">Invoices</h2></div>{loading ? <p className="p-8 text-center text-sm text-stone-500">Loading invoices…</p> : invoices.length === 0 ? <p className="p-8 text-center text-sm text-stone-500">No invoices have been created.</p> : <div className="divide-y divide-stone-200">{invoices.map((item) => <button key={item.invoice.id} type="button" onClick={() => void loadDetail(item.invoice.id)} className={`block w-full p-4 text-left hover:bg-stone-50 ${selectedId === item.invoice.id ? "bg-emerald-50" : ""}`}><div className="flex items-center justify-between gap-3"><p className="font-bold">{item.invoice.invoiceNumber}</p><span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-bold capitalize">{item.invoice.status.replaceAll("_", " ")}</span></div><p className="mt-1 text-sm text-stone-700">{item.customerName}</p><p className="mt-1 text-xs text-stone-500">{item.jobNumber} · {item.jobTitle}</p><p className="mt-2 text-sm font-bold">{money(item.invoice.totalCents, item.invoice.currency)}</p></button>)}</div>}</section>
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">{!detail ? <div className="grid min-h-64 place-items-center text-center text-sm text-stone-500">Select an invoice to view its line items, status, and payments.</div> : <><div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-4"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-800">{detail.invoice.status.replaceAll("_", " ")}</p><h2 className="mt-1 text-xl font-black">{detail.invoice.invoiceNumber}</h2><p className="mt-1 text-sm text-stone-600">Balance: <span className="font-bold text-stone-900">{money(detail.balanceCents, detail.invoice.currency)}</span></p></div>{detail.invoice.status === "draft" && <button type="button" disabled={working} onClick={() => void issue()} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">Issue invoice</button>}</div>
      <section className="mt-5"><h3 className="font-bold">Line items</h3><div className="mt-2 overflow-hidden rounded-xl border border-stone-200">{detail.invoice.lineItems.map((line, index) => <div className="flex justify-between gap-3 border-b border-stone-100 px-3 py-3 text-sm last:border-b-0" key={`${line.description}-${index}`}><span>{line.description}</span><span className="font-semibold">{money(line.amountCents, detail.invoice.currency)}</span></div>)}<div className="flex justify-between bg-stone-50 px-3 py-3 text-sm font-black"><span>Total</span><span>{money(detail.invoice.totalCents, detail.invoice.currency)}</span></div></div></section>
      <section className="mt-5"><h3 className="font-bold">Payments</h3>{detail.payments.length === 0 ? <p className="mt-2 text-sm text-stone-500">No payments recorded.</p> : <div className="mt-2 space-y-2">{detail.payments.map((item) => <div key={item.id} className="rounded-lg bg-stone-50 p-3 text-sm"><div className="flex justify-between gap-3"><span className="font-semibold capitalize">{item.method.replaceAll("_", " ")}</span><span className="font-bold">{money(item.amountCents, detail.invoice.currency)}</span></div><p className="mt-1 text-xs text-stone-500">{new Date(item.recordedAt).toLocaleString("en-US")}{item.reference ? ` · ${item.reference}` : ""}</p>{item.notes && <p className="mt-1 text-xs text-stone-600">{item.notes}</p>}</div>)}</div>}</section>
      {["issued", "partially_paid"].includes(detail.invoice.status) && <form onSubmit={(event) => void payment(event)} className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><h3 className="flex items-center gap-2 font-black text-emerald-950"><CreditCard size={18} />Record manual payment</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Amount <input required min="0.01" max={(detail.balanceCents / 100).toFixed(2)} step="0.01" type="number" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} className="mt-1 block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 font-normal" /></label><label className="text-sm font-semibold">Method<select value={method} onChange={(event) => setMethod(event.target.value as InvoicePayment["method"])} className="mt-1 block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 font-normal"><option value="cash">Cash</option><option value="check">Check</option><option value="bank_transfer">Bank transfer</option><option value="card_manual">Card (manual)</option><option value="other">Other</option></select></label><label className="text-sm font-semibold">Reference<input maxLength={300} value={reference} onChange={(event) => setReference(event.target.value)} className="mt-1 block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 font-normal" /></label><label className="text-sm font-semibold">Notes<input maxLength={10000} value={notes} onChange={(event) => setNotes(event.target.value)} className="mt-1 block w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 font-normal" /></label></div><button disabled={working} className="mt-3 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">Record payment</button></form>}</>}</section></div>
  </div></main>;
}
