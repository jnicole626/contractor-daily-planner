export type CustomerProperty = {
  id: string;
  label: string;
  addressLine1: string;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  accessNotes: string | null;
};

export type BillingRate = { type: "hourly" | "flat"; cents: number };

export type CustomerRecord = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  billingRateType?: string | null;
  billingRateCents?: number | null;
  properties: CustomerProperty[];
};

export type DirectJobInput = {
  customerId: string;
  propertyId: string;
  serviceType: 'lawn_care' | 'landscaping' | 'handyman' | 'construction';
  title: string;
  description: string;
  fixedPriceCents: number | null;
  hourlyRateCents?: number | null;
  serviceDate: string;
  scheduledStart: string;
  scheduledEnd: string;
  assignedCrew: string;
  dispatchNotes: string;
  internalNotes: string;
  status: 'scheduled';
};

export type JobRecord = {
  id: string;
  jobNumber: string;
  status: string;
  title: string;
  serviceType: string;
  serviceDate: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  fixedPriceCents: number | null;
  currency: string;
  completedAt: string | null;
  assignedCrew?: string | null;
  hourlyRateCents?: number | null;
  billableMinutes?: number;
  earnedCents?: number | null;
};

export type JobListItem = {
  job: JobRecord;
  customerName: string;
  propertyAddress: string;
};

export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'void';
export type ManualPaymentMethod = 'cash' | 'check' | 'bank_transfer' | 'card_manual' | 'other';

export type InvoiceLineItem = {
  description: string;
  amountCents: number;
  source: string;
  changeOrderId?: string;
};

export type InvoiceRecord = {
  id: string;
  jobId: string;
  invoiceNumber: string;
  status: InvoiceStatus;
  currency: string;
  lineItems: InvoiceLineItem[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  amountPaidCents: number;
  notes: string | null;
  issuedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type InvoiceListItem = {
  invoice: InvoiceRecord;
  jobNumber: string;
  jobTitle: string;
  customerName: string;
};

export type InvoicePayment = {
  id: string;
  invoiceId: string;
  amountCents: number;
  method: ManualPaymentMethod;
  reference: string | null;
  notes: string | null;
  recordedAt: string;
  createdAt: string;
};

export type InvoiceDetails = {
  invoice: InvoiceRecord;
  payments: InvoicePayment[];
  balanceCents: number;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string' ? payload.error : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload as T;
}

export function getCustomers(): Promise<{ customers: CustomerRecord[] }> {
  return request('/api/customers');
}

export async function createCustomer(input: {
  name: string;
  email: string;
  phone: string;
  billingRate?: BillingRate | null;
  property: { addressLine1: string; addressLine2: string; city: string; region: string; postalCode: string; accessNotes: string };
}) {
  // The create route returns the new property beside the customer. Match the lookup shape.
  const { customer, property } = await request<{
    customer: Omit<CustomerRecord, 'properties'>;
    property: CustomerProperty;
  }>('/api/customers', { method: 'POST', body: JSON.stringify(input) });
  return { customer: { ...customer, properties: [property] } };
}

export function createDirectJob(input: DirectJobInput) {
  return request<{ job: { id: string; jobNumber: string; title: string } }>('/api/jobs', { method: 'POST', body: JSON.stringify(input) });
}

export function scheduleApprovedJob(jobId: string, scheduledStart: string, scheduledEnd: string, assignedCrew?: string): Promise<{ job: JobRecord }>;
export function scheduleApprovedJob(jobId: string, serviceDate: string): Promise<{ job: JobRecord }>;
export function scheduleApprovedJob(jobId: string, firstDate: string, secondDate?: string, assignedCrew?: string) {
  if (secondDate !== undefined) {
    return request<{ job: JobRecord }>(`/api/jobs/${encodeURIComponent(jobId)}/schedule`, {
      method: 'POST',
      body: JSON.stringify({ scheduledStart: firstDate, scheduledEnd: secondDate, assignedCrew }),
    });
  }
  return request<{ job: JobRecord }>(`/api/jobs/${encodeURIComponent(jobId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ serviceDate: firstDate, status: 'scheduled' }),
  });
}

export function getJobs(): Promise<{ jobs: JobListItem[] }> {
  return request('/api/jobs');
}

export function getInvoices(): Promise<{ invoices: InvoiceListItem[] }> {
  return request('/api/invoices');
}

export function getInvoice(invoiceId: string): Promise<InvoiceDetails> {
  return request(`/api/invoices/${encodeURIComponent(invoiceId)}`);
}

export function completeJobAndCreateInvoice(jobId: string, notes = ''): Promise<{
  job: JobRecord;
  invoice: InvoiceRecord;
  alreadyCompleted: boolean;
}> {
  return request(`/api/jobs/${encodeURIComponent(jobId)}/complete`, {
    method: 'POST',
    body: JSON.stringify({ notes }),
  });
}

export function issueInvoice(invoiceId: string): Promise<{ invoice: InvoiceRecord }> {
  return request(`/api/invoices/${encodeURIComponent(invoiceId)}/issue`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function recordInvoicePayment(invoiceId: string, input: {
  amountCents: number;
  method: ManualPaymentMethod;
  reference: string;
  notes: string;
}): Promise<{ invoice: InvoiceRecord; payment: InvoicePayment; balanceCents: number }> {
  return request(`/api/invoices/${encodeURIComponent(invoiceId)}/payments`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export type Employee = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  startDate: string | null;
  status: 'active' | 'inactive';
};

export function getEmployees() {
  return request<{ teamMembers: Employee[] }>('/api/team-members');
}

export function saveEmployee(employee: Omit<Employee, 'id'>, id?: string) {
  return request<{ teamMember: Employee }>(id ? `/api/team-members/${encodeURIComponent(id)}` : '/api/team-members', {
    method: id ? 'PATCH' : 'POST',
    body: JSON.stringify(employee),
  });
}

export function saveCustomerRate(id: string, billingRate: BillingRate | null) {
  return request<{ customer: Omit<CustomerRecord, 'properties'> }>(`/api/customers/${encodeURIComponent(id)}/billing-rate`, {
    method: 'PATCH', body: JSON.stringify({ billingRate }),
  });
}

export type WorkdeskTimeEntry = {
  id: string; jobId: string; entryDate: string; worker: string; role: string;
  start: string; end: string; breakMinutes: number; billableMinutes: number; notes: string;
};

export function getWorkdeskTime() {
  return request<{ entries: WorkdeskTimeEntry[] }>('/api/workdesk-time');
}

export function saveWorkdeskTime(entry: Omit<WorkdeskTimeEntry, 'entryDate' | 'billableMinutes'> & { date: string }) {
  return request('/api/workdesk-time', { method: 'POST', body: JSON.stringify(entry) });
}

export function deleteWorkdeskTime(id: string) {
  return request(`/api/workdesk-time/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function rescheduleJob(jobId: string, scheduledStart: string, scheduledEnd: string) {
  return request<{ job: JobRecord }>(`/api/jobs/${encodeURIComponent(jobId)}/reschedule`, {
    method: 'POST', body: JSON.stringify({ scheduledStart, scheduledEnd }),
  });
}

export function cancelJob(jobId: string) {
  return request<{ job: JobRecord }>(`/api/jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
}
