import type { FixedPriceEstimateDraft } from "@/components/mockups/job-planners/EstimateBuilder";

export interface EstimateActionResult {
  estimateId: string;
  versionId: string;
  jobId: string;
  estimateNumber: string;
  jobNumber: string;
  status: "draft" | "sent";
  totalCents: number;
  approvalPath: string | null;
}

export interface ManagedEstimate {
  estimateId: string;
  estimateNumber: string;
  estimateStatus: string;
  versionId: string;
  versionNumber: number;
  versionStatus: string;
  jobId: string;
  jobNumber: string;
  jobTitle: string;
  customerName: string;
  customerEmail: string | null;
  totalCents: number;
  currency: string;
  sentAt: string | null;
  acceptedAt: string | null;
  updatedAt: string;
}

export interface SavedEstimate {
  estimateId: string;
  estimateNumber: string;
  estimateStatus: string;
  versionId: string;
  versionNumber: number;
  versionStatus: string;
  jobId: string;
  jobNumber: string;
  draft: FixedPriceEstimateDraft;
}

export interface EstimateVersionHistoryItem {
  id: string;
  versionNumber: number;
  status: string;
  totalCents: number;
  currency: string;
  sentAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  declinedAt: string | null;
  declinedByName: string | null;
  declineReason: string | null;
  createdAt: string;
  expirationDate: string | null;
}

export interface EmailEstimateResult {
  estimateId: string;
  estimateNumber: string;
  jobNumber: string;
  status: "sent";
  sentTo: string;
  sentAt: string;
}

export interface PublicEstimate {
  estimateId: string;
  estimateNumber: string;
  estimateStatus: string;
  versionId: string;
  versionNumber: number;
  versionStatus: string;
  pricingMethod: "fixed_price" | "hourly";
  serviceType: string;
  jobTitle: string;
  jobNumber: string;
  customerName: string;
  propertyAddress: string;
  scopeSummary: string;
  exclusions: string | null;
  assumptions: string | null;
  lineItems: Array<{
    id: string;
    category: string;
    description: string;
    quantity: number;
    unit: string;
    unitPriceCents: number;
    lineTotalCents: number;
  }>;
  currency: string;
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  depositDueCents: number;
  paymentTerms: string | null;
  scheduleTerms: string | null;
  fixedPriceStatement: string;
  expirationDate: string | null;
  sentAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  declinedAt: string | null;
  declinedByName: string | null;
  declineReason: string | null;
}

export interface DispatchJob {
  jobId: string;
  jobNumber: string;
  jobTitle: string;
  serviceType: string;
  jobStatus: "approved" | "scheduled";
  serviceDate: string | null;
  servicePlanId: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  assignedCrew: string | null;
  teamMemberIds: string[];
  teamMemberNames: string[];
  dispatchNotes: string | null;
  customerName: string;
  customerPhone: string | null;
  propertyAddress: string;
  propertyAccessNotes: string | null;
  estimateId: string | null;
  estimateNumber: string | null;
  totalCents: number;
  currency: string;
  acceptedAt: string | null;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload as T;
}

async function submitEstimate(
  estimate: FixedPriceEstimateDraft,
  intent: "draft" | "send",
  existingEstimateId?: string,
): Promise<EstimateActionResult> {
  const path = existingEstimateId
    ? `/api/estimates/${encodeURIComponent(existingEstimateId)}`
    : "/api/estimates";
  const method = existingEstimateId ? "PUT" : "POST";
  return apiRequest<EstimateActionResult>(path, {
    method,
    body: JSON.stringify({ ...estimate, intent }),
  });
}

export function saveEstimateDraft(
  estimate: FixedPriceEstimateDraft,
  existingEstimateId?: string,
): Promise<EstimateActionResult> {
  return submitEstimate(estimate, "draft", existingEstimateId);
}

export function sendSavedEstimateByEmail(estimateId: string): Promise<EmailEstimateResult> {
  return apiRequest<EmailEstimateResult>(`/api/estimates/${encodeURIComponent(estimateId)}/send`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getManagedEstimates(): Promise<ManagedEstimate[]> {
  const result = await apiRequest<{ estimates: ManagedEstimate[] }>("/api/estimates");
  return result.estimates;
}

export function getSavedEstimate(estimateId: string): Promise<SavedEstimate> {
  return apiRequest(`/api/estimates/${encodeURIComponent(estimateId)}`);
}

export async function getEstimateVersions(estimateId: string): Promise<EstimateVersionHistoryItem[]> {
  const result = await apiRequest<{ versions: EstimateVersionHistoryItem[] }>(`/api/estimates/${encodeURIComponent(estimateId)}/versions`);
  return result.versions;
}

export function createEstimateRevision(estimateId: string, estimate: FixedPriceEstimateDraft): Promise<EstimateActionResult> {
  return apiRequest(`/api/estimates/${encodeURIComponent(estimateId)}/revise`, {
    method: "POST",
    body: JSON.stringify({ ...estimate, intent: "draft" }),
  });
}

export function revokeEstimateApproval(estimateId: string): Promise<{ revoked: true; estimateId: string }> {
  return apiRequest(`/api/estimates/${encodeURIComponent(estimateId)}/revoke`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function getPublicEstimate(token: string): Promise<PublicEstimate> {
  return apiRequest<PublicEstimate>(`/api/estimates/public/${encodeURIComponent(token)}`);
}

export function acceptPublicEstimate(
  token: string,
  input: { signatureName: string; email: string; agreed: true },
): Promise<{ accepted: true; acceptedAt: string; signatureName: string }> {
  return apiRequest(`/api/estimates/public/${encodeURIComponent(token)}/accept`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function declinePublicEstimate(
  token: string,
  input: { name: string; reason: string },
): Promise<{ declined: true; declinedAt: string }> {
  return apiRequest(`/api/estimates/public/${encodeURIComponent(token)}/decline`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getDispatchJobs(): Promise<DispatchJob[]> {
  const result = await apiRequest<{ jobs: DispatchJob[] }>("/api/dispatch/approved");
  return result.jobs;
}

export function scheduleDispatchJob(
  jobId: string,
  input: { scheduledStart: string; scheduledEnd: string; assignedCrew: string; teamMemberIds: string[]; dispatchNotes: string },
): Promise<{ job: Pick<DispatchJob, "jobId" | "jobNumber" | "scheduledStart" | "scheduledEnd" | "assignedCrew">; teamMembers: Array<{ id: string; name: string }>; travelBufferMinutes: number; businessTimeZone: string }> {
  return apiRequest(`/api/dispatch/jobs/${encodeURIComponent(jobId)}/schedule`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
