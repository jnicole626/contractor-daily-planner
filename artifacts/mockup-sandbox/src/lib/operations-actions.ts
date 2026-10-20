export type ServiceType = "lawn_care" | "landscaping";
export type ServiceCadence = "weekly" | "biweekly" | "monthly" | "seasonal" | "custom";

export interface CustomerProperty {
  id: string;
  label: string | null;
  addressLine1: string;
  addressLine2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  accessNotes: string | null;
}

export interface CustomerLookup {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  properties: CustomerProperty[];
}

export interface ServicePlanInput {
  customerId: string;
  propertyId: string;
  serviceType: ServiceType;
  title: string;
  description: string | null;
  cadence: ServiceCadence;
  customIntervalDays: number | null;
  seasonalStartMonth: number | null;
  seasonalEndMonth: number | null;
  fixedPriceCents: number;
  currency: string;
  nextServiceDate: string;
  status: "active" | "paused" | "cancelled";
  notes: string | null;
}

export interface ServicePlan extends ServicePlanInput {
  id: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AvailabilityEntry {
  id?: string;
  teamMemberId?: string;
  dayOfWeek: number;
  isAvailable: boolean;
  startTime: string | null;
  endTime: string | null;
}

export interface TeamMemberInput {
  name: string;
  email: string;
  phone: string;
  role: string;
  status: "active" | "inactive";
  notes: string;
  availability: AvailabilityEntry[];
}

export interface TeamMember {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string | null;
  status: "active" | "inactive";
  notes: string | null;
  availability: AvailabilityEntry[];
  createdAt?: string;
  updatedAt?: string;
}

export interface JobRecord {
  id: string;
  jobNumber: string;
  customerId: string;
  propertyId: string;
  serviceType: string;
  title: string;
  description: string | null;
  fixedPriceCents: number | null;
  currency: string;
  serviceDate: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  assignedCrew: string | null;
  dispatchNotes: string | null;
  internalNotes: string | null;
  status: string;
  completedAt: string | null;
  weatherDelayed?: boolean;
  weatherDelayReason?: string | null;
}

export interface JobTask {
  id: string;
  jobId: string;
  title: string;
  description: string | null;
  sortOrder: number;
  isRequired: boolean;
  status: "pending" | "in_progress" | "completed" | "skipped";
  completedAt: string | null;
  completedByTeamMemberId: string | null;
}

export interface JobAssignment {
  assignment: {
    id: string;
    jobId: string;
    teamMemberId: string;
    role: string | null;
  };
  teamMember: Pick<TeamMember, "id" | "name" | "role" | "status">;
}

export interface JobPhoto {
  id: string;
  phase: "before" | "progress" | "after";
  fileName: string;
  contentType: "image/jpeg" | "image/png" | "image/webp";
  byteSize: number;
  caption: string | null;
  capturedAt: string | null;
  createdAt: string;
}

export interface ScheduleHistoryItem {
  id: string;
  oldScheduledStart: string;
  oldScheduledEnd: string;
  newScheduledStart: string;
  newScheduledEnd: string;
  weatherDelayReason: string;
  changedAt: string;
}

export interface JobDetails {
  job: JobRecord;
  customer: { id: string; name: string; email: string | null; phone: string | null };
  property: CustomerProperty;
  tasks: JobTask[];
  assignments: JobAssignment[];
  photos: JobPhoto[];
  scheduleHistory: ScheduleHistoryItem[];
}

export interface InvoiceLineItem {
  description: string;
  amountCents: number;
  source: string;
  changeOrderId?: string;
}

export interface Invoice {
  id: string;
  jobId: string;
  invoiceNumber: string;
  status: "draft" | "issued" | "partially_paid" | "paid" | string;
  currency: string;
  lineItems: InvoiceLineItem[];
  subtotalCents: number;
  taxCents: number;
  totalCents: number;
  amountPaidCents: number;
  issuedAt: string | null;
  paidAt: string | null;
  createdAt?: string;
}

export interface InvoiceListItem {
  invoice: Invoice;
  jobNumber: string;
  jobTitle: string;
  customerName: string;
}

export interface InvoicePayment {
  id: string;
  invoiceId: string;
  amountCents: number;
  method: "cash" | "check" | "bank_transfer" | "card_manual" | "other";
  reference: string | null;
  notes: string | null;
  recordedAt: string;
}

export interface ChangeOrderInput {
  title: string;
  description: string;
  fixedPriceCents: number;
  currency: string;
}

export interface ChangeOrder extends ChangeOrderInput {
  id: string;
  jobId: string;
  changeOrderNumber: string;
  status: "draft" | "sent" | "viewed" | "accepted" | "declined";
  publicToken: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  declinedAt?: string | null;
  declinedByName?: string | null;
  declineReason?: string | null;
  createdAt?: string;
}

export interface PublicChangeOrder {
  id: string;
  changeOrderNumber: string;
  status: "sent" | "viewed" | "accepted" | "declined";
  title: string;
  description: string;
  fixedPriceCents: number;
  currency: string;
  sentAt: string | null;
  viewedAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  jobNumber: string;
  jobTitle: string;
  propertyAddress: string;
}

interface ApiErrorPayload { error?: unknown; }

async function readResponse<T>(response: Response): Promise<T> {
  const payload: unknown = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload === "object" && typeof (payload as ApiErrorPayload).error === "string"
      ? (payload as ApiErrorPayload).error as string
      : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload as T;
}

async function internalRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(path, { ...init, headers, credentials: "same-origin" });
  return readResponse<T>(response);
}

async function publicRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(path, { ...init, headers, credentials: "omit" });
  return readResponse<T>(response);
}

const encode = (value: string) => encodeURIComponent(value);

export async function getCustomers(): Promise<CustomerLookup[]> {
  return (await internalRequest<{ customers: CustomerLookup[] }>("/api/customers")).customers;
}

export async function getServicePlans(): Promise<ServicePlan[]> {
  return (await internalRequest<{ servicePlans: ServicePlan[] }>("/api/service-plans")).servicePlans;
}

export function createServicePlan(input: ServicePlanInput): Promise<{ servicePlan: ServicePlan }> {
  return internalRequest("/api/service-plans", { method: "POST", body: JSON.stringify(input) });
}

export function updateServicePlan(planId: string, input: ServicePlanInput): Promise<{ servicePlan: ServicePlan }> {
  return internalRequest(`/api/service-plans/${encode(planId)}`, { method: "PUT", body: JSON.stringify(input) });
}

export function generatePlanVisit(planId: string): Promise<{ generated: true; job: JobRecord; nextServiceDate: string }> {
  return internalRequest(`/api/service-plans/${encode(planId)}/generate-next-visit`, { method: "POST", body: JSON.stringify({}) });
}

export async function getTeamMembers(): Promise<TeamMember[]> {
  return (await internalRequest<{ teamMembers: TeamMember[] }>("/api/team-members")).teamMembers;
}

export function createTeamMember(input: TeamMemberInput): Promise<{ teamMember: TeamMember }> {
  return internalRequest("/api/team-members", { method: "POST", body: JSON.stringify(input) });
}

export function updateTeamMember(teamMemberId: string, input: Partial<Omit<TeamMemberInput, "availability">>): Promise<{ teamMember: TeamMember }> {
  return internalRequest(`/api/team-members/${encode(teamMemberId)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function replaceAvailability(teamMemberId: string, availability: AvailabilityEntry[]): Promise<{ availability: AvailabilityEntry[] }> {
  return internalRequest(`/api/team-members/${encode(teamMemberId)}/availability`, { method: "PUT", body: JSON.stringify({ availability }) });
}

export function getJob(jobId: string): Promise<JobDetails> {
  return internalRequest(`/api/jobs/${encode(jobId)}`);
}

export async function getJobTasks(jobId: string): Promise<JobTask[]> {
  return (await internalRequest<{ tasks: JobTask[] }>(`/api/jobs/${encode(jobId)}/tasks`)).tasks;
}

export function createJobTask(jobId: string, input: Pick<JobTask, "title" | "description" | "sortOrder" | "isRequired">): Promise<{ task: JobTask }> {
  return internalRequest(`/api/jobs/${encode(jobId)}/tasks`, { method: "POST", body: JSON.stringify(input) });
}

export function updateJobTask(jobId: string, taskId: string, input: Partial<Pick<JobTask, "title" | "description" | "sortOrder" | "isRequired" | "status">>): Promise<{ task: JobTask }> {
  return internalRequest(`/api/jobs/${encode(jobId)}/tasks/${encode(taskId)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function completeJobTask(jobId: string, taskId: string, completedByTeamMemberId: string | null): Promise<{ task: JobTask }> {
  return internalRequest(`/api/jobs/${encode(jobId)}/tasks/${encode(taskId)}/complete`, { method: "POST", body: JSON.stringify({ completedByTeamMemberId }) });
}

export async function getJobPhotos(jobId: string): Promise<JobPhoto[]> {
  return (await internalRequest<{ photos: JobPhoto[] }>(`/api/jobs/${encode(jobId)}/photos`)).photos;
}

export function uploadJobPhoto(jobId: string, file: File, input: { phase: JobPhoto["phase"]; caption?: string; capturedAt?: string }): Promise<{ photo: JobPhoto }> {
  return internalRequest(`/api/jobs/${encode(jobId)}/photos`, {
    method: "POST",
    body: file,
    headers: {
      "Content-Type": file.type,
      "x-photo-phase": input.phase,
      "x-file-name": file.name,
      ...(input.caption ? { "x-photo-caption": input.caption } : {}),
      ...(input.capturedAt ? { "x-photo-captured-at": input.capturedAt } : {}),
    },
  });
}

export async function getJobPhotoContent(jobId: string, photoId: string): Promise<Blob> {
  const response = await fetch(`/api/jobs/${encode(jobId)}/photos/${encode(photoId)}/content`, { credentials: "same-origin" });
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null);
    const message = payload && typeof payload === "object" && typeof (payload as ApiErrorPayload).error === "string"
      ? (payload as ApiErrorPayload).error as string
      : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return response.blob();
}

export function addJobAssignment(jobId: string, input: { teamMemberId: string; role: string }): Promise<{ assignment: JobAssignment["assignment"] }> {
  return internalRequest(`/api/jobs/${encode(jobId)}/team-members`, { method: "POST", body: JSON.stringify(input) });
}

export async function removeJobAssignment(jobId: string, teamMemberId: string): Promise<void> {
  await internalRequest<null>(`/api/jobs/${encode(jobId)}/team-members/${encode(teamMemberId)}`, { method: "DELETE" });
}

export function weatherRescheduleJob(jobId: string, input: { scheduledStart: string; scheduledEnd: string; weatherDelayReason: string }): Promise<{ job: JobRecord; scheduleHistory: ScheduleHistoryItem }> {
  return internalRequest(`/api/jobs/${encode(jobId)}/weather-reschedule`, { method: "POST", body: JSON.stringify(input) });
}

export function completeJob(jobId: string, input: { completedAt?: string; notes?: string }): Promise<{ job: JobRecord; invoice: Invoice; alreadyCompleted: boolean }> {
  return internalRequest(`/api/jobs/${encode(jobId)}/complete`, { method: "POST", body: JSON.stringify(input) });
}

export async function getInvoices(): Promise<InvoiceListItem[]> {
  return (await internalRequest<{ invoices: InvoiceListItem[] }>("/api/invoices")).invoices;
}

export function getInvoice(invoiceId: string): Promise<{ invoice: Invoice; payments: InvoicePayment[]; balanceCents: number }> {
  return internalRequest(`/api/invoices/${encode(invoiceId)}`);
}

export function issueInvoice(invoiceId: string): Promise<{ invoice: Invoice }> {
  return internalRequest(`/api/invoices/${encode(invoiceId)}/issue`, { method: "POST", body: JSON.stringify({}) });
}

export function recordInvoicePayment(invoiceId: string, input: { amountCents: number; method: InvoicePayment["method"]; reference?: string; notes?: string; recordedAt?: string }): Promise<{ invoice: Invoice; payment: InvoicePayment; balanceCents: number }> {
  return internalRequest(`/api/invoices/${encode(invoiceId)}/payments`, { method: "POST", body: JSON.stringify(input) });
}

export async function getChangeOrders(jobId: string): Promise<ChangeOrder[]> {
  return (await internalRequest<{ changeOrders: ChangeOrder[] }>(`/api/jobs/${encode(jobId)}/change-orders`)).changeOrders;
}

export function createChangeOrder(jobId: string, input: ChangeOrderInput): Promise<{ changeOrder: ChangeOrder }> {
  return internalRequest(`/api/jobs/${encode(jobId)}/change-orders`, { method: "POST", body: JSON.stringify(input) });
}

export function updateChangeOrder(changeOrderId: string, input: ChangeOrderInput): Promise<{ changeOrder: ChangeOrder }> {
  return internalRequest(`/api/change-orders/${encode(changeOrderId)}`, { method: "PUT", body: JSON.stringify(input) });
}

export function sendChangeOrder(changeOrderId: string): Promise<{ changeOrder: ChangeOrder; approvalPath: string }> {
  return internalRequest(`/api/change-orders/${encode(changeOrderId)}/send`, { method: "POST", body: JSON.stringify({}) });
}

export function getPublicChangeOrder(token: string): Promise<PublicChangeOrder> {
  return publicRequest(`/api/change-orders/public/${encode(token)}`);
}

export function acceptPublicChangeOrder(token: string, input: { signatureName: string; agreed: true }): Promise<{ accepted: true; acceptedAt: string; signatureName: string }> {
  return publicRequest(`/api/change-orders/public/${encode(token)}/accept`, { method: "POST", body: JSON.stringify(input) });
}

export function declinePublicChangeOrder(token: string, input: { name?: string; reason?: string }): Promise<{ declined: true; declinedAt: string }> {
  return publicRequest(`/api/change-orders/public/${encode(token)}/decline`, { method: "POST", body: JSON.stringify(input) });
}
