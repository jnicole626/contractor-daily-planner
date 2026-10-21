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
  LogOut,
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
  getManagedEstimates,
  getSavedEstimate,
  saveEstimateDraft,
  sendSavedEstimateByEmail,
  type FixedPriceEstimatePayload,
  type ManagedEstimate,
  type SavedEstimate,
  type EstimateVersionStatus,
} from '@/lib/estimate-actions';

type BidCategory = 'Handyman' | 'Lawn Care' | 'Landscape';
type BidStatus = EstimateVersionStatus;
type JobProgress = 'not_started' | 'scheduled' | 'in_progress' | 'complete';
type PanelId = 'bid' | 'timesheets' | 'morning' | 'site' | 'materials' | 'financials' | 'compliance' | 'clients';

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
  crew: string;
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

type TimesheetEntry = {
  id: string;
  date: string;
  job: string;
  worker: string;
  role: string;
  start: string;
  end: string;
  breakMinutes: number;
  notes: string;
};

type Invoice = {
  id: string;
  estimateId: string;
  jobName: string;
  client: string;
  address: string;
  amount: number;
  overhead: number;
  lines: BidLine[];
  issuedAt: string;
  status: 'ready';
};

// Johnson City, TX area starting-price library. These are planning averages, not live quotes.
// Benchmarks reviewed 2026-10-21: Housecall Pro handyman pricing guide,
// LawnStarter 2026 lawn-care cost guide, and Angi's Johnson City, TX service listings.
const LOCAL_PRICING_NOTE = 'Johnson City, TX starting averages · flat prices are for the completed visit or job, not an hourly wage. Adjust for access, travel, materials, disposal, and job complexity.';

const LIBRARY: Record<BidCategory, { service: string; unit: string; rate: number }[]> = {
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
};

const TABS: { id: PanelId; label: string; icon: typeof Calculator }[] = [
  { id: 'bid', label: 'Estimates', icon: Calculator },
  { id: 'timesheets', label: 'Timesheets', icon: Clock3 },
  { id: 'morning', label: 'Today', icon: CloudSun },
  { id: 'site', label: 'Field Work', icon: HardHat },
  { id: 'materials', label: 'Materials', icon: BriefcaseBusiness },
  { id: 'financials', label: 'Money', icon: Receipt },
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
  crew: '1 owner · 1 day',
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

const INITIAL_TIMESHEETS: TimesheetEntry[] = [
  { id: 'time-1', date: '2024-10-21', job: 'Maple Street Handyman Visit', worker: 'Husband', role: 'Field owner', start: '08:00', end: '12:30', breakMinutes: 15, notes: 'Door adjustment and drywall patch' },
  { id: 'time-2', date: '2024-10-21', job: 'Willow Lane Yard Cleanup', worker: 'Husband', role: 'Field owner', start: '13:00', end: '16:30', breakMinutes: 15, notes: 'Cleanup, pruning, and haul-away' },
];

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

function normalizeInvoice(value: Partial<Invoice>): Invoice {
  return {
    id: value.id ?? `INV-${Date.now().toString().slice(-6)}`,
    estimateId: value.estimateId ?? '',
    jobName: value.jobName ?? 'Completed job',
    client: value.client ?? '',
    address: value.address ?? '',
    amount: value.amount ?? 0,
    overhead: value.overhead ?? 0,
    lines: value.lines ?? [],
    issuedAt: value.issuedAt ?? new Date().toISOString(),
    status: value.status ?? 'ready',
  };
}

const SERVICE_TYPE_BY_CATEGORY: Record<BidCategory, FixedPriceEstimatePayload['serviceType']> = {
  Handyman: 'handyman',
  'Lawn Care': 'lawn_care',
  Landscape: 'landscaping',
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
  }, { Handyman: 0, 'Lawn Care': 0, Landscape: 0 });
  const category = (Object.keys(counts) as BidCategory[]).reduce((winner, category) =>
    counts[category] > counts[winner] ? category : winner, 'Handyman');
  return SERVICE_TYPE_BY_CATEGORY[category];
}

function categoryFromDescription(description: string, fallback: BidCategory) {
  const match = description.match(/^\[(Handyman|Lawn Care|Landscape)\]\s*/);
  return {
    category: (match?.[1] as BidCategory | undefined) ?? fallback,
    service: description.replace(/^\[(Handyman|Lawn Care|Landscape)\]\s*/, ''),
  };
}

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

  const pricedLines = draft.lines.filter((line) => line.qty > 0 && Math.round(line.rate * 100) > 0 && line.unit.trim() && line.service.trim());
  if (!pricedLines.length) throw new Error('Add at least one line with a positive quantity and price before saving this estimate.');
  const lineItems: FixedPriceEstimatePayload['lineItems'] = pricedLines.map((line) => ({
    id: line.id,
    category: 'labor' as const,
    description: `[${line.category}] ${line.service.trim()}`,
    quantity: line.qty,
    unit: line.unit.trim(),
    unitPriceCents: Math.round(line.rate * 100),
  }));
  const directSubtotalCents = lineItems.reduce((sum, line) => sum + Math.round(line.quantity * line.unitPriceCents), 0);
  if (directSubtotalCents <= 0) throw new Error('At least one priced line must have a positive value before saving this estimate.');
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
    scheduleTerms: '',
    expirationDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  };
}

function savedEstimateToDraft(saved: SavedEstimate, updatedAt = new Date().toISOString()): BidDraft {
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
    crew: '1 owner · 1 day',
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
  return status === 'accepted' ? 'status-green' : status === 'declined' ? 'status-red' : status === 'sent' || status === 'viewed' ? 'status-orange' : 'status-stone';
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
  return `*{box-sizing:border-box}@page{margin:14mm}body{font-family:Arial,sans-serif;color:#29231f;background:#fff;max-width:860px;margin:32px auto;padding:0 24px}.solo-doc{color:#29231f}.solo-doc-header{display:flex;justify-content:space-between;align-items:center;gap:24px;border-bottom:4px solid #c2410c;padding:0 0 18px}.solo-doc-brand{display:flex;align-items:center;gap:14px}.solo-doc-logo{display:block;max-width:100px;max-height:94px;object-fit:contain}.solo-doc-company{font-size:17px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}.solo-doc-kicker{margin-top:4px;color:#64743b;font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}.solo-doc-number{text-align:right;color:#786e66;font-size:12px;line-height:1.7}.solo-doc-number strong{display:block;color:#29231f;font-size:14px}.solo-doc-overview{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;margin:24px 0}.solo-doc-party{color:#5d5148;font-size:13px;line-height:1.7}.solo-doc-party strong{display:block;color:#29231f;font-size:16px}.solo-doc-label{margin:0 0 5px;color:#64743b;font-size:10px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}.solo-doc-price{min-width:220px;padding:14px 16px;border:2px solid #64743b;background:#f4eee5;text-align:right}.solo-doc-price span{display:block;color:#64743b;font-size:10px;font-weight:700;letter-spacing:.13em;text-transform:uppercase}.solo-doc-price strong{display:block;margin-top:4px;font-size:26px}.solo-doc-price small{display:block;margin-top:3px;color:#786e66;font-size:10px}.solo-doc h1{margin:26px 0 6px;font-size:29px;line-height:1.15}.solo-doc h2{margin:24px 0 9px;padding-bottom:6px;border-bottom:2px solid #29231f;color:#29231f;font-size:12px;letter-spacing:.13em;text-transform:uppercase}.solo-doc p{margin:0;color:#5d5148;font-size:13px;line-height:1.65;white-space:pre-wrap}.solo-doc-table{width:100%;margin-top:10px;border-collapse:collapse;font-size:12px}.solo-doc-table th,.solo-doc-table td{padding:10px 8px;border-bottom:1px solid #ddd5ca;text-align:left;vertical-align:top}.solo-doc-table th{background:#eee8df;color:#786e66;font-size:10px;letter-spacing:.1em;text-transform:uppercase}.solo-doc-table th:last-child,.solo-doc-table td:last-child{text-align:right}.solo-doc-table small{display:block;margin-top:3px;color:#786e66;font-size:10px}.solo-doc-total{display:flex;justify-content:space-between;align-items:center;margin-top:14px;padding:13px 14px;border-top:2px solid #29231f;background:#f4eee5;font-weight:700}.solo-doc-total strong{font-size:20px}.solo-doc-terms{margin-top:20px;padding:14px 16px;border-left:4px solid #64743b;background:#f4eee5}.solo-doc-footer{margin-top:26px;padding-top:12px;border-top:1px solid #d3cbc0;color:#786e66;font-size:10px;line-height:1.6}.solo-doc-invoice-note{margin-top:16px;padding:13px;background:#f4eee5;color:#5d5148;font-size:12px;line-height:1.6}@media print{body{max-width:none;margin:0;padding:0}.solo-doc{break-inside:auto}.solo-doc-header,.solo-doc-overview,.solo-doc-terms,.solo-doc-invoice-note{break-inside:avoid}tr,img{break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;
}

function estimateDocumentMarkup(draft: BidDraft, settings: PlannerSettings) {
  const subtotalCents = calculateDraftSubtotalCents(draft);
  const adjustmentCents = Math.max(0, Math.round(subtotalCents * (draft.overhead / 100)));
  const totalCents = subtotalCents + adjustmentCents;
  const estimateNumber = draft.estimateNumber || 'Draft estimate';
  const version = draft.versionNumber ? `Version ${draft.versionNumber}` : (draft.estimateId ? 'Saved estimate' : 'Not yet saved');
  const logo = settings.logoDataUrl ? `<img class="solo-doc-logo" src="${escapeHtml(settings.logoDataUrl)}" alt="${escapeHtml(settings.companyName)} logo">` : '';
  const rows = draft.lines.map((line) => `<tr><td><strong>${escapeHtml(line.service)}</strong><small>${escapeHtml(line.category)} · ${escapeHtml(String(line.qty))} ${escapeHtml(line.unit)}</small></td><td>${money(bidLineTotalCents(line) / 100)}</td></tr>`).join('');
  const adjustmentRow = adjustmentCents > 0 ? `<tr><td><strong>Project-level fixed-price adjustment</strong><small>Included in the fixed project price</small></td><td>${money(adjustmentCents / 100)}</td></tr>` : '';
  const expiryDate = draft.expirationDate ? new Date(`${draft.expirationDate}T12:00:00`) : null;
  const expiryText = expiryDate && !Number.isNaN(expiryDate.getTime()) ? `Valid through ${expiryDate.toLocaleDateString('en-US')}` : '';
  const customerContact = [draft.customerEmail, draft.contact].filter(Boolean).map(escapeHtml).join(' · ');
  return `<article class="solo-doc solo-estimate"><header class="solo-doc-header"><div class="solo-doc-brand">${logo}<div><div class="solo-doc-company">${escapeHtml(settings.companyName || 'Solo Stone Services')}</div><div class="solo-doc-kicker">Fixed-price estimate</div></div></div><div class="solo-doc-number"><span>Estimate</span><strong>${escapeHtml(estimateNumber)}</strong>${escapeHtml(version)}</div></header><h1>${escapeHtml(draft.jobName || 'Untitled estimate')}</h1><div class="solo-doc-overview"><div class="solo-doc-party"><div class="solo-doc-label">Prepared for</div><strong>${escapeHtml(draft.client || 'Client not named')}</strong>${escapeHtml(draft.address || 'Service address not provided')}${customerContact ? `<br>${customerContact}` : ''}${draft.startDate ? `<br>Target start: ${escapeHtml(draft.startDate)}` : ''}</div><div class="solo-doc-price"><span>Fixed job price</span><strong>${money(totalCents / 100)}</strong><small>Not based on hours worked</small></div></div><section><h2>Scope of work</h2><p>${escapeHtml(draft.scope || 'No scope entered.')}</p></section><section><h2>Fixed-price breakdown</h2><table class="solo-doc-table"><thead><tr><th>Included work</th><th>Line amount</th></tr></thead><tbody>${rows || '<tr><td colspan="2">No services priced yet.</td></tr>'}${adjustmentRow}</tbody></table><div class="solo-doc-total"><span>Total fixed job price</span><strong>${money(totalCents / 100)}</strong></div></section><section class="solo-doc-terms"><div class="solo-doc-label">Fixed-price terms</div><p>${escapeHtml(draft.fixedPriceStatement || FIXED_PRICE_STATEMENT)}</p></section><section><h2>Client notes / exclusions</h2><p>${escapeHtml(draft.clientNotes || 'No client notes.')}</p></section><footer class="solo-doc-footer">Tax not included${expiryText ? ` · ${escapeHtml(expiryText)}` : ''}</footer></article>`;
}

function invoiceDocumentMarkup(invoice: Invoice, draft: BidDraft, settings: PlannerSettings) {
  const totalCents = Math.max(0, Math.round(invoice.amount * 100));
  const serviceSubtotalCents = invoice.lines.reduce((sum, line) => sum + bidLineTotalCents(line), 0);
  const adjustmentCents = Math.max(0, totalCents - serviceSubtotalCents);
  const estimateNumber = draft.estimateNumber || 'Estimate';
  const logo = settings.logoDataUrl ? `<img class="solo-doc-logo" src="${escapeHtml(settings.logoDataUrl)}" alt="${escapeHtml(settings.companyName)} logo">` : '';
  const rows = invoice.lines.map((line) => `<tr><td><strong>${escapeHtml(line.service)}</strong><small>${escapeHtml(line.category)} · ${escapeHtml(String(line.qty))} ${escapeHtml(line.unit)}</small></td><td>${money(bidLineTotalCents(line) / 100)}</td></tr>`).join('');
  const adjustmentRow = adjustmentCents > 0 ? `<tr><td><strong>Project-level fixed-price adjustment</strong></td><td>${money(adjustmentCents / 100)}</td></tr>` : '';
  const issuedDate = new Date(invoice.issuedAt).toLocaleDateString('en-US');
  return `<article class="solo-doc solo-invoice"><header class="solo-doc-header"><div class="solo-doc-brand">${logo}<div><div class="solo-doc-company">${escapeHtml(settings.companyName || 'Solo Stone Services')}</div><div class="solo-doc-kicker">Invoice</div></div></div><div class="solo-doc-number"><span>Invoice number</span><strong>${escapeHtml(invoice.id)}</strong>Issued ${escapeHtml(issuedDate)}</div></header><h1>${escapeHtml(invoice.jobName)}</h1><div class="solo-doc-overview"><div class="solo-doc-party"><div class="solo-doc-label">Bill to</div><strong>${escapeHtml(invoice.client || 'Client not named')}</strong>${escapeHtml(invoice.address || 'Service address not provided')}<br>Estimate ${escapeHtml(estimateNumber)}</div><div class="solo-doc-price"><span>Amount due</span><strong>${money(totalCents / 100)}</strong></div></div><section><h2>Work completed</h2><table class="solo-doc-table"><thead><tr><th>Service</th><th>Line amount</th></tr></thead><tbody>${rows || '<tr><td colspan="2">No invoice line items.</td></tr>'}${adjustmentRow}</tbody></table><div class="solo-doc-total"><span>Amount due</span><strong>${money(totalCents / 100)}</strong></div></section><div class="solo-doc-invoice-note">This invoice was generated from the accepted estimate when the job was marked complete. ${escapeHtml(draft.fixedPriceStatement || FIXED_PRICE_STATEMENT)}</div><footer class="solo-doc-footer">Solo Stone Services · Invoice ${escapeHtml(invoice.id)}</footer></article>`;
}

function estimateHtml(draft: BidDraft, settings: PlannerSettings) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(draft.estimateNumber || draft.jobName || 'Estimate')} · ${escapeHtml(settings.companyName)}</title><style>${documentStyles()}</style></head><body>${estimateDocumentMarkup(draft, settings)}</body></html>`;
}

function invoiceHtml(invoice: Invoice, draft: BidDraft, settings: PlannerSettings) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(invoice.id)} · ${escapeHtml(settings.companyName)}</title><style>${documentStyles()}</style></head><body>${invoiceDocumentMarkup(invoice, draft, settings)}</body></html>`;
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
    ['Date', 'Job', 'Worker', 'Role', 'Start', 'End', 'Break minutes', 'Hours', 'Notes'],
    ...entries.map((entry) => [entry.date, entry.job, entry.worker, entry.role, entry.start, entry.end, entry.breakMinutes, timesheetHours(entry), entry.notes]),
  ].map((row) => row.map(csvCell).join(',')).join('\n');
}

function SectionRule({ title, icon: Icon, accent = false }: { title: string; icon: typeof Wrench; accent?: boolean }) {
  return (
    <div className={`mb-4 mt-7 flex items-center gap-2 border-b-[3px] border-[#332b25] pb-1 first:mt-0 ${accent ? 'text-[#c2410c]' : 'text-[#29231f]'}`}>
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
      <span className={`mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-sm border ${checked ? 'border-[#c2410c] bg-[#c2410c] text-white' : 'border-[#9d9185] bg-white/70 text-transparent'}`}>
        <Check size={13} strokeWidth={3} />
      </span>
      <span className={`text-sm font-medium ${checked ? 'text-[#786e66] line-through' : 'text-[#332b25]'}`}>{label}</span>
    </button>
  );
}

type OpsTone = 'green' | 'orange' | 'yellow' | 'red' | 'stone';

function OpsSection({ title, icon: Icon, children, accent = false }: { title: string; icon: typeof Wrench; children?: ReactNode; accent?: boolean }) {
  return (
    <section className="mb-6">
      <div className={`mb-3 flex items-center gap-2 border-b-[3px] border-[#332b25] pb-1 ${accent ? 'text-[#c2410c]' : 'text-[#29231f]'}`}>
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

function OpsChecklist({ items, prefix }: { items: { label: string; meta?: string; initial?: boolean }[]; prefix: string }) {
  const [checked, setChecked] = useState<Record<number, boolean>>(() => Object.fromEntries(items.map((item, index) => [index, !!item.initial])));
  return (
    <div className="space-y-1 rounded-sm border border-[#d3cbc0] bg-white/60 p-3">
      {items.map((item, index) => (
        <button
          data-testid={`button-${prefix}-${index}`}
          type="button"
          key={item.label}
          onClick={() => setChecked((current) => ({ ...current, [index]: !current[index] }))}
          className={`flex w-full items-start gap-2 rounded-sm p-2 text-left transition-colors hover:bg-[#e8e0d5] ${checked[index] ? 'opacity-60' : ''}`}
        >
          <span className={`mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-sm border ${checked[index] ? 'border-[#c2410c] bg-[#c2410c] text-white' : 'border-[#9d9185] bg-white/70 text-transparent'}`}><Check size={13} strokeWidth={3} /></span>
          <span>
            <span className={`block text-sm font-medium ${checked[index] ? 'text-[#786e66] line-through' : 'text-[#332b25]'}`}>{item.label}</span>
            {item.meta && <span className="mt-0.5 block font-mono text-[10px] text-[#8a7e73]">{item.meta}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

function OperationsShell({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-[1600px] p-3 pb-16 md:p-7 md:pb-20">
      <div role="note" className="mb-5 rounded-sm border border-[#c9c0b5] bg-[#f7f2ea] px-4 py-3 text-sm text-[#5d5148]"><strong>Starter workspace.</strong> Update the sample cards with your real jobs, customers, and vendor notes as you go.</div>
      <div className="mb-5 max-w-3xl px-1 md:mb-7 md:px-0">
        <div className="label-caps text-[#c2410c]">{eyebrow}</div>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-[-0.05em] text-[#29231f] md:text-6xl">{title}</h1>
        <p className="mt-3 text-base text-[#786e66]">{description}</p>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-2">{children}</div>
    </main>
  );
}

function OperationsPanel({ panel }: { panel: PanelId }) {
  if (panel === 'morning') {
    return (
      <OperationsShell eyebrow="Today · owner handoff" title="Today" description="A simple morning plan for the field owner and the office desk.">
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Daily Site Schedule" icon={CalendarDays} accent />
          <OpsTable headers={['Time', 'Event', 'Site · Crew']} rows={[
            ['06:30 AM', <strong key="yard">Yard Open / Loading</strong>, 'Home office · load van'],
            ['07:15 AM', <strong key="frame">Framing start</strong>, 'Maple Street · husband'],
            ['08:00 AM', <strong key="demo">Demo kickoff</strong>, 'Willow Lane · husband'],
            ['09:30 AM', <strong key="walk">Architect walk</strong>, 'Phone follow-up · office'],
            ['12:00 PM', <strong key="pour">Concrete pour</strong>, 'Supplier pickup · husband'],
          ]} />
          <OpsSection title="Weather & Impact" icon={CloudSun} />
          <div className="rounded-sm border border-[#c9d8e5] bg-[#edf5fa] p-4">
            <div className="flex items-center justify-between gap-4">
              <div><div className="font-display text-2xl font-bold text-[#29231f]">62°F</div><div className="label-caps text-[#2d6a9a]">Morning showers</div></div>
              <CloudRain className="text-[#2563a8]" size={36} />
              <div className="text-right font-mono text-xs text-[#5e7180]"><span className="flex items-center justify-end gap-1"><Wind size={12} />12 mph NW</span><span className="mt-1 flex items-center justify-end gap-1"><Thermometer size={12} />High 74°F</span></div>
            </div>
            <div className="mt-3 flex items-start gap-2 border-l-4 border-[#b9382e] bg-[#fff5f2] p-2 text-xs leading-relaxed text-[#7e2521]"><AlertTriangle className="mt-0.5 shrink-0" size={16} />Rain may slow the Willow Lane cleanup after 10 AM. Confirm whether the customer wants us to continue or reschedule.</div>
          </div>
          <OpsSection title="Crew & Sub Confirmation" icon={UserCheck} />
          <div className="grid gap-3 sm:grid-cols-2">
            <OpsChecklist prefix="morning-internal" items={[
              { label: 'Maple Street handyman visit', meta: '8:00 AM · husband', initial: true },
              { label: 'Willow Lane yard cleanup', meta: '1:00 PM · husband', initial: true },
              { label: 'Confirm customer arrival window', meta: 'Office · before 9:00 AM' },
            ]} />
            <OpsChecklist prefix="morning-subs" items={[
              { label: 'Hardware pickup', meta: 'Before Maple Street' },
              { label: 'Customer text confirmations', meta: 'Maple + Willow', initial: true },
              { label: 'Send estimate follow-up', meta: 'Office · afternoon' },
            ]} />
          </div>
        </div>
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Material Delivery Schedule" icon={Truck} accent />
          <OpsCards prefix="morning-delivery" items={[
            { title: 'Local hardware store', meta: 'Before 8:00 · door hardware + patch supplies', status: 'Ready', tone: 'green' },
            { title: 'Garden center', meta: '11:00–13:00 · mulch + shrubs · Willow Lane', status: 'Planned', tone: 'orange' },
            { title: 'Customer material approval', meta: 'Paint color · Maple Street', status: 'Pending', tone: 'stone' },
          ]} />
          <OpsSection title="Safety Briefing (Toolbox Talk)" icon={ShieldCheck} />
          <div className="workbook-paper p-3 text-sm text-[#5d5148]">
            <div className="flex items-start justify-between gap-3">
              <div><strong>Topic: Fall Protection & Wet Surfaces</strong><div className="mt-1 font-mono text-[10px] text-[#8a7e73]">Leader: Foreperson Davis · Date: Today</div></div>
              <OpsChecklist prefix="morning-briefing" items={[{ label: 'Completed' }]} />
            </div>
            <p className="mt-3 border-l-2 border-[#b9afa2] pl-3 text-xs italic leading-relaxed">“Review 3-point contact on ladders. With morning rain, mud tracking onto scaffolding is a major slip hazard. Ensure all scaffolding is brushed off before climbing.”</p>
          </div>
          <OpsChecklist prefix="morning-safety" items={[
            { label: 'Rain gear and tarps loaded' },
          ]} />
          <OpsSection title="Permits & Inspections" icon={FileText} />
          <div className="rounded-sm border border-[#e4c98b] bg-[#fff8e7] p-3">
            <div className="flex items-start justify-between gap-3">
              <div><div className="font-bold text-[#6f4d0b]">Customer access / gate check</div><div className="mt-1 font-mono text-xs text-[#94640d]">Willow Lane · confirm gate code with customer</div></div>
              <OpsPill label="10:00 AM" tone="yellow" />
            </div>
            <div className="mt-3 bg-white/75 p-2">
              <OpsChecklist prefix="morning-permit" items={[
                { label: 'Verify pressure test holds at 60 psi' },
                { label: 'Ensure all nail plates are installed', initial: true },
                { label: 'Have stamped plans on site', initial: true },
              ]} />
            </div>
          </div>
        </div>
      </OperationsShell>
    );
  }

  if (panel === 'site') {
    return (
      <OperationsShell eyebrow="Field work · 2 stops" title="Field Work" description="Keep today’s visits, progress photos, and closeout notes together.">
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Active Projects" icon={BriefcaseBusiness} accent />
          <OpsCards prefix="site-project" items={[
            { title: 'Maple Street Handyman Visit', meta: 'H-021 · Door + drywall repair', status: 'On track', tone: 'green' },
            { title: 'Willow Lane Yard Cleanup', meta: 'L-014 · Cleanup + pruning', status: 'Scheduled', tone: 'yellow' },
            { title: 'Pinecrest Faucet Swap', meta: 'H-020 · Waiting on customer', status: 'Waiting', tone: 'stone' },
          ]} />
          <OpsSection title="Daily Progress Log" icon={Activity} />
          <OpsCards prefix="site-progress" items={[
            { title: 'Maple Street', meta: 'Completed: door adjustment · Patch is drying', status: 'In progress', tone: 'orange', detail: 'Take a finished photo and confirm the customer is happy.' },
            { title: 'Willow Lane', meta: 'Completed: cleanup started · Green waste loaded', status: 'In progress', tone: 'green', detail: 'Check gate is latched and send the completion text.' },
          ]} />
        </div>
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Crew Attendance & Hours" icon={UserCheck} accent />
          <OpsTable headers={['Name / Trade', 'Site', 'In', 'Out', 'Hrs']} rows={[
            ['Husband (field owner)', 'Maple Street', <span className="text-[#236b4a]" key="in1">08:00</span>, '15:30', <strong key="hrs1">8.25</strong>],
            ['—', 'Maple Street', <span className="text-[#236b4a]" key="in2">—</span>, '15:30', <strong key="hrs2">8.15</strong>],
            ['—', 'Willow Lane', <span className="text-[#236b4a]" key="in3">13:00</span>, '—', '—'],
            ['Wife (office)', 'Office + field', <span className="text-[#236b4a]" key="in4">08:00</span>, '—', '—'],
          ]} />
          <OpsSection title="Site Safety Checklist" icon={ShieldCheck} />
          <OpsChecklist prefix="site-safety" items={[
            { label: 'PPE compliance verified', initial: true },
            { label: 'Fall protection rigged above 6 ft' },
            { label: 'Trenching above 4 ft shored or sloped' },
            { label: 'Temporary power grounded / GFI', initial: true },
            { label: 'Fire extinguishers placed', initial: true },
            { label: 'First aid kit visible and restocked', initial: true },
          ]} />
          <OpsSection title="Equipment Status" icon={Wrench} />
          <OpsCards prefix="site-equipment" items={[
            { title: 'Pickup truck', meta: 'Home base · fuel before tomorrow', status: 'Active', tone: 'green' },
            { title: 'Lawn trailer', meta: 'Willow Lane · load bags and tools', status: 'Active', tone: 'green' },
            { title: 'Generator (Honda 7000)', meta: 'Westend · Oil change overdue', status: 'Maintenance flag', tone: 'yellow' },
            { title: 'Mini Excavator', meta: 'Yard · Hydraulic leak on boom', status: 'Down', tone: 'red' },
          ]} />
        </div>
      </OperationsShell>
    );
  }

  if (panel === 'materials') {
    return (
      <OperationsShell eyebrow="Procurement · Thursday" title="Materials" description="Deliveries, back-orders, and the short list that keeps jobs moving.">
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Inventory Tracker · Critical Items" icon={BriefcaseBusiness} accent />
          <OpsTable headers={['Item', 'On site', 'Needed', 'Status']} rows={[
            ['2x4x10 SPF Premium', '45', '120', <OpsPill key="low" label="Low" tone="yellow" />],
            ['3/4" Advantech Subfloor', '60', '60', <OpsPill key="good1" label="Good" tone="green" />],
            ['Tyvek Homewrap (9\')', '0', '2', <OpsPill key="out" label="Out" tone="red" />],
            ['Simpson H2.5A Ties', '350', '300', <OpsPill key="good2" label="Good" tone="green" />],
          ]} />
          <OpsSection title="Delivery Schedule" icon={Truck} />
          <OpsCards prefix="materials-delivery" items={[
            { title: 'Local hardware store', meta: 'Door hardware + patch supplies · pickup before 8:00', status: 'Morning window', tone: 'orange' },
            { title: 'Garden center', meta: '12 yards 3/4" gravel · Dispatch (555) 883-8832', status: '10:30 confirmed', tone: 'green' },
            { title: 'Paint supplier', meta: 'Exterior primer, 10 gallons · Store (555) 911-1111', status: 'Afternoon', tone: 'stone' },
          ]} />
          <OpsSection title="Back-order Alerts" icon={AlertCircle} />
          <div className="rounded-sm border border-[#e6b9b4] bg-[#fdf0ee] p-4"><div className="flex gap-3"><AlertCircle className="shrink-0 text-[#a32e29]" size={20} /><div><strong className="text-[#7e2521]">Replacement faucet · Pinecrest</strong><p className="mt-1 text-sm text-[#a32e29]">Confirm model before the next customer visit.</p></div></div></div>
        </div>
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Purchase Order Log" icon={FileText} accent />
          <OpsTable headers={['PO#', 'Supplier', 'Amount', 'Status']} rows={[
            ['14092', 'Local hardware store', '$4,250', <OpsPill key="filled" label="Filled" tone="green" />],
            ['14093', 'Garden center', '$840', <OpsPill key="partial" label="Partial" tone="yellow" />],
            ['14094', 'Paint supplier', '$325', <OpsPill key="sent" label="Sent" tone="orange" />],
            ['14095', 'Ferguson Plumbing', '$1,890', <OpsPill key="draft" label="Draft" tone="stone" />],
          ]} />
          <OpsSection title="Waste / Damage Log" icon={TrendingDown} />
          <OpsCards prefix="materials-waste" items={[
            { title: '3x sheets 1/2" drywall', meta: 'Riverside · Water damage overnight', status: 'Replace', tone: 'red' },
            { title: '1x custom cabinet door', meta: 'Westend · Scratched in transit', status: 'RMA requested', tone: 'yellow' },
          ]} />
          <OpsSection title="Supplier Contacts" icon={Phone} />
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              ['Local hardware store', 'Mike T. · (555) 012-9932', 'Lumber / hardware'],
              ['Ferguson', 'Sarah J. · (555) 882-1190', 'Plumbing fixtures'],
              ['CED Electric', 'Dave · (555) 441-0021', 'Electrical'],
              ['Garden center', 'Dispatch · (555) 773-8832', 'Aggregates / concrete'],
            ].map(([name, contact, specialty]) => <div key={name} className="rounded-sm border border-[#ddd5ca] bg-white/55 p-3"><div className="font-bold text-[#c2410c]">{name}</div><div className="label-caps mt-1">{specialty}</div><div className="mt-2 font-mono text-xs text-[#5d5148]">{contact}</div></div>)}
          </div>
        </div>
      </OperationsShell>
    );
  }

  if (panel === 'financials') {
    return (
      <OperationsShell eyebrow="This week · office desk" title="Money" description="See what has been spent, what customers owe, and which estimates need follow-up.">
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Job Profit Check" icon={TrendingUp} accent />
          <OpsTable headers={['Job', 'Labor · act / bud', 'Materials · act / bud', 'Margin']} rows={[
            ['Maple Street', '$12k / $15k', '$22k / $25k', <span className="font-bold text-[#236b4a]" key="m1">+15%</span>],
            ['Willow Lane', '$8k / $7.5k', '$4k / $5k', <span className="font-bold text-[#94640d]" key="m2">-2%</span>],
            ['Pinecrest', '$220 / $250', '$95 / $100', <span className="font-bold text-[#236b4a]" key="m3">On budget</span>],
          ]} />
          <OpsSection title="Today’s expenses" icon={DollarSign} />
          <OpsTable headers={['Date', 'Description', 'Amount', 'Job']} rows={[
            ['10/21', 'Hardware store · Door parts', '$42.80', 'Maple Street'],
            ['10/21', 'Fuel · pickup', '$38.00', 'Overhead'],
            ['10/20', 'Yard waste dump fee', '$18.00', 'Willow Lane'],
          ]} />
          <OpsSection title="Extra work" icon={FileSpreadsheet} />
          <OpsCards prefix="financial-change-order" items={[
            { title: 'Maple Street · extra trim repair', meta: 'Add trim repair requested by customer · +$85', status: 'Approved', tone: 'green' },
            { title: 'Willow Lane · haul-away add-on', meta: 'Additional green-waste haul-away · +$45', status: 'Pending', tone: 'yellow' },
            { title: 'Pinecrest · faucet upgrade', meta: 'Customer-selected fixture upgrade · +$65', status: 'Draft', tone: 'stone' },
          ]} />
        </div>
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Invoices & payments" icon={DollarSign} accent />
          <OpsTable headers={['Invoice', 'Client / Job', 'Amount', 'Due']} rows={[
            ['INV-1002', 'Maple Street handyman visit', '$45,000', <span className="text-[#236b4a]" key="paid">Paid</span>],
            ['INV-1003', 'Willow Lane', '$15,200', <span className="text-[#94640d]" key="pending">10/15</span>],
            ['INV-1001', 'Pinecrest faucet swap', '$8,500', <span className="font-bold text-[#a32e29]" key="overdue">Overdue</span>],
          ]} />
          <div className="mb-6 flex gap-3 rounded-sm border border-[#e6b9b4] bg-[#fdf0ee] p-3 text-sm text-[#7e2521]"><Phone className="shrink-0" size={18} /><span><strong>Follow-up required:</strong> Call Smith regarding INV-1001, 14 days past due.</span></div>
          <OpsSection title="Owner pay + records" icon={UserCheck} />
          <OpsChecklist prefix="financial-payroll" items={[
            { label: 'Review husband’s field hours', meta: 'Maple Street + Willow Lane' },
            { label: 'Add any missed material receipts', meta: 'Oak Street · waiting on lead' },
            { label: 'Review mileage and dump fees', initial: true },
            { label: 'Set aside owner draw / tax records' },
          ]} />
          <OpsSection title="Upcoming payments" icon={BriefcaseBusiness} />
          <OpsCards prefix="financial-retainage" items={[
            { title: 'Pinecrest · balance due', meta: 'Invoice after faucet swap is complete', status: '$11,000', tone: 'orange' },
            { title: 'Maple Street handyman visit · 5%', meta: 'Send invoice when customer approves closeout', status: '$12,000', tone: 'green' },
          ]} />
        </div>
      </OperationsShell>
    );
  }

  if (panel === 'compliance') {
    return (
      <OperationsShell eyebrow="Business records · safety" title="Checklists" description="Keep licenses, insurance, and job-safety basics in one place.">
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Business renewals" icon={FileText} accent />
          <OpsCards prefix="compliance-permit" items={[
            { title: 'General liability insurance', meta: 'Renewal reminder · add policy date', status: 'Active', tone: 'green' },
            { title: 'Local business registration', meta: 'Keep renewal date in the office calendar', status: 'Inspection pending', tone: 'orange' },
            { title: 'Vehicle / trailer registration', meta: 'Add expiration date and reminder', status: 'Expiring soon', tone: 'yellow' },
          ]} />
          <OpsSection title="Job safety notes" icon={ShieldCheck} />
          <OpsTable headers={['Date', 'Incident type', 'Site', 'Action']} rows={[
            ['09/28', 'Minor laceration · first aid', 'Westend', <span className="text-[#236b4a]" key="logged">Logged</span>],
            ['10/02', 'Near miss · dropped tool', 'Maple Street', <span className="text-[#236b4a]" key="reviewed">Reviewed</span>],
          ]} />
          <OpsSection title="Insurance & renewals" icon={BriefcaseBusiness} />
          <OpsCards prefix="compliance-renewal" items={[
            { title: 'General liability policy', meta: 'Add carrier + renewal date', status: '145 days', tone: 'green' },
            { title: 'Local license / registration', meta: 'Add renewal reminder', status: '45 days', tone: 'yellow' },
          ]} />
        </div>
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <OpsSection title="Occasional helpers" icon={CalendarDays} accent />
          <OpsCards prefix="compliance-sub" items={[
            { title: 'Helper / specialist', meta: 'Add a helper only when needed', status: 'On site', tone: 'green' },
            { title: 'Licensed trade partner', meta: 'Use for work outside your scope', status: 'Scheduled', tone: 'stone' },
            { title: 'No outside crew scheduled', meta: 'Keep contact information handy', status: 'Delayed', tone: 'red' },
          ]} />
          <OpsSection title="Helper records" icon={FileSpreadsheet} />
          <OpsTable headers={['Helper / vendor', 'Contract', 'W9', 'COI']} rows={[
            ['Helper / specialist', <CheckCircle2 className="text-[#236b4a]" key="a1" />, <CheckCircle2 className="text-[#236b4a]" key="a2" />, <CheckCircle2 className="text-[#236b4a]" key="a3" />],
            ['Licensed trade partner', <CheckCircle2 className="text-[#236b4a]" key="v1" />, <CheckCircle2 className="text-[#236b4a]" key="v2" />, <CheckCircle2 className="text-[#236b4a]" key="v3" />],
            ['No outside crew scheduled', <CheckCircle2 className="text-[#236b4a]" key="p1" />, <XCircle className="text-[#a32e29]" key="p2" />, <CheckCircle2 className="text-[#236b4a]" key="p3" />],
            ['Occasional helper', <XCircle className="text-[#a32e29]" key="m1" />, <CheckCircle2 className="text-[#236b4a]" key="m2" />, <XCircle className="text-[#a32e29]" key="m3" />],
          ]} />
          <div className="mb-6 border border-[#e6b9b4] bg-[#fdf0ee] p-2 text-xs text-[#7e2521]"><strong>ACTION:</strong> Occasional helper needs an updated COI before the next payment.</div>
          <OpsSection title="Vendor payment notes" icon={ShieldCheck} />
          <OpsChecklist prefix="compliance-lien" items={[
            { label: 'Helper / specialist · Riverside foundation', meta: 'Conditional progress · $18,500', initial: true },
            { label: 'Licensed trade partner · Oak Street rough', meta: 'Unconditional progress · $4,200' },
            { label: 'Confirm all outside work is paid', meta: 'Final unconditional · $12,000' },
          ]} />
        </div>
      </OperationsShell>
    );
  }

  return (
    <OperationsShell eyebrow="Customer care · closeout" title="Clients" description="Keep customer messages, follow-ups, and closeout notes together.">
      <div className="workbook-page workbook-grid !overflow-visible rounded-md">
        <OpsSection title="Client Communications" icon={Phone} accent />
        <OpsCards prefix="clients-communication" items={[
          { title: 'Sarah · Maple Street', meta: 'Last contact: Yesterday, 4:30 PM · Email', status: 'Awaiting reply', tone: 'yellow', detail: 'Estimate sent. Waiting for approval on the added trim repair.' },
          { title: 'Mark · Willow Lane', meta: 'Last contact: Today, 9:15 AM · Phone', status: 'Resolved', tone: 'green', detail: 'Cleanup is scheduled. Send the arrival text before leaving.' },
        ]} />
        <OpsSection title="Customer follow-ups" icon={AlertCircle} />
        <OpsCards prefix="clients-rfi" items={[
          { title: 'Maple Street · trim add-on', meta: 'Customer approval needed before the next visit', status: 'Action', tone: 'red', detail: 'Confirm the $85 add-on before doing the extra work.' },
          { title: 'Pinecrest · fixture choice', meta: 'Sent to customer', status: 'Open', tone: 'orange', detail: 'Confirm the replacement faucet model.' },
        ]} />
        <OpsSection title="Closeout checklist" icon={ClipboardCheck} />
        <OpsChecklist prefix="clients-punch" items={[
          { label: 'Send finished photos to Maple Street customer', meta: 'Maple Street · final', initial: true },
          { label: 'Collect final approval / payment' },
          { label: 'Confirm gate, tools, and cleanup at Willow Lane' },
        ]} />
      </div>
      <div className="workbook-page workbook-grid !overflow-visible rounded-md">
        <OpsSection title="End of day" icon={CheckCircle2} accent />
        <h3 className="mb-2 font-bold uppercase tracking-wider text-[#51463e]">Truck, tools & job closeout</h3>
        <OpsChecklist prefix="clients-security" items={[
          { label: 'Tools and materials back in the truck' },
          { label: 'Trailer and ladders secured' },
          { label: 'Gate / access left as found' },
          { label: 'Work area left safe and tidy' },
        ]} />
        <h3 className="mb-2 mt-5 font-bold uppercase tracking-wider text-[#51463e]">Office handoff</h3>
        <OpsChecklist prefix="clients-admin" items={[
          { label: 'Hours and expenses entered' },
          { label: 'Before / after photos saved' },
          { label: 'Field hours reviewed' },
          { label: "Tomorrow’s customer window confirmed" },
        ]} />
        <OpsSection title="Incidents / Delays / Notes" icon={FileText} />
        <textarea data-testid="textarea-eod-notes" rows={5} className="planner-input w-full resize-none rounded-sm px-3 py-3 text-sm" placeholder="Log customer notes, extra work, receipts, or anything to remember..." />
        <button data-testid="button-day-complete" type="button" className="action-primary mt-5 w-full py-3"><CheckCircle2 size={18} /> Day complete</button>
      </div>
    </OperationsShell>
  );
}

function TimesheetsPanel({
  entries,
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
  onDownload: () => void;
}) {
  const jobOptions = jobs.length ? jobs : ['Unassigned'];
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    job: jobOptions[0],
    worker: '',
    role: 'Crew member',
    start: '07:00',
    end: '15:30',
    breakMinutes: 30,
    notes: '',
  });
  const updateForm = (key: keyof typeof form, value: string | number) => setForm((current) => ({ ...current, [key]: value }));
  const addEntry = () => {
    if (!form.worker.trim()) return;
    const entry: TimesheetEntry = { ...form, id: `time-${Date.now()}` };
    setEntries((current) => [entry, ...current]);
    setForm((current) => ({ ...current, worker: '', notes: '' }));
  };
  const totalHours = entries.reduce((sum, entry) => sum + timesheetHours(entry), 0);
  const hoursByJob = jobOptions.map((job) => ({ job, hours: entries.filter((entry) => entry.job === job).reduce((sum, entry) => sum + timesheetHours(entry), 0) })).filter((item) => item.hours > 0);

  return (
    <main className="print-timesheets mx-auto max-w-[1600px] p-3 pb-16 md:p-7 md:pb-20">
      <div className="mb-5 flex flex-col justify-between gap-4 px-1 md:mb-7 md:flex-row md:items-end md:px-0">
        <div className="flex items-start gap-3">{logoSrc && <img src={logoSrc} alt={`${companyName} logo`} className="mt-1 max-h-16 w-16 object-contain" />}<div><div className="label-caps text-[#c2410c]">Owner labor · field records</div><h1 className="mt-2 font-display text-4xl font-bold tracking-[-0.05em] text-[#29231f] md:text-6xl">Hours</h1><p className="mt-3 text-base text-[#786e66]">Track the field day by job so the office can price work and keep clean records.</p></div></div>
        <div className="flex gap-2 print-hide"><button data-testid="button-print-timesheets" type="button" onClick={onPrint} className="action-secondary"><Printer size={15} /> Print timesheets</button><button data-testid="button-download-timesheets" type="button" onClick={onDownload} className="action-primary"><Download size={15} /> Download CSV</button></div>
      </div>
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <div className="workbook-paper rounded-sm p-4"><div className="label-caps">Total hours</div><div data-testid="text-timesheet-total-hours" className="mt-1 font-display text-3xl font-bold">{totalHours.toFixed(2)}</div></div>
        <div className="workbook-paper rounded-sm p-4"><div className="label-caps">Entries</div><div className="mt-1 font-display text-3xl font-bold">{entries.length}</div></div>
        <div className="workbook-paper rounded-sm p-4"><div className="label-caps">Company</div><div className="mt-2 truncate font-display text-lg font-bold">{companyName}</div></div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="workbook-page workbook-grid !overflow-visible rounded-md">
          <div className="mb-4 flex items-center gap-2 border-b-[3px] border-[#332b25] pb-1 text-[#c2410c]"><Clock3 size={18} strokeWidth={2.5} /><h2 className="font-display text-[15px] font-bold uppercase tracking-[0.17em]">Hours ledger</h2></div>
          <div className="overflow-x-auto rounded-sm border border-[#d3cbc0] bg-white/65">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-[#e7e0d6] font-mono uppercase tracking-wider text-[#786e66]"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Job</th><th className="px-3 py-2">Worker / role</th><th className="px-3 py-2">Start</th><th className="px-3 py-2">End</th><th className="px-3 py-2">Break</th><th className="px-3 py-2 text-right">Hours</th><th className="px-3 py-2 print-hide"></th></tr></thead>
              <tbody className="divide-y divide-[#e1d9ce]">
                {entries.map((entry) => <tr data-testid={`row-timesheet-${entry.id}`} key={entry.id} className="text-[#41372f]"><td className="px-3 py-2.5 whitespace-nowrap">{entry.date}</td><td className="max-w-[180px] px-3 py-2.5 font-medium">{entry.job}</td><td className="px-3 py-2.5"><strong>{entry.worker}</strong><span className="block font-mono text-[10px] text-[#8a7e73]">{entry.role}</span></td><td className="px-3 py-2.5 font-mono">{entry.start}</td><td className="px-3 py-2.5 font-mono">{entry.end}</td><td className="px-3 py-2.5 font-mono">{entry.breakMinutes}m</td><td className="px-3 py-2.5 text-right font-mono font-bold">{timesheetHours(entry).toFixed(2)}</td><td className="px-3 py-2.5 text-right print-hide"><button data-testid={`button-delete-timesheet-${entry.id}`} type="button" onClick={() => setEntries((current) => current.filter((item) => item.id !== entry.id))} className="text-[#a39990] hover:text-[#b42318]"><X size={15} /></button></td></tr>)}
                {entries.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-sm text-[#786e66]">No hours logged yet. Add the first crew entry beside this ledger.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="mt-5 border-t border-[#d3cbc0] pt-4"><div className="label-caps mb-2">Hours by job</div><div className="grid gap-2 sm:grid-cols-2">{hoursByJob.map((item) => <div key={item.job} className="flex justify-between rounded-sm border border-[#ddd5ca] bg-white/50 px-3 py-2 text-sm"><span className="truncate pr-3">{item.job}</span><strong className="font-mono">{item.hours.toFixed(2)} hrs</strong></div>)}{hoursByJob.length === 0 && <span className="text-sm text-[#786e66]">Job totals appear as entries are added.</span>}</div></div>
        </div>
        <div className="workbook-page workbook-grid !overflow-visible rounded-md print-hide">
          <div className="mb-4 flex items-center gap-2 border-b-[3px] border-[#332b25] pb-1 text-[#c2410c]"><Plus size={18} strokeWidth={2.5} /><h2 className="font-display text-[15px] font-bold uppercase tracking-[0.17em]">Add time</h2></div>
          <div className="space-y-3">
            <label className="block"><span className="label-caps">Date</span><input data-testid="input-timesheet-date" type="date" value={form.date} onChange={(event) => updateForm('date', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label>
            <label className="block"><span className="label-caps">Job</span><select data-testid="select-timesheet-job" value={form.job} onChange={(event) => updateForm('job', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm">{jobOptions.map((job) => <option key={job}>{job}</option>)}</select></label>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1"><label className="block"><span className="label-caps">Worker</span><input data-testid="input-timesheet-worker" value={form.worker} onChange={(event) => updateForm('worker', event.target.value)} placeholder="Crew member name" className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label><label className="block"><span className="label-caps">Role / trade</span><input data-testid="input-timesheet-role" value={form.role} onChange={(event) => updateForm('role', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label></div>
            <div className="grid grid-cols-2 gap-3"><label className="block"><span className="label-caps">Start</span><input data-testid="input-timesheet-start" type="time" value={form.start} onChange={(event) => updateForm('start', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label><label className="block"><span className="label-caps">End</span><input data-testid="input-timesheet-end" type="time" value={form.end} onChange={(event) => updateForm('end', event.target.value)} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label></div>
            <label className="block"><span className="label-caps">Unpaid break · minutes</span><input data-testid="input-timesheet-break" type="number" min="0" step="15" value={form.breakMinutes} onChange={(event) => updateForm('breakMinutes', Number(event.target.value))} className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" /></label>
            <label className="block"><span className="label-caps">Notes</span><textarea data-testid="textarea-timesheet-notes" rows={3} value={form.notes} onChange={(event) => updateForm('notes', event.target.value)} placeholder="Work completed, travel, or exceptions..." className="planner-input mt-1 w-full resize-none rounded-sm px-2.5 py-2 text-sm" /></label>
            <button data-testid="button-add-timesheet" type="button" onClick={addEntry} className="action-primary w-full"><Plus size={16} /> Add entry</button>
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
  selectedCategory: BidCategory;
  setSelectedCategory: Dispatch<SetStateAction<BidCategory>>;
}) {
  const update = <K extends keyof BidDraft>(key: K, value: BidDraft[K]) =>
    setDraft((current) => current.status === 'accepted' ? current : ({ ...current, [key]: value, updatedAt: new Date().toISOString() }));
  const addService = (service: { service: string; unit: string; rate: number }) =>
    setDraft((current) => current.status === 'accepted' ? current : ({
      ...current,
      updatedAt: new Date().toISOString(),
      lines: [...current.lines, { id: `line-${Date.now()}-${current.lines.length}`, category: selectedCategory, ...service, qty: 1 }],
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
    <div className="workbook-page workbook-grid rounded-l-md">
      <fieldset disabled={draft.status === 'accepted'} className="min-w-0 max-w-2xl border-0 p-0 disabled:cursor-not-allowed">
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
          <Field label="Job / estimate name" value={draft.jobName} onChange={(value) => update('jobName', value)} placeholder="Maple Avenue repair" />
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
          <SelectField label="Crew plan" value={draft.crew} onChange={(value) => update('crew', value)} options={['1 tech · 1 day', '2 techs · 1 day', '2 techs · 2 days', 'Landscape crew · 3 days', 'Helper / vendor allowance']} />
          <p className="mt-2 flex items-center gap-2 font-mono text-[10px] uppercase tracking-wide text-[#8a7e73]"><Users size={13} /> Adjust quantities after the site walk.</p>
        </div>

        <SectionRule title="Service Library" icon={Wrench} />
        <div className="mb-3 rounded-sm border border-[#c9d8b4] bg-[#eef4e5] px-3 py-2 text-xs leading-relaxed text-[#48552d]"><strong>Johnson City area pricing.</strong> {LOCAL_PRICING_NOTE}</div>
        <div className="mb-3 flex flex-wrap gap-2">
          {(Object.keys(LIBRARY) as BidCategory[]).map((category) => (
            <button
              data-testid={`button-category-${category.toLowerCase().replace(' ', '-')}`}
              type="button"
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`rounded-full border px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${selectedCategory === category ? 'border-[#c2410c] bg-[#c2410c] text-white' : 'border-[#c9c0b5] bg-white/60 text-[#786e66] hover:border-[#c2410c] hover:text-[#c2410c]'}`}
            >
              {category === 'Handyman' ? <Paintbrush size={13} className="mr-1 inline" /> : category === 'Lawn Care' ? <Leaf size={13} className="mr-1 inline" /> : <Trees size={13} className="mr-1 inline" />}
              {category}
            </button>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {LIBRARY[selectedCategory].map((service) => (
            <button
              data-testid={`button-add-service-${service.service.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              type="button"
              key={service.service}
              onClick={() => addService(service)}
              className="group flex items-center justify-between rounded-sm border border-[#ddd5ca] bg-white/55 px-2.5 py-2 text-left transition-colors hover:border-[#c2410c] hover:bg-[#fff4e7]"
            >
              <span className="pr-2 text-xs font-bold leading-tight text-[#41372f]">
                {service.service}
                <span className="mt-0.5 block font-mono text-[10px] font-normal text-[#a39990]">{money(service.rate)} flat / {service.unit}</span>
              </span>
              <Plus size={15} className="shrink-0 text-[#a39990] group-hover:text-[#c2410c]" />
            </button>
          ))}
        </div>

        <SectionRule title={`Flat-Rate Line Items · ${draft.lines.length}`} icon={Receipt} />
        {draft.lines.length === 0 ? (
          <div data-testid="empty-bid-lines" className="rounded-sm border border-dashed border-[#a99c90] bg-[#e9e3d9]/55 p-6 text-center font-mono text-xs text-[#786e66]">Choose flat-price services above to start the estimate.</div>
        ) : (
          <div className="space-y-2">
            {draft.lines.map((line) => (
              <div data-testid={`row-bid-line-${line.id}`} key={line.id} className="grid grid-cols-[minmax(0,1fr)_58px_88px_26px] items-center gap-2 rounded-sm border border-[#ddd5ca] bg-white/65 p-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold text-[#332b25]">{line.service}</div>
                  <div className="font-mono text-[10px] uppercase text-[#a39990]">{line.category} · flat price / {line.unit}</div>
                </div>
                <input data-testid={`input-quantity-${line.id}`} aria-label={`Quantity for ${line.service}`} type="number" min="0" step="0.25" value={line.qty} onChange={(event) => patchLine(line.id, 'qty', Number(event.target.value))} className="planner-input w-full rounded-sm px-1.5 py-1.5 text-right font-mono text-xs" />
                <label className="flex items-center rounded-sm border border-[#cfc8bd] bg-white px-1.5 py-1.5 font-mono text-xs"><span className="text-[#a39990]">$</span><input data-testid={`input-rate-${line.id}`} aria-label={`Flat price for ${line.service}`} type="number" min="0" step="0.01" value={line.rate} onChange={(event) => patchLine(line.id, 'rate', Number(event.target.value))} className="w-full bg-transparent pl-1 outline-none" /></label>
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
  const categoryTotals = (Object.keys(LIBRARY) as BidCategory[]).map((category) => ({
    category,
    total: draft.lines.filter((line) => line.category === category).reduce((sum, line) => sum + bidLineTotalCents(line) / 100, 0),
  }));
  const isLocked = draft.status === 'accepted';
  const patchSummaryQty = (id: string, qty: number) =>
    setDraft((current) => isLocked ? current : ({ ...current, updatedAt: new Date().toISOString(), lines: current.lines.map((line) => line.id === id ? { ...line, qty: Math.max(0, qty) } : line) }));
  const toggleReady = (key: string) =>
    setDraft((current) => isLocked ? current : ({ ...current, readiness: { ...current.readiness, [key]: !current.readiness[key] }, updatedAt: new Date().toISOString() }));
  const deliveryText: Record<BidStatus, ReactNode> = {
    draft: <>This is a <strong>server draft</strong>. Save it explicitly, then email it to the customer for approval.</>,
    sent: <>Email sent. The customer can approve or decline from the secure approval link.</>,
    viewed: <>The customer viewed this estimate. Their response will appear in the estimate inbox after it is recorded.</>,
    accepted: <><strong className="text-[#236b4a]">Estimate accepted by the customer.</strong> Its fixed price is locked.</>,
    declined: <><strong className="text-[#a32e29]">Estimate declined by the customer.</strong> Update the scope and save a new revision before resending.</>,
    expired: <>This estimate has expired. Update it and save a new revision before resending.</>,
    superseded: <>This version has been superseded by a newer estimate version.</>,
    revoked: <>This estimate's approval link was revoked.</>,
  };

  return (
    <div className="workbook-page workbook-grid rounded-r-md">
      <div className="max-w-2xl">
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
          <div data-testid="text-bid-total" className="shrink-0 rounded-sm border-2 border-[#c2410c] px-3 py-2 text-right">
            <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#c2410c]">Fixed job price</div>
            <div className="font-display text-2xl font-bold text-[#29231f]">{money(total)}</div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-2">
          {categoryTotals.map((item) => <div data-testid={`text-category-total-${item.category.toLowerCase().replace(' ', '-')}`} key={item.category} className="rounded-sm border border-[#d3cbc0] bg-white/60 p-2.5"><div className="truncate text-[10px] font-bold uppercase tracking-wider text-[#786e66]">{item.category}</div><div className="mt-1 font-mono text-sm font-bold text-[#332b25]">{money(item.total)}</div></div>)}
        </div>
        <div className={`mt-4 rounded-sm border p-3 text-sm ${draft.status === 'accepted' ? 'border-[#a9cfba] bg-[#edf8f0]' : draft.status === 'declined' ? 'border-[#e6b9b4] bg-[#fdf0ee]' : 'border-[#d3cbc0] bg-white/55'}`}>
          <div className="flex items-start gap-2">{draft.status === 'accepted' ? <CheckCircle2 className="mt-0.5 shrink-0 text-[#236b4a]" size={18} /> : draft.status === 'declined' ? <XCircle className="mt-0.5 shrink-0 text-[#a32e29]" size={18} /> : <FileText className="mt-0.5 shrink-0 text-[#c2410c]" size={18} />}<span>{deliveryText[draft.status]}</span></div>
          {['sent', 'viewed', 'declined', 'expired', 'superseded'].includes(draft.status) && <p className="mt-2 border-t border-[#d3cbc0] pt-2 font-mono text-[10px] uppercase tracking-wide text-[#786e66]">Saving an edited sent estimate creates a new draft version; it never overwrites the sent version.</p>}
        </div>

        <SectionRule title="Scope Pricing" icon={Receipt} />
        {draft.lines.length === 0 ? <div data-testid="empty-summary-lines" className="rounded-sm border border-dashed border-[#a99c90] bg-[#e9e3d9]/55 p-6 text-center text-sm text-[#786e66]">No services priced yet. Add a service from the library on the left.</div> : <div className="overflow-hidden rounded-sm border border-[#d3cbc0] bg-white/70"><table className="w-full text-left text-xs"><thead className="bg-[#e7e0d6] font-mono uppercase tracking-wider text-[#786e66]"><tr><th className="px-3 py-2">Service</th><th className="px-2 py-2 text-right">Qty</th><th className="px-2 py-2 text-right">Rate</th><th className="px-3 py-2 text-right">Amount</th></tr></thead><tbody className="divide-y divide-[#e1d9ce]">{draft.lines.map((line) => <tr data-testid={`row-summary-line-${line.id}`} key={line.id}><td className="px-3 py-2.5 font-bold text-[#41372f]"><span className="block">{line.service}</span><span className="font-mono text-[10px] font-normal uppercase text-[#a39990]">{line.category} · {line.unit}</span></td><td className="px-2 py-2.5 text-right"><input data-testid={`input-summary-quantity-${line.id}`} aria-label={`Summary quantity for ${line.service}`} type="number" min="0" step="0.25" value={line.qty} disabled={isLocked} onChange={(event) => patchSummaryQty(line.id, Number(event.target.value))} className="planner-input w-12 rounded-sm px-1 py-1 text-right font-mono text-xs" /></td><td className="px-2 py-2.5 text-right font-mono">{money(line.rate)}</td><td className="px-3 py-2.5 text-right font-mono font-bold">{money(line.qty * line.rate)}</td></tr>)}{overhead > 0 && <tr className="bg-[#fff4e7]/70"><td className="px-3 py-2.5 font-bold text-[#41372f]"><span className="block">Overhead &amp; margin ({draft.overhead}%)</span><span className="font-mono text-[10px] font-normal uppercase text-[#a39990]">Other · fixed price item</span></td><td className="px-2 py-2.5 text-right font-mono">1</td><td className="px-2 py-2.5 text-right font-mono">{money(overhead)}</td><td className="px-3 py-2.5 text-right font-mono font-bold">{money(overhead)}</td></tr>}</tbody></table></div>}

        <div className="mt-5 rounded-sm border border-[#d3cbc0] bg-[#e9e3d9]/70 p-4"><div className="space-y-2 font-mono text-sm"><div className="flex justify-between"><span className="text-[#786e66]">Labor &amp; service subtotal</span><span>{money(labor)}</span></div><div className="flex justify-between"><span className="text-[#786e66]">Materials / consumables allowance</span><span>{money(materials)}</span></div><div className="flex justify-between border-t border-[#c9c0b5] pt-2 font-bold"><span>Direct cost subtotal</span><span>{money(subtotal)}</span></div><div className="flex items-center justify-between"><label className="flex items-center gap-2 text-[#786e66]">Overhead &amp; margin <select data-testid="select-overhead" value={draft.overhead} disabled={isLocked} onChange={(event) => setDraft((current) => isLocked ? current : ({ ...current, overhead: Number(event.target.value), updatedAt: new Date().toISOString() }))} className="planner-input rounded-sm px-1.5 py-1 text-xs"><option value={10}>10%</option><option value={15}>15%</option><option value={18}>18%</option><option value={22}>22%</option><option value={25}>25%</option></select></label><span>{money(overhead)}</span></div><div className="flex justify-between border-t-2 border-[#332b25] pt-2 font-display text-base font-bold text-[#29231f]"><span>CLIENT PRICE</span><span data-testid="text-client-price">{money(total)}</span></div></div></div>

        <SectionRule title={`Bid Readiness · ${readinessCount}/4`} icon={ShieldCheck} />
        <div className="grid gap-1 sm:grid-cols-2"><CheckItem id="scope" label="Scope and exclusions reviewed" checked={!!draft.readiness.scope} disabled={isLocked} onChange={() => toggleReady('scope')} /><CheckItem id="measurements" label="Measurements / quantities verified" checked={!!draft.readiness.measurements} disabled={isLocked} onChange={() => toggleReady('measurements')} /><CheckItem id="materials" label="Material allowance confirmed" checked={!!draft.readiness.materials} disabled={isLocked} onChange={() => toggleReady('materials')} /><CheckItem id="start" label="Start window agreed with client" checked={!!draft.readiness.start} disabled={isLocked} onChange={() => toggleReady('start')} /></div>

        <div className="mt-5 rounded-sm border border-[#d3cbc0] bg-white/55 p-3"><div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#5d5148]"><FileText size={14} className="text-[#c2410c]" /> Client-facing notes</div><textarea data-testid="textarea-client-facing-notes" value={draft.clientNotes} disabled={isLocked} onChange={(event) => setDraft((current) => isLocked ? current : ({ ...current, clientNotes: event.target.value, updatedAt: new Date().toISOString() }))} rows={3} placeholder="Warranty, exclusions, disposal, irrigation or plant guarantee details…" className="planner-input w-full resize-none rounded-sm px-2.5 py-2 text-xs leading-relaxed" /></div>

        <div className="print-hide mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"><button data-testid="button-open-drafts" type="button" onClick={onOpenDrafts} className="action-secondary"><ArrowDownToLine size={15} /> Estimate inbox</button><button data-testid="button-save-draft" type="button" disabled={isLocked || isSaving || isSending} onClick={onSave} className="action-secondary disabled:cursor-not-allowed disabled:opacity-50"><Save size={15} /> {isSaving ? 'Saving…' : 'Save draft'}</button><button data-testid="button-send-estimate" type="button" disabled={isLocked || isSaving || isSending} onClick={onEmail} className="action-primary disabled:cursor-not-allowed disabled:opacity-50"><FileText size={15} /> {isSending ? 'Emailing…' : 'Email estimate'}</button><button data-testid="button-print-estimate" type="button" onClick={onPrintEstimate} className="action-secondary"><Printer size={15} /> Print estimate</button><button data-testid="button-download-estimate" type="button" onClick={onDownloadEstimate} className="action-secondary sm:col-span-2 lg:col-span-4"><Download size={15} /> Download estimate · HTML</button></div>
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
}: {
  estimates: ManagedEstimate[];
  currentId: string;
  isLoading: boolean;
  error: string;
  onClose: () => void;
  onOpen: (estimateId: string) => void;
  onNew: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#29231f]/30" onClick={onClose}>
      <aside className="h-full w-full max-w-md overflow-y-auto bg-[#f4eee5] p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[#d3cbc0] pb-4"><div><div className="label-caps text-[#c2410c]">Server-backed workspace</div><h2 className="mt-1 font-display text-2xl font-bold text-[#29231f]">Estimate inbox</h2></div><button data-testid="button-close-drafts" type="button" onClick={onClose} className="icon-button"><X size={18} /></button></div>
        <p className="mt-3 text-sm text-[#786e66]">Saved drafts and customer responses are loaded from the estimate API.</p>
        <button data-testid="button-new-estimate" type="button" onClick={onNew} className="action-primary mt-5 w-full"><Plus size={16} /> New estimate</button>
        {error && <p role="alert" className="mt-4 rounded-sm border border-[#e6b9b4] bg-[#fdf0ee] p-3 text-sm text-[#a32e29]">{error} No estimate data is stored in this browser.</p>}
        <div className="mt-5 space-y-2">{isLoading ? <div className="rounded-sm border border-dashed border-[#a99c90] p-6 text-center text-sm text-[#786e66]">Loading estimate inbox…</div> : estimates.length === 0 ? <div data-testid="empty-saved-drafts" className="rounded-sm border border-dashed border-[#a99c90] p-6 text-center text-sm text-[#786e66]">No server estimates yet. Start a new estimate and save it explicitly.</div> : estimates.map((item) => <div data-testid={`card-saved-draft-${item.estimateId}`} key={item.estimateId} className={`rounded-sm border bg-white/65 p-3 ${currentId === item.estimateId ? 'border-[#c2410c]' : 'border-[#d3cbc0]'}`}><button data-testid={`button-reopen-draft-${item.estimateId}`} type="button" onClick={() => onOpen(item.estimateId)} className="min-w-0 w-full text-left"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="truncate font-display text-base font-bold text-[#332b25]">{item.jobTitle || 'Untitled estimate'}</div><div className="mt-1 truncate text-sm text-[#786e66]">{item.customerName || 'Client not named'}</div></div><span className={`status-pill ${bidStatusTone(item.versionStatus)}`}>{bidStatusLabel(item.versionStatus)}</span></div><div className="mt-2 flex justify-between font-mono text-[10px] uppercase tracking-wide text-[#a39990]"><span>{item.estimateNumber} · V{item.versionNumber}</span><span>{money(item.totalCents / 100)}</span></div><div className="mt-1 font-mono text-[10px] uppercase tracking-wide text-[#a39990]">Updated {new Date(item.updatedAt).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</div></button></div>)}</div>
      </aside>
    </div>
  );
}

export function ContractorPlanner({ onSignOut }: { onSignOut?: () => void }) {
  const [activePanel, setActivePanel] = useState<PanelId>('bid');
  const [mobileNav, setMobileNav] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftDrawer, setDraftDrawer] = useState(false);
  const [toast, setToast] = useState('');
  const [settings, setSettings] = useState<PlannerSettings>(readPlannerSettings);
  const [selectedCategory, setSelectedCategory] = useState<BidCategory>(() => readStorage('contractor-planner-category', 'Handyman'));
  const [draft, setDraft] = useState<BidDraft>(() => createBlankDraft(INITIAL_SETTINGS.defaultOverhead));
  const [managedEstimates, setManagedEstimates] = useState<ManagedEstimate[]>([]);
  const [estimateError, setEstimateError] = useState('');
  const [isEstimateLoading, setIsEstimateLoading] = useState(true);
  const [isSavingEstimate, setIsSavingEstimate] = useState(false);
  const [isSendingEstimate, setIsSendingEstimate] = useState(false);
  const [timesheets, setTimesheets] = useState<TimesheetEntry[]>(() => readStorage('contractor-planner-timesheets', INITIAL_TIMESHEETS));
  const [invoices, setInvoices] = useState<Invoice[]>(() => readStorage<Partial<Invoice>[]>('contractor-planner-invoices', []).map(normalizeInvoice));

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
  useEffect(() => { window.localStorage.setItem('contractor-planner-invoices', JSON.stringify(invoices)); }, [invoices]);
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
  const printDocument = (target: 'estimate' | 'timesheets' | 'invoice' | 'page') => { document.body.dataset.printTarget = target; window.print(); window.setTimeout(() => { delete document.body.dataset.printTarget; }, 500); };
  const downloadEstimate = async () => { const html = await inlineLogoForDownload(estimateHtml(draft, settings), settings.logoDataUrl); downloadText(`${safeFileName(draft.jobName)}-estimate.html`, html, 'text/html'); setToast('Estimate download started'); };
  const currentInvoice = invoices.find((invoice) => invoice.estimateId === draft.id);
  const downloadInvoice = async () => { if (!currentInvoice) return; const html = await inlineLogoForDownload(invoiceHtml(currentInvoice, draft, settings), settings.logoDataUrl); downloadText(`${safeFileName(currentInvoice.id)}-invoice.html`, html, 'text/html'); setToast('Invoice download started'); };
  const downloadTimesheets = () => { downloadText(`${safeFileName(settings.companyName)}-timesheets.csv`, timesheetCsv(timesheets, settings.companyName), 'text/csv;charset=utf-8'); setToast('Timesheet CSV download started'); };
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
      <header className="sticky top-0 z-40 border-b-4 border-[#c2410c] bg-[#29231f] text-[#f4eee5] shadow-xl"><div className="mx-auto max-w-[1600px] px-3 sm:px-4 md:px-8"><div className="flex items-center justify-between gap-3 py-3.5"><div className="flex min-w-0 items-center gap-3"><div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-[#171914] p-1">{settings.logoDataUrl ? <img src={settings.logoDataUrl} alt="" className="size-full object-contain" /> : <HardHat size={23} />}</div><div className="min-w-0"><div className="max-w-[190px] truncate font-display text-[13px] font-bold uppercase tracking-[0.04em] leading-none sm:max-w-none sm:text-base sm:tracking-[0.1em] md:text-xl md:tracking-[0.12em]">{settings.companyName}</div><div className="mt-1 hidden items-center gap-2 font-mono text-[9px] uppercase tracking-wider text-[#b9afa2] sm:flex"><span>Landscaping · Stonework · Property Maintenance</span></div></div></div><div className="flex shrink-0 items-center gap-1.5 md:gap-2.5"><div className="hidden text-right lg:block"><div className="text-xs font-bold">This week</div><div className="font-mono text-[10px] text-[#b9afa2]">OFFICE + FIELD</div></div><button data-testid="button-print-page" type="button" onClick={() => printDocument('page')} className="icon-button-dark" aria-label="Print current page" title="Print current page"><Printer size={17} /></button><button data-testid="button-settings" type="button" onClick={() => setSettingsOpen((open) => !open)} className="icon-button-dark" aria-label="Open settings"><Settings2 size={18} /></button>{onSignOut && <button data-testid="button-sign-out" type="button" onClick={onSignOut} className="inline-flex items-center gap-1.5 rounded-md bg-[#f4eee5] px-2.5 py-2 text-xs font-bold text-[#29231f] shadow-sm transition-colors hover:bg-white" aria-label="Sign out"><LogOut size={15} /><span className="hidden sm:inline">Sign out</span></button>}<button data-testid="button-mobile-menu" type="button" onClick={() => setMobileNav((open) => !open)} className="icon-button-dark md:hidden" aria-label="Toggle navigation">{mobileNav ? <PanelLeftClose size={20} /> : <Menu size={20} />}</button></div></div><nav className={`${mobileNav ? 'flex' : 'hidden'} planner-scrollbar -mx-1 min-w-0 gap-1 overflow-x-auto pb-0 md:flex`}>{TABS.map((tab) => { const Icon = tab.icon; return <button data-testid={`button-tab-${tab.id}`} type="button" key={tab.id} onClick={() => { setActivePanel(tab.id); setMobileNav(false); }} className={`flex shrink-0 items-center gap-1.5 rounded-t-md border-x-2 border-t-2 px-2.5 py-2.5 text-[11px] font-bold tracking-wide transition-colors sm:gap-2 sm:px-3 sm:text-xs lg:px-3.5 ${activePanel === tab.id ? 'border-[#29231f] bg-[#f4eee5] text-[#29231f]' : 'border-transparent bg-[#39322c] text-[#b9afa2] hover:bg-[#494037] hover:text-[#f4eee5]'}`}><Icon size={15} className={activePanel === tab.id ? 'text-[#c2410c]' : ''} />{tab.label}</button>; })}</nav></div></header>

      {estimateError && <div data-testid="status-estimate-server-error" role="alert" className="mx-auto mt-3 w-[min(1544px,calc(100%-1.5rem))] rounded-sm border border-[#e4c98b] bg-[#fff8e7] px-4 py-3 text-sm text-[#6f4d0b]"><strong>Estimate sync needs attention.</strong> {estimateError} Saved estimates will be available once the app server can reach Field Command.</div>}
      {activePanel === 'bid' ? <main className="print-estimate mx-auto flex w-full max-w-[1600px] justify-center p-3 pb-16 md:p-7 md:pb-20"><div className="flex w-full flex-col gap-2 rounded-xl bg-[#29231f] p-2 shadow-2xl ring-1 ring-[#1f1b18] md:p-3 xl:flex-row xl:gap-3"><BidBuilder draft={draft} setDraft={setDraft} selectedCategory={selectedCategory} setSelectedCategory={setSelectedCategory} /><EstimateSummary draft={draft} settings={settings} setDraft={setDraft} onSave={() => void saveDraft()} onEmail={() => void emailEstimate()} onPrintEstimate={() => printDocument('estimate')} onDownloadEstimate={() => void downloadEstimate()} onOpenDrafts={() => setDraftDrawer(true)} isSaving={isSavingEstimate} isSending={isSendingEstimate} /></div></main> : activePanel === 'timesheets' ? <TimesheetsPanel entries={timesheets} setEntries={setTimesheets} jobs={jobs} companyName={settings.companyName} logoSrc={settings.logoDataUrl} onPrint={() => printDocument('timesheets')} onDownload={downloadTimesheets} /> : <OperationsPanel panel={activePanel} />}
      {activePanel === 'bid' && <div className="customer-estimate-only" dangerouslySetInnerHTML={{ __html: estimateDocumentMarkup(draft, settings) }} />}

      {currentInvoice && <div className="print-invoice-only" dangerouslySetInnerHTML={{ __html: invoiceDocumentMarkup(currentInvoice, draft, settings) }} />}

      {settingsOpen && <div className="fixed right-4 top-[74px] z-50 w-[min(340px,calc(100vw-2rem))] rounded-sm border border-[#554a40] bg-[#f4eee5] p-4 shadow-2xl"><div className="flex items-center justify-between"><div><div className="label-caps text-[#c2410c]">Personalization</div><h2 className="font-display text-lg font-bold">Desk details</h2></div><button data-testid="button-close-settings" type="button" onClick={() => setSettingsOpen(false)} className="icon-button"><X size={16} /></button></div><label className="mt-4 block"><span className="label-caps">Company name</span><input data-testid="input-company-name" className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" value={settings.companyName} onChange={(event) => setSettings((current) => ({ ...current, companyName: event.target.value }))} /></label><label className="mt-3 block"><span className="label-caps">Estimator initials</span><input data-testid="input-estimator-name" className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" value={settings.estimatorName} onChange={(event) => setSettings((current) => ({ ...current, estimatorName: event.target.value }))} /></label><label className="mt-3 block"><span className="label-caps">Default overhead</span><select data-testid="select-default-overhead" className="planner-input mt-1 w-full rounded-sm px-2.5 py-2 text-sm" value={settings.defaultOverhead} onChange={(event) => setSettings((current) => ({ ...current, defaultOverhead: Number(event.target.value) }))}>{[10, 15, 18, 22, 25].map((value) => <option key={value} value={value}>{value}%</option>)}</select></label><div className="mt-4 border-t border-[#d3cbc0] pt-3"><span className="label-caps">Company logo</span><div className="mt-2 flex items-center gap-3">{settings.logoDataUrl ? <img src={settings.logoDataUrl} alt="Current company logo" className="size-12 rounded-sm border border-[#d3cbc0] bg-white object-contain p-1" /> : <div className="flex size-12 items-center justify-center rounded-sm border border-dashed border-[#b9afa2] text-[#a39990]"><Plus size={18} /></div>}<label className="action-secondary flex-1 cursor-pointer justify-center"><Upload size={14} /> {settings.logoDataUrl ? 'Replace logo' : 'Add logo'}<input data-testid="input-company-logo" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={handleLogoUpload} className="sr-only" /></label></div>{settings.logoDataUrl && <button data-testid="button-remove-logo" type="button" onClick={() => setSettings((current) => ({ ...current, logoDataUrl: '' }))} className="mt-2 text-xs font-bold text-[#a32e29] hover:underline">Remove logo</button>}</div><div className="mt-4 border-t border-[#d3cbc0] pt-3 font-mono text-[10px] uppercase tracking-wider text-[#8e8176]">Personalization saved locally in this browser</div></div>}
      {draftDrawer && <DraftDrawer estimates={managedEstimates} currentId={draft.estimateId ?? ''} isLoading={isEstimateLoading} error={estimateError} onClose={() => setDraftDrawer(false)} onOpen={(estimateId) => void openEstimate(estimateId)} onNew={newEstimate} />}
      {toast && <div data-testid="status-toast" role="status" className="fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-sm bg-[#29231f] px-4 py-3 font-mono text-xs font-bold text-[#f4eee5] shadow-xl">{toast}</div>}
    </div>
  );
}
