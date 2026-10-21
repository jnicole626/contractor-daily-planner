import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, FileText, LockKeyhole, MapPin, Signature, UserRound, XCircle } from 'lucide-react';
import {
  acceptPublicEstimate,
  declinePublicEstimate,
  getPublicEstimate,
  type PublicEstimate,
} from '@/lib/estimate-actions';

const cents = (value: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value / 100);

const serviceLabel = (value: string) => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export function EstimateApproval({ token }: { token: string }) {
  const [estimate, setEstimate] = useState<PublicEstimate | null>(null);
  const [signatureName, setSignatureName] = useState('');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [declineName, setDeclineName] = useState('');
  const [declineReason, setDeclineReason] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getPublicEstimate(token)
      .then((data) => {
        if (active) {
          setEstimate(data);
          if (data.acceptedByName) setSignatureName(data.acceptedByName);
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load this estimate.');
      })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, [token]);

  const canRespond = estimate !== null && ['sent', 'viewed'].includes(estimate.versionStatus);

  const accept = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!signatureName.trim() || !agreed) return;
    setError('');
    setIsSubmitting(true);
    try {
      const result = await acceptPublicEstimate(token, { signatureName: signatureName.trim(), email: email.trim(), agreed: true });
      setEstimate((current) => current ? {
        ...current,
        versionStatus: 'accepted',
        acceptedAt: result.acceptedAt,
        acceptedByName: result.signatureName,
      } : current);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not record approval. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const decline = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const result = await declinePublicEstimate(token, { name: declineName.trim(), reason: declineReason.trim() });
      setEstimate((current) => current ? {
        ...current,
        versionStatus: 'declined',
        declinedAt: result.declinedAt,
        declinedByName: declineName.trim() || null,
        declineReason: declineReason.trim() || null,
      } : current);
      setDeclining(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not record your response. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) return <main className="planner-app grid min-h-screen place-items-center bg-[#eee8df] text-[#786e66]">Loading estimate…</main>;
  if (!estimate) {
    return <main className="planner-app grid min-h-screen place-items-center bg-[#eee8df] p-6 text-[#29231f]"><section className="workbook-page max-w-lg rounded-md text-center"><AlertCircle className="mx-auto mb-3 text-[#a32e29]" size={32} /><h1 className="font-display text-2xl font-bold">Estimate unavailable</h1><p className="mt-2 text-sm text-[#786e66]">{error || 'This approval link may be invalid or no longer available.'}</p></section></main>;
  }

  const isAccepted = estimate.versionStatus === 'accepted';
  const isDeclined = estimate.versionStatus === 'declined';
  const isClosed = ['expired', 'superseded', 'revoked'].includes(estimate.versionStatus);

  return (
    <main className="planner-app min-h-screen bg-[#eee8df] px-3 py-6 text-[#29231f] md:px-7 md:py-10">
      <div className="mx-auto max-w-3xl">
        <header className="mb-4 flex items-center justify-between gap-4 border-b-4 border-[#c2410c] bg-[#29231f] px-5 py-4 text-[#f4eee5] shadow-xl md:px-7">
          <div className="flex items-center gap-3"><img src="/solo-stone-services-logo.png" alt="Solo Stone Services logo" className="size-14 shrink-0 rounded-sm bg-[#171914] p-1 object-contain" /><div><div className="font-display text-lg font-bold uppercase tracking-[0.08em]">Solo Stone Services</div><div className="mt-1 font-mono text-[10px] uppercase tracking-widest text-[#b9afa2]">Fixed-price estimate approval</div></div></div>
          <div className="text-right"><div className="font-mono text-sm">{estimate.estimateNumber}</div><div className="font-mono text-[10px] text-[#b9afa2]">VERSION {estimate.versionNumber}</div></div>
        </header>

        <section className="workbook-page workbook-grid rounded-md">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#d3cbc0] pb-5">
            <div><div className="label-caps text-[#c2410c]">{serviceLabel(estimate.serviceType)}</div><h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.04em]">{estimate.jobTitle}</h1><div className="mt-3 space-y-1 text-sm text-[#786e66]"><p className="flex items-center gap-2"><UserRound size={15} /> Prepared for {estimate.customerName}</p><p className="flex items-center gap-2"><MapPin size={15} /> {estimate.propertyAddress}</p></div></div>
            <div className="rounded-sm border-2 border-[#c2410c] bg-white/60 px-4 py-3 text-right"><div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#c2410c]">Fixed job price</div><div className="mt-1 font-display text-3xl font-bold">{cents(estimate.totalCents, estimate.currency)}</div><div className="mt-1 font-mono text-[10px] uppercase text-[#786e66]">Not based on hours worked</div></div>
          </div>

          <section className="mt-6"><div className="mb-2 flex items-center gap-2 border-b-[3px] border-[#332b25] pb-1"><FileText size={18} className="text-[#c2410c]" /><h2 className="font-display text-[15px] font-bold uppercase tracking-[0.17em]">Work included</h2></div><p className="whitespace-pre-wrap text-sm leading-7 text-[#5d5148]">{estimate.scopeSummary}</p></section>
          {estimate.exclusions && <section className="mt-5"><h2 className="label-caps">Client notes / exclusions</h2><p className="mt-1 whitespace-pre-wrap text-sm leading-7 text-[#5d5148]">{estimate.exclusions}</p></section>}
          {estimate.assumptions && <section className="mt-5"><h2 className="label-caps">Site conditions</h2><p className="mt-1 whitespace-pre-wrap text-sm leading-7 text-[#5d5148]">{estimate.assumptions}</p></section>}

          <section className="mt-6"><div className="mb-2 flex items-center gap-2 border-b-[3px] border-[#332b25] pb-1"><FileText size={18} className="text-[#c2410c]" /><h2 className="font-display text-[15px] font-bold uppercase tracking-[0.17em]">Fixed-price breakdown</h2></div><div className="overflow-hidden rounded-sm border border-[#d3cbc0] bg-white/70"><table className="w-full text-left text-xs"><thead className="bg-[#e7e0d6] font-mono uppercase tracking-wider text-[#786e66]"><tr><th className="px-3 py-2">Item</th><th className="px-3 py-2 text-right">Amount</th></tr></thead><tbody className="divide-y divide-[#e1d9ce]">{estimate.lineItems.map((item) => <tr key={item.id}><td className="px-3 py-2.5"><strong>{item.description}</strong><span className="mt-0.5 block font-mono text-[10px] uppercase text-[#a39990]">{item.quantity} {item.unit}</span></td><td className="px-3 py-2.5 text-right font-mono font-bold">{cents(item.lineTotalCents ?? Math.round(item.quantity * item.unitPriceCents), estimate.currency)}</td></tr>)}</tbody></table><div className="space-y-2 border-t border-[#d3cbc0] bg-[#e9e3d9]/70 px-3 py-3 font-mono text-sm"><div className="flex justify-between"><span>Subtotal</span><span>{cents(estimate.subtotalCents, estimate.currency)}</span></div><div className="flex justify-between border-t-2 border-[#332b25] pt-2 font-display text-base font-bold"><span>Total fixed price</span><span>{cents(estimate.totalCents, estimate.currency)}</span></div></div></div></section>

          <section className="mt-5 rounded-sm border border-[#e2c181] bg-[#fff4d9] p-4"><div className="flex gap-3"><LockKeyhole className="mt-0.5 shrink-0 text-[#8c5b00]" size={19} /><div><h2 className="font-bold">Fixed-price terms</h2><p className="mt-1 text-sm leading-6 text-[#5d5148]">{estimate.fixedPriceStatement}</p></div></div></section>
          {(estimate.paymentTerms || estimate.scheduleTerms || estimate.expirationDate) && <section className="mt-5 grid gap-3 rounded-sm border border-[#d3cbc0] bg-white/55 p-4 text-sm sm:grid-cols-2"><div><h2 className="font-bold">Payment terms</h2><p className="mt-1 text-[#786e66]">{estimate.paymentTerms || 'As agreed with Solo Stone Services.'}</p></div><div><h2 className="font-bold">Scheduling terms</h2><p className="mt-1 text-[#786e66]">{estimate.scheduleTerms || 'Scheduling follows approval.'}</p></div>{estimate.expirationDate && <p className="font-mono text-[10px] uppercase tracking-wider text-[#786e66] sm:col-span-2">Valid through {new Date(`${estimate.expirationDate}T12:00:00`).toLocaleDateString('en-US')}</p>}</section>}

          {error && <p role="alert" className="mt-5 flex items-start gap-2 rounded-sm border border-[#e6b9b4] bg-[#fdf0ee] p-3 text-sm text-[#a32e29]"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</p>}
          {isAccepted ? <div role="status" className="mt-5 rounded-sm border border-[#a9cfba] bg-[#edf8f0] p-4 text-[#236b4a]"><div className="flex items-center gap-2 font-bold"><CheckCircle2 size={18} /> Estimate accepted</div><p className="mt-1 text-sm">Accepted by {estimate.acceptedByName || signatureName}{estimate.acceptedAt ? ` on ${new Date(estimate.acceptedAt).toLocaleString('en-US')}` : ''}.</p></div> : isDeclined || isClosed ? <div className="mt-5 rounded-sm border border-[#d3cbc0] bg-[#e9e3d9]/70 p-4"><div className="flex items-center gap-2 font-bold"><XCircle size={18} className="text-[#a32e29]" /> This estimate is {isDeclined ? 'declined' : 'no longer current'}.</div>{estimate.declineReason && <p className="mt-1 text-sm text-[#5d5148]">Your note: {estimate.declineReason}</p>}<p className="mt-1 text-sm text-[#786e66]">Please contact Solo Stone Services for an updated estimate.</p></div> : <div className="mt-6 space-y-4">
            <form onSubmit={(event) => void accept(event)} className="rounded-sm border-2 border-[#c2410c] bg-white/55 p-4 md:p-5"><div className="mb-4 flex gap-2"><Signature className="text-[#c2410c]" size={20} /><div><h2 className="font-display text-xl font-bold">Approve this estimate</h2><p className="mt-1 text-sm text-[#786e66]">Type your name to sign and accept this fixed price.</p></div></div><label className="block text-sm font-bold">Full name — electronic signature <span className="text-[#a32e29]">*</span><input required minLength={2} maxLength={180} autoComplete="name" value={signatureName} onChange={(event) => setSignatureName(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-3 py-2 text-base italic" placeholder="Type your full name" /></label><label className="mt-3 block text-sm font-bold">Email (optional)<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-3 py-2 text-sm" placeholder="name@example.com" /></label><label className="mt-3 flex items-start gap-2 rounded-sm bg-[#e9e3d9]/70 p-3 text-sm leading-6"><input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 accent-[#c2410c]" /><span>I reviewed the scope, fixed price, and terms above. I approve this estimate and understand changed work requires separate approval.</span></label><button type="submit" disabled={!canRespond || !agreed || signatureName.trim().length < 2 || isSubmitting} className="action-primary mt-4 w-full disabled:cursor-not-allowed disabled:opacity-50">{isSubmitting ? 'Recording approval…' : 'Approve and sign estimate'}</button></form>
            {declining ? <form onSubmit={(event) => void decline(event)} className="rounded-sm border border-[#d3cbc0] bg-white/55 p-4"><h2 className="font-display text-lg font-bold">Decline or request a change</h2><label className="mt-3 block text-sm font-bold">Your name (optional)<input maxLength={180} autoComplete="name" value={declineName} onChange={(event) => setDeclineName(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-3 py-2 text-sm" /></label><label className="mt-3 block text-sm font-bold">Reason or requested change (optional)<textarea rows={3} maxLength={2000} value={declineReason} onChange={(event) => setDeclineReason(event.target.value)} className="planner-input mt-1 w-full resize-none rounded-sm px-3 py-2 text-sm" /></label><div className="mt-3 flex gap-2"><button type="submit" disabled={!canRespond || isSubmitting} className="action-secondary">{isSubmitting ? 'Recording…' : 'Submit response'}</button><button type="button" onClick={() => setDeclining(false)} className="action-secondary">Cancel</button></div></form> : <button type="button" disabled={!canRespond || isSubmitting} onClick={() => setDeclining(true)} className="mx-auto block text-sm font-bold text-[#a32e29] underline underline-offset-4 disabled:opacity-50">Decline or request a change</button>}
          </div>}
        </section>
      </div>
    </main>
  );
}
