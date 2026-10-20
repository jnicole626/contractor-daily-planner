import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, FileText, Leaf, LockKeyhole, MapPin, ShieldCheck, Signature, UserRound } from "lucide-react";
import { acceptPublicEstimate, declinePublicEstimate, getPublicEstimate, type PublicEstimate } from "@/lib/estimate-actions";

interface EstimateApprovalProps {
  token: string;
}

const formatMoney = (cents: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);

const serviceLabel = (serviceType: string) => serviceType.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export function EstimateApproval({ token }: EstimateApprovalProps) {
  const [estimate, setEstimate] = useState<PublicEstimate | null>(null);
  const [signatureName, setSignatureName] = useState("");
  const [email, setEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [showDeclineForm, setShowDeclineForm] = useState(false);
  const [declineName, setDeclineName] = useState("");
  const [declineReason, setDeclineReason] = useState("");

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    getPublicEstimate(token)
      .then((data) => {
        if (active) {
          setEstimate(data);
          setAccepted(data.versionStatus === "accepted");
          if (data.acceptedByName) setSignatureName(data.acceptedByName);
        }
      })
      .catch((error: unknown) => {
        if (active) setErrorMessage(error instanceof Error ? error.message : "Could not load this estimate.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  const canApprove = estimate !== null && ["sent", "viewed"].includes(estimate.versionStatus) && !accepted;

  const handleAccept = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!agreed || !signatureName.trim()) return;
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      await acceptPublicEstimate(token, {
        signatureName: signatureName.trim(),
        email: email.trim(),
        agreed: true,
      });
      setAccepted(true);
      setEstimate((current) => current ? { ...current, versionStatus: "accepted", acceptedByName: signatureName.trim(), acceptedAt: new Date().toISOString() } : current);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not record approval. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDecline = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const result = await declinePublicEstimate(token, { name: declineName.trim(), reason: declineReason.trim() });
      setEstimate((current) => current ? {
        ...current,
        versionStatus: "declined",
        declinedAt: result.declinedAt,
        declinedByName: declineName.trim() || null,
        declineReason: declineReason.trim() || null,
      } : current);
      setShowDeclineForm(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Could not record your response. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return <main className="grid min-h-screen place-items-center bg-stone-100 p-6"><p className="text-stone-600">Loading estimate…</p></main>;
  }

  if (!estimate) {
    return <main className="grid min-h-screen place-items-center bg-stone-100 p-6"><section className="max-w-lg rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm"><AlertCircle className="mx-auto mb-3 text-amber-700" size={32} /><h1 className="text-xl font-black">Estimate unavailable</h1><p className="mt-2 text-stone-600">{errorMessage || "This approval link may be invalid or expired."}</p></section></main>;
  }

  const isExpired = estimate.versionStatus === "expired";
  const isDeclined = estimate.versionStatus === "declined";
  const isSuperseded = estimate.versionStatus === "superseded";

  return (
    <main className="min-h-screen bg-[#f3f1eb] px-4 py-8 text-stone-900 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <header className="mb-6 flex items-center justify-between gap-4 rounded-2xl bg-[#1c1917] px-5 py-4 text-white shadow-lg sm:px-7">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-700 p-2.5"><Leaf size={22} /></div>
            <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">SoloStone Services</p><h1 className="text-xl font-black">Estimate approval</h1></div>
          </div>
          <div className="text-right"><p className="font-mono text-sm">{estimate.estimateNumber}</p><p className="text-xs text-stone-300">Version {estimate.versionNumber}</p></div>
        </header>

        <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
          <div className="border-b border-stone-200 p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-800">{serviceLabel(estimate.serviceType)}</span>
                <h2 className="mt-3 text-3xl font-black tracking-tight">{estimate.jobTitle}</h2>
                <div className="mt-3 space-y-1 text-sm text-stone-600">
                  <p className="flex items-center gap-2"><UserRound size={15} /> Prepared for {estimate.customerName}</p>
                  <p className="flex items-center gap-2"><MapPin size={15} /> {estimate.propertyAddress}</p>
                </div>
              </div>
              <div className="min-w-48 rounded-xl bg-emerald-50 p-4 text-right">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-900">Fixed job price</p>
                <p className="mt-1 text-3xl font-black text-emerald-900">{formatMoney(estimate.totalCents, estimate.currency)}</p>
                <p className="mt-1 text-xs text-emerald-900">Not based on hours worked</p>
              </div>
            </div>
          </div>

          <div className="space-y-7 p-6 sm:p-8">
            <section>
              <h3 className="mb-2 flex items-center gap-2 font-extrabold"><FileText size={18} className="text-emerald-800" /> Work included</h3>
              <p className="whitespace-pre-wrap leading-7 text-stone-700">{estimate.scopeSummary}</p>
            </section>

            {estimate.exclusions && <section><h3 className="mb-2 font-extrabold">Not included</h3><p className="whitespace-pre-wrap leading-7 text-stone-700">{estimate.exclusions}</p></section>}
            {estimate.assumptions && <section><h3 className="mb-2 font-extrabold">Assumptions and site conditions</h3><p className="whitespace-pre-wrap leading-7 text-stone-700">{estimate.assumptions}</p></section>}

            <section>
              <h3 className="mb-3 flex items-center gap-2 font-extrabold"><ReceiptIcon /> Price breakdown</h3>
              <div className="overflow-hidden rounded-xl border border-stone-200">
                <div className="divide-y divide-stone-200">
                  {estimate.lineItems.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div><p className="font-semibold">{item.description}</p><p className="text-xs text-stone-500">{item.quantity} {item.unit}</p></div>
                      <p className="font-semibold">{formatMoney(item.lineTotalCents, estimate.currency)}</p>
                    </div>
                  ))}
                </div>
                <div className="space-y-2 bg-stone-50 px-4 py-4 text-sm">
                  <div className="flex justify-between"><span>Subtotal</span><span>{formatMoney(estimate.subtotalCents, estimate.currency)}</span></div>
                  {estimate.discountCents > 0 && <div className="flex justify-between"><span>Discount</span><span>-{formatMoney(estimate.discountCents, estimate.currency)}</span></div>}
                  {estimate.taxCents > 0 && <div className="flex justify-between"><span>Tax</span><span>{formatMoney(estimate.taxCents, estimate.currency)}</span></div>}
                  <div className="flex justify-between border-t border-stone-200 pt-3 text-lg font-black"><span>Total fixed price</span><span>{formatMoney(estimate.totalCents, estimate.currency)}</span></div>
                  {estimate.depositDueCents > 0 && <div className="flex justify-between text-emerald-900"><span>Deposit due</span><span className="font-bold">{formatMoney(estimate.depositDueCents, estimate.currency)}</span></div>}
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-start gap-3"><ShieldCheck className="mt-0.5 shrink-0 text-amber-900" size={20} /><div><h3 className="font-extrabold text-amber-950">Fixed-price terms</h3><p className="mt-1 text-sm leading-6 text-amber-950">{estimate.fixedPriceStatement}</p></div></div>
            </section>

            <section className="grid gap-4 rounded-xl bg-stone-50 p-4 text-sm sm:grid-cols-2">
              <div><p className="font-bold">Payment terms</p><p className="mt-1 text-stone-600">{estimate.paymentTerms || "As agreed with SoloStone Services."}</p></div>
              <div><p className="font-bold">Scheduling terms</p><p className="mt-1 text-stone-600">{estimate.scheduleTerms || "Scheduling follows approval and any required deposit."}</p></div>
              {estimate.expirationDate && <p className="text-xs text-stone-500 sm:col-span-2">Estimate valid through {new Date(`${estimate.expirationDate}T12:00:00`).toLocaleDateString("en-US")}.</p>}
            </section>

            {accepted ? (
              <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950"><div className="flex items-center gap-2 font-extrabold"><CheckCircle2 size={20} /> Estimate approved</div><p className="mt-2 text-sm">Approved by {estimate.acceptedByName || signatureName}{estimate.acceptedAt ? ` on ${new Date(estimate.acceptedAt).toLocaleString("en-US")}` : ""}. SoloStone can now schedule the job.</p></div>
            ) : isExpired || isDeclined || isSuperseded ? (
              <div className="rounded-xl border border-stone-300 bg-stone-100 p-5"><p className="font-bold">This estimate is {isExpired ? "expired" : isDeclined ? "declined" : "no longer current"}.</p>{isDeclined && estimate.declineReason && <p className="mt-1 text-sm">Your note: {estimate.declineReason}</p>}<p className="mt-1 text-sm text-stone-600">Please contact SoloStone Services for an updated estimate.</p></div>
            ) : (
              <div className="space-y-4">
              <form onSubmit={(event) => void handleAccept(event)} className="space-y-4 rounded-2xl border-2 border-emerald-200 p-5 sm:p-6">
                <div><h3 className="flex items-center gap-2 text-lg font-black"><Signature size={20} className="text-emerald-800" /> Approve this estimate</h3><p className="mt-1 text-sm text-stone-600">Review the scope and fixed price above, then sign below to record your approval.</p></div>
                <label className="block text-sm font-semibold">Full name — electronic signature <span className="text-red-700">*</span>
                  <input required minLength={2} maxLength={180} autoComplete="name" value={signatureName} onChange={(event) => setSignatureName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-3 font-serif text-xl italic focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100" placeholder="Type your full name" />
                </label>
                <label className="block text-sm font-semibold">Email (optional)
                  <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="name@example.com" />
                </label>
                <label className="flex items-start gap-3 rounded-xl bg-stone-50 p-3 text-sm leading-6">
                  <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 h-4 w-4 accent-emerald-700" />
                  <span>I have reviewed the work scope, exclusions, price, and terms above. I approve this estimate at the stated fixed price and understand that additional or changed work requires separate approval.</span>
                </label>
                {errorMessage && <p role="alert" className="flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-900"><AlertCircle size={17} className="mt-0.5 shrink-0" />{errorMessage}</p>}
                <button type="submit" disabled={!agreed || signatureName.trim().length < 2 || isSubmitting || !canApprove} className="w-full rounded-xl bg-emerald-700 px-5 py-3.5 font-extrabold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50">{isSubmitting ? "Recording approval…" : "Approve and sign estimate"}</button>
                <p className="flex items-center justify-center gap-1.5 text-center text-xs text-stone-500"><LockKeyhole size={13} />Your signature name, approval time, estimate version, and agreed terms are recorded.</p>
                <p className="text-center text-[11px] leading-4 text-stone-500">Electronic signature workflows and contract wording should be reviewed for the requirements applicable to your business and location.</p>
              </form>
              {showDeclineForm ? (
                <form onSubmit={(event) => void handleDecline(event)} className="space-y-3 rounded-2xl border border-stone-300 bg-white p-5">
                  <h3 className="font-extrabold">Decline or request a change</h3>
                  <label className="block text-sm font-semibold">Your name (optional)
                    <input maxLength={180} autoComplete="name" value={declineName} onChange={(event) => setDeclineName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" />
                  </label>
                  <label className="block text-sm font-semibold">Reason or requested change (optional)
                    <textarea rows={3} maxLength={2000} value={declineReason} onChange={(event) => setDeclineReason(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="Tell us what you would like to change." />
                  </label>
                  <div className="flex flex-wrap gap-3">
                    <button type="submit" disabled={isSubmitting || !canApprove} className="rounded-xl bg-stone-800 px-4 py-2.5 font-bold text-white disabled:opacity-50">{isSubmitting ? "Recording…" : "Submit decline / change request"}</button>
                    <button type="button" onClick={() => setShowDeclineForm(false)} className="rounded-xl border border-stone-300 px-4 py-2.5 font-bold">Cancel</button>
                  </div>
                </form>
              ) : (
                <button type="button" onClick={() => setShowDeclineForm(true)} className="w-full rounded-xl border border-stone-300 bg-white px-5 py-3 font-bold text-stone-700 hover:bg-stone-50">Decline or request a change</button>
              )}
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

function ReceiptIcon() {
  return <FileText size={18} className="text-emerald-800" />;
}
