import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, CircleDollarSign, FilePlus2, Printer, RefreshCw, Receipt } from 'lucide-react';
import { getManagedEstimates, type ManagedEstimate } from '@/lib/estimate-actions';
import {
  completeJobAndCreateInvoice,
  getInvoice,
  getInvoices,
  getJobs,
  issueInvoice,
  recordInvoicePayment,
  type InvoiceDetails,
  type InvoiceListItem,
  type InvoiceRecord,
  type JobListItem,
  type ManualPaymentMethod,
} from '@/lib/operations-actions';

type FinancialsPanelProps = {
  companyName: string;
  logoSrc?: string;
  officePhone: string;
  cellPhone: string;
  email: string;
};

type PaymentForm = {
  amount: string;
  method: ManualPaymentMethod;
  reference: string;
  notes: string;
};

const PAYMENT_METHODS: Array<{ value: ManualPaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'check', label: 'Check' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'card_manual', label: 'Card (manual)' },
  { value: 'other', label: 'Other' },
];

function currencyText(cents: number, currency: string) {
  const code = /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : 'USD';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(cents / 100);
  } catch {
    return `$${(cents / 100).toFixed(2)}`;
  }
}

function dateText(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

function statusText(status: InvoiceRecord['status']) {
  return ({ draft: 'Draft', issued: 'Open', partially_paid: 'Partially paid', paid: 'Paid', void: 'Void' })[status];
}

function statusClass(status: InvoiceRecord['status']) {
  return ({
    draft: 'border-[#c9c0b5] bg-[#f7f2ea] text-[#786e66]',
    issued: 'border-[#d6a66b] bg-[#fff4e4] text-[#8c5313]',
    partially_paid: 'border-[#d6a66b] bg-[#fff4e4] text-[#8c5313]',
    paid: 'border-[#8fb29a] bg-[#edf5ef] text-[#326047]',
    void: 'border-[#d9aaa5] bg-[#fdf0ee] text-[#a32e29]',
  })[status];
}

function shortPaymentMethod(method: ManualPaymentMethod) {
  return PAYMENT_METHODS.find((item) => item.value === method)?.label ?? 'Other';
}

function CurrencyTotals({ entries }: { entries: Array<[string, number]> }) {
  if (!entries.length) return <div className="mt-2 font-display text-3xl font-bold text-[#29231f]">{currencyText(0, 'USD')}</div>;
  return <div className="mt-2 space-y-1">{entries.map(([currency, cents]) => <div key={currency} className="flex items-baseline justify-between gap-2"><strong className="font-display text-2xl text-[#29231f]">{currencyText(cents, currency)}</strong><span className="font-mono text-[10px] uppercase text-[#786e66]">{currency}</span></div>)}</div>;
}

export function FinancialsPanel({ companyName, logoSrc, officePhone, cellPhone, email }: FinancialsPanelProps) {
  const [invoices, setInvoices] = useState<InvoiceListItem[]>([]);
  const [jobs, setJobs] = useState<JobListItem[]>([]);
  const [estimates, setEstimates] = useState<ManagedEstimate[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState('');
  const [details, setDetails] = useState<InvoiceDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [detailVersion, setDetailVersion] = useState(0);
  const [payment, setPayment] = useState<PaymentForm>({ amount: '', method: 'cash', reference: '', notes: '' });

  const refreshData = useCallback(async () => {
    const [invoiceResult, jobResult, estimateResult] = await Promise.all([
      getInvoices(),
      getJobs(),
      getManagedEstimates(),
    ]);
    const orderedInvoices = [...invoiceResult.invoices].sort((left, right) =>
      new Date(right.invoice.createdAt).getTime() - new Date(left.invoice.createdAt).getTime(),
    );
    setInvoices(orderedInvoices);
    setJobs(jobResult.jobs);
    setEstimates(estimateResult);
    setSelectedInvoiceId((current) => current && orderedInvoices.some((item) => item.invoice.id === current)
      ? current
      : orderedInvoices[0]?.invoice.id ?? '');
    return orderedInvoices;
  }, []);

  useEffect(() => {
    let active = true;
    void refreshData()
      .catch((loadError) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load financial records.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refreshData]);

  useEffect(() => {
    if (!selectedInvoiceId) {
      setDetails(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    void getInvoice(selectedInvoiceId)
      .then((result) => { if (active) setDetails(result); })
      .catch((loadError) => {
        if (active) {
          setDetails(null);
          setError(loadError instanceof Error ? loadError.message : 'Could not load this invoice.');
        }
      })
      .finally(() => { if (active) setDetailLoading(false); });
    return () => { active = false; };
  }, [selectedInvoiceId, detailVersion]);

  const invoiceJobIds = useMemo(() => new Set(invoices.map((item) => item.invoice.jobId)), [invoices]);
  const acceptedEstimateByJob = useMemo(() => new Map(
    estimates.filter((estimate) => estimate.versionStatus === 'accepted').map((estimate) => [estimate.jobId, estimate]),
  ), [estimates]);
  const invoiceCandidates = useMemo(() => jobs.filter(({ job }) =>
    ['approved', 'scheduled', 'in_progress'].includes(job.status)
      && !invoiceJobIds.has(job.id)
      && (job.fixedPriceCents !== null || (job.earnedCents ?? 0) > 0 || acceptedEstimateByJob.has(job.id)),
  ), [jobs, invoiceJobIds, acceptedEstimateByJob]);
  const selectedInvoice = invoices.find((item) => item.invoice.id === selectedInvoiceId) ?? null;
  const { openBalances, collectedByCurrency } = useMemo(() => {
    const open = new Map<string, number>();
    const collected = new Map<string, number>();
    for (const { invoice } of invoices) {
      const currency = invoice.currency.trim() || 'USD';
      const balance = ['issued', 'partially_paid'].includes(invoice.status)
        ? Math.max(0, invoice.totalCents - invoice.amountPaidCents)
        : 0;
      if (balance > 0) open.set(currency, (open.get(currency) ?? 0) + balance);
      if (invoice.amountPaidCents > 0) collected.set(currency, (collected.get(currency) ?? 0) + invoice.amountPaidCents);
    }
    const order = (left: [string, number], right: [string, number]) => left[0].localeCompare(right[0]);
    return { openBalances: [...open.entries()].sort(order), collectedByCurrency: [...collected.entries()].sort(order) };
  }, [invoices]);
  const draftCount = invoices.filter((item) => item.invoice.status === 'draft').length;

  const refresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      await refreshData();
      setDetailVersion((current) => current + 1);
      setNotice('Financial records are up to date.');
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not refresh financial records.');
    } finally {
      setRefreshing(false);
    }
  };

  const createInvoice = async (candidate: JobListItem) => {
    const estimate = acceptedEstimateByJob.get(candidate.job.id);
    const expectedCents = candidate.job.fixedPriceCents ?? candidate.job.earnedCents ?? estimate?.totalCents ?? 0;
    const confirmed = window.confirm(
      `Mark ${candidate.job.jobNumber} (${candidate.job.title}) complete and create a draft invoice using the billable amount of ${currencyText(expectedCents, candidate.job.currency || estimate?.currency || 'USD')}? This updates the job status. Any accepted change orders will be added automatically and may increase the final invoice amount.`,
    );
    if (!confirmed) return;
    setBusy(candidate.job.id);
    setError('');
    setNotice('');
    try {
      const result = await completeJobAndCreateInvoice(candidate.job.id);
      await refreshData();
      setSelectedInvoiceId(result.invoice.id);
      setDetailVersion((current) => current + 1);
      setNotice(result.alreadyCompleted
        ? `${result.invoice.invoiceNumber} already exists for this completed job.`
        : `${result.invoice.invoiceNumber} draft created. The job is marked complete.`);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Could not complete the job and create its invoice.');
    } finally {
      setBusy('');
    }
  };

  const issueSelectedInvoice = async () => {
    if (!selectedInvoice) return;
    const confirmed = window.confirm(`Mark ${selectedInvoice.invoice.invoiceNumber} as issued for ${currencyText(selectedInvoice.invoice.totalCents, selectedInvoice.invoice.currency)}? This opens balance tracking but does not email the customer.`);
    if (!confirmed) return;
    setBusy(selectedInvoice.invoice.id);
    setError('');
    setNotice('');
    try {
      await issueInvoice(selectedInvoice.invoice.id);
      await refreshData();
      setDetailVersion((current) => current + 1);
      setNotice(`${selectedInvoice.invoice.invoiceNumber} is now open for payment.`);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Could not issue this invoice.');
    } finally {
      setBusy('');
    }
  };

  const submitPayment = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!details || !selectedInvoice) return;
    const amountCents = Math.round(Number(payment.amount) * 100);
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
      setError('Enter a payment amount greater than $0.00.');
      return;
    }
    if (amountCents > details.balanceCents) {
      setError(`Payment cannot exceed the remaining balance of ${currencyText(details.balanceCents, details.invoice.currency)}.`);
      return;
    }
    setBusy(details.invoice.id);
    setError('');
    setNotice('');
    try {
      const result = await recordInvoicePayment(details.invoice.id, {
        amountCents,
        method: payment.method,
        reference: payment.reference,
        notes: payment.notes,
      });
      setPayment({ amount: '', method: payment.method, reference: '', notes: '' });
      await refreshData();
      setDetailVersion((current) => current + 1);
      setNotice(`${currencyText(result.payment.amountCents, result.invoice.currency)} payment recorded. Remaining balance: ${currencyText(result.balanceCents, result.invoice.currency)}.`);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Could not record this payment.');
    } finally {
      setBusy('');
    }
  };

  const printInvoice = () => {
    document.body.dataset.printTarget = 'invoice';
    window.print();
    window.setTimeout(() => { delete document.body.dataset.printTarget; }, 500);
  };

  const selectedJob = selectedInvoice ? jobs.find((item) => item.job.id === selectedInvoice.invoice.jobId) : null;
  const detailIsCurrent = details?.invoice.id === selectedInvoiceId;

  return (
    <main className="financials-panel mx-auto max-w-[1600px] p-3 pb-16 md:p-7 md:pb-20">
      <div className="financials-screen-ui">
        <div className="mb-6 flex flex-col justify-between gap-4 px-1 md:flex-row md:items-end md:px-0">
          <div className="flex items-start gap-3">
            {logoSrc && <img src={logoSrc} alt={`${companyName} logo`} className="mt-1 max-h-16 w-16 object-contain" />}
            <div>
              <div className="label-caps text-[#64743b]">Money · server-backed records</div>
              <h1 className="mt-2 font-display text-4xl font-bold tracking-[-0.05em] text-[#29231f] md:text-6xl">Invoices & payments</h1>
              <p className="mt-3 max-w-2xl text-base text-[#786e66]">Create draft invoices from finished work, issue them, and record customer payments against the remaining balance.</p>
            </div>
          </div>
          <button data-testid="button-refresh-invoices" type="button" onClick={() => void refresh()} disabled={refreshing || loading} className="action-secondary print-hide"><RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> Refresh</button>
        </div>

        {jobs.some(({ job }) => job.hourlyRateCents != null || job.fixedPriceCents !== null) && <section className="workbook-page mb-4 rounded-md p-4">
          <h2 className="font-display text-xl font-bold">Job earnings</h2>
          <ul className="mt-2 divide-y divide-[#d3cbc0]">
            {jobs.filter(({ job }) => job.status !== 'cancelled' && (job.hourlyRateCents != null || job.fixedPriceCents !== null)).map(({ job, customerName }) => (
              <li key={job.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                <span>{job.jobNumber} · {customerName} · {job.title}</span>
                <span>{job.hourlyRateCents != null ? `${((job.billableMinutes ?? 0) / 60).toFixed(2)} hrs · ${currencyText(job.earnedCents ?? 0, job.currency)} logged` : `${currencyText(job.fixedPriceCents ?? 0, job.currency)} flat`}</span>
              </li>
            ))}
          </ul>
        </section>}
        {error && <div data-testid="status-invoices-error" role="alert" className="mb-5 flex gap-2 rounded-sm border border-[#e6b9b4] bg-[#fdf0ee] px-4 py-3 text-sm text-[#a32e29]"><AlertCircle size={17} className="mt-0.5 shrink-0" />{error}</div>}
        {notice && <div data-testid="status-invoices-notice" role="status" className="mb-5 flex gap-2 rounded-sm border border-[#a9c7af] bg-[#edf5ef] px-4 py-3 text-sm text-[#326047]"><CheckCircle2 size={17} className="mt-0.5 shrink-0" />{notice}</div>}

        <section className="mb-6 grid gap-3 sm:grid-cols-3" aria-label="Invoice totals">
          <div className="workbook-page rounded-md p-4"><div className="label-caps text-[#786e66]">Open balance by currency</div><CurrencyTotals entries={openBalances} /><div className="mt-1 text-xs text-[#786e66]">Issued and partially paid invoices</div></div>
          <div className="workbook-page rounded-md p-4"><div className="label-caps text-[#786e66]">Payments by currency</div><CurrencyTotals entries={collectedByCurrency} /><div className="mt-1 text-xs text-[#786e66]">Across all invoice records</div></div>
          <div className="workbook-page rounded-md p-4"><div className="label-caps text-[#786e66]">Draft invoices</div><div className="mt-2 font-display text-3xl font-bold text-[#29231f]">{draftCount}</div><div className="mt-1 text-xs text-[#786e66]">Review and issue when ready</div></div>
        </section>

        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,.85fr)]">
          <div className="space-y-5">
            <section className="workbook-page rounded-md p-4 md:p-5">
              <div className="mb-4 flex items-start justify-between gap-3"><div><div className="label-caps text-[#64743b]">Work completed</div><h2 className="mt-1 font-display text-2xl font-bold">Ready to invoice</h2></div><span className="rounded-full border border-[#d3cbc0] bg-white/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-[#786e66]">{invoiceCandidates.length} jobs</span></div>
              <p className="mb-4 text-sm leading-6 text-[#786e66]">Scheduled and in-progress jobs with a fixed job price or accepted estimate can create an invoice. Completing a job creates a draft; it does not send or issue it.</p>
              {loading ? <div className="rounded-sm border border-dashed border-[#b9afa2] p-5 text-center text-sm text-[#786e66]">Loading billable jobs…</div>
                : invoiceCandidates.length === 0 ? <div data-testid="empty-invoice-candidates" className="rounded-sm border border-dashed border-[#b9afa2] bg-white/40 p-5 text-center text-sm text-[#786e66]">No billable active jobs are ready. Approve an estimate or add a fixed price to a scheduled job first.</div>
                  : <div className="space-y-2">{invoiceCandidates.map((candidate) => {
                    const estimate = acceptedEstimateByJob.get(candidate.job.id);
                    const amountCents = candidate.job.fixedPriceCents ?? candidate.job.earnedCents ?? estimate?.totalCents ?? 0;
                    const currency = candidate.job.fixedPriceCents !== null ? candidate.job.currency : estimate?.currency ?? candidate.job.currency;
                    return <div data-testid={`card-invoice-candidate-${candidate.job.id}`} key={candidate.job.id} className="flex flex-col justify-between gap-3 rounded-sm border border-[#d3cbc0] bg-white/70 p-3 sm:flex-row sm:items-center">
                      <div className="min-w-0"><div className="font-display text-base font-bold text-[#29231f]">{candidate.job.title}</div><div className="mt-1 text-sm text-[#786e66]">{candidate.customerName} · {candidate.job.jobNumber}</div><div className="mt-1 text-xs text-[#8a7e73]">{candidate.propertyAddress} · {candidate.job.status.replaceAll('_', ' ')}</div></div>
                      <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end"><div className="text-right"><div className="font-mono text-sm font-bold text-[#29231f]">{currencyText(amountCents, currency)}</div><div className="text-[10px] text-[#8a7e73]">base fixed price</div></div><button data-testid={`button-create-invoice-${candidate.job.id}`} type="button" disabled={busy === candidate.job.id} onClick={() => void createInvoice(candidate)} className="action-primary whitespace-nowrap disabled:opacity-50"><FilePlus2 size={15} />{busy === candidate.job.id ? 'Working…' : 'Complete & draft'}</button></div>
                    </div>;
                  })}</div>}
            </section>

            <section className="workbook-page rounded-md p-4 md:p-5">
              <div className="mb-4 flex items-center justify-between gap-3"><div><div className="label-caps text-[#64743b]">Accounts receivable</div><h2 className="mt-1 font-display text-2xl font-bold">Invoice register</h2></div><span className="rounded-full border border-[#d3cbc0] bg-white/70 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-[#786e66]">{invoices.length} invoices</span></div>
              {loading ? <div className="rounded-sm border border-dashed border-[#b9afa2] p-5 text-center text-sm text-[#786e66]">Loading invoices…</div>
                : invoices.length === 0 ? <div data-testid="empty-invoice-list" className="rounded-sm border border-dashed border-[#b9afa2] bg-white/40 p-5 text-center text-sm text-[#786e66]">No invoices yet. Finish eligible fixed-price work above to create your first draft.</div>
                  : <div className="space-y-2">{invoices.map(({ invoice, customerName: name, jobTitle, jobNumber }) => {
                    const balance = Math.max(0, invoice.totalCents - invoice.amountPaidCents);
                    const selected = invoice.id === selectedInvoiceId;
                    return <button data-testid={`button-select-invoice-${invoice.id}`} type="button" key={invoice.id} onClick={() => { setSelectedInvoiceId(invoice.id); setError(''); setNotice(''); }} aria-pressed={selected} className={`w-full rounded-sm border p-3 text-left transition-colors ${selected ? 'border-[#64743b] bg-[#edf1e5]' : 'border-[#d3cbc0] bg-white/70 hover:bg-white'}`}>
                      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="font-mono text-xs font-bold text-[#29231f]">{invoice.invoiceNumber}</div><div className="mt-1 truncate font-display text-base font-bold text-[#29231f]">{jobTitle}</div><div className="mt-1 truncate text-sm text-[#786e66]">{name} · {jobNumber}</div></div><span className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${statusClass(invoice.status)}`}>{statusText(invoice.status)}</span></div>
                      <div className="mt-3 flex justify-between border-t border-[#d3cbc0] pt-2 font-mono text-[11px]"><span className="text-[#786e66]">{invoice.status === 'draft' ? 'Draft total' : 'Balance due'}</span><strong className="text-[#29231f]">{currencyText(invoice.status === 'draft' ? invoice.totalCents : balance, invoice.currency)}</strong></div>
                    </button>;
                  })}</div>}
            </section>
          </div>

          <section className="financials-invoice-detail workbook-page rounded-md p-4 md:p-5">
            {!selectedInvoice ? <div className="flex min-h-56 flex-col items-center justify-center text-center"><Receipt size={28} className="text-[#64743b]" /><h2 className="mt-3 font-display text-xl font-bold">Select an invoice</h2><p className="mt-2 max-w-sm text-sm text-[#786e66]">Invoice details, payment history, and issue/payment actions will appear here.</p></div>
              : <>
                <div className="mb-4 flex items-start justify-between gap-3"><div><div className="label-caps text-[#64743b]">Invoice detail</div><h2 className="mt-1 font-display text-2xl font-bold">{selectedInvoice.invoice.invoiceNumber}</h2><div className="mt-1 text-sm text-[#786e66]">{selectedInvoice.customerName} · {selectedInvoice.jobTitle}</div><div className="mt-1 text-xs text-[#8a7e73]">{selectedInvoice.jobNumber}</div></div><span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${statusClass(selectedInvoice.invoice.status)}`}>{statusText(selectedInvoice.invoice.status)}</span></div>
                <div className="financials-screen-ui-only">
                  {detailLoading || !detailIsCurrent ? <div className="rounded-sm border border-dashed border-[#b9afa2] p-5 text-center text-sm text-[#786e66]">Loading invoice details…</div>
                    : details && <>
                      <div className="mb-4 grid grid-cols-2 gap-2 text-sm"><div className="rounded-sm bg-white/65 p-3"><div className="label-caps text-[#8a7e73]">Invoice date</div><div className="mt-1 font-medium">{dateText(details.invoice.issuedAt)}</div></div><div className="rounded-sm bg-white/65 p-3"><div className="label-caps text-[#8a7e73]">Job address</div><div className="mt-1 font-medium">{selectedJob?.propertyAddress || '—'}</div></div></div>
                      <div className="overflow-hidden rounded-sm border border-[#d3cbc0] bg-white/70"><div className="flex justify-between border-b border-[#d3cbc0] bg-[#f7f2ea] px-3 py-2 label-caps"><span>Work</span><span>Amount</span></div>{details.invoice.lineItems.map((line, index) => <div key={`${line.source}-${index}`} className="flex justify-between gap-3 border-b border-[#e6e0d7] px-3 py-3 text-sm last:border-b-0"><span className="text-[#5d5148]">{line.description}</span><strong className="shrink-0 text-[#29231f]">{currencyText(line.amountCents, details.invoice.currency)}</strong></div>)}</div>
                      <div className="mt-3 space-y-1.5 rounded-sm bg-[#f7f2ea] p-3 text-sm"><div className="flex justify-between"><span className="text-[#786e66]">Subtotal</span><span>{currencyText(details.invoice.subtotalCents, details.invoice.currency)}</span></div>{details.invoice.taxCents > 0 && <div className="flex justify-between"><span className="text-[#786e66]">Tax</span><span>{currencyText(details.invoice.taxCents, details.invoice.currency)}</span></div>}<div className="flex justify-between border-t border-[#d3cbc0] pt-2 font-bold"><span>Total</span><span>{currencyText(details.invoice.totalCents, details.invoice.currency)}</span></div><div className="flex justify-between"><span className="text-[#786e66]">Paid</span><span>{currencyText(details.invoice.amountPaidCents, details.invoice.currency)}</span></div><div className="flex justify-between font-bold text-[#29231f]"><span>Balance</span><span>{currencyText(details.balanceCents, details.invoice.currency)}</span></div></div>
                      {details.invoice.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-[#786e66]">{details.invoice.notes}</p>}

                      <div className="mt-5 flex flex-wrap gap-2 print-hide"><button data-testid="button-print-invoice" type="button" onClick={printInvoice} className="action-secondary"><Printer size={15} /> Print / Save PDF</button>{details.invoice.status === 'draft' && <button data-testid="button-issue-invoice" type="button" disabled={busy === details.invoice.id} onClick={() => void issueSelectedInvoice()} className="action-primary disabled:opacity-50"><CheckCircle2 size={15} />{busy === details.invoice.id ? 'Updating…' : 'Mark as issued'}</button>}</div>
                      {details.invoice.status === 'draft' && <p className="mt-2 text-xs text-[#786e66]">Marking as issued opens balance tracking; it does not email the customer. Print or save the PDF above to deliver it yourself.</p>}

                      {details.invoice.status === 'issued' || details.invoice.status === 'partially_paid' ? <form onSubmit={submitPayment} className="mt-5 border-t border-[#d3cbc0] pt-4"><div className="label-caps text-[#64743b]">Manual payment</div><h3 className="mt-1 font-display text-xl font-bold">Record a payment</h3><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="block"><span className="label-caps">Amount</span><input data-testid="input-payment-amount" type="number" min="0.01" step="0.01" max={(details.balanceCents / 100).toFixed(2)} required value={payment.amount} onChange={(event) => setPayment((current) => ({ ...current, amount: event.target.value }))} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" placeholder="0.00" /></label><label className="block"><span className="label-caps">Method</span><select data-testid="select-payment-method" value={payment.method} onChange={(event) => setPayment((current) => ({ ...current, method: event.target.value as ManualPaymentMethod }))} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm">{PAYMENT_METHODS.map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}</select></label><label className="block sm:col-span-2"><span className="label-caps">Reference (optional)</span><input data-testid="input-payment-reference" value={payment.reference} onChange={(event) => setPayment((current) => ({ ...current, reference: event.target.value }))} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" placeholder="Check number, transfer reference, etc." /></label><label className="block sm:col-span-2"><span className="label-caps">Notes (optional)</span><textarea data-testid="input-payment-notes" rows={2} value={payment.notes} onChange={(event) => setPayment((current) => ({ ...current, notes: event.target.value }))} className="planner-input mt-1 w-full resize-y rounded-sm px-2.5 py-2 text-sm" /></label></div><button data-testid="button-record-payment" type="submit" disabled={busy === details.invoice.id || details.balanceCents <= 0} className="action-primary mt-4 disabled:cursor-not-allowed disabled:opacity-50"><CircleDollarSign size={15} />{busy === details.invoice.id ? 'Recording…' : 'Record payment'}</button></form> : null}

                      <section className="mt-5 border-t border-[#d3cbc0] pt-4"><div className="label-caps text-[#64743b]">Payment history</div>{details.payments.length === 0 ? <p className="mt-2 text-sm text-[#8a7e73]">No payments recorded.</p> : <div className="mt-2 space-y-2">{details.payments.map((record) => <div key={record.id} className="flex justify-between gap-3 rounded-sm bg-white/65 p-3 text-sm"><div><div className="font-medium">{shortPaymentMethod(record.method)} · {dateText(record.recordedAt)}</div><div className="mt-1 text-xs text-[#786e66]">{[record.reference, record.notes].filter(Boolean).join(' · ') || 'No reference or notes'}</div></div><strong className="shrink-0">{currencyText(record.amountCents, details.invoice.currency)}</strong></div>)}</div>}</section>
                    </>}
                </div>
              </>}
          </section>
        </div>
      </div>

      {details && selectedInvoice && detailIsCurrent && <div className="financial-invoice-print" aria-hidden="true">
        <header className="financial-invoice-header">{logoSrc && <img src={logoSrc} alt="" className="financial-invoice-logo" />}<div><div className="financial-invoice-company">{companyName}</div><div className="financial-invoice-kicker">{details.invoice.status === 'draft' ? 'Draft invoice' : `${statusText(details.invoice.status)} invoice`}</div></div><div className="financial-invoice-number"><span>Invoice</span><strong>{details.invoice.invoiceNumber}</strong><span>Issued {dateText(details.invoice.issuedAt)}</span></div></header>
        <div className="financial-invoice-parties"><div><div className="label-caps">Bill to</div><strong>{selectedInvoice.customerName}</strong><span>{selectedJob?.propertyAddress || ''}</span><span>{selectedInvoice.jobTitle} · {selectedInvoice.jobNumber}</span></div><div className="financial-invoice-balance"><span>Balance due</span><strong>{currencyText(details.balanceCents, details.invoice.currency)}</strong></div></div>
        <table className="financial-invoice-table"><thead><tr><th>Service description</th><th>Amount</th></tr></thead><tbody>{details.invoice.lineItems.map((line, index) => <tr key={`${line.source}-${index}`}><td>{line.description}</td><td>{currencyText(line.amountCents, details.invoice.currency)}</td></tr>)}</tbody></table>
        <div className="financial-invoice-totals"><div><span>Subtotal</span><strong>{currencyText(details.invoice.subtotalCents, details.invoice.currency)}</strong></div>{details.invoice.taxCents > 0 && <div><span>Tax</span><strong>{currencyText(details.invoice.taxCents, details.invoice.currency)}</strong></div>}<div><span>Total</span><strong>{currencyText(details.invoice.totalCents, details.invoice.currency)}</strong></div><div><span>Payments recorded</span><strong>{currencyText(details.invoice.amountPaidCents, details.invoice.currency)}</strong></div><div className="financial-invoice-due"><span>Balance due</span><strong>{currencyText(details.balanceCents, details.invoice.currency)}</strong></div></div>
        {details.invoice.notes && <p className="financial-invoice-notes">{details.invoice.notes}</p>}
        <div className="financial-invoice-contact">{companyName} · Office: {officePhone} · Cell: {cellPhone} · {email}</div>
      </div>}
    </main>
  );
}
