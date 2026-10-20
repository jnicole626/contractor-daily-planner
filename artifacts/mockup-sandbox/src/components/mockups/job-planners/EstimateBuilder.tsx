import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle,
  CalendarDays,
  Check,
  ClipboardList,
  Eye,
  FileText,
  Leaf,
  MapPin,
  Plus,
  ReceiptText,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  UserRound,
  Wrench,
} from "lucide-react";
import {
  saveEstimateDraft,
  createEstimateRevision,
  getSavedEstimate,
  sendSavedEstimateByEmail,
  type EstimateActionResult,
} from "@/lib/estimate-actions";

type ServiceType = "lawn_care" | "landscaping" | "handyman" | "construction";
type DepositType = "none" | "fixed" | "percent";
type LineCategory = "labor" | "materials" | "equipment" | "disposal" | "travel" | "other";

export interface EstimateLineItem {
  id: string;
  category: LineCategory;
  description: string;
  quantity: number;
  unit: string;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface FixedPriceEstimateDraft {
  pricingMethod: "fixed_price";
  customerName: string;
  customerEmail: string;
  propertyAddress: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  region: string;
  postalCode: string;
  accessNotes: string;
  serviceType: ServiceType;
  jobTitle: string;
  scopeSummary: string;
  exclusions: string;
  assumptions: string;
  lineItems: EstimateLineItem[];
  subtotalCents: number;
  discountCents: number;
  taxRatePercent: number;
  taxCents: number;
  totalCents: number;
  depositType: DepositType;
  depositValue: number | null;
  depositDueCents: number;
  paymentTerms: string;
  scheduleTerms: string;
  expirationDate: string;
  fixedPriceStatement: string;
}

interface EstimateBuilderProps {
  estimateNumber?: string;
  initialEstimateId?: string;
  initialCustomerName?: string;
  initialCustomerEmail?: string;
  initialPropertyAddress?: string;
  onSaveDraft?: (estimate: FixedPriceEstimateDraft, existingEstimateId?: string) => void | EstimateActionResult | Promise<void | EstimateActionResult>;
  onSendEstimate?: (estimate: FixedPriceEstimateDraft, existingEstimateId?: string) => void | EstimateActionResult | Promise<void | EstimateActionResult>;
}

const FIXED_PRICE_STATEMENT =
  "This is the total price for the scope listed in this estimate. It is not calculated from the number of hours worked. Additional work or a change in scope requires a separately approved change order.";

const SERVICE_LABELS: Record<ServiceType, string> = {
  lawn_care: "Lawn care",
  landscaping: "Landscaping",
  handyman: "Handyman",
  construction: "Construction",
};

const SERVICE_STARTERS: Record<ServiceType, Array<{ description: string; category: LineCategory; unit: string }>> = {
  lawn_care: [
    { description: "Lawn service", category: "labor", unit: "visit" },
    { description: "Green waste removal", category: "disposal", unit: "job" },
  ],
  landscaping: [
    { description: "Landscape installation labor", category: "labor", unit: "job" },
    { description: "Plants and materials", category: "materials", unit: "lot" },
    { description: "Soil, mulch, or aggregate delivery", category: "materials", unit: "delivery" },
  ],
  handyman: [
    { description: "Repair or installation labor", category: "labor", unit: "job" },
    { description: "Parts and materials", category: "materials", unit: "lot" },
  ],
  construction: [
    { description: "Project labor", category: "labor", unit: "job" },
    { description: "Construction materials", category: "materials", unit: "lot" },
    { description: "Equipment or site costs", category: "equipment", unit: "job" },
  ],
};

const makeLine = (category: LineCategory = "labor", description = "", unit = "job"): EstimateLineItem => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  category,
  description,
  quantity: 1,
  unit,
  unitPriceCents: 0,
  lineTotalCents: 0,
});

const toCents = (value: string | number): number => {
  const parsed = typeof value === "number" ? value : Number.parseFloat(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 100)) : 0;
};

const formatMoney = (cents: number): string =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

const todayPlusDays = (days: number): string => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

export function EstimateBuilder({
  estimateNumber = "EST-DRAFT",
  initialEstimateId,
  initialCustomerName = "",
  initialCustomerEmail = "",
  initialPropertyAddress = "",
  onSaveDraft,
  onSendEstimate,
}: EstimateBuilderProps) {
  const [displayEstimateNumber, setDisplayEstimateNumber] = useState(estimateNumber);
  const [customerName, setCustomerName] = useState(initialCustomerName);
  const [customerEmail, setCustomerEmail] = useState(initialCustomerEmail);
  const [addressLine1, setAddressLine1] = useState(initialPropertyAddress);
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [accessNotes, setAccessNotes] = useState("");
  const propertyAddress = [
    addressLine1.trim(),
    addressLine2.trim(),
    [city.trim(), [region.trim(), postalCode.trim()].filter(Boolean).join(" ")].filter(Boolean).join(", "),
  ].filter(Boolean).join(", ");
  const [serviceType, setServiceType] = useState<ServiceType>("landscaping");
  const [jobTitle, setJobTitle] = useState("");
  const [scopeSummary, setScopeSummary] = useState("");
  const [exclusions, setExclusions] = useState("");
  const [assumptions, setAssumptions] = useState("");
  const [lineItems, setLineItems] = useState<EstimateLineItem[]>([
    makeLine("labor", "Labor for agreed work", "job"),
    makeLine("materials", "Materials", "lot"),
  ]);
  const [discountInput, setDiscountInput] = useState("0.00");
  const [taxRatePercent, setTaxRatePercent] = useState(0);
  const [depositType, setDepositType] = useState<DepositType>("none");
  const [depositInput, setDepositInput] = useState("0");
  const [paymentTerms, setPaymentTerms] = useState("Remaining balance due upon completion.");
  const [scheduleTerms, setScheduleTerms] = useState("Work will be scheduled after estimate approval and any required deposit are received.");
  const [expirationDate, setExpirationDate] = useState(todayPlusDays(30));
  const [previewOpen, setPreviewOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savedEstimateId, setSavedEstimateId] = useState<string>();
  const [revisionSourceId, setRevisionSourceId] = useState<string>();
  const [isLoadingSaved, setIsLoadingSaved] = useState(false);
  const [sentTo, setSentTo] = useState<string>();

  useEffect(() => {
    if (!initialEstimateId) return;
    let active = true;
    setIsLoadingSaved(true);
    getSavedEstimate(initialEstimateId).then((saved) => {
      if (!active) return;
      const draft = saved.draft;
      setCustomerName(draft.customerName);
      setCustomerEmail(draft.customerEmail);
      setAddressLine1(draft.addressLine1);
      setAddressLine2(draft.addressLine2);
      setCity(draft.city);
      setRegion(draft.region);
      setPostalCode(draft.postalCode);
      setAccessNotes(draft.accessNotes);
      setServiceType(draft.serviceType);
      setJobTitle(draft.jobTitle);
      setScopeSummary(draft.scopeSummary);
      setExclusions(draft.exclusions);
      setAssumptions(draft.assumptions);
      setLineItems(draft.lineItems);
      setDiscountInput((draft.discountCents / 100).toFixed(2));
      setTaxRatePercent(draft.taxRatePercent);
      setDepositType(draft.depositType);
      setDepositInput(draft.depositValue === null ? "0" : String(draft.depositValue));
      setPaymentTerms(draft.paymentTerms);
      setScheduleTerms(draft.scheduleTerms);
      setExpirationDate(draft.expirationDate);
      setDisplayEstimateNumber(`${saved.estimateNumber} · v${saved.versionNumber}`);
      if (saved.versionStatus === "draft") {
        setSavedEstimateId(saved.estimateId);
        setRevisionSourceId(undefined);
        setStatusMessage("Saved draft loaded. You can continue editing it.");
      } else {
        setSavedEstimateId(undefined);
        setRevisionSourceId(saved.estimateId);
        setStatusMessage("Sent estimate content is locked. Saving your edits will create a new numbered version.");
      }
    }).catch((error: unknown) => {
      if (active) setStatusMessage(error instanceof Error ? error.message : "Could not load this estimate.");
    }).finally(() => {
      if (active) setIsLoadingSaved(false);
    });
    return () => { active = false; };
  }, [initialEstimateId]);

  const totals = useMemo(() => {
    const items = lineItems.map((item) => {
      const quantity = Math.max(0, Number.isFinite(item.quantity) ? item.quantity : 0);
      const lineTotalCents = Math.round(quantity * item.unitPriceCents);
      return { ...item, quantity, lineTotalCents };
    });
    const subtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0);
    const discountCents = Math.min(subtotalCents, toCents(discountInput));
    const taxableAmountCents = subtotalCents - discountCents;
    const safeTaxRate = Math.min(100, Math.max(0, Number(taxRatePercent) || 0));
    const taxCents = Math.round((taxableAmountCents * safeTaxRate) / 100);
    const totalCents = taxableAmountCents + taxCents;
    const parsedDeposit = Math.max(0, Number.parseFloat(depositInput) || 0);
    const depositDueCents =
      depositType === "fixed"
        ? Math.min(totalCents, toCents(parsedDeposit))
        : depositType === "percent"
          ? Math.min(totalCents, Math.round((totalCents * Math.min(100, parsedDeposit)) / 100))
          : 0;

    return { items, subtotalCents, discountCents, taxCents, totalCents, depositDueCents, safeTaxRate };
  }, [lineItems, discountInput, taxRatePercent, depositType, depositInput]);

  const buildPayload = (): FixedPriceEstimateDraft => ({
  pricingMethod: "fixed_price",
  customerName: customerName.trim(),
  customerEmail: customerEmail.trim(),
  propertyAddress: propertyAddress.trim(),
  addressLine1: addressLine1.trim(),
  addressLine2: addressLine2.trim(),
  city: city.trim(),
  region: region.trim(),
  postalCode: postalCode.trim(),
  accessNotes: accessNotes.trim(),
  serviceType,
    jobTitle: jobTitle.trim(),
    scopeSummary: scopeSummary.trim(),
    exclusions: exclusions.trim(),
    assumptions: assumptions.trim(),
    lineItems: totals.items,
    subtotalCents: totals.subtotalCents,
    discountCents: totals.discountCents,
    taxRatePercent: totals.safeTaxRate,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
    depositType,
    depositValue: depositType === "none" ? null : Number.parseFloat(depositInput) || 0,
    depositDueCents: totals.depositDueCents,
    paymentTerms: paymentTerms.trim(),
    scheduleTerms: scheduleTerms.trim(),
    expirationDate,
    fixedPriceStatement: FIXED_PRICE_STATEMENT,
  });

  const updateLine = (id: string, patch: Partial<EstimateLineItem>) => {
    setLineItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const addLine = () => setLineItems((current) => [...current, makeLine()]);

  const addServiceStarter = () => {
    const starters = SERVICE_STARTERS[serviceType].map((item) => makeLine(item.category, item.description, item.unit));
    setLineItems((current) => [...current, ...starters]);
  };

  const validate = (): string | null => {
    if (!customerName.trim()) return "Add the customer name before saving or sending.";
    if (!propertyAddress.trim()) return "Add the service address before saving or sending.";
    if (!jobTitle.trim()) return "Add a job title before saving or sending.";
    if (!scopeSummary.trim()) return "Describe the work included in the estimate.";
    if (totals.items.length === 0 || totals.items.some((item) => !item.description.trim())) {
      return "Add a description to every estimate line item.";
    }
    if (totals.totalCents <= 0) return "The estimate total must be greater than zero.";
    return null;
  };

  const handleAction = async (action: "save" | "send", event?: FormEvent) => {
    event?.preventDefault();
    setStatusMessage("");
    const validationError = validate();
    if (validationError) {
      setStatusMessage(validationError);
      return;
    }
    if (action === "send" && !customerEmail.trim()) {
      setStatusMessage("Add the customer's email address before sending the estimate.");
      return;
    }
    if (sentTo) {
      setStatusMessage("This estimate has already been emailed. Create a revision before changing or sending it again.");
      return;
    }

    const payload = buildPayload();
    setIsSubmitting(true);
    try {
      if (action === "save") {
        const result = revisionSourceId
          ? await createEstimateRevision(revisionSourceId, payload)
          : await (onSaveDraft ?? saveEstimateDraft)(payload, savedEstimateId);
        if (result) {
          setSavedEstimateId(result.estimateId);
          if (revisionSourceId) setDisplayEstimateNumber((current) => current.replace(/v(\d+)$/, (_, version: string) => `v${Number(version) + 1}`));
          setRevisionSourceId(undefined);
        }
        setStatusMessage("Draft saved.");
      } else if (onSendEstimate && !revisionSourceId) {
        const result = await onSendEstimate(payload, savedEstimateId);
        if (result) setSavedEstimateId(result.estimateId);
        setSentTo(customerEmail.trim());
        setStatusMessage(`Estimate sent to ${customerEmail.trim()}.`);
      } else {
        const saved = revisionSourceId
          ? await createEstimateRevision(revisionSourceId, payload)
          : await saveEstimateDraft(payload, savedEstimateId);
        setSavedEstimateId(saved.estimateId);
        if (revisionSourceId) setDisplayEstimateNumber((current) => current.replace(/v(\d+)$/, (_, version: string) => `v${Number(version) + 1}`));
        setRevisionSourceId(undefined);
        await sendSavedEstimateByEmail(saved.estimateId);
        setSentTo(customerEmail.trim());
        setStatusMessage(`Estimate emailed to ${customerEmail.trim()}. They can review and approve it from the email.`);
      }
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : "Could not complete that action. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderLineItems = (compact = false) => (
    <div className="space-y-3">
      {lineItems.map((item, index) => {
        const calculated = totals.items[index];
        return (
          <div key={item.id} className={`grid gap-2 rounded-xl border border-stone-200 bg-white p-3 ${compact ? "grid-cols-1" : "grid-cols-12"}`}>
            <div className={compact ? "" : "col-span-3"}>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-500">Category</label>
              <select
                value={item.category}
                onChange={(event) => updateLine(item.id, { category: event.target.value as LineCategory })}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                aria-label={`Line ${index + 1} category`}
              >
                <option value="labor">Labor</option>
                <option value="materials">Materials</option>
                <option value="equipment">Equipment</option>
                <option value="disposal">Disposal</option>
                <option value="travel">Travel</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className={compact ? "" : "col-span-4"}>
              <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-500">Description</label>
              <input
                value={item.description}
                onChange={(event) => updateLine(item.id, { description: event.target.value })}
                placeholder="Describe the work or item"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                aria-label={`Line ${index + 1} description`}
              />
            </div>
            <div className={compact ? "grid grid-cols-3 gap-2" : "col-span-4 grid grid-cols-3 gap-2"}>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-500">Qty</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.quantity}
                  onChange={(event) => updateLine(item.id, { quantity: Math.max(0, Number(event.target.value) || 0) })}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  aria-label={`Line ${index + 1} quantity`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-500">Unit</label>
                <input
                  value={item.unit}
                  onChange={(event) => updateLine(item.id, { unit: event.target.value })}
                  placeholder="job"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  aria-label={`Line ${index + 1} unit`}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-500">Price</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={(item.unitPriceCents / 100).toFixed(2)}
                  onChange={(event) => updateLine(item.id, { unitPriceCents: toCents(event.target.value) })}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  aria-label={`Line ${index + 1} unit price`}
                />
              </div>
            </div>
            <div className={`${compact ? "" : "col-span-1"} flex items-end justify-between gap-2`}>
              <div className="pb-2 text-sm font-bold text-stone-900" aria-live="polite">
                {formatMoney(calculated.lineTotalCents)}
              </div>
              <button
                type="button"
                onClick={() => setLineItems((current) => current.filter((line) => line.id !== item.id))}
                className="rounded-lg p-2 text-stone-500 hover:bg-red-50 hover:text-red-700"
                aria-label={`Remove line ${index + 1}`}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-emerald-700 p-2.5 text-white"><ReceiptText size={22} /></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-800">SoloStone Services</p>
              <h1 className="text-2xl font-black tracking-tight">Build an estimate</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-emerald-800">Fixed price</span>
            <span className="font-mono text-sm text-stone-500">{displayEstimateNumber}</span>
          </div>
        </div>
      </header>

      <form onSubmit={(event) => void handleAction("save", event)} className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_350px] lg:px-8">
        <div className="space-y-6">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center gap-2">
              <UserRound className="text-emerald-700" size={20} />
              <h2 className="text-lg font-extrabold">Customer & property</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-stone-700">Customer name <span className="text-red-600">*</span>
                <input required value={customerName} onChange={(event) => setCustomerName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100" placeholder="Customer name" />
              </label>
              <label className="block text-sm font-semibold text-stone-700">Email
                <input type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100" placeholder="name@example.com" />
              </label>
              <label className="block text-sm font-semibold text-stone-700 sm:col-span-2">Street address <span className="text-red-600">*</span>
                <div className="relative mt-1.5">
                  <MapPin size={17} className="absolute left-3 top-3 text-stone-400" />
                  <input required value={addressLine1} onChange={(event) => setAddressLine1(event.target.value)} className="w-full rounded-xl border border-stone-300 py-2.5 pl-9 pr-3.5 font-normal focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-100" placeholder="123 Main Street" />
                </div>
              </label>
              <label className="block text-sm font-semibold text-stone-700">Unit, suite, or lot
                <input value={addressLine2} onChange={(event) => setAddressLine2(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="Optional" />
              </label>
              <label className="block text-sm font-semibold text-stone-700">City
                <input value={city} onChange={(event) => setCity(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="City" />
              </label>
              <label className="block text-sm font-semibold text-stone-700">State / region
                <input value={region} onChange={(event) => setRegion(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="State" />
              </label>
              <label className="block text-sm font-semibold text-stone-700">ZIP / postal code
                <input value={postalCode} onChange={(event) => setPostalCode(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="ZIP" />
              </label>
              <label className="block text-sm font-semibold text-stone-700 sm:col-span-2">Property access notes
                <textarea rows={2} value={accessNotes} onChange={(event) => setAccessNotes(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="Gate code, pets, access route, irrigation, or other site notes" />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center gap-2">
              <ClipboardList className="text-emerald-700" size={20} />
              <h2 className="text-lg font-extrabold">Job scope</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-stone-700">Service type
                <select value={serviceType} onChange={(event) => setServiceType(event.target.value as ServiceType)} className="mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 font-normal">
                  {Object.entries(SERVICE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              <label className="block text-sm font-semibold text-stone-700">Job title <span className="text-red-600">*</span>
                <input required value={jobTitle} onChange={(event) => setJobTitle(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="e.g., Front yard cleanup and mulch" />
              </label>
              <label className="block text-sm font-semibold text-stone-700 sm:col-span-2">Included work <span className="text-red-600">*</span>
                <textarea required rows={4} value={scopeSummary} onChange={(event) => setScopeSummary(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="Describe the work this price covers, including areas, quantities, and completion expectations." />
              </label>
              <label className="block text-sm font-semibold text-stone-700">Not included
                <textarea rows={3} value={exclusions} onChange={(event) => setExclusions(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="List work excluded from this price." />
              </label>
              <label className="block text-sm font-semibold text-stone-700">Assumptions / site conditions
                <textarea rows={3} value={assumptions} onChange={(event) => setAssumptions(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" placeholder="Access, utility markings, material choices, or other assumptions." />
              </label>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <FileText className="text-emerald-700" size={20} />
                <h2 className="text-lg font-extrabold">Price the job</h2>
              </div>
              <button type="button" onClick={addServiceStarter} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 px-3 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50">
                {serviceType === "landscaping" || serviceType === "lawn_care" ? <Leaf size={16} /> : <Wrench size={16} />}
                Add {SERVICE_LABELS[serviceType]} items
              </button>
            </div>
            <p className="mb-4 text-sm text-stone-500">Price the agreed scope as a job. Internal work time does not change the accepted customer price.</p>
            {renderLineItems()}
            <button type="button" onClick={addLine} className="mt-3 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold text-emerald-800 hover:bg-emerald-50">
              <Plus size={17} /> Add line item
            </button>
          </section>

          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 shrink-0 text-amber-800" size={21} />
              <div>
                <h2 className="font-extrabold text-amber-950">Fixed-price agreement</h2>
                <p className="mt-1 text-sm leading-6 text-amber-950">{FIXED_PRICE_STATEMENT}</p>
                <p className="mt-2 text-xs text-amber-900">The customer should approve the estimate before work begins. Use a separately approved change order for added or changed work.</p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-5 flex items-center gap-2">
              <CalendarDays className="text-emerald-700" size={20} />
              <h2 className="text-lg font-extrabold">Payment & scheduling terms</h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-stone-700">Deposit
                <div className="mt-1.5 flex gap-2">
                  <select value={depositType} onChange={(event) => setDepositType(event.target.value as DepositType)} className="w-1/2 rounded-xl border border-stone-300 bg-white px-3 py-2.5 font-normal">
                    <option value="none">No deposit</option>
                    <option value="fixed">Fixed amount</option>
                    <option value="percent">Percent of total</option>
                  </select>
                  {depositType !== "none" && <input type="number" min="0" max={depositType === "percent" ? 100 : undefined} step="0.01" value={depositInput} onChange={(event) => setDepositInput(event.target.value)} aria-label={depositType === "percent" ? "Deposit percent" : "Deposit amount in dollars"} className="w-1/2 rounded-xl border border-stone-300 px-3 py-2.5 font-normal" />}
                </div>
              </label>
              <label className="block text-sm font-semibold text-stone-700">Estimate expires
                <input type="date" value={expirationDate} onChange={(event) => setExpirationDate(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" />
              </label>
              <label className="block text-sm font-semibold text-stone-700">Payment terms
                <textarea rows={3} value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" />
              </label>
              <label className="block text-sm font-semibold text-stone-700">Scheduling terms
                <textarea rows={3} value={scheduleTerms} onChange={(event) => setScheduleTerms(event.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 font-normal" />
              </label>
            </div>
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-5 lg:self-start">
          <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Estimate total</h2>
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-emerald-800">Fixed price</span>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between"><span className="text-stone-600">Subtotal</span><span className="font-semibold">{formatMoney(totals.subtotalCents)}</span></div>
              <label className="flex items-center justify-between gap-3 text-stone-600">Discount
                <span className="flex items-center rounded-lg border border-stone-300 pl-2 text-stone-900"><span>$</span><input type="number" min="0" step="0.01" value={discountInput} onChange={(event) => setDiscountInput(event.target.value)} aria-label="Discount in dollars" className="w-24 rounded-lg px-2 py-1.5 text-right" /></span>
              </label>
              <label className="flex items-center justify-between gap-3 text-stone-600">Tax rate
                <span className="flex items-center rounded-lg border border-stone-300 text-stone-900"><input type="number" min="0" max="100" step="0.001" value={taxRatePercent} onChange={(event) => setTaxRatePercent(Math.min(100, Math.max(0, Number(event.target.value) || 0)))} aria-label="Tax rate percent" className="w-20 rounded-lg px-2 py-1.5 text-right" /><span className="pr-2">%</span></span>
              </label>
              <div className="flex justify-between"><span className="text-stone-600">Tax</span><span className="font-semibold">{formatMoney(totals.taxCents)}</span></div>
              <div className="border-t border-stone-200 pt-3">
                <div className="flex items-end justify-between"><span className="font-bold">Total price</span><span className="text-3xl font-black tracking-tight text-emerald-800">{formatMoney(totals.totalCents)}</span></div>
                <p className="mt-1 text-right text-xs text-stone-500">Agreed job price, not hourly billing</p>
              </div>
              {depositType !== "none" && <div className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2 text-emerald-950"><span>Deposit due</span><span className="font-bold">{formatMoney(totals.depositDueCents)}</span></div>}
              <div className="flex justify-between text-stone-600"><span>Balance after deposit</span><span className="font-semibold">{formatMoney(totals.totalCents - totals.depositDueCents)}</span></div>
            </div>
            <div className="mt-5 grid gap-2">
              <button type="button" onClick={() => setPreviewOpen((open) => !open)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-300 px-4 py-3 font-bold hover:bg-stone-50">
                <Eye size={17} /> {previewOpen ? "Hide customer preview" : "Preview for customer"}
              </button>
              <button type="button" disabled={isSubmitting || isLoadingSaved || Boolean(sentTo)} onClick={() => void handleAction("save")} className="inline-flex items-center justify-center gap-2 rounded-xl bg-stone-800 px-4 py-3 font-bold text-white hover:bg-stone-700 disabled:opacity-50">
                <Save size={17} /> {revisionSourceId ? "Save new version" : "Save draft"}
              </button>
              <button type="button" disabled={isSubmitting || isLoadingSaved || Boolean(sentTo)} onClick={() => void handleAction("send")} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                <Send size={17} /> {isSubmitting ? "Sending…" : revisionSourceId ? "Email revised estimate" : "Email estimate"}
              </button>
            </div>
            {isLoadingSaved && <p className="mt-3 text-sm text-stone-600">Loading saved estimate…</p>}
            {statusMessage && <div role="status" className="mt-3 flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-950"><AlertCircle size={17} className="mt-0.5 shrink-0" />{statusMessage}</div>}
          </section>

          {previewOpen && (
            <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm" aria-label="Customer estimate preview">
              <div className="mb-4 border-b border-stone-200 pb-4">
                <div className="flex items-center gap-2 text-emerald-800"><FileText size={18} /><span className="text-xs font-bold uppercase tracking-widest">Estimate preview</span></div>
                <h3 className="mt-2 text-xl font-black">{jobTitle || "Job estimate"}</h3>
                <p className="mt-1 text-sm text-stone-600">{customerName || "Customer name"}</p>
                <p className="mt-1 text-xs text-stone-500">{propertyAddress || "Service address"}</p>
              </div>
              <div className="mb-4 space-y-2 text-sm">
                <p className="font-bold">Included work</p>
                <p className="whitespace-pre-wrap text-stone-700">{scopeSummary || "Your approved work description will appear here."}</p>
              </div>
              {exclusions.trim() && <div className="mb-4 text-sm"><p className="font-bold">Not included</p><p className="mt-1 whitespace-pre-wrap text-stone-700">{exclusions}</p></div>}
              {assumptions.trim() && <div className="mb-4 text-sm"><p className="font-bold">Assumptions</p><p className="mt-1 whitespace-pre-wrap text-stone-700">{assumptions}</p></div>}
              <div className="space-y-2 border-y border-stone-200 py-3 text-sm">
                {totals.items.map((item) => <div key={item.id} className="flex justify-between gap-3"><span>{item.description || "Line item"} <span className="text-stone-500">({item.quantity} {item.unit})</span></span><span className="shrink-0 font-semibold">{formatMoney(item.lineTotalCents)}</span></div>)}
                <div className="flex justify-between pt-2 text-base font-black"><span>Fixed total</span><span>{formatMoney(totals.totalCents)}</span></div>
              </div>
              <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-950">{FIXED_PRICE_STATEMENT}</p>
              <div className="mt-4 space-y-1 text-xs text-stone-600">
                {totals.depositDueCents > 0 && <p>Deposit due: <strong>{formatMoney(totals.depositDueCents)}</strong></p>}
                <p>{paymentTerms}</p>
                {expirationDate && <p>Valid through {new Date(`${expirationDate}T12:00:00`).toLocaleDateString("en-US")}</p>}
              </div>
            </section>
          )}

          <p className="flex items-start gap-2 px-1 text-xs leading-5 text-stone-500"><Check size={15} className="mt-0.5 shrink-0 text-emerald-700" />The sent estimate should be saved as a versioned snapshot. Changes after sending should use a new version or approved change order.</p>
        </aside>
      </form>
    </div>
  );
}

export default EstimateBuilder;
