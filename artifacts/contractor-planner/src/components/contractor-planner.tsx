import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  BriefcaseBusiness,
  CalendarDays,
  Calculator,
  Check,
  CheckCircle2,
  Clock3,
  ClipboardCheck,
  CloudRain,
  CloudSun,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  HardHat,
  Home,
  Leaf,
  Menu,
  Paintbrush,
  PanelLeftClose,
  Phone,
  Plus,
  Printer,
  Receipt,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  Trees,
  TrendingDown,
  TrendingUp,
  Thermometer,
  Truck,
  Upload,
  UserCheck,
  Users,
  Wind,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ChangeEvent, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import {
  createEstimateRevision,
  approveEstimateInternally,
  getManagedEstimates,
  getSavedEstimate,
  saveEstimateDraft,
  sendSavedEstimateByEmail,
  type FixedPriceEstimatePayload,
  type ManagedEstimate,
  type SavedEstimate,
  type EstimateVersionStatus,
} from '@/lib/estimate-actions';
import { completeJobAndCreateInvoice, createCustomer, createDirectJob, deleteWorkdeskTime, getCustomers, getJobs, getWorkdeskTime, saveCustomerRate, saveWorkdeskTime, type CustomerRecord, type JobListItem } from '@/lib/operations-actions';
import { EmployeeAssignment, EmployeesPanel, useEmployeeRoster } from './employees-panel';
import { FinancialsPanel } from './financials-panel';
import { JobSchedulePanel } from './job-schedule-panel';

type CatalogCategory = 'Handyman' | 'Lawn Care' | 'Landscape' | 'Hauling' | 'Cleaning Only' | 'Combined Packages' | 'Quoted Add-ons';
type BidCategory = CatalogCategory | 'Custom';
type BidStatus = EstimateVersionStatus;
type JobProgress = 'not_started' | 'scheduled' | 'in_progress' | 'complete';
type PanelId = 'bid' | 'timesheets' | 'appointments' | 'morning' | 'site' | 'materials' | 'financials' | 'compliance' | 'clients' | 'employees';

type BidLine = {
  id: string;
  category: BidCategory;
  service: string;
  unit: string;
  qty: number;
  rate: number;
};

type BidDraft = {
  id: string;
  estimateId?: string;
  estimateNumber?: string;
  versionId?: string;
  versionNumber?: number;
  fixedPriceStatement?: string;
  expirationDate?: string;
  jobName: string;
  client: string;
  customerEmail: string;
  address: string;
  /** Phone/contact remains display-only in this milestone; it is not sent to the estimate API. */
  contact: string;
  siteType: string;
  startDate: string;
  workers: string;
  days: string;
  scheduleNotes: string;
  scope: string;
  siteNotes: string;
  clientNotes: string;
  overhead: number;
  lines: BidLine[];
  readiness: Record<string, boolean>;
  status: BidStatus;
  progress: JobProgress;
  updatedAt: string;
};

type PlannerSettings = {
  companyName: string;
  estimatorName: string;
  defaultOverhead: number;
  logoDataUrl?: string;
};

const FIXED_PRICE_STATEMENT = 'This is the total price for the scope listed in this estimate. It is not calculated from the number of hours worked. Additional work or a change in scope requires a separately approved change order.';
const COMPANY_OFFICE = '(512) 829-1859';
const COMPANY_CELL = '(737) 775-6267';
const COMPANY_EMAIL = 'solostoneservices@gmail.com';

type TimesheetEntry = {
  id: string;
  jobId?: string;
  earnedCents?: number;
  date: string;
  job: string;
  worker: string;
  role: string;
  start: string;
  end: string;
  breakMinutes: number;
  notes: string;
};


// Johnson City, TX area starting-price library. These are planning averages, not live quotes.
// Benchmarks reviewed 2026-10-21: Housecall Pro handyman pricing guide,
// LawnStarter 2026 lawn-care cost guide, and Angi's Johnson City, TX service listings.
const LOCAL_PRICING_NOTE = 'Johnson City, TX starting averages · flat prices are for the completed visit or job, not an hourly wage. Adjust for access, travel, materials, disposal, and job complexity.';

type CatalogService = { service: string; unit: string; rate: number; pricing?: 'starting' | 'quote'; note?: string };

const LIBRARY: Record<CatalogCategory, CatalogService[]> = {
  Handyman: [
    { service: 'Service call / diagnostic visit', unit: 'visit', rate: 175 },
    { service: 'Small repair minimum', unit: 'job', rate: 175 },
    { service: 'Half-day handyman package', unit: 'half day', rate: 375 },
    { service: 'Full-day handyman package', unit: 'day', rate: 650 },
    { service: 'Drywall patch & texture match', unit: 'job', rate: 185 },
    { service: 'Interior door install / adjustment', unit: 'door', rate: 325 },
    { service: 'Baseboard or trim repair', unit: 'linear ft', rate: 8.5 },
    { service: 'Cabinet / drawer repair', unit: 'job', rate: 225 },
    { service: 'Fixture, faucet or hardware swap', unit: 'fixture', rate: 145 },
    { service: 'Fence or gate repair', unit: 'section', rate: 195 },
    { service: 'Deck board replacement', unit: 'board', rate: 42 },
    { service: 'Interior painting & prep', unit: 'room', rate: 485 },
    { service: 'Pressure washing', unit: 'sq ft', rate: 0.28 },
    { service: 'Caulking / weatherproofing', unit: 'linear ft', rate: 3.25 },
  ],
  'Lawn Care': [
    { service: 'Mow, edge & blow', unit: 'visit', rate: 55 },
    { service: 'Spring / fall yard cleanup', unit: 'visit', rate: 325 },
    { service: 'Mulch installation', unit: 'cubic yd', rate: 95 },
    { service: 'Core aeration', unit: '1,000 sq ft', rate: 55 },
    { service: 'Overseeding & starter fertilizer', unit: '1,000 sq ft', rate: 125 },
    { service: 'Leaf removal & haul-away', unit: 'visit', rate: 250 },
    { service: 'Lawn fertilization', unit: 'application', rate: 75 },
    { service: 'Irrigation inspection / blowout', unit: 'zone', rate: 40 },
    { service: 'Shrub pruning', unit: 'shrub', rate: 30 },
    { service: 'Weed control bed treatment', unit: '1,000 sq ft', rate: 75 },
  ],
  Landscape: [
    { service: 'Landscape design & planting plan', unit: 'plan', rate: 450 },
    { service: 'Bed prep & soil amendment', unit: 'cubic yd', rate: 92 },
    { service: 'Native perennial planting', unit: 'plant', rate: 24 },
    { service: 'Sod installation', unit: 'sq ft', rate: 1.85 },
    { service: 'Paver walkway installation', unit: 'sq ft', rate: 18.5 },
    { service: 'Retaining wall construction', unit: 'linear ft', rate: 42 },
    { service: 'Drainage swale / downspout tie-in', unit: 'linear ft', rate: 28 },
    { service: 'Grading & finish soil', unit: 'crew hour', rate: 110 },
    { service: 'Tree or large shrub installation', unit: 'tree', rate: 285 },
    { service: 'Low-voltage landscape lighting', unit: 'fixture', rate: 165 },
  ],
  "Hauling": [
    { service: "Pickup load", unit: "load", rate: 150, pricing: "starting" },
    { service: "Quarter trailer load", unit: "load", rate: 300 },
    { service: "Half trailer load", unit: "load", rate: 450 },
    { service: "Three-quarter trailer load", unit: "load", rate: 600 },
    { service: "Full or additional full trailer load", unit: "load", rate: 800 },
  ],
  "Cleaning Only": [
    { service: "Small single-wide trailer", unit: "property", rate: 275 },
    { service: "Large single-wide trailer", unit: "property", rate: 375 },
    { service: "2-bedroom home", unit: "property", rate: 450 },
    { service: "3-bedroom home", unit: "property", rate: 650 },
    { service: "4-bedroom home", unit: "property", rate: 850 },
  ],
  "Combined Packages": [
    { service: "Small single-wide · Light", unit: "property", rate: 650, pricing: "starting" },
    { service: "Small single-wide · Moderate", unit: "property", rate: 950, pricing: "starting" },
    { service: "Small single-wide · Heavy", unit: "property", rate: 1400, pricing: "starting", note: "Walkthrough quote required." },
    { service: "Large single-wide · Light", unit: "property", rate: 850, pricing: "starting" },
    { service: "Large single-wide · Moderate", unit: "property", rate: 1250, pricing: "starting" },
    { service: "Large single-wide · Heavy", unit: "property", rate: 1800, pricing: "starting", note: "Walkthrough quote required." },
    { service: "Small 2-bedroom · Light", unit: "property", rate: 950, pricing: "starting" },
    { service: "Small 2-bedroom · Moderate", unit: "property", rate: 1400, pricing: "starting" },
    { service: "Small 2-bedroom · Heavy", unit: "property", rate: 1900, pricing: "starting", note: "Walkthrough quote required." },
    { service: "Average 2-bedroom · Light", unit: "property", rate: 1200, pricing: "starting" },
    { service: "Average 2-bedroom · Moderate", unit: "property", rate: 1700, pricing: "starting" },
    { service: "Average 2-bedroom · Heavy", unit: "property", rate: 2300, pricing: "starting", note: "Walkthrough quote required." },
    { service: "Small 3-bedroom · Light", unit: "property", rate: 1400, pricing: "starting" },
    { service: "Small 3-bedroom · Moderate", unit: "property", rate: 1950, pricing: "starting" },
    { service: "Small 3-bedroom · Heavy", unit: "property", rate: 2700, pricing: "starting", note: "Walkthrough quote required." },
    { service: "Average 3-bedroom · Light", unit: "property", rate: 1650, pricing: "starting" },
    { service: "Average 3-bedroom · Moderate", unit: "property", rate: 2300, pricing: "starting" },
    { service: "Average 3-bedroom · Heavy", unit: "property", rate: 3200, pricing: "starting", note: "Walkthrough quote required." },
    { service: "Larger 3-bedroom · Light", unit: "property", rate: 1950, pricing: "starting" },
    { service: "Larger 3-bedroom · Moderate", unit: "property", rate: 2700, pricing: "starting" },
    { service: "Larger 3-bedroom · Heavy", unit: "property", rate: 3600, pricing: "starting", note: "Walkthrough quote required." },
    { service: "Average 4-bedroom · Light", unit: "property", rate: 2200, pricing: "starting" },
    { service: "Average 4-bedroom · Moderate", unit: "property", rate: 3000, pricing: "starting" },
    { service: "Average 4-bedroom · Heavy", unit: "property", rate: 4000, pricing: "starting", note: "Walkthrough quote required." },
  ],
  "Quoted Add-ons": [
    { service: "Garage or shed cleanout", unit: "quote", rate: 0, pricing: "quote", note: "Quote separately based on volume, access, and disposal" },
    { service: "Appliance interior cleaning", unit: "appliance", rate: 0, pricing: "quote", note: "Quote separately per appliance" },
    { service: "Cabinet interior cleaning", unit: "quote", rate: 0, pricing: "quote", note: "Quote based on quantity and condition" },
    { service: "Interior window cleaning", unit: "quote", rate: 0, pricing: "quote", note: "Quote based on window count and condition" },
    { service: "Heavy grease removal", unit: "quote", rate: 0, pricing: "quote", note: "Condition-based quote" },
    { service: "Excessive pet hair", unit: "quote", rate: 0, pricing: "quote", note: "Condition-based quote" },
    { service: "Extra disposal / dump fees", unit: "quote", rate: 0, pricing: "quote", note: "At cost + handling; document actual disposal cost" },
    { service: "Extended travel", unit: "quote", rate: 0, pricing: "quote", note: "Quote separately outside normal service area" },
    { service: "Other / add-on service", unit: "quote", rate: 0, pricing: "quote", note: "Describe the service in the scope of work." },
  ],
};

const TABS: { id: PanelId; label: string; icon: typeof Calculator }[] = [
  { id: 'bid', label: 'Estimates', icon: Calculator },
  { id: 'timesheets', label: 'Timesheets', icon: Clock3 },
  { id: 'appointments', label: 'Appointments', icon: CalendarDays },
  { id: 'morning', label: 'Today', icon: CloudSun },
  { id: 'site', label: 'Field Work', icon: HardHat },
  { id: 'materials', label: 'Materials', icon: BriefcaseBusiness },
  { id: 'financials', label: 'Money', icon: Receipt },
  { id: 'employees', label: 'Employees', icon: Users },
  { id: 'compliance', label: 'Checklists', icon: ClipboardCheck },
  { id: 'clients', label: 'Clients', icon: Phone },
];

const createBlankDraft = (overhead = 18): BidDraft => ({
  id: `draft-${Date.now().toString().slice(-8)}`,
  jobName: '',
  client: '',
  customerEmail: '',
  address: '',
  contact: '',
  siteType: 'Single-family home',
  startDate: '',
  workers: '1',
  days: '1',
  scheduleNotes: '',
  scope: '',
  siteNotes: '',
  clientNotes: '',
  overhead,
  lines: [],
  readiness: { scope: false, measurements: false, materials: false, start: false },
  status: 'draft',
  progress: 'not_started',
  updatedAt: new Date().toISOString(),
});

const INITIAL_SETTINGS: PlannerSettings = {
  companyName: 'Solo Stone Services',
  estimatorName: 'Office desk',
  defaultOverhead: 18,
  logoDataUrl: '/solo-stone-services-logo.png',
};

const SETTINGS_STORAGE_KEY = 'contractor-planner-settings';

function businessLocalToIso(day: string, time: string, timeZone = 'America/Chicago') {
  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  const desired = Date.UTC(year!, month! - 1, date!, hours!, minutes!);
  let candidate = new Date(desired);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(candidate);
    const values = Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
    const shown = Date.UTC(values.year, values.month - 1, values.day, values.hour, values.minute);
    candidate = new Date(candidate.getTime() + (desired - shown));
  }
  return candidate.toISOString();
}

const INITIAL_TIMESHEETS: TimesheetEntry[] = [];

const money = (value: number) =>
  value.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 });

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function readPlannerSettings(): PlannerSettings {
  const stored = readStorage<Partial<PlannerSettings> | null>(SETTINGS_STORAGE_KEY, null);
  if (!stored) return INITIAL_SETTINGS;
  const migratingDefaultBrand = !stored.companyName || stored.companyName === 'Northline Field Co.' || stored.companyName === 'Hearth & Hammer Home Services';
  return {
    ...INITIAL_SETTINGS,
    ...stored,
    companyName: migratingDefaultBrand ? INITIAL_SETTINGS.companyName : (stored.companyName ?? INITIAL_SETTINGS.companyName),
    logoDataUrl: migratingDefaultBrand && !stored.logoDataUrl ? INITIAL_SETTINGS.logoDataUrl : (stored.logoDataUrl ?? INITIAL_SETTINGS.logoDataUrl),
  };
}


const SERVICE_TYPE_BY_CATEGORY: Record<BidCategory, FixedPriceEstimatePayload['serviceType']> = {
  Handyman: 'handyman',
  'Lawn Care': 'lawn_care',
  Landscape: 'landscaping',
  Hauling: 'handyman',
  'Cleaning Only': 'handyman',
  'Combined Packages': 'handyman',
  'Quoted Add-ons': 'handyman',
  Custom: 'handyman',
};

const CATEGORY_BY_SERVICE_TYPE: Record<FixedPriceEstimatePayload['serviceType'], BidCategory> = {
  handyman: 'Handyman',
  lawn_care: 'Lawn Care',
  landscaping: 'Landscape',
  construction: 'Handyman',
};

function estimateServiceType(lines: BidLine[]): FixedPriceEstimatePayload['serviceType'] {
  const counts = lines.reduce<Record<BidCategory, number>>((total, line) => {
    if (line.qty > 0 && line.rate > 0) total[line.category] += 1;
    return total;
  }, { Handyman: 0, 'Lawn Care': 0, Landscape: 0, Hauling: 0, 'Cleaning Only': 0, 'Combined Packages': 0, 'Quoted Add-ons': 0, Custom: 0 });
  const category = (Object.keys(counts) as BidCategory[]).reduce((winner, category) =>
    counts[category] > counts[winner] ? category : winner, 'Handyman');
  return SERVICE_TYPE_BY_CATEGORY[category];
}

function categoryFromDescription(description: string, fallback: BidCategory) {
  const match = description.match(/^\[([^\]]+)\]\s*/);
  const category = match?.[1];
  if (match && category && Object.prototype.hasOwnProperty.call(SERVICE_TYPE_BY_CATEGORY, category)) {
    return { category: category as BidCategory, service: description.slice(match[0].length) };
  }
  return { category: fallback, service: description };
}

const CREW_PLAN_LINE = /^Crew plan: (\d+) workers?, (\d+) days?\s*$/m;

function buildEstimatePayload(draft: BidDraft, requireEmail = false): FixedPriceEstimatePayload {
  const customerName = draft.client.trim();
  const customerEmail = draft.customerEmail.trim();
  const propertyAddress = draft.address.trim();
  const jobTitle = draft.jobName.trim();
  const scopeSummary = draft.scope.trim();
  if (!customerName) throw new Error('Add the customer name before saving this estimate.');
  if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) throw new Error('Enter a valid customer email address.');
  if (requireEmail && !customerEmail) throw new Error('Add the customer email address before sending this estimate.');
  if (!propertyAddress) throw new Error('Add the service address before saving this estimate.');
  if (!jobTitle) throw new Error('Add a job or estimate name before saving this estimate.');
  if (!scopeSummary) throw new Error('Add a non-empty scope of work before saving this estimate.');

  const workers = Number(draft.workers);
  const days = Number(draft.days);
  if (![workers, days].every((value) => Number.isSafeInteger(value) && value >= 1)) {
    throw new Error('Enter a whole number of at least 1 for workers and days.');
  }

  const pricedLines = draft.lines.filter((line) => line.qty > 0 && line.unit.trim() && line.service.trim());
  const unpricedAddOn = pricedLines.find((line) => line.category === 'Quoted Add-ons' && line.rate <= 0);
  if (unpricedAddOn) throw new Error(`Enter a quoted rate for ${unpricedAddOn.service} before saving this estimate.`);
  const lineItems: FixedPriceEstimatePayload['lineItems'] = pricedLines.map((line) => ({
    id: line.id,
    category: 'labor' as const,
    description: `[${line.category}] ${line.service.trim()}`,
    quantity: line.qty,
    unit: line.unit.trim(),
    unitPriceCents: Math.round(line.rate * 100),
  }));
  const directSubtotalCents = lineItems.reduce((sum, line) => sum + Math.round(line.quantity * line.unitPriceCents), 0);
  if (requireEmail && directSubtotalCents <= 0) throw new Error('Add a price before sending this estimate.');
  const overheadCents = Math.round(directSubtotalCents * (draft.overhead / 100));
  if (overheadCents > 0) {
    lineItems.push({
      id: `overhead-${draft.overhead}`,
      category: 'other',
      description: 'Project-level fixed-price adjustment',
      quantity: 1,
      unit: 'fixed price',
      unitPriceCents: overheadCents,
    });
  }

  return {
    intent: 'draft',
    pricingMethod: 'fixed_price',
    customerName,
    customerEmail,
    propertyAddress,
    addressLine1: propertyAddress,
    addressLine2: '',
    city: '',
    region: '',
    postalCode: '',
    accessNotes: draft.siteNotes.trim(),
    serviceType: estimateServiceType(pricedLines),
    jobTitle,
    scopeSummary,
    exclusions: draft.clientNotes.trim(),
    assumptions: '',
    lineItems,
    discountCents: 0,
    taxRatePercent: 0,
    depositType: 'none',
    depositValue: null,
    paymentTerms: '',
    scheduleTerms: [`Crew plan: ${workers} ${workers === 1 ? 'worker' : 'workers'}, ${days} ${days === 1 ? 'day' : 'days'}`, draft.scheduleNotes].filter(Boolean).join('\n'),
    expirationDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  };
}

function savedEstimateToDraft(saved: SavedEstimate, updatedAt = new Date().toISOString()): BidDraft {
  const crewPlan = saved.draft.scheduleTerms?.match(CREW_PLAN_LINE);
  const overheadItem = saved.draft.lineItems.find((item) => item.id.startsWith('overhead-') || (item.category === 'other' && /^Overhead & margin \(([\d.]+)%\)$/.test(item.description)));
  const overheadMatch = overheadItem?.id.match(/^overhead-([\d.]+)$/) ?? overheadItem?.description.match(/^Overhead & margin \(([\d.]+)%\)$/);
  const fallbackCategory = CATEGORY_BY_SERVICE_TYPE[saved.draft.serviceType];
  const lines = saved.draft.lineItems
    .filter((item) => item !== overheadItem)
    .map((item) => {
      const parsed = categoryFromDescription(item.description, fallbackCategory);
      return {
        id: item.id,
        category: parsed.category,
        service: parsed.service || item.description,
        unit: item.unit,
        qty: Number(item.quantity),
        rate: Number(item.unitPriceCents) / 100,
      };
    });
  return {
    id: saved.estimateId,
    estimateId: saved.estimateId,
    estimateNumber: saved.estimateNumber,
    versionId: saved.versionId,
    versionNumber: saved.versionNumber,
    jobName: saved.draft.jobTitle,
    client: saved.draft.customerName,
    customerEmail: saved.draft.customerEmail,
    address: saved.draft.propertyAddress,
    contact: '',
    siteType: 'Single-family home',
    startDate: '',
    workers: crewPlan?.[1] ?? '1',
    days: crewPlan?.[2] ?? '1',
    scheduleNotes: saved.draft.scheduleTerms?.replace(CREW_PLAN_LINE, '').trim() ?? '',
    scope: saved.draft.scopeSummary,
    siteNotes: saved.draft.accessNotes || saved.draft.assumptions || '',
    clientNotes: saved.draft.exclusions || '',
    fixedPriceStatement: saved.draft.fixedPriceStatement,
    expirationDate: saved.draft.expirationDate,
    overhead: overheadMatch ? Number(overheadMatch[1]) : 0,
    lines,
    readiness: { scope: false, measurements: false, materials: false, start: false },
    status: saved.versionStatus,
    progress: 'not_started',
    updatedAt,
  };
}

function bidLineTotalCents(line: Pick<BidLine, 'qty' | 'rate'>) {
  return Math.round(line.qty * Math.round(line.rate * 100));
}

function calculateDraftSubtotalCents(draft: BidDraft) {
  return draft.lines.reduce((sum, line) => sum + bidLineTotalCents(line), 0);
}

function calculateDraftTotal(draft: BidDraft) {
  const subtotalCents = calculateDraftSubtotalCents(draft);
  return (subtotalCents + Math.round(subtotalCents * (draft.overhead / 100))) / 100;
}

function jobProgressLabel(progress: JobProgress) {
  return {
    not_started: 'Not started',
    scheduled: 'Scheduled',
    in_progress: 'In progress',
    complete: 'Complete',
  }[progress];
}

function bidStatusLabel(status: BidStatus) {
  return {
    draft: 'Draft', sent: 'Sent', viewed: 'Viewed', accepted: 'Accepted', declined: 'Declined',
    expired: 'Expired', superseded: 'Superseded', revoked: 'Revoked',
  }[status];
}

function bidStatusTone(status: BidStatus) {
  return status === 'accepted' ? 'status-green' : status === 'declined' ? 'status-red' : status === 'sent' || status === 'viewed' ? 'status-olive' : 'status-stone';
}

function safeFileName(value: string) {
  return (value || 'contractor-planner').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function downloadText(filename: string, content: string, contentType: string) {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function inlineLogoForDownload(html: string, logoSource?: string) {
  if (!logoSource?.startsWith('/')) return html;
  try {
    const response = await fetch(logoSource);
    if (!response.ok) return html;
    const blob = await response.blob();
    const file = new FileReader();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      file.onload = () => typeof file.result === 'string' ? resolve(file.result) : reject(new Error('Unable to read logo'));
      file.onerror = () => reject(file.error ?? new Error('Unable to read logo'));
      file.readAsDataURL(blob);
    });
    return html.replaceAll(`src="${escapeHtml(logoSource)}"`, `src="${dataUrl}"`);
  } catch {
    return html;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character] ?? character));
}

function documentStyles() {
  return `*{box-sizing:border-box}@page{margin:14mm}body{font-family:Arial,sans-serif;color:#29231f;background:#fff;max-width:860px;margin:32px auto;padding:0 24px}.solo-doc{color:#29231f}.solo-doc-header{display:flex;justify-content:space-between;align-items:center;gap:24px;border-bottom:4px solid #64743b;padding:0 0 18px}.solo-doc-brand{display:flex;align-items:center;gap:14px}.solo-doc-logo{display:block;max-width:100px;max-height:94px;object-fit:contain}.solo-doc-company{font-size:17px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.solo-doc-kicker{margin-top:4px;color:#64743b;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}.solo-doc-number{text-align:right;color:#786e66;font-size:12px;line-height:1.7}.solo-doc-number strong{display:block;color:#29231f;font-size:14px}.solo-doc-overview{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;margin:24px 0}.solo-doc-party{color:#5d5148;font-size:13px;line-height:1.7}.solo-doc-party strong{display:block;color:#29231f;font-size:16px}.solo-doc-label{margin:0 0 5px;color:#64743b;font-size:10px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}.solo-doc-price{min-width:220px;padding:14px 16px;border:2px solid #64743b;background:#f4eee5;text-align:right}.solo-doc-price span{display:block;color:#64743b;font-size:10px;font-weight:700;letter-spacing:.13em;text-transform:uppercase}.solo-doc-price strong{display:block;margin-top:4px;font-size:26px}.solo-doc-price small{display:block;margin-top:3px;color:#786e66;font-size:10px}.solo-doc h1{margin:26px 0 6px;font-size:29px;line-height:1.15}.solo-doc h2{margin:24px 0 9px;padding-bottom:6px;border-bottom:2px solid #29231f;color:#29231f;font-size:12px;letter-spacing:.13em;text-transform:uppercase}.solo-doc p{margin:0;color:#5d5148;font-size:13px;line-height:1.65;white-space:pre-wrap}.solo-doc-table{width:100%;margin-top:10px;border-collapse:collapse;font-size:12px}.solo-doc-table th,.solo-doc-table td{padding:10px 8px;border-bottom:1px solid #ddd5ca;text-align:left;vertical-align:top}.solo-doc-table th{background:#eee8df;color:#786e66;font-size:10px;letter-spacing:.1em;text-transform:uppercase}.solo-doc-table th:last-child,.solo-doc-table td:last-child{text-align:right}.solo-doc-table small{display:block;margin-top:3px;color:#786e66;font-size:10px}.solo-doc-total{display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding:13px 14px;border-top:2px solid #29231f;background:#f4eee5;font-weight:700}.solo-doc-total strong{font-size:20px}.solo-doc-terms{margin-top:20px;padding:14px 16px;border-left:4px solid #64743b;background:#f4eee5}.solo-doc-footer{margin-top:26px;padding-top:12px;border-top:1px solid #d3cbc0;color:#786e66;font-size:10px;line-height:1.6}.solo-doc-invoice-note{margin-top:16px;padding:13px;background:#f4eee5;color:#5d5148;font-size:12px;line-height:1.6}.solo-agreement section{break-inside:avoid}.solo-agreement h1{font-size:25px;text-align:center}.solo-doc-signatures{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:24px;padding-top:18px;border-top:1px solid #d3cbc0}.solo-doc-contact{min-width:180px}.solo-invoice-summary{margin-top:18px}.solo-invoice-summary h2{margin-bottom:0}.solo-invoice-summary-grid{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid #d3cbc0;background:#f4eee5}.solo-invoice-summary-grid div{padding:12px 10px;border-right:1px solid #d3cbc0}.solo-invoice-summary-grid div:last-child{border-right:0}.solo-invoice-summary-grid span{display:block;color:#786e66;font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.solo-invoice-summary-grid strong{display:block;margin-top:5px;font-size:15px}.solo-invoice-fields{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:18px;padding:12px 14px;border:1px solid #d3cbc0;background:#fffdfa;color:#5d5148;font-size:12px}.solo-invoice-prepared{margin-top:20px;text-align:center;font-size:12px;font-weight:700}@media(max-width:640px){.solo-invoice-summary-grid{grid-template-columns:repeat(2,1fr)}.solo-invoice-summary-grid div:nth-child(2){border-right:0}.solo-invoice-fields{grid-template-columns:1fr}}@media print{body{max-width:none;margin:0;padding:0}.solo-doc{break-inside:auto}.solo-doc-header,.solo-doc-overview,.solo-doc-terms,.solo-doc-invoice-note{break-inside:avoid}tr,img{break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;
}

function estimateDocumentMarkup(draft: BidDraft, settings: PlannerSettings) {
  const subtotalCents = calculateDraftSubtotalCents(draft);
  const adjustmentCents = Math.max(0, Math.round(subtotalCents * (draft.overhead / 100)));
  const totalCents = subtotalCents + adjustmentCents;
  const taxCents = 0;
  const depositCents = Math.round(totalCents * 0.5);
  const estimateNumber = draft.estimateNumber || 'Draft estimate';
  const version = draft.versionNumber ? `Version ${draft.versionNumber}` : (draft.estimateId ? 'Saved estimate' : 'Not yet saved');
  const logo = settings.logoDataUrl ? `<img class="solo-doc-logo" src="${escapeHtml(settings.logoDataUrl)}" alt="${escapeHtml(settings.companyName)} logo">` : '';
  const rows = draft.lines.map((line) => `<tr><td><strong>${escapeHtml(line.service)}</strong><small>${escapeHtml(line.category)} · ${escapeHtml(String(line.qty))} ${escapeHtml(line.unit)}</small></td><td>${money(bidLineTotalCents(line) / 100)}</td></tr>`).join('');
  const adjustmentRow = adjustmentCents > 0 ? `<tr><td><strong>Project-level fixed-price adjustment</strong><small>Included in the fixed project price</small></td><td>${money(adjustmentCents / 100)}</td></tr>` : '';
  const expiryDate = draft.expirationDate ? new Date(`${draft.expirationDate}T12:00:00`) : null;
  const expiryText = expiryDate && !Number.isNaN(expiryDate.getTime()) ? `Valid through ${expiryDate.toLocaleDateString('en-US')}` : '';
  const customerContact = [draft.customerEmail, draft.contact].filter(Boolean).map(escapeHtml).join(' · ');
  return `<article class="solo-doc solo-estimate"><header class="solo-doc-header"><div class="solo-doc-brand">${logo}<div><div class="solo-doc-company">${escapeHtml(settings.companyName || 'Solo Stone Services')}</div><div class="solo-doc-kicker">Fixed-price estimate</div></div></div><div class="solo-doc-number"><span>Estimate</span><strong>${escapeHtml(estimateNumber)}</strong>${escapeHtml(version)}</div></header><h1>${escapeHtml(draft.jobName || 'Untitled estimate')}</h1><div class="solo-doc-overview"><div class="solo-doc-party"><div class="solo-doc-label">Prepared for</div><strong>${escapeHtml(draft.client || 'Client not named')}</strong>${escapeHtml(draft.address || 'Service address not provided')}${customerContact ? `<br>${customerContact}` : ''}${draft.startDate ? `<br>Target start: ${escapeHtml(draft.startDate)}` : ''}</div><div class="solo-doc-price"><span>Fixed job price</span><strong>${money(totalCents / 100)}</strong><small>Not based on hours worked</small></div></div><section><h2>Scope of work</h2><p>${escapeHtml(draft.scope || 'No scope entered.')}</p></section><section><h2>Fixed-price breakdown</h2><table class="solo-doc-table"><thead><tr><th>Included work</th><th>Line amount</th></tr></thead><tbody>${rows || '<tr><td colspan="2">No services priced yet.</td></tr>'}${adjustmentRow}</tbody></table><div class="solo-doc-total"><span>Subtotal</span><strong>${money(subtotalCents / 100)}</strong></div><div class="solo-doc-total"><span>Tax</span><strong>${money(taxCents / 100)}</strong></div><div class="solo-doc-total"><span>Total</span><strong>${money(totalCents / 100)}</strong></div></section><section class="solo-doc-terms"><div class="solo-doc-label">Deposit & fixed-price terms</div><p>50% deposit due to reserve time and materials: ${money(depositCents / 100)}. ${escapeHtml(draft.fixedPriceStatement || FIXED_PRICE_STATEMENT)} Additional work will receive a new estimate.</p></section><section><h2>Client notes / exclusions</h2><p>${escapeHtml(draft.clientNotes || 'No client notes.')}</p></section><footer class="solo-doc-footer">Office: ${COMPANY_OFFICE} · ${COMPANY_EMAIL} · Cell: ${COMPANY_CELL}<br>Tax not included${expiryText ? ` · ${escapeHtml(expiryText)}` : ''}</footer></article>`;
}

function serviceAgreementMarkup(draft: BidDraft, settings: PlannerSettings) {
  const subtotalCents = calculateDraftSubtotalCents(draft);
  const adjustmentCents = Math.max(0, Math.round(subtotalCents * (draft.overhead / 100)));
  const totalCents = subtotalCents + adjustmentCents;
  const depositCents = Math.round(totalCents * 0.5);
  const remainingCents = totalCents - depositCents;
  const estimateNumber = draft.estimateNumber || 'Pending';
  const section = (number: string, title: string, body: string) => `<section><h2>${number}. ${title}</h2><p>${body}</p></section>`;
  const customer = escapeHtml(draft.client || 'Customer');
  const address = escapeHtml(draft.address || 'Address not provided');
  return `<article class="solo-doc solo-agreement"><header class="solo-doc-header"><div class="solo-doc-brand">${settings.logoDataUrl ? `<img class="solo-doc-logo" src="${escapeHtml(settings.logoDataUrl)}" alt="${escapeHtml(settings.companyName)} logo">` : ''}<div><div class="solo-doc-company">${escapeHtml(settings.companyName || 'Solo Stone Services')}</div><div class="solo-doc-kicker">Landscaping service agreement</div></div></div><div class="solo-doc-number"><span>Estimate No.</span><strong>${escapeHtml(estimateNumber)}</strong>${escapeHtml(new Date().toLocaleDateString('en-US'))}</div></header><h1>LANDSCAPING SERVICE AGREEMENT</h1><p>This Service Agreement (“Agreement”) is between ${escapeHtml(settings.companyName || 'Solo Stone Services')} (“Contractor”) and the customer identified on the accompanying estimate or bid (“Customer”). By accepting the bid and paying the required deposit, Customer agrees to the following terms.</p>${section('1', 'Scope of Work', 'Contractor will provide the labor, materials, equipment, and services described in the accepted bid or estimate. Any work requested outside the original scope may require additional charges and must be approved by the Customer before the additional work is performed.')}${section('2', 'Deposit & Scheduling', 'Upon acceptance of the bid, a 50% deposit of the total quoted price is required before the job will be scheduled. A job is not considered scheduled or reserved until the required deposit has been received. The remaining 50% balance is due immediately upon completion of the agreed-upon work unless otherwise stated in writing.')}${section('3', 'Payment', 'Payment must be made in cash. The only checks accepted are checks drawn on Johnson City Bank. Checks from any other financial institution will not be accepted. Customer is responsible for having final payment available when the work is completed.')}${section('4', 'Changes & Additional Work', 'The quoted price covers only the work described in the accepted bid. Changes requested by the Customer, additional services, unforeseen site conditions, or additional materials may result in additional charges. Contractor will notify the Customer of significant additional costs before proceeding with work outside the original scope whenever reasonably possible.')}${section('5', 'Access to Property', 'Customer agrees to provide reasonable access to the property on scheduled workdays. Customer is responsible for identifying known underground utilities, private lines, irrigation components, septic systems, invisible fencing, or other concealed property features that may affect the work.')}${section('6', 'Weather & Scheduling', 'Landscaping and outdoor work may be affected by rain, severe weather, ground conditions, material availability, equipment issues, or other circumstances outside Contractor’s reasonable control. Scheduled dates may therefore be adjusted when necessary. A weather or unavoidable scheduling delay does not constitute abandonment of the job.')}${section('7', 'Customer Responsibilities', 'Before work begins, Customer should remove vehicles, furniture, decorations, toys, pet waste, and other personal property from the work area when applicable. Pets and children must be kept safely away from active work areas and equipment.')}${section('8', 'Existing Property Conditions', 'Contractor will use reasonable care while performing services but is not responsible for pre-existing damage, unhealthy or diseased vegetation, concealed conditions, or damage caused by conditions that could not reasonably have been identified before work began.')}${section('9', 'Plants, Lawns & Landscaping', 'Because plant and lawn health can be affected by weather, watering, soil conditions, pests, disease, animals, and Customer maintenance after installation, Contractor cannot guarantee the continued survival or condition of plants, grass, seed, sod, or other living materials unless a separate written warranty is specifically provided.')}${section('10', 'Completion & Final Payment', 'Work will be considered complete when the services described in the accepted bid have been substantially performed. Any concern regarding the completed work should be brought to Contractor’s attention promptly so there is an opportunity to inspect and address the concern. The remaining 50% balance is due upon completion.')}${section('11', 'Acceptance', 'By signing below, Customer confirms that they have reviewed and accepted the accompanying bid, understand the scope of work, and agree to the payment and service terms contained in this Agreement.') }<div class="solo-doc-signatures"><p><strong>Customer Name:</strong> ${customer}<br><strong>Address:</strong> ${address}<br><strong>Bid/Estimate Number:</strong> ${escapeHtml(estimateNumber)}<br><strong>Total Bid Amount:</strong> ${money(totalCents / 100)}<br><strong>Deposit Due:</strong> ${money(depositCents / 100)}<br><strong>Remaining Balance:</strong> ${money(remainingCents / 100)}</p><p>Customer Signature: _______________________________ Date: __________________<br><br>Contractor Signature: ______________________________ Date: __________________</p></div><footer class="solo-doc-footer">Office: ${COMPANY_OFFICE} · ${COMPANY_EMAIL} · Cell: ${COMPANY_CELL}<br>Prepared by: Jenn Requenes, ${escapeHtml(settings.companyName || 'Solo Stone Services')} Accounts</footer></article>`;
}

function serviceAgreementHtml(draft: BidDraft, settings: PlannerSettings) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Service Agreement · ${escapeHtml(draft.jobName || settings.companyName)}</title><style>${documentStyles()}</style></head><body>${serviceAgreementMarkup(draft, settings)}</body></html>`;
}


function estimateHtml(draft: BidDraft, settings: PlannerSettings) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(draft.estimateNumber || draft.jobName || 'Estimate')} · ${escapeHtml(settings.companyName)}</title><style>${documentStyles()}</style></head><body>${estimateDocumentMarkup(draft, settings)}</body></html>`;
}


function timesheetHours(entry: TimesheetEntry) {
  const [startHour, startMinute] = entry.start.split(':').map(Number);
  const [endHour, endMinute] = entry.end.split(':').map(Number);
  const minutes = Math.max(0, (endHour * 60 + endMinute) - (startHour * 60 + startMinute) - entry.breakMinutes);
  return Math.round((minutes / 60) * 100) / 100;
}

function timesheetCsv(entries: TimesheetEntry[], companyName: string) {
  const csvCell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  return [
    ['Company', companyName],
    [],
    ['Date', 'Job', 'Worker', 'Role', 'Start', 'End', 'Break minutes', 'Hours', 'Earned', 'Notes'],
    ...entries.map((entry) => [entry.date, entry.job, entry.worker, entry.role, entry.start, entry.end, entry.breakMinutes, timesheetHours(entry), entry.earnedCents === undefined ? '' : (entry.earnedCents / 100).toFixed(2), entry.notes]),
  ].map((row) => row.map(csvCell).join(',')).join('\n');
}

function SectionRule({ title, icon: Icon, accent = false }: { title: string; icon: typeof Wrench; accent?: boolean }) {
  return (
    <div className={`mb-4 mt-7 flex items-center gap-2 first:mt-0 ${accent ? 'text-[#64743b]' : 'text-[#29231f]'}`}>
      <Icon size={18} strokeWidth={2.5} />
      <h2 className="font-display text-[15px] font-bold uppercase tracking-[0.17em]">{title}</h2>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  className = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="label-caps">{label}</span>
      <input
        data-testid={`input-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm font-medium"
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block">
      <span className="label-caps">{label}</span>
      <textarea
        data-testid={`textarea-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        className="planner-input mt-1 w-full resize-none rounded-sm px-2.5 py-2 text-sm leading-relaxed"
        rows={3}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="label-caps">{label}</span>
      <select
        data-testid={`select-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm font-medium"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
    </label>
  );
}

function CheckItem({
  id,
  label,
  checked,
  onChange,
  disabled = false,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      data-testid={`button-readiness-${id}`}
      type="button"
      disabled={disabled}
      onClick={onChange}
      className={`flex w-full items-start gap-2 rounded-sm p-2 text-left transition-colors hover:bg-[#e8e0d5] disabled:cursor-not-allowed ${checked ? 'opacity-65' : ''}`}
    >
      <span className={`mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-sm border ${checked ? 'border-[#64743b] bg-[#64743b] text-white' : 'border-[#9d9185] bg-white/70 text-transparent'}`}>
        <Check size={13} strokeWidth={3} />
      </span>
      <span className={`text-sm font-medium ${checked ? 'text-[#786e66] line-through' : 'text-[#332b25]'}`}>{label}</span>
    </button>
  );
}

type OpsTone = 'green' | 'olive' | 'yellow' | 'red' | 'stone';

function OpsSection({ title, icon: Icon, children, accent = false }: { title: string; icon: typeof Wrench; children?: ReactNode; accent?: boolean }) {
  return (
    <section className="mb-6">
      <div className={`mb-3 flex items-center gap-2 border-b-[3px] border-[#332b25] pb-1 ${accent ? 'text-[#64743b]' : 'text-[#29231f]'}`}>
        <Icon size={18} strokeWidth={2.5} />
        <h2 className="font-display text-[15px] font-bold uppercase tracking-[0.17em]">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function OpsTable({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-sm border border-[#d3cbc0] bg-white/65">
      <table className="w-full min-w-[520px] text-left text-xs">
        <thead className="bg-[#e7e0d6] font-mono uppercase tracking-wider text-[#786e66]">
          <tr>{headers.map((header) => <th key={header} className="px-3 py-2 font-bold">{header}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-[#e1d9ce]">
          {rows.map((row, rowIndex) => <tr key={rowIndex} className="text-[#41372f]">{row.map((cell, cellIndex) => <td key={cellIndex} className="px-3 py-2.5">{cell}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

function OpsPill({ label, tone = 'stone' }: { label: string; tone?: OpsTone }) {
  return <span className={`status-pill status-${tone}`}>{label}</span>;
}

function OpsCards({ items, prefix }: { items: { title: string; meta: string; status?: string; tone?: OpsTone; detail?: string }[]; prefix: string }) {
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div data-testid={`card-${prefix}-${index}`} key={`${prefix}-${item.title}`} className="workbook-paper rounded-sm p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-bold text-[#29231f]">{item.title}</div>
              <div className="mt-1 font-mono text-xs text-[#786e66]">{item.meta}</div>
              {item.detail && <div className="mt-2 text-xs leading-relaxed text-[#5d5148]">{item.detail}</div>}
            </div>
            {item.status && <OpsPill label={item.status} tone={item.tone} />}
          </div>
        </div>
      ))}
    </div>
  );
}

type ChecklistNote = { id: string; text: string; checked: boolean };

function ChecklistPanel({ userId }: { userId?: string }) {
  const storageKey = `contractor-planner-checklist:${userId}`;
  const [notes, setNotes] = useState(() => readStorage<ChecklistNote[]>(storageKey, []));
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  function saveNotes(next: ChecklistNote[]) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      setNotes(next);
      setError('');
      return true;
    } catch {
      setError('Could not save checklist notes in this browser.');
      return false;
    }
  }

  return (
    <main className="mx-auto max-w-[1600px] p-3 pb-16 md:p-7 md:pb-20">
      <h1 className="font-display text-4xl font-bold tracking-tight md:text-6xl">Checklists</h1>
      <p className="mt-3 text-[#786e66]">Keep notes and reminders here. They’re saved in this browser.</p>
      <section className="workbook-page mt-5 max-w-3xl rounded-md p-5 md:p-7" aria-label="Checklist notes">
        <form onSubmit={(event) => {
          event.preventDefault();
          const text = draft.trim();
          if (text && saveNotes([...notes, { id: crypto.randomUUID(), text, checked: false }])) setDraft('');
        }}>
          <label className="block">
            <span className="label-caps">New note</span>
            <textarea rows={3} required value={draft} onChange={(event) => setDraft(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" />
          </label>
          <button type="submit" disabled={!draft.trim()} className="action-primary mt-3"><Plus size={16} /> Add note</button>
        </form>
        {error && <p role="alert" className="mt-3 text-sm text-[#a32e29]">{error}</p>}
        {notes.length === 0 ? <p className="mt-5 text-sm text-[#786e66]">No notes yet.</p> : (
          <ul className="mt-5 space-y-2">
            {notes.map((note) => (
              <li key={note.id} className="workbook-paper flex items-start gap-3 rounded-sm p-3">
                <label className="flex min-w-0 flex-1 items-start gap-2">
                  <input type="checkbox" checked={note.checked} onChange={(event) => {
                    const checked = event.target.checked;
                    saveNotes(notes.map((item) => item.id === note.id ? { ...item, checked } : item));
                  }} className="mt-1 accent-[#64743b]" />
                  <span className={`whitespace-pre-wrap break-words text-sm ${note.checked ? 'text-[#786e66] line-through' : ''}`}>{note.text}</span>
                </label>
                <button type="button" aria-label={`Delete note: ${note.text}`} onClick={() => saveNotes(notes.filter((item) => item.id !== note.id))} className="icon-button text-[#a32e29]"><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function StaffInvitationForm() {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>();

  return (
    <form className="mt-4 border-t border-[#d3cbc0] pt-3" onSubmit={async (event) => {
      event.preventDefault();
      if (sending || !email.trim()) return;
      setSending(true);
      setFeedback(undefined);
      try {
        const response = await fetch('/api/staff/invitations', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim() }),
        });
        const result: { error?: string; status?: string } | null = await response.json().catch(() => null);
        if (!response.ok || !result?.status) throw new Error(result?.error || 'Could not send the invitation.');
        setFeedback({ text: result.status === 'access_granted' ? 'Staff access enabled for this account.' : 'Staff invitation sent.', error: false });
        setEmail('');
      } catch (error) {
        setFeedback({ text: error instanceof Error ? error.message : 'Could not send the invitation.', error: true });
      } finally {
        setSending(false);
      }
    }}>
      <h3 className="label-caps">Invite user</h3>
      <label className="mt-2 block text-sm">
        Staff email
        <input type="email" required maxLength={254} value={email} disabled={sending} onChange={(event) => setEmail(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" />
      </label>
      <button type="submit" disabled={sending || !email.trim()} className="action-primary mt-3 w-full">
        <UserCheck size={16} /> {sending ? 'Inviting…' : 'Send invitation'}
      </button>
      {feedback && <p role={feedback.error ? 'alert' : 'status'} className={`mt-2 text-sm ${feedback.error ? 'text-[#a32e29]' : 'text-[#236b4a]'}`}>{feedback.text}</p>}
    </form>
  );
}

function OperationsShell({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-[1600px] p-3 pb-16 md:p-7 md:pb-20">
      <div role="note" className="mb-5 rounded-sm border border-[#c9c0b5] bg-[#f7f2ea] px-4 py-3 text-sm text-[#5d5148]"><strong>Starter workspace.</strong> Update the sample cards with your real jobs, customers, and vendor notes as you go.</div>
      <div className="mb-5 max-w-3xl px-1 md:mb-7 md:px-0">
        <div className="label-caps text-[#64743b]">{eyebrow}</div>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-[-0.05em] text-[#29231f] md:text-6xl">{title}</h1>
        <p className="mt-3 text-base text-[#786e66]">{description}</p>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">{children}</div>
    </main>
  );
}

function CustomerRateForm({ customer, onSaved }: { customer: CustomerRecord; onSaved: (customer: CustomerRecord) => void }) {
  const [type, setType] = useState(customer.billingRateType ?? '');
  const [amount, setAmount] = useState(customer.billingRateCents == null ? '' : (customer.billingRateCents / 100).toFixed(2));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const input = 'planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm';
  return <form className="workbook-page rounded-md p-5" onSubmit={async (event) => {
    event.preventDefault();
    if (saving) return;
    const cents = Math.round(Number(amount) * 100);
    setSaving(true);
    try {
      const { customer: updated } = await saveCustomerRate(customer.id, type === 'flat' || type === 'hourly' ? { type, cents } : null);
      onSaved({ ...customer, ...updated });
      setMessage('Customer rate saved for future jobs.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save the rate.'); }
    finally { setSaving(false); }
  }}>
    <h2 className="font-display text-2xl font-bold">Customer billing rate</h2>
    <p className="mt-2 text-sm">{customer.name}</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <label>Rate type<select className={input} value={type} onChange={(event) => setType(event.target.value)}><option value="">No default</option><option value="hourly">Hourly</option><option value="flat">Flat per job</option></select></label>
      {type && <label>{type === 'hourly' ? 'Rate per hour ($)' : 'Flat per job ($)'}<input className={input} type="number" min="0.01" max="10000000" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label>}
    </div>
    <button className="action-primary mt-4" disabled={saving}>Save customer rate</button>
    {message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </form>;
}

function ClientsPanel() {
  const [assignedCrew, setAssignedCrew] = useState('');
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [message, setMessage] = useState('');
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '', address: '', city: 'Johnson City', region: 'TX', zip: '', accessNotes: '' });
  const [job, setJob] = useState({ title: '', type: 'handyman' as 'handyman' | 'lawn_care' | 'landscaping' | 'construction', date: '', start: '08:00', end: '12:00', billingMethod: 'default' as 'default' | 'flat' | 'hourly', price: '', notes: '' });
  useEffect(() => { void getCustomers().then((result) => { setCustomers((current) => [...result.customers, ...current.filter((item) => !result.customers.some((saved) => saved.id === item.id))]); setSelectedCustomerId((current) => current || result.customers[0]?.id || ''); }).catch((error) => setMessage(error instanceof Error ? error.message : 'Could not load customers.')); }, []);
  const selected = customers.find((item) => item.id === selectedCustomerId);
  const addCustomer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (addingCustomer) return;
    setAddingCustomer(true);
    setMessage('');
    try {
      const result = await createCustomer({
        name: customer.name, email: customer.email, phone: customer.phone,
        property: { addressLine1: customer.address, addressLine2: '', city: customer.city, region: customer.region, postalCode: customer.zip, accessNotes: customer.accessNotes },
      });
      setCustomers((current) => [...current, result.customer]);
      setSelectedCustomerId(result.customer.id);
      setCustomer({ name: '', email: '', phone: '', address: '', city: 'Johnson City', region: 'TX', zip: '', accessNotes: '' });
      setMessage(`${result.customer.name} added. You can schedule work below.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not add customer.');
    } finally {
      setAddingCustomer(false);
    }
  };
  const scheduleJob = async (event: React.FormEvent) => { event.preventDefault(); const property = selected?.properties[0]; if (!selected || !property) { setMessage('Select a customer with a service address first.'); return; } const priceCents = job.billingMethod === 'default' ? null : Math.round(Number(job.price) * 100); if (priceCents !== null && (!Number.isFinite(priceCents) || priceCents < 1 || priceCents > 1_000_000_000)) { setMessage('Enter a price between $0.01 and $10,000,000.'); return; } try { const start = businessLocalToIso(job.date, job.start); const end = businessLocalToIso(job.date, job.end); const result = await createDirectJob({ customerId: selected.id, propertyId: property.id, serviceType: job.type, title: job.title, description: job.notes, fixedPriceCents: job.billingMethod === 'flat' ? priceCents : null, hourlyRateCents: job.billingMethod === 'hourly' ? priceCents : null, serviceDate: job.date, scheduledStart: start, scheduledEnd: end, assignedCrew, dispatchNotes: '', internalNotes: '', status: 'scheduled' }); setMessage(`${result.job.jobNumber} scheduled for ${selected.name}.`); setJob((current) => ({ ...current, title: '', billingMethod: 'default', price: '', notes: '' })); } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not schedule job.'); } };
  const field = (label: string, value: string, onChange: (value: string) => void, type = 'text', required = false) => <label className="block"><span className="label-caps">{label}</span><input required={required} type={type} value={value} onChange={(event) => onChange(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label>;
  return <main className="mx-auto max-w-[1600px] p-3 pb-16 md:p-7 md:pb-20"><div className="mb-5"><div className="label-caps text-[#64743b]">Customer care · direct entry</div><h1 className="mt-2 font-display text-4xl font-bold tracking-[-0.05em] text-[#29231f] md:text-6xl">Clients & jobs</h1><p className="mt-3 text-base text-[#786e66]">Add an existing customer and schedule work without creating an estimate.</p></div>{message && <div role="status" className="mb-5 rounded-sm border border-[#c9c0b5] bg-[#f7f2ea] px-4 py-3 text-sm text-[#5d5148]">{message}</div>}<div className="grid items-start gap-5 xl:grid-cols-2"><form onSubmit={addCustomer} className="workbook-page rounded-md p-5 md:p-7"><div className="label-caps text-[#64743b]">New customer</div><h2 className="mt-1 font-display text-2xl font-bold">Add client and address</h2><div className="mt-5 grid gap-3 sm:grid-cols-2">{field('Name', customer.name, (value) => setCustomer((current) => ({ ...current, name: value })), 'text', true)}{field('Email', customer.email, (value) => setCustomer((current) => ({ ...current, email: value })), 'email')}{field('Phone', customer.phone, (value) => setCustomer((current) => ({ ...current, phone: value })))}{field('Service address', customer.address, (value) => setCustomer((current) => ({ ...current, address: value })), 'text', true)}{field('City', customer.city, (value) => setCustomer((current) => ({ ...current, city: value })))}{field('State', customer.region, (value) => setCustomer((current) => ({ ...current, region: value })))}{field('ZIP', customer.zip, (value) => setCustomer((current) => ({ ...current, zip: value })))}</div><button type="submit" disabled={addingCustomer} className="action-primary mt-5">{addingCustomer ? 'Adding customer…' : 'Add customer'}</button></form><form onSubmit={scheduleJob} className="workbook-page rounded-md p-5 md:p-7"><div className="label-caps text-[#64743b]">Direct scheduling</div><h2 className="mt-1 font-display text-2xl font-bold">Schedule a job</h2><label className="mt-5 block"><span className="label-caps">Customer</span><select required value={selectedCustomerId} onChange={(event) => setSelectedCustomerId(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm"><option value="">Select existing customer</option>{customers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><div className="mt-3 grid gap-3 sm:grid-cols-2">{field('Job title', job.title, (value) => setJob((current) => ({ ...current, title: value })), 'text', true)}{field('Date', job.date, (value) => setJob((current) => ({ ...current, date: value })), 'date', true)}{field('Start time', job.start, (value) => setJob((current) => ({ ...current, start: value })), 'time', true)}{field('End time', job.end, (value) => setJob((current) => ({ ...current, end: value })), 'time', true)}</div><label className="mt-3 block"><span className="label-caps">Service type</span><select value={job.type} onChange={(event) => setJob((current) => ({ ...current, type: event.target.value as typeof current.type }))} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm"><option value="handyman">Handyman</option><option value="lawn_care">Lawn care</option><option value="landscaping">Landscaping</option><option value="construction">Contract labor</option></select></label><fieldset className="mt-3 grid gap-3 sm:grid-cols-2">
          <legend className="label-caps">Job pricing</legend>
          <label className="block"><span className="label-caps">Billing method</span><select value={job.billingMethod} onChange={(event) => setJob((current) => ({ ...current, billingMethod: event.target.value as typeof current.billingMethod }))} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm"><option value="default">Use saved customer rate, if any</option><option value="flat">Flat price</option><option value="hourly">Hourly rate</option></select></label>
          {job.billingMethod !== 'default' && <label className="block"><span className="label-caps">{job.billingMethod === 'hourly' ? 'Hourly rate ($)' : 'Flat price ($)'}</span><input required type="number" min="0.01" max="10000000" step="0.01" value={job.price} onChange={(event) => setJob((current) => ({ ...current, price: event.target.value }))} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label>}
        </fieldset><div className="mt-3"><EmployeeAssignment value={assignedCrew} onChange={setAssignedCrew} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></div><button type="submit" className="action-primary mt-5" disabled={!selected}>Schedule job</button>{selected && <p className="mt-3 text-xs text-[#786e66]">Address: {selected.properties[0]?.addressLine1 || 'No address on file'}</p>}</form>{selected && <CustomerRateForm key={selected.id} customer={selected} onSaved={(updated) => setCustomers((current) => current.map((item) => item.id === updated.id ? updated : item))} />}</div></main>;
}

function OperationsPanel({ panel, companyName, logoSrc, approvedJobId, checklistUserId }: { checklistUserId?: string; panel: PanelId; companyName: string; logoSrc?: string; approvedJobId?: string }) {
  if (panel === 'employees') return <EmployeesPanel />;
  if (panel === 'compliance') return <ChecklistPanel userId={checklistUserId} />;
  if (panel === 'clients') return <ClientsPanel />;
  if (panel === 'appointments' || panel === 'site' || panel === 'morning') return <JobSchedulePanel key={panel} todayOnly={panel === 'morning'} initialJobId={approvedJobId} showCalendar={panel === 'appointments'} />;
  if (panel === 'financials') return <FinancialsPanel companyName={companyName} logoSrc={logoSrc} officePhone={COMPANY_OFFICE} cellPhone={COMPANY_CELL} email={COMPANY_EMAIL} />;
  const details: Record<Exclude<PanelId, 'bid' | 'timesheets' | 'compliance' | 'employees'>, { eyebrow: string; title: string; description: string; action: string }> = {
    appointments: { eyebrow: 'Appointments · service calls and jobs', title: 'Appointments', description: 'Schedule customer visits and jobs, then send them to your connected Google Calendar.', action: 'Connect Google Calendar above to sync appointments.' },
    morning: { eyebrow: 'Today · ready for your first job', title: 'Today', description: 'Add your real visits and office follow-ups as they are booked.', action: 'Your daily schedule will appear here once you add a job.' },
    site: { eyebrow: 'Field work · no jobs yet', title: 'Field Work', description: 'Keep the field owner’s stops, progress notes, and closeout details together.', action: 'Create an estimate first, then use its job details here.' },
    materials: { eyebrow: 'Materials · no items yet', title: 'Materials', description: 'Track customer-approved materials, pickups, receipts, and disposal for real jobs.', action: 'Materials will appear here when you add them to a job.' },
    financials: { eyebrow: 'Money · no activity yet', title: 'Money', description: 'Keep estimate totals, expenses, invoices, and payments tied to actual work.', action: 'Financial activity will appear here after you save an estimate.' },
    clients: { eyebrow: 'Customer care · no customers yet', title: 'Clients', description: 'Keep customer contact, estimate follow-up, and closeout notes in one place.', action: 'Customers will appear here after you create your first estimate.' },
  };
  const detail = details[panel as Exclude<PanelId, 'bid' | 'timesheets' | 'compliance' | 'employees'>];
  return (
    <main className="mx-auto max-w-[1600px] p-3 pb-16 md:p-7 md:pb-20">
      <div className="mb-5 rounded-sm border border-[#c9c0b5] bg-[#f7f2ea] px-4 py-3 text-sm text-[#5d5148]"><strong>Ready for your real work.</strong> This area is empty until you add your own jobs and customers.</div>
      <div className="workbook-page workbook-grid rounded-md p-8 md:p-14">
        <div className="mx-auto flex min-h-[360px] max-w-2xl flex-col items-center justify-center text-center">
          <div className="mb-4 rounded-full border border-[#d3cbc0] bg-white/70 p-4 text-[#64743b]"><ClipboardCheck size={30} /></div>
          <div className="label-caps text-[#64743b]">{detail.eyebrow}</div>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-[-0.05em] text-[#29231f] md:text-6xl">{detail.title}</h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-[#786e66]">{detail.description}</p>
          <p className="mt-8 rounded-sm border border-dashed border-[#b9afa2] bg-white/50 px-5 py-4 font-mono text-xs uppercase tracking-wide text-[#8a7e73]">{detail.action}</p>
        </div>
      </div>
    </main>
  );
}
function TimesheetsPanel({
  entries: localEntries,
  setEntries,
  jobs,
  companyName,
  logoSrc,
  onPrint,
  onDownload,
}: {
  entries: TimesheetEntry[];
  setEntries: Dispatch<SetStateAction<TimesheetEntry[]>>;
  jobs: string[];
  companyName: string;
  logoSrc?: string;
  onPrint: () => void;
  onDownload: (entries: TimesheetEntry[]) => void;
}) {
  const roster = useEmployeeRoster();
  const [scheduledJobs, setScheduledJobs] = useState<JobListItem[]>([]);
  const [serverEntries, setServerEntries] = useState<TimesheetEntry[]>([]);
  const [jobId, setJobId] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [entryId, setEntryId] = useState(() => crypto.randomUUID());
  const selectedJob = scheduledJobs.find(({ job }) => job.id === jobId)?.job;
  const entries = [...serverEntries, ...localEntries];
  async function refreshLedger() {
    const [{ jobs: found }, { entries: time }] = await Promise.all([getJobs(), getWorkdeskTime()]);
    const byId = new Map(found.map(({ job }) => [job.id, job]));
    setScheduledJobs(found);
    setServerEntries(time.map((entry) => {
      const job = byId.get(entry.jobId);
      return { ...entry, date: entry.entryDate, job: job ? `${job.jobNumber} · ${job.title}` : 'Job',
        earnedCents: job?.hourlyRateCents == null ? undefined : Math.round(entry.billableMinutes * job.hourlyRateCents / 60) };
    }));
  }
  useEffect(() => { void refreshLedger().catch((error: unknown) => setNotice(error instanceof Error ? error.message : 'Could not load job time.')); }, []);
  const jobOptions = [...new Set([...jobs, ...entries.map((entry) => entry.job)])];
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    job: 'Unassigned',
    worker: '',
    role: 'Crew member',
    start: '07:00',
    end: '15:30',
    breakMinutes: 30,
    notes: '',
  });
  const updateForm = (key: keyof typeof form, value: string | number) => setForm((current) => ({ ...current, [key]: value }));
  const addEntry = async () => {
    if (!form.worker.trim() || busy) return;
    setBusy(true);
    setNotice('');
    try {
      if (jobId) {
        const { job: _legacyTitle, ...fields } = form;
        await saveWorkdeskTime({ ...fields, id: entryId, jobId });
        setEntryId(crypto.randomUUID());
        setForm((current) => ({ ...current, worker: '', notes: '' }));
        await refreshLedger();
      } else {
        setEntries((current) => [{ ...form, id: `time-${Date.now()}` }, ...current]);
        setForm((current) => ({ ...current, worker: '', notes: '' }));
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not save time.'); }
    finally { setBusy(false); }
  };
  const removeEntry = async (entry: TimesheetEntry) => {
    if (busy) return;
    if (!entry.jobId) { setEntries((current) => current.filter((item) => item.id !== entry.id)); return; }
    setBusy(true);
    try { await deleteWorkdeskTime(entry.id); await refreshLedger(); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Could not remove time.'); }
    finally { setBusy(false); }
  };
  const submitTimesheet = async () => {
    if (!jobId || busy || !window.confirm('Submit logged time, complete this job, and create its draft invoice?')) return;
    setBusy(true);
    try {
      const result = await completeJobAndCreateInvoice(jobId);
      setNotice(`Draft invoice ${result.invoice.invoiceNumber} is ready in Money.`);
      await refreshLedger();
      setJobId('');
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not submit this timesheet.'); }
    finally { setBusy(false); }
  };
  const totalHours = entries.reduce((sum, entry) => sum + timesheetHours(entry), 0);
  const hoursByJob = jobOptions.map((job) => ({ job, hours: entries.filter((entry) => entry.job === job).reduce((sum, entry) => sum + timesheetHours(entry), 0) })).filter((item) => item.hours > 0);

  return (
    <main className="print-timesheets mx-auto max-w-[1600px] p-3 pb-16 md:p-7 md:pb-20">
      <div className="mb-5 flex flex-col justify-between gap-4 px-1 md:mb-7 md:flex-row md:items-end md:px-0">
        <div className="flex items-start gap-3">{logoSrc && <img src={logoSrc} alt={`${companyName} logo`} className="mt-1 max-h-16 w-16 object-contain" />}<div><div className="label-caps text-[#64743b]">Owner labor · field records</div><h1 className="mt-2 font-display text-4xl font-bold tracking-[-0.05em] text-[#29231f] md:text-6xl">Hours</h1><p className="mt-3 text-base text-[#786e66]">Track the field day by job so the office can price work and keep clean records.</p></div></div>
        <div className="flex gap-2 print-hide"><button data-testid="button-print-timesheets" type="button" onClick={onPrint} className="action-secondary"><Printer size={15} /> Print timesheets</button><button data-testid="button-download-timesheets" type="button" onClick={() => onDownload(entries)} className="action-primary"><Download size={15} /> Download CSV</button></div>
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="workbook-paper rounded-sm p-4"><div className="label-caps">Total hours</div><div data-testid="text-timesheet-total-hours" className="mt-1 font-display text-3xl font-bold">{totalHours.toFixed(2)}</div></div>
        <div className="workbook-paper rounded-sm p-4"><div className="label-caps">Entries</div><div className="mt-1 font-display text-3xl font-bold">{entries.length}</div></div>
        <div className="workbook-paper rounded-sm p-4"><div className="label-caps">Company</div><div className="mt-2 truncate font-display text-lg font-bold">{companyName}</div></div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <div className="mb-4 flex items-center gap-2 border-b-[3px] border-[#332b25] pb-1 text-[#64743b]"><Clock3 size={18} strokeWidth={2.5} /><h2 className="font-display text-[15px] font-bold uppercase tracking-[0.17em]">Hours ledger</h2></div>
          <div className="overflow-x-auto rounded-sm border border-[#d3cbc0] bg-white/65">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-[#e7e0d6] font-mono uppercase tracking-wider text-[#786e66]"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Job</th><th className="px-3 py-2">Worker / role</th><th className="px-3 py-2">Start</th><th className="px-3 py-2">End</th><th className="px-3 py-2">Break</th><th className="px-3 py-2 text-right">Hours</th><th className="px-3 py-2 print-hide"></th></tr></thead>
              <tbody className="divide-y divide-[#e1d9ce]">
                {entries.map((entry) => <tr data-testid={`row-timesheet-${entry.id}`} key={entry.id} className="text-[#41372f]"><td className="px-3 py-2.5 whitespace-nowrap">{entry.date}</td><td className="max-w-[180px] px-3 py-2.5 font-medium">{entry.job}</td><td className="px-3 py-2.5"><strong>{entry.worker}</strong><span className="block font-mono text-[10px] text-[#8a7e73]">{entry.role}</span></td><td className="px-3 py-2.5 font-mono">{entry.start}</td><td className="px-3 py-2.5 font-mono">{entry.end}</td><td className="px-3 py-2.5 font-mono">{entry.breakMinutes}m</td><td className="px-3 py-2.5 text-right font-mono font-bold">{timesheetHours(entry).toFixed(2)}{entry.earnedCents !== undefined && <span className="block">{money(entry.earnedCents / 100)}</span>}</td><td className="px-3 py-2.5 text-right print-hide"><button data-testid={`button-delete-timesheet-${entry.id}`} type="button" disabled={busy} onClick={() => void removeEntry(entry)} className="text-[#a39990] hover:text-[#b42318]"><X size={15} /></button></td></tr>)}
                {entries.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-[#786e66]">No hours logged yet. Add the first crew entry beside this ledger.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="mt-5 border-t border-[#d3cbc0] pt-4"><div className="label-caps mb-2">Hours by job</div><div className="grid gap-2 sm:grid-cols-2">{hoursByJob.map((item) => <div key={item.job} className="flex justify-between rounded-sm border border-[#ddd5ca] bg-white/50 px-3 py-2 text-sm"><span className="truncate pr-3">{item.job}</span><strong className="font-mono">{item.hours.toFixed(2)} hrs</strong></div>)}{hoursByJob.length === 0 && <span className="text-sm text-[#786e66]">Job totals appear as entries are added.</span>}</div></div>
        </div>
        <div className="workbook-page workbook-grid !overflow-visible rounded-md print-hide">
          <div className="mb-4 flex items-center gap-2 border-b-[3px] border-[#332b25] pb-1 text-[#64743b]"><Plus size={18} strokeWidth={2.5} /><h2 className="font-display text-[15px] font-bold uppercase tracking-[0.17em]">Add time</h2></div>
          <div className="space-y-3">
            <label className="block"><span className="label-caps">Date</span><input data-testid="input-timesheet-date" type="date" value={form.date} onChange={(event) => updateForm('date', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label>
            <label className="block"><span className="label-caps">Job</span><select data-testid="select-timesheet-job" value={jobId} onChange={(event) => setJobId(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm">
              <option value="">Unassigned time</option>
              {scheduledJobs.filter(({ job }) => ['approved', 'scheduled', 'in_progress'].includes(job.status)).map(({ job, customerName }) => <option key={job.id} value={job.id}>{job.jobNumber} · {job.title} · {customerName}</option>)}
            </select></label>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1"><label className="block"><span className="label-caps">Worker</span><input data-testid="input-timesheet-worker" list="timesheet-workers" value={form.worker} onChange={(event) => updateForm('worker', event.target.value)} placeholder="Crew member name" className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /><datalist id="timesheet-workers">{roster.data?.teamMembers.filter((employee) => employee.status === 'active').map((employee) => <option key={employee.id} value={employee.name}>{employee.role}</option>)}</datalist></label><label className="block"><span className="label-caps">Role / trade</span><input data-testid="input-timesheet-role" value={form.role} onChange={(event) => updateForm('role', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label></div>
            <div className="grid grid-cols-2 gap-3"><label className="block"><span className="label-caps">Start</span><input data-testid="input-timesheet-start" type="time" value={form.start} onChange={(event) => updateForm('start', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label><label className="block"><span className="label-caps">End</span><input data-testid="input-timesheet-end" type="time" value={form.end} onChange={(event) => updateForm('end', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label></div>
            <label className="block"><span className="label-caps">Unpaid break · minutes</span><input data-testid="input-timesheet-break" type="number" min="0" step="15" value={form.breakMinutes} onChange={(event) => updateForm('breakMinutes', Number(event.target.value))} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label>
            <label className="block"><span className="label-caps">Notes</span><textarea data-testid="textarea-timesheet-notes" rows={3} value={form.notes} onChange={(event) => updateForm('notes', event.target.value)} placeholder="Work completed, travel, or exceptions..." className="planner-input mt-1 w-full resize-none rounded-sm px-2.5 py-2 text-sm" /></label>
            <button data-testid="button-add-timesheet" type="button" onClick={() => void addEntry()} disabled={busy} className="action-primary w-full"><Plus size={16} /> Add entry</button>
            {selectedJob?.hourlyRateCents != null && <p className="text-sm">{money(selectedJob.hourlyRateCents / 100)}/hr · {money((selectedJob.earnedCents ?? 0) / 100)} logged</p>}
            {selectedJob && (selectedJob.hourlyRateCents != null || selectedJob.fixedPriceCents != null) && <button type="button" disabled={busy || !serverEntries.some((entry) => entry.jobId === jobId)} onClick={() => void submitTimesheet()} className="action-secondary w-full">Submit timesheet &amp; create invoice</button>}
            {notice && <p role="status" className="text-sm">{notice}</p>}
            {!form.worker.trim() && <p className="font-mono text-[10px] uppercase tracking-wider text-[#a32e29]">Worker name is required.</p>}
          </div>
        </div>
      </div>
    </main>
  );
}

function BidBuilder({
  draft,
  setDraft,
  selectedCategory,
  setSelectedCategory,
}: {
  draft: BidDraft;
  setDraft: Dispatch<SetStateAction<BidDraft>>;
  selectedCategory: CatalogCategory;
  setSelectedCategory: Dispatch<SetStateAction<CatalogCategory>>;
}) {
  const update = <K extends keyof BidDraft>(key: K, value: BidDraft[K]) =>
    setDraft((current) => current.status === 'accepted' ? current : ({ ...current, [key]: value, updatedAt: new Date().toISOString() }));
  const [customName, setCustomName] = useState('');
  const [customRate, setCustomRate] = useState('');
  const [customPricing, setCustomPricing] = useState('flat');
  const [customHours, setCustomHours] = useState('1');

  const addService = (service: { service: string; unit: string; rate: number }, category: BidCategory = selectedCategory, qty = 1) =>
    setDraft((current) => current.status === 'accepted' ? current : ({
      ...current,
      updatedAt: new Date().toISOString(),
      lines: [...current.lines, { id: `line-${Date.now()}-${current.lines.length}`, category, service: service.service, unit: service.unit, rate: service.rate, qty }],
    }));
  const patchLine = (id: string, key: 'qty' | 'rate', value: number) =>
    setDraft((current) => current.status === 'accepted' ? current : ({
      ...current,
      updatedAt: new Date().toISOString(),
      lines: current.lines.map((line) => line.id === id ? { ...line, [key]: Math.max(0, Number.isFinite(value) ? value : 0) } : line),
    }));
  const removeLine = (id: string) =>
    setDraft((current) => current.status === 'accepted' ? current : ({ ...current, updatedAt: new Date().toISOString(), lines: current.lines.filter((line) => line.id !== id) }));

  return (
    <div className="workbook-page !overflow-visible h-auto self-start rounded-l-md bg-[#fffdfa]">
      <fieldset disabled={draft.status === 'accepted'} className="min-w-0 max-w-none border-0 p-0 disabled:cursor-not-allowed">
        <SectionRule title="Bid Generator" icon={Calculator} accent />
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-[-0.04em] text-[#29231f]">Build a Johnson City area estimate</h1>
            <p className="mt-1 text-sm text-[#786e66]">Start with a local flat-price average, then adjust the quantity and price for the actual property.</p>
          </div>
           <span className={`status-pill ${bidStatusTone(draft.status)}`}>{bidStatusLabel(draft.status)}</span>
        </div>
        {draft.status === 'accepted' && <p className="mb-4 rounded-sm border border-[#a9cfba] bg-[#edf8f0] px-3 py-2 text-xs font-medium text-[#236b4a]">This accepted estimate is locked to protect the accepted price. Create a new estimate if the scope or pricing needs to change.</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Job / estimate name" value={draft.jobName} onChange={(value) => update('jobName', value)} placeholder="Example: fence repair" />
          <Field label="Client / property owner" value={draft.client} onChange={(value) => update('client', value)} placeholder="Name or company" />
          <Field label="Service address" value={draft.address} onChange={(value) => update('address', value)} placeholder="Street, city, ZIP" />
          <Field label="Customer email for estimate delivery" type="email" value={draft.customerEmail} onChange={(value) => update('customerEmail', value)} placeholder="customer@example.com" />
          <Field label="Best contact / phone (display only)" value={draft.contact} onChange={(value) => update('contact', value)} placeholder="Phone number (not saved with this estimate yet)" />
          <Field label="Target start" type="date" value={draft.startDate} onChange={(value) => update('startDate', value)} />
          <SelectField label="Property type" value={draft.siteType} onChange={(value) => update('siteType', value)} options={['Single-family home', 'Rental / turnover', 'HOA / common area', 'Small commercial', 'Municipal / public space']} />
        </div>

        <SectionRule title="Scope & Site Conditions" icon={ClipboardCheck} />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Customer request / scope of work" value={draft.scope} onChange={(value) => update('scope', value)} placeholder="Describe the outcome, rooms or areas, finish level, and expectations…" />
          <TextField label="Access / site conditions" value={draft.siteNotes} onChange={(value) => update('siteNotes', value)} placeholder="Gate code, pets, slope, irrigation, parking, disposal…" />
        </div>
        <div className="mt-3 rounded-sm border border-[#d3cbc0] bg-[#e9e3d9]/70 p-3">
          <div className="mb-2 flex items-center gap-2"><Users size={14} /><span className="label-caps">Crew plan</span></div>
          <div className="grid grid-cols-2 gap-3">
            <label><span className="label-caps">Workers</span><input type="number" inputMode="numeric" min="1" step="1" value={draft.workers} onChange={(event) => update('workers', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label>
            <label><span className="label-caps">Days</span><input type="number" inputMode="numeric" min="1" step="1" value={draft.days} onChange={(event) => update('days', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label>
          </div>
        </div>

        <SectionRule title="Service Library" icon={Wrench} />
        <div className="mb-3 rounded-sm border border-[#c9d8b4] bg-[#eef4e5] px-3 py-2 text-xs leading-relaxed text-[#48552d]"><strong>Johnson City area pricing.</strong> {LOCAL_PRICING_NOTE}</div>
        <div className="mb-3 flex flex-wrap gap-2">
          {(Object.keys(LIBRARY) as CatalogCategory[]).map((category) => (
            <button
              data-testid={`button-category-${category.toLowerCase().replace(' ', '-')}`}
              type="button"
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${selectedCategory === category ? 'border-[#64743b] bg-[#64743b] text-white' : 'border-[#c9c0b5] bg-white/60 text-[#786e66] hover:border-[#64743b] hover:text-[#64743b]'}`}
            >
              {category === 'Handyman' ? <Paintbrush size={13} className="mr-1 inline" /> : category === 'Lawn Care' ? <Leaf size={13} className="mr-1 inline" /> : <Trees size={13} className="mr-1 inline" />}
              {category}
            </button>
          ))}
        </div>
        {selectedCategory === 'Hauling' && <p className="mb-3 text-xs text-[#786e66]">Adjust hauling rates for weight, distance, and dump fees.</p>}
        {selectedCategory === 'Cleaning Only' && <p className="mb-3 text-xs text-[#786e66]">The property must be emptied before cleaning.</p>}
        {selectedCategory === 'Combined Packages' && <p className="mb-3 text-xs text-[#786e66]">Package prices are starting rates. Heavy jobs require a walkthrough quote and may exceed the starting price.</p>}
        {selectedCategory === 'Quoted Add-ons' && <p className="mb-3 text-xs text-[#786e66]">Enter the quoted rate for each add-on you include.</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {LIBRARY[selectedCategory].map((service) => (
            <button
              data-testid={`button-add-service-${service.service.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              type="button"
              key={service.service}
              onClick={() => addService(service)}
              className="group flex items-center justify-between rounded-sm border border-[#ddd5ca] bg-white/55 px-2.5 py-2 text-left transition-colors hover:border-[#64743b] hover:bg-[#f0f3e8]"
            >
              <span className="pr-2 text-xs font-bold leading-tight text-[#41372f]">
                {service.service}
                <span className="mt-0.5 block font-mono text-[10px] font-normal text-[#a39990]">{service.pricing === 'quote' ? 'Quote separately' : `${service.pricing === 'starting' ? 'From ' : ''}${money(service.rate)} / ${service.unit}`}</span>
                {service.note && <span className="mt-1 block font-normal text-[#786e66]">{service.note}</span>}
              </span>
              <Plus size={15} className="shrink-0 text-[#a39990] group-hover:text-[#64743b]" />
            </button>
          ))}
        </div>

        <SectionRule title="Custom Service" icon={Plus} />
        <form className="mb-5 space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const name = customName.trim();
          const rate = Number(customRate);
          const hourly = customPricing === 'hourly';
          const quantity = hourly ? Number(customHours) : 1;
          if (!name || !customRate.trim() || !Number.isFinite(rate) || rate < 0 || !Number.isFinite(quantity) || quantity <= 0) return;

          addService({ service: name, unit: hourly ? 'hour' : 'job', rate }, 'Custom', quantity);
          setCustomName('');
          setCustomRate('');
          setCustomHours('1');
        }}>
          <label className="block">
            <span className="label-caps">Service name</span>
            <input required value={customName} onChange={(event) => setCustomName(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" />
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            <label>
              <span className="label-caps">Pricing</span>
              <select value={customPricing} onChange={(event) => setCustomPricing(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm">
                <option value="flat">Flat fee</option>
                <option value="hourly">Hourly rate</option>
              </select>
            </label>
            <label>
              <span className="label-caps">{customPricing === 'hourly' ? 'Rate per hour ($)' : 'Flat fee ($)'}</span>
              <input type="number" min="0" step="0.01" required value={customRate} onChange={(event) => setCustomRate(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" />
            </label>
            {customPricing === 'hourly' && <label>
              <span className="label-caps">Estimated hours</span>
              <input type="number" min="0.25" step="0.25" required value={customHours} onChange={(event) => setCustomHours(event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" />
            </label>}
          </div>
          <button type="submit" className="action-secondary"><Plus size={16} /> Add custom service</button>
        </form>
        <SectionRule title={`Line Items · ${draft.lines.length}`} icon={Receipt} />
        {draft.lines.length === 0 ? (
          <div data-testid="empty-bid-lines" className="rounded-sm border border-dashed border-[#a99c90] bg-[#e9e3d9]/55 p-6 text-center font-mono text-xs text-[#786e66]">Choose a catalog service or add a custom service to start the estimate.</div>
        ) : (
          <div className="max-h-none space-y-2 overflow-visible">
            {draft.lines.map((line) => (
              <div data-testid={`row-bid-line-${line.id}`} key={line.id} className="grid grid-cols-[minmax(0,1fr)_58px_88px_26px] items-center gap-2 rounded-sm border border-[#ddd5ca] bg-white/65 p-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[#332b25]">{line.service}</div>
                  <div className="font-mono text-[10px] uppercase text-[#a39990]">{line.category} · {line.unit === 'hour' ? 'hourly' : line.unit}</div>
                </div>
                <input data-testid={`input-quantity-${line.id}`} aria-label={`Quantity for ${line.service}`} type="number" min="0" step="0.25" value={line.qty} onChange={(event) => patchLine(line.id, 'qty', Number(event.target.value))} className="planner-input w-full rounded-sm px-1.5 py-1.5 text-right font-mono text-xs" />
                <label className="flex items-center rounded-sm border border-[#cfc8bd] bg-white px-1.5 py-1.5 font-mono text-xs"><span className="text-[#a39990]">$</span><input data-testid={`input-rate-${line.id}`} aria-label={`${line.unit === 'hour' ? 'Hourly rate' : 'Unit price'} for ${line.service}`} type="number" min="0" step="0.01" value={line.rate} onChange={(event) => patchLine(line.id, 'rate', Number(event.target.value))} className="w-full bg-transparent pl-1 outline-none" /></label>
                <button data-testid={`button-remove-line-${line.id}`} aria-label={`Remove ${line.service}`} type="button" onClick={() => removeLine(line.id)} className="text-[#a39990] transition-colors hover:text-[#b42318]"><Trash2 size={15} /></button>
              </div>
            ))}
          </div>
        )}
      </fieldset>
    </div>
  );
}

function EstimateSummary({
  draft,
  settings,
  setDraft,
  onSave,
  onEmail,
  onPrintEstimate,
  onDownloadEstimate,
  onDownloadAgreement,
  onOpenDrafts,
  isSaving,
  isSending,
}: {
  draft: BidDraft;
  settings: PlannerSettings;
  setDraft: Dispatch<SetStateAction<BidDraft>>;
  onSave: () => void;
  onEmail: () => void;
  onPrintEstimate: () => void;
  onDownloadEstimate: () => void;
  onDownloadAgreement: () => void;
  onOpenDrafts: () => void;
  isSaving: boolean;
  isSending: boolean;
}) {
  const subtotalCents = useMemo(() => calculateDraftSubtotalCents(draft), [draft.lines]);
  const subtotal = subtotalCents / 100;
  const materials = useMemo(() => Math.round(draft.lines.reduce((sum, line) => sum + bidLineTotalCents(line) / 100 * (line.category === 'Landscape' || line.category === 'Lawn Care' ? 0.35 : 0.2), 0) * 100) / 100, [draft.lines]);
  const labor = Math.max(0, subtotal - materials);
  const overheadCents = Math.round(subtotalCents * (draft.overhead / 100));
  const overhead = overheadCents / 100;
  const total = (subtotalCents + overheadCents) / 100;
  const readinessCount = Object.values(draft.readiness).filter(Boolean).length;
  const categoryTotals = (Object.keys(SERVICE_TYPE_BY_CATEGORY) as BidCategory[])
    .filter((category) => category === 'Handyman' || category === 'Lawn Care' || category === 'Landscape' || draft.lines.some((line) => line.category === category))
    .map((category) => ({
    category,
    total: draft.lines.filter((line) => line.category === category).reduce((sum, line) => sum + bidLineTotalCents(line) / 100, 0),
  }));
  const isLocked = draft.status === 'accepted';
  const patchSummaryQty = (id: string, qty: number) =>
    setDraft((current) => isLocked ? current : ({ ...current, updatedAt: new Date().toISOString(), lines: current.lines.map((line) => line.id === id ? { ...line, qty: Math.max(0, qty) } : line) }));
  const toggleReady = (key: string) =>
    setDraft((current) => isLocked ? current : ({ ...current, readiness: { ...current.readiness, [key]: !current.readiness[key] }, updatedAt: new Date().toISOString() }));
  const deliveryText: Record<BidStatus, ReactNode> = {
    draft: <>This is a <strong>server draft</strong>. Save it explicitly, then email the estimate and agreement for signature.</>,
    sent: <>Email sent. The customer can confirm by email or phone; record their approval from the Estimate inbox.</>,
    viewed: <>Customer feedback is handled outside the app. When the customer approves by email or phone, record it in the Estimate inbox.</>,
    accepted: <><strong className="text-[#236b4a]">Customer approval recorded by your office.</strong> Its fixed price is locked.</>,
    declined: <><strong className="text-[#a32e29]">Estimate declined by the customer.</strong> Update the scope and save a new revision before resending.</>,
    expired: <>This estimate has expired. Update it and save a new revision before resending.</>,
    superseded: <>This version has been superseded by a newer estimate version.</>,
    revoked: <>This estimate was revoked internally.</>,
  };

  return (
    <div className="workbook-page !overflow-visible h-auto self-start rounded-r-md bg-[#fffdfa]">
      <div className="max-w-none">
        <div className="flex items-start justify-between gap-4">
          <div>
            <SectionRule title="Estimate Summary" icon={FileText} accent />
            <div className="mb-2 flex items-center gap-2">
              {settings.logoDataUrl && <img src={settings.logoDataUrl} alt={`${settings.companyName} logo`} className="max-h-10 max-w-[110px] object-contain" />}
              <span className="label-caps text-[#786e66]">{settings.companyName}</span>
            </div>
            <h2 data-testid="text-estimate-title" className="font-display text-2xl font-bold tracking-[-0.04em] text-[#29231f]">{draft.jobName || 'Untitled estimate'}</h2>
            <div className="mt-2 flex items-start gap-2 font-mono text-xs text-[#786e66]"><Home size={14} className="mt-0.5 shrink-0" /> <span>{draft.address || 'Add a service address'} · {draft.siteType}</span></div>
            <div className="mt-1 flex items-start gap-2 text-xs text-[#786e66]"><Phone size={14} className="mt-0.5 shrink-0" /> <span>{draft.client || 'Client not named'} {draft.customerEmail && `· ${draft.customerEmail}`}{draft.contact && ` · ${draft.contact}`}</span></div>
          </div>
          <div data-testid="text-bid-total" className="shrink-0 rounded-sm border-2 border-[#64743b] px-3 py-2 text-right">
            <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#64743b]">Fixed job price</div>
            <div className="font-display text-2xl font-bold text-[#29231f]">{money(total)}</div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-2">
          {categoryTotals.map((item) => <div data-testid={`text-category-total-${item.category.toLowerCase().replace(' ', '-')}`} key={item.category} className="rounded-sm border border-[#d3cbc0] bg-white/60 p-2.5"><div className="truncate text-[10px] font-bold uppercase tracking-wider text-[#786e66]">{item.category}</div><div className="mt-1 font-mono text-sm font-bold text-[#332b25]">{money(item.total)}</div></div>)}
        </div>
        <div className={`mt-4 rounded-sm border p-3 text-sm ${draft.status === 'accepted' ? 'border-[#a9cfba] bg-[#edf8f0]' : draft.status === 'declined' ? 'border-[#e6b9b4] bg-[#fdf0ee]' : 'border-[#d3cbc0] bg-white/55'}`}>
          <div className="flex items-start gap-2">{draft.status === 'accepted' ? <CheckCircle2 className="mt-0.5 shrink-0 text-[#236b4a]" size={18} /> : draft.status === 'declined' ? <XCircle className="mt-0.5 shrink-0 text-[#a32e29]" size={18} /> : <FileText className="mt-0.5 shrink-0 text-[#64743b]" size={18} />}<span>{deliveryText[draft.status]}</span></div>
          {['sent', 'viewed', 'declined', 'expired', 'superseded'].includes(draft.status) && <p className="mt-2 border-t border-[#d3cbc0] pt-2 font-mono text-[10px] uppercase tracking-wide text-[#786e66]">Saving an edited sent estimate creates a new draft version; it never overwrites the sent version.</p>}
        </div>

        <SectionRule title="Scope Pricing" icon={Receipt} />
        {draft.lines.length === 0 ? <div data-testid="empty-summary-lines" className="rounded-sm border border-dashed border-[#a99c90] bg-[#e9e3d9]/55 p-6 text-center text-sm text-[#786e66]">No services priced yet. Add a service from the library on the left.</div> : <div className="overflow-hidden rounded-sm border border-[#d3cbc0] bg-white/70"><table className="w-full text-left text-xs"><thead className="bg-[#e7e0d6] font-mono uppercase tracking-wider text-[#786e66]"><tr><th className="px-3 py-2">Service</th><th className="px-2 py-2 text-right">Qty</th><th className="px-2 py-2 text-right">Rate</th><th className="px-3 py-2 text-right">Amount</th></tr></thead><tbody className="divide-y divide-[#e1d9ce]">{draft.lines.map((line) => <tr data-testid={`row-summary-line-${line.id}`} key={line.id}><td className="px-3 py-2.5 font-bold text-[#41372f]"><span className="block">{line.service}</span><span className="font-mono text-[10px] font-normal uppercase text-[#a39990]">{line.category} · {line.unit}</span></td><td className="px-2 py-2.5 text-right"><input data-testid={`input-summary-quantity-${line.id}`} aria-label={`Summary quantity for ${line.service}`} type="number" min="0" step="0.25" value={line.qty} disabled={isLocked} onChange={(event) => patchSummaryQty(line.id, Number(event.target.value))} className="planner-input w-12 rounded-sm px-1 py-1 text-right font-mono text-xs" /></td><td className="px-2 py-2.5 text-right font-mono">{money(line.rate)}</td><td className="px-3 py-2.5 text-right font-mono font-bold">{money(line.qty * line.rate)}</td></tr>)}{overhead > 0 && <tr className="bg-[#f0f3e8]/70"><td className="px-3 py-2.5 font-bold text-[#41372f]"><span className="block">Overhead &amp; margin ({draft.overhead}%)</span><span className="font-mono text-[10px] font-normal uppercase text-[#a39990]">Other · fixed price item</span></td><td className="px-2 py-2.5 text-right font-mono">1</td><td className="px-2 py-2.5 text-right font-mono">{money(overhead)}</td><td className="px-3 py-2.5 text-right font-mono font-bold">{money(overhead)}</td></tr>}</tbody></table></div>}

        <div className="mt-5 rounded-sm border border-[#d3cbc0] bg-[#e9e3d9]/70 p-4"><div className="space-y-2 font-mono text-sm"><div className="flex justify-between"><span className="text-[#786e66]">Labor &amp; service subtotal</span><span>{money(labor)}</span></div><div className="flex justify-between"><span className="text-[#786e66]">Materials / consumables allowance</span><span>{money(materials)}</span></div><div className="flex justify-between border-t border-[#c9c0b5] pt-2 font-bold"><span>Direct cost subtotal</span><span>{money(subtotal)}</span></div><div className="flex items-center justify-between"><label className="flex items-center gap-2 text-[#786e66]">Overhead &amp; margin <select data-testid="select-overhead" value={draft.overhead} disabled={isLocked} onChange={(event) => setDraft((current) => isLocked ? current : ({ ...current, overhead: Number(event.target.value), updatedAt: new Date().toISOString() }))} className="planner-input rounded-sm px-1.5 py-1 text-xs"><option value={10}>10%</option><option value={15}>15%</option><option value={18}>18%</option><option value={22}>22%</option><option value={25}>25%</option></select></label><span>{money(overhead)}</span></div><div className="flex justify-between border-t-2 border-[#332b25] pt-2 font-display text-base font-bold text-[#29231f]"><span>CLIENT PRICE</span><span data-testid="text-client-price">{money(total)}</span></div></div></div>

        <SectionRule title={`Bid Readiness · ${readinessCount}/4`} icon={ShieldCheck} />
        <div className="grid gap-1 sm:grid-cols-2"><CheckItem id="scope" label="Scope and exclusions reviewed" checked={!!draft.readiness.scope} disabled={isLocked} onChange={() => toggleReady('scope')} /><CheckItem id="measurements" label="Measurements / quantities verified" checked={!!draft.readiness.measurements} disabled={isLocked} onChange={() => toggleReady('measurements')} /><CheckItem id="materials" label="Material allowance confirmed" checked={!!draft.readiness.materials} disabled={isLocked} onChange={() => toggleReady('materials')} /><CheckItem id="start" label="Start window agreed with client" checked={!!draft.readiness.start} disabled={isLocked} onChange={() => toggleReady('start')} /></div>

        <div className="mt-5 rounded-sm border border-[#d3cbc0] bg-white/55 p-3"><div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5d5148]"><FileText size={14} className="text-[#64743b]" /> Client-facing notes</div><textarea data-testid="textarea-client-facing-notes" value={draft.clientNotes} disabled={isLocked} onChange={(event) => setDraft((current) => isLocked ? current : ({ ...current, clientNotes: event.target.value, updatedAt: new Date().toISOString() }))} rows={3} placeholder="Warranty, exclusions, disposal, irrigation or plant guarantee details…" className="planner-input w-full resize-none rounded-sm px-2.5 py-2 text-xs leading-relaxed" /></div>

        <div className="print-hide mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"><button data-testid="button-open-drafts" type="button" onClick={onOpenDrafts} className="action-secondary"><ArrowDownToLine size={15} /> Estimate inbox</button><button data-testid="button-save-draft" type="button" disabled={isLocked || isSaving || isSending} onClick={onSave} className="action-secondary disabled:cursor-not-allowed disabled:opacity-50"><Save size={15} /> {isSaving ? 'Saving…' : 'Save draft'}</button><button data-testid="button-send-estimate" type="button" disabled={isLocked || isSaving || isSending} onClick={onEmail} className="action-primary disabled:cursor-not-allowed disabled:opacity-50"><FileText size={15} /> {isSending ? 'Emailing…' : 'Email estimate'}</button><button data-testid="button-print-estimate" type="button" onClick={onPrintEstimate} className="action-secondary"><Printer size={15} /> Print estimate</button><button data-testid="button-download-estimate" type="button" onClick={onDownloadEstimate} className="action-secondary sm:col-span-2 lg:col-span-2"><Download size={15} /> Download estimate</button><button data-testid="button-download-agreement" type="button" onClick={onDownloadAgreement} className="action-secondary sm:col-span-2 lg:col-span-2"><Download size={15} /> Service agreement</button></div>
        <div className="mt-3 text-center font-mono text-[10px] uppercase tracking-widest text-[#a39990]">{draft.estimateNumber ? `Estimate ${draft.estimateNumber}` : 'Unsaved estimate'} · Fixed price · Tax not included</div>
      </div>
    </div>
  );
}

function DraftDrawer({
  estimates,
  currentId,
  isLoading,
  error,
  onClose,
  onOpen,
  onNew,
  onApprove,
}: {
  estimates: ManagedEstimate[];
  currentId: string;
  isLoading: boolean;
  error: string;
  onClose: () => void;
  onOpen: (estimateId: string) => void;
  onNew: () => void;
  onApprove: (estimateId: string) => Promise<void>;
}) {
  const [approvingId, setApprovingId] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#29231f]/30" onClick={onClose}>
      <aside className="h-full w-full max-w-md overflow-y-auto bg-[#f4eee5] p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#d3cbc0] pb-4"><div><div className="label-caps text-[#64743b]">Server-backed workspace</div><h2 className="mt-1 font-display text-2xl font-bold text-[#29231f]">Estimate inbox</h2></div><button data-testid="button-close-drafts" type="button" onClick={onClose} className="icon-button"><X size={18} /></button></div>
        <p className="mt-3 text-sm text-[#786e66]">Saved estimates are loaded from the estimate API. When the customer approves by phone or email, select Approve Estimate here. This records approval internally and makes the job ready for scheduling; customers do not need app access.</p>
        <button data-testid="button-new-estimate" type="button" onClick={onNew} className="action-primary mt-5 w-full"><Plus size={16} /> New estimate</button>
        {error && <p role="alert" className="mt-4 rounded-sm border border-[#e6b9b4] bg-[#fdf0ee] p-3 text-sm text-[#a32e29]">{error} No estimate data is stored in this browser.</p>}
        <div className="mt-5 space-y-2">{isLoading ? <div className="rounded-sm border border-dashed border-[#a99c90] p-6 text-center text-sm text-[#786e66]">Loading estimate inbox…</div> : estimates.length === 0 ? <div data-testid="empty-saved-drafts" className="rounded-sm border border-dashed border-[#a99c90] p-6 text-center text-sm text-[#786e66]">No server estimates yet. Start a new estimate and save it explicitly.</div> : estimates.map((item) => <div data-testid={`card-saved-draft-${item.estimateId}`} key={item.estimateId} className={`rounded-sm border bg-white/65 p-3 ${currentId === item.estimateId ? 'border-[#64743b]' : 'border-[#d3cbc0]'}`}><button data-testid={`button-reopen-draft-${item.estimateId}`} type="button" onClick={() => onOpen(item.estimateId)} className="min-w-0 w-full text-left"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="truncate font-display text-base font-bold text-[#332b25]">{item.jobTitle || 'Untitled estimate'}</div><div className="mt-1 truncate text-sm text-[#786e66]">{item.customerName || 'Client not named'}</div></div><span className={`status-pill ${bidStatusTone(item.versionStatus)}`}>{bidStatusLabel(item.versionStatus)}</span></div><div className="mt-2 flex justify-between font-mono text-[10px] uppercase tracking-wide text-[#a39990]"><span>{item.estimateNumber} · V{item.versionNumber}</span><span>{money(item.totalCents / 100)}</span></div><div className="mt-1 font-mono text-[10px] uppercase tracking-wide text-[#a39990]">Updated {new Date(item.updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div></button>{['draft', 'sent', 'viewed'].includes(item.versionStatus) && <button data-testid={`button-approve-estimate-${item.estimateId}`} type="button" title="Record customer approval and make the job ready for scheduling." disabled={approvingId === item.estimateId} onClick={() => { setApprovingId(item.estimateId); void onApprove(item.estimateId).finally(() => setApprovingId(null)); }} className="action-primary mt-3 w-full justify-center disabled:cursor-not-allowed disabled:opacity-50"><CheckCircle2 size={15} />{approvingId === item.estimateId ? 'Approving estimate…' : 'Approve Estimate'}</button>}</div>)}</div>
      </aside>
    </div>
  );
}

export function ContractorPlanner({ userName, isOwner, onSignOut, checklistUserId }: { checklistUserId?: string; userName?: string; isOwner?: boolean; onSignOut?: () => void }) {
  const [activePanel, setActivePanel] = useState<PanelId>('bid');
  const [approvedJobId, setApprovedJobId] = useState<string>();
  const [mobileNav, setMobileNav] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftDrawer, setDraftDrawer] = useState(false);
  const [toast, setToast] = useState('');
  const [settings, setSettings] = useState<PlannerSettings>(readPlannerSettings);
  const [selectedCategory, setSelectedCategory] = useState<CatalogCategory>(() => readStorage('contractor-planner-category', 'Handyman'));
  const [draft, setDraft] = useState<BidDraft>(() => createBlankDraft(INITIAL_SETTINGS.defaultOverhead));
  const [managedEstimates, setManagedEstimates] = useState<ManagedEstimate[]>([]);
  const [estimateError, setEstimateError] = useState('');
  const [isEstimateLoading, setIsEstimateLoading] = useState(true);
  const [isSavingEstimate, setIsSavingEstimate] = useState(false);
  const [isSendingEstimate, setIsSendingEstimate] = useState(false);
  const [timesheets, setTimesheets] = useState<TimesheetEntry[]>(() => readStorage<TimesheetEntry[]>('contractor-planner-timesheets', INITIAL_TIMESHEETS).filter((entry) => !['time-1', 'time-2'].includes(entry.id)));

  const refreshEstimateInbox = async () => {
    const estimates = await getManagedEstimates();
    setManagedEstimates(estimates);
    setEstimateError('');
    return estimates;
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const estimates = await getManagedEstimates();
        if (!active) return;
        setManagedEstimates(estimates);
        setEstimateError('');
        if (estimates[0]) {
          const saved = await getSavedEstimate(estimates[0].estimateId);
          if (active) setDraft(savedEstimateToDraft(saved, estimates[0].updatedAt));
        } else {
          setDraft(createBlankDraft(INITIAL_SETTINGS.defaultOverhead));
        }
      } catch (error) {
        if (!active) return;
        const message = error instanceof Error ? error.message : 'Could not load estimates from the server.';
        setEstimateError(`Could not load estimates from the server: ${message}`);
      } finally {
        if (active) setIsEstimateLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  useEffect(() => { window.localStorage.setItem('contractor-planner-settings', JSON.stringify(settings)); }, [settings]);
  useEffect(() => { window.localStorage.setItem('contractor-planner-category', JSON.stringify(selectedCategory)); }, [selectedCategory]);
  useEffect(() => { window.localStorage.setItem('contractor-planner-timesheets', JSON.stringify(timesheets)); }, [timesheets]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 4200); return () => window.clearTimeout(timer); }, [toast]);

  const persistDraft = async (requireEmail = false) => {
    if (draft.status === 'accepted') throw new Error('This accepted estimate is locked. Use a fixed-price change order for additional work.');
    const payload = buildEstimatePayload(draft, requireEmail);
    const result = draft.estimateId
      ? draft.status === 'draft'
        ? await saveEstimateDraft(payload, draft.estimateId)
        : await createEstimateRevision(draft.estimateId, payload)
      : await saveEstimateDraft(payload);
    setDraft((current) => ({ ...current, id: result.estimateId, estimateId: result.estimateId, estimateNumber: result.estimateNumber, versionId: result.versionId, versionNumber: result.versionNumber ?? current.versionNumber, fixedPriceStatement: current.fixedPriceStatement || FIXED_PRICE_STATEMENT, expirationDate: payload.expirationDate, status: 'draft', updatedAt: new Date().toISOString() }));
    return result;
  };

  const saveDraft = async () => {
    setIsSavingEstimate(true);
    try {
      const result = await persistDraft();
      setToast(`Draft ${result.estimateNumber} saved to the estimate database`);
      try {
        await refreshEstimateInbox();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not refresh the estimate inbox.';
        setEstimateError(`Draft ${result.estimateNumber} was saved, but the estimate inbox could not refresh: ${message}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not save this estimate.';
      setEstimateError(`Estimate was not saved: ${message}`);
      setToast(`Estimate not saved: ${message}`);
    } finally {
      setIsSavingEstimate(false);
    }
  };

  const emailEstimate = async () => {
    setIsSendingEstimate(true);
    try {
      const saved = await persistDraft(true);
      const sent = await sendSavedEstimateByEmail(saved.estimateId);
      setDraft((current) => ({ ...current, status: 'sent', updatedAt: sent.sentAt }));
      setToast(`Estimate emailed to ${sent.sentTo}`);
      try {
        await refreshEstimateInbox();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not refresh the estimate inbox.';
        setEstimateError(`Estimate was emailed to ${sent.sentTo}, but the estimate inbox could not refresh: ${message}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not email this estimate.';
      setEstimateError(`Estimate was not emailed: ${message}`);
      setToast(`Estimate not emailed: ${message}`);
    } finally {
      setIsSendingEstimate(false);
    }
  };

  const approveEstimate = async (estimateId: string) => {
    if (!window.confirm('Has the customer approved the saved estimate?')) return;
    try {
      const result = await approveEstimateInternally(estimateId, settings.estimatorName || 'Office approval');
      setDraft((current) => current.estimateId === estimateId ? { ...current, status: 'accepted', updatedAt: new Date().toISOString() } : current);
      setDraftDrawer(false);
      setApprovedJobId(result.jobId);
      setActivePanel('site');
      setToast(result.alreadyApproved ? `${result.estimateNumber} is already approved` : `${result.estimateNumber} approved. Choose a date and time in Field Work.`);
      await refreshEstimateInbox().catch(() => setEstimateError('Approval was saved. Reopen the planner to refresh the estimate inbox.'));
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not record approval for this estimate.';
      setEstimateError(`Could not record estimate approval: ${message}`);
      setToast(`Approval not recorded: ${message}`);
    }
  };

  const openEstimate = async (estimateId: string) => {
    setIsEstimateLoading(true);
    try {
      const saved = await getSavedEstimate(estimateId);
      const listed = managedEstimates.find((item) => item.estimateId === estimateId);
      setDraft(savedEstimateToDraft(saved, listed?.updatedAt));
      setEstimateError('');
      setDraftDrawer(false);
      setActivePanel('bid');
      setToast(`Opened ${saved.estimateNumber}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load this estimate.';
      setEstimateError(`Could not load this estimate from the server: ${message}`);
      setToast(`Could not open estimate: ${message}`);
    } finally {
      setIsEstimateLoading(false);
    }
  };

  const newEstimate = () => {
    setDraft(createBlankDraft(settings.defaultOverhead));
    setDraftDrawer(false);
    setActivePanel('bid');
    setToast('New estimate started. It will not be stored until you choose Save draft.');
  };
  const printDocument = (target: 'estimate' | 'timesheets' | 'page') => { document.body.dataset.printTarget = target; window.print(); window.setTimeout(() => { delete document.body.dataset.printTarget; }, 500); };
  const downloadEstimate = async () => { const html = await inlineLogoForDownload(estimateHtml(draft, settings), settings.logoDataUrl); downloadText(`${safeFileName(draft.jobName)}-estimate.html`, html, 'text/html'); setToast('Estimate download started'); };
  const downloadAgreement = async () => { const html = await inlineLogoForDownload(serviceAgreementHtml(draft, settings), settings.logoDataUrl); downloadText(`${safeFileName(draft.jobName || 'service')}-agreement.html`, html, 'text/html'); setToast('Service agreement download started'); };
  const downloadTimesheets = (entries: TimesheetEntry[]) => { downloadText(`${safeFileName(settings.companyName)}-timesheets.csv`, timesheetCsv(entries, settings.companyName), 'text/csv;charset=utf-8'); setToast('Timesheet CSV download started'); };
  const handleLogoUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { setToast('Choose an image file for the logo'); return; }
    if (file.size > 1_500_000) { setToast('Logo must be smaller than 1.5 MB'); return; }
    const reader = new FileReader();
    reader.onload = () => { if (typeof reader.result === 'string') { setSettings((current) => ({ ...current, logoDataUrl: reader.result as string })); setToast('Logo saved to personalization'); } };
    reader.readAsDataURL(file);
  };
  const jobs = Array.from(new Set([draft.jobName, ...managedEstimates.map((item) => item.jobTitle)].filter(Boolean)));

  return (
    <div className="planner-app min-h-[100dvh] text-[#29231f]">
      <header className="sticky top-0 z-40 border-b-4 border-[#64743b] bg-[#29231f] text-[#f4eee5] shadow-xl"><div className="mx-auto max-w-[1600px] px-3 sm:px-4 md:px-8"><div className="flex items-center justify-between gap-3 py-3.5"><div className="flex min-w-0 items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-[#171914] p-1">{settings.logoDataUrl ? <img src={settings.logoDataUrl} alt="" className="size-full object-contain" /> : <HardHat size={23} />}</div><div className="min-w-0"><div className="max-w-[190px] truncate font-display text-[13px] font-bold uppercase tracking-[0.04em] leading-none sm:max-w-none sm:text-base sm:tracking-[0.1em] md:text-xl md:tracking-[0.12em]">{settings.companyName}</div><div className="mt-1 hidden items-center gap-2 font-mono text-[9px] uppercase tracking-wider text-[#b9afa2] sm:flex"><span>Field Work Workdesk</span></div></div></div><div className="flex shrink-0 items-center gap-1.5 md:gap-2.5"><div className="hidden text-right lg:block"><div className="text-xs font-bold">{userName || 'This week'}</div><div className="font-mono text-[10px] text-[#b9afa2]">{userName ? (isOwner ? 'OWNER' : 'STAFF') : 'OFFICE + FIELD'}</div></div>{onSignOut && <button data-testid="button-sign-out" type="button" onClick={onSignOut} className="icon-button-dark" aria-label="Sign out" title="Sign out"><span className="text-xs">Sign out</span></button>}<button data-testid="button-print-page" type="button" onClick={() => printDocument('page')} className="icon-button-dark" aria-label="Print current page" title="Print current page"><Printer size={17} /></button><button data-testid="button-settings" type="button" onClick={() => setSettingsOpen((open) => !open)} className="icon-button-dark" aria-label="Open settings"><Settings2 size={18} /></button><button data-testid="button-mobile-menu" type="button" onClick={() => setMobileNav((open) => !open)} className="icon-button-dark md:hidden" aria-label="Toggle navigation">{mobileNav ? <PanelLeftClose size={20} /> : <Menu size={20} />}</button></div></div><nav className={`${mobileNav ? 'flex' : 'hidden'} planner-scrollbar -mx-1 min-w-0 gap-1 overflow-x-auto pb-0 md:flex`}>{TABS.map((tab) => { const Icon = tab.icon; return <button data-testid={`button-tab-${tab.id}`} type="button" key={tab.id} onClick={() => { setActivePanel(tab.id); setMobileNav(false); }} className={`flex shrink-0 items-center gap-1.5 rounded-t-md border-x-2 border-t-2 px-2.5 py-2.5 text-[11px] font-bold tracking-wide transition-colors sm:gap-2 sm:px-3 sm:text-xs lg:px-3.5 ${activePanel === tab.id ? 'border-[#29231f] bg-[#f4eee5] text-[#29231f]' : 'border-transparent bg-[#39322c] text-[#b9afa2] hover:bg-[#494037] hover:text-[#f4eee5]'}`}><Icon size={15} className={activePanel === tab.id ? 'text-[#64743b]' : ''} />{tab.label}</button>; })}</nav></div></header>

      {estimateError && <div data-testid="status-estimate-server-error" role="alert" className="mx-auto mt-3 w-[min(1544px,calc(100%-1.5rem))] rounded-sm border border-[#e4c98b] bg-[#fff8e7] px-4 py-3 text-sm text-[#6f4d0b]"><strong>Estimate sync needs attention.</strong> {estimateError} Saved estimates will be available once the app server can reach Field Command.</div>}
      {activePanel === 'bid' ? <main className="print-estimate mx-auto flex w-full max-w-[1600px] justify-center p-3 pb-16 md:p-7 md:pb-20"><div className="grid w-full grid-cols-1 items-start gap-2 rounded-xl bg-[#29231f] p-2 shadow-2xl ring-1 ring-[#1f1b18] md:p-3 xl:grid-cols-2 xl:gap-3"><BidBuilder draft={draft} setDraft={setDraft} selectedCategory={selectedCategory} setSelectedCategory={setSelectedCategory} /><EstimateSummary draft={draft} settings={settings} setDraft={setDraft} onSave={() => void saveDraft()} onEmail={() => void emailEstimate()} onPrintEstimate={() => printDocument('estimate')} onDownloadEstimate={() => void downloadEstimate()} onDownloadAgreement={() => void downloadAgreement()} onOpenDrafts={() => setDraftDrawer(true)} isSaving={isSavingEstimate} isSending={isSendingEstimate} /></div></main> : activePanel === 'timesheets' ? <TimesheetsPanel entries={timesheets} setEntries={setTimesheets} jobs={jobs} companyName={settings.companyName} logoSrc={settings.logoDataUrl} onPrint={() => printDocument('timesheets')} onDownload={downloadTimesheets} /> : <OperationsPanel checklistUserId={checklistUserId} approvedJobId={approvedJobId} panel={activePanel} companyName={settings.companyName} logoSrc={settings.logoDataUrl} />}
      {activePanel === 'bid' && <div className="customer-estimate-only" dangerouslySetInnerHTML={{ __html: estimateDocumentMarkup(draft, settings) }} />}

      {settingsOpen && <div className="fixed right-4 top-[74px] z-50 max-h-[calc(100dvh-90px)] w-[min(340px,calc(100vw-2rem))] overflow-y-auto rounded-sm border border-[#554a40] bg-[#f4eee5] p-4 shadow-2xl"><div className="flex items-center justify-between"><div><div className="label-caps text-[#64743b]">Personalization</div><h2 className="font-display text-lg font-bold">Desk details</h2></div><button data-testid="button-close-settings" type="button" onClick={() => setSettingsOpen(false)} className="icon-button"><X size={16} /></button></div><label className="mt-4 block"><span className="label-caps">Company name</span><input data-testid="input-company-name" className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" value={settings.companyName} onChange={(event) => setSettings((current) => ({ ...current, companyName: event.target.value }))} /></label><label className="mt-3 block"><span className="label-caps">Estimator initials</span><input data-testid="input-estimator-name" className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" value={settings.estimatorName} onChange={(event) => setSettings((current) => ({ ...current, estimatorName: event.target.value }))} /></label><label className="mt-3 block"><span className="label-caps">Default overhead</span><select data-testid="select-default-overhead" className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" value={settings.defaultOverhead} onChange={(event) => setSettings((current) => ({ ...current, defaultOverhead: Number(event.target.value) }))}>{[10, 15, 18, 22, 25].map((value) => <option key={value} value={value}>{value}%</option>)}</select></label><div className="mt-4 border-t border-[#d3cbc0] pt-3"><span className="label-caps">Company logo</span><div className="mt-2 flex items-center gap-3">{settings.logoDataUrl ? <img src={settings.logoDataUrl} alt="Current company logo" className="size-12 rounded-sm border border-[#d3cbc0] bg-white object-contain p-1" /> : <div className="flex size-12 items-center justify-center rounded-sm border border-dashed border-[#b9afa2] text-[#a39990]"><Plus size={18} /></div>}<label className="action-secondary flex-1 cursor-pointer justify-center"><Upload size={14} /> {settings.logoDataUrl ? 'Replace logo' : 'Add logo'}<input data-testid="input-company-logo" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={handleLogoUpload} className="sr-only" /></label></div>{settings.logoDataUrl && <button data-testid="button-remove-logo" type="button" onClick={() => setSettings((current) => ({ ...current, logoDataUrl: '' }))} className="mt-2 text-xs font-bold text-[#a32e29] hover:underline">Remove logo</button>}</div>{isOwner && <StaffInvitationForm />}<div className="mt-4 border-t border-[#d3cbc0] pt-3 font-mono text-[10px] uppercase tracking-wider text-[#8e8176]">Personalization saved locally in this browser</div></div>}
      {draftDrawer && <DraftDrawer estimates={managedEstimates} currentId={draft.estimateId ?? ''} isLoading={isEstimateLoading} error={estimateError} onClose={() => setDraftDrawer(false)} onOpen={(estimateId) => void openEstimate(estimateId)} onNew={newEstimate} onApprove={approveEstimate} />}
      {toast && <div data-testid="status-toast" role="status" className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-sm bg-[#29231f] px-4 py-3 font-mono text-xs font-bold text-[#f4eee5] shadow-xl">{toast}</div>}
    </div>
  );
}

