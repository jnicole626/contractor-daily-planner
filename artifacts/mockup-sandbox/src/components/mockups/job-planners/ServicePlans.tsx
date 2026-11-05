import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, CalendarPlus, CheckCircle2, Edit3, Plus, RefreshCw } from "lucide-react";
import {
  createServicePlan,
  generatePlanVisit,
  getCustomers,
  getServicePlans,
  updateServicePlan,
  type CustomerLookup,
  type ServiceCadence,
  type ServicePlan,
  type ServicePlanInput,
  type ServiceType,
} from "@/lib/operations-actions";

interface PlanFormState {
  customerId: string;
  propertyId: string;
  serviceType: ServiceType;
  title: string;
  description: string;
  cadence: ServiceCadence;
  customIntervalDays: string;
  seasonalStartMonth: string;
  seasonalEndMonth: string;
  price: string;
  currency: string;
  nextServiceDate: string;
  status: "active" | "paused" | "cancelled";
  notes: string;
}

const today = () => new Date().toISOString().slice(0, 10);
const emptyPlan = (): PlanFormState => ({
  customerId: "", propertyId: "", serviceType: "lawn_care", title: "", description: "", cadence: "weekly",
  customIntervalDays: "", seasonalStartMonth: "", seasonalEndMonth: "", price: "", currency: "USD",
  nextServiceDate: today(), status: "active", notes: "",
});

const money = (cents: number, currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
const label = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const propertyLabel = (property: CustomerLookup["properties"][number]) => [property.label, property.addressLine1, property.city].filter(Boolean).join(" — ");

function toForm(plan: ServicePlan): PlanFormState {
  return {
    customerId: plan.customerId, propertyId: plan.propertyId, serviceType: plan.serviceType, title: plan.title,
    description: plan.description ?? "", cadence: plan.cadence, customIntervalDays: plan.customIntervalDays?.toString() ?? "",
    seasonalStartMonth: plan.seasonalStartMonth?.toString() ?? "", seasonalEndMonth: plan.seasonalEndMonth?.toString() ?? "",
    price: (plan.fixedPriceCents / 100).toFixed(2), currency: plan.currency, nextServiceDate: plan.nextServiceDate,
    status: plan.status, notes: plan.notes ?? "",
  };
}

function planPayload(form: PlanFormState): ServicePlanInput {
  const price = Math.round(Number(form.price) * 100);
  if (!Number.isSafeInteger(price) || price <= 0) throw new Error("Enter a fixed price greater than zero.");
  if (!form.customerId || !form.propertyId) throw new Error("Choose both a customer and a property.");
  if (!form.title.trim()) throw new Error("Enter a plan title.");
  if (!form.nextServiceDate) throw new Error("Choose the next service date.");
  const customValue = Number(form.customIntervalDays);
  const seasonalStartValue = Number(form.seasonalStartMonth);
  const seasonalEndValue = Number(form.seasonalEndMonth);
  const customIntervalDays = form.cadence === "custom" ? customValue : null;
  const seasonalStartMonth = form.cadence === "seasonal" ? seasonalStartValue : null;
  const seasonalEndMonth = form.cadence === "seasonal" ? seasonalEndValue : null;
  if (form.cadence === "custom" && (!Number.isInteger(customValue) || customValue < 1)) throw new Error("Custom plans need an interval of at least one day.");
  if (form.cadence === "seasonal" && (!Number.isInteger(seasonalStartValue) || !Number.isInteger(seasonalEndValue) || seasonalStartValue < 1 || seasonalStartValue > 12 || seasonalEndValue < 1 || seasonalEndValue > 12)) throw new Error("Seasonal plans need valid start and end months.");
  return {
    customerId: form.customerId, propertyId: form.propertyId, serviceType: form.serviceType, title: form.title.trim(),
    description: form.description.trim() || null, cadence: form.cadence,
    customIntervalDays: Number.isInteger(customIntervalDays) ? customIntervalDays : null,
    seasonalStartMonth: Number.isInteger(seasonalStartMonth) ? seasonalStartMonth : null,
    seasonalEndMonth: Number.isInteger(seasonalEndMonth) ? seasonalEndMonth : null,
    fixedPriceCents: price, currency: form.currency.trim().toUpperCase() || "USD", nextServiceDate: form.nextServiceDate,
    status: form.status, notes: form.notes.trim() || null,
  };
}

export function ServicePlans() {
  const [plans, setPlans] = useState<ServicePlan[]>([]);
  const [customers, setCustomers] = useState<CustomerLookup[]>([]);
  const [form, setForm] = useState<PlanFormState>(emptyPlan);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedCustomer = useMemo(() => customers.find((customer) => customer.id === form.customerId), [customers, form.customerId]);

  const load = async () => {
    setIsLoading(true);
    setError("");
    try {
      const [nextPlans, nextCustomers] = await Promise.all([getServicePlans(), getCustomers()]);
      setPlans(nextPlans);
      setCustomers(nextCustomers);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load service plans.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const updateForm = <Key extends keyof PlanFormState>(key: Key, value: PlanFormState[Key]) => setForm((current) => ({ ...current, [key]: value }));
  const beginNew = () => { setEditingId(null); setForm(emptyPlan()); setError(""); setSuccess(""); setFormOpen(true); };
  const beginEdit = (plan: ServicePlan) => { setEditingId(plan.id); setForm(toForm(plan)); setError(""); setSuccess(""); setFormOpen(true); };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(""); setSuccess(""); setIsSaving(true);
    try {
      const payload = planPayload(form);
      const result = editingId ? await updateServicePlan(editingId, payload) : await createServicePlan(payload);
      setPlans((current) => editingId ? current.map((plan) => plan.id === editingId ? result.servicePlan : plan) : [...current, result.servicePlan].sort((a, b) => a.nextServiceDate.localeCompare(b.nextServiceDate)));
      setSuccess(editingId ? "Service plan updated." : "Service plan created.");
      setFormOpen(false);
      setEditingId(null);
      setForm(emptyPlan());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the service plan.");
    } finally {
      setIsSaving(false);
    }
  };

  const generate = async (plan: ServicePlan) => {
    setBusyPlanId(plan.id); setError(""); setSuccess("");
    try {
      const result = await generatePlanVisit(plan.id);
      setPlans((current) => current.map((item) => item.id === plan.id ? { ...item, nextServiceDate: result.nextServiceDate } : item));
      setSuccess(`Created ${result.job.jobNumber} for ${plan.nextServiceDate}. The next visit is ${result.nextServiceDate}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate the next visit.");
    } finally {
      setBusyPlanId(null);
    }
  };

  return <main className="min-h-screen bg-[#f3f1eb] p-4 text-stone-900 sm:p-6">
    <div className="mx-auto max-w-6xl">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-stone-900 px-5 py-5 text-white shadow-lg sm:px-7">
        <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">Operations</p><h1 className="text-2xl font-black">Recurring service plans</h1><p className="mt-1 text-sm text-stone-300">Schedule fixed-price recurring work and generate the next visit when due.</p></div>
        <button type="button" onClick={beginNew} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-500"><Plus size={17} />New service plan</button>
      </header>

      <div className="mb-4 flex flex-wrap items-center gap-3" aria-live="polite">
        <button type="button" onClick={() => void load()} disabled={isLoading} className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-stone-50 disabled:opacity-50"><RefreshCw size={15} className={isLoading ? "animate-spin" : ""} />Refresh</button>
        {success && <p role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-950"><CheckCircle2 size={16} />{success}</p>}
        {error && <p role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900"><AlertCircle size={16} />{error}</p>}
      </div>

      {formOpen && <section aria-labelledby="plan-form-title" className="mb-6 rounded-2xl border-2 border-emerald-300 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-wider text-emerald-800">{editingId ? "Edit" : "Create"}</p><h2 id="plan-form-title" className="text-xl font-black">{editingId ? "Update service plan" : "New service plan"}</h2></div><button type="button" onClick={() => setFormOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-stone-600 hover:bg-stone-100">Cancel</button></div>
        <form onSubmit={(event) => void save(event)} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">Customer <span className="text-red-700">*</span><select required value={form.customerId} onChange={(event) => { updateForm("customerId", event.target.value); updateForm("propertyId", ""); }} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-normal"><option value="">Choose customer</option>{customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.name}</option>)}</select></label>
          <label className="text-sm font-semibold">Property <span className="text-red-700">*</span><select required disabled={!selectedCustomer} value={form.propertyId} onChange={(event) => updateForm("propertyId", event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-normal disabled:bg-stone-100"><option value="">Choose property</option>{selectedCustomer?.properties.map((property) => <option value={property.id} key={property.id}>{propertyLabel(property)}</option>)}</select></label>
          <label className="text-sm font-semibold">Service type<select value={form.serviceType} onChange={(event) => updateForm("serviceType", event.target.value as ServiceType)} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-normal"><option value="lawn_care">Lawn care</option><option value="landscaping">Landscaping</option></select></label>
          <label className="text-sm font-semibold">Plan title <span className="text-red-700">*</span><input required maxLength={180} value={form.title} onChange={(event) => updateForm("title", event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" placeholder="Weekly lawn maintenance" /></label>
          <label className="text-sm font-semibold sm:col-span-2">Description<textarea value={form.description} onChange={(event) => updateForm("description", event.target.value)} rows={2} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
          <label className="text-sm font-semibold">Cadence<select value={form.cadence} onChange={(event) => updateForm("cadence", event.target.value as ServiceCadence)} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-normal"><option value="weekly">Weekly</option><option value="biweekly">Every two weeks</option><option value="monthly">Monthly</option><option value="seasonal">Seasonal monthly</option><option value="custom">Custom interval</option></select></label>
          <label className="text-sm font-semibold">Next service date <span className="text-red-700">*</span><input required type="date" value={form.nextServiceDate} onChange={(event) => updateForm("nextServiceDate", event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
          {form.cadence === "custom" && <label className="text-sm font-semibold">Days between visits <span className="text-red-700">*</span><input required min="1" max="3660" type="number" value={form.customIntervalDays} onChange={(event) => updateForm("customIntervalDays", event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>}
          {form.cadence === "seasonal" && <><label className="text-sm font-semibold">Season starts (month)<select required value={form.seasonalStartMonth} onChange={(event) => updateForm("seasonalStartMonth", event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-normal"><option value="">Choose month</option>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{new Date(2000, index, 1).toLocaleString("en-US", { month: "long" })}</option>)}</select></label><label className="text-sm font-semibold">Season ends (month)<select required value={form.seasonalEndMonth} onChange={(event) => updateForm("seasonalEndMonth", event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-normal"><option value="">Choose month</option>{Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{new Date(2000, index, 1).toLocaleString("en-US", { month: "long" })}</option>)}</select></label></>}
          <label className="text-sm font-semibold">Fixed price <span className="text-red-700">*</span><input required min="0.01" step="0.01" type="number" inputMode="decimal" value={form.price} onChange={(event) => updateForm("price", event.target.value)} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" placeholder="0.00" /></label>
          <label className="text-sm font-semibold">Currency<input required minLength={3} maxLength={3} value={form.currency} onChange={(event) => updateForm("currency", event.target.value.toUpperCase())} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
          <label className="text-sm font-semibold">Plan status<select value={form.status} onChange={(event) => updateForm("status", event.target.value as PlanFormState["status"])} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-normal"><option value="active">Active</option><option value="paused">Paused</option><option value="cancelled">Cancelled</option></select></label>
          <label className="text-sm font-semibold sm:col-span-2">Internal notes<textarea value={form.notes} onChange={(event) => updateForm("notes", event.target.value)} rows={2} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
          <div className="sm:col-span-2"><button type="submit" disabled={isSaving} className="rounded-xl bg-emerald-700 px-5 py-3 font-extrabold text-white hover:bg-emerald-800 disabled:opacity-50">{isSaving ? "Saving…" : editingId ? "Save changes" : "Create service plan"}</button></div>
        </form>
      </section>}

      <section aria-labelledby="plan-list-title" className="rounded-2xl border border-stone-200 bg-white shadow-sm"><div className="border-b border-stone-200 px-5 py-4"><h2 id="plan-list-title" className="font-black">Plans</h2></div>{isLoading ? <p className="p-8 text-center text-sm text-stone-500">Loading service plans…</p> : plans.length === 0 ? <p className="p-8 text-center text-sm text-stone-500">No service plans yet. Create one to schedule recurring work.</p> : <div className="divide-y divide-stone-200">{plans.map((plan) => <article key={plan.id} className="flex flex-wrap items-center justify-between gap-4 p-5"><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-extrabold">{plan.title}</h3><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${plan.status === "active" ? "bg-emerald-100 text-emerald-900" : "bg-stone-100 text-stone-700"}`}>{label(plan.status)}</span></div><p className="mt-1 text-sm text-stone-600">{label(plan.serviceType)} · {label(plan.cadence)} · Next visit {new Date(`${plan.nextServiceDate}T12:00:00`).toLocaleDateString("en-US")}</p><p className="mt-1 text-sm font-semibold text-stone-800">{money(plan.fixedPriceCents, plan.currency)}</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => beginEdit(plan)} className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 px-3 py-2 text-sm font-semibold hover:bg-stone-50"><Edit3 size={15} />Edit</button><button type="button" disabled={plan.status !== "active" || busyPlanId === plan.id} onClick={() => void generate(plan)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"><CalendarPlus size={15} />{busyPlanId === plan.id ? "Generating…" : "Generate next visit"}</button></div></article>)}</div>}</section>
    </div>
  </main>;
}
