export type EstimateVersionStatus = "draft" | "sent" | "viewed" | "accepted" | "declined" | "expired" | "superseded" | "revoked";

export interface FixedPriceLineItem {
  id: string;
  category: "labor" | "materials" | "equipment" | "disposal" | "travel" | "other";
  description: string;
  quantity: number;
  unit: string;
  unitPriceCents: number;
  lineTotalCents?: number;
}

export interface FixedPriceEstimatePayload {
  intent: "draft";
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
  serviceType: "lawn_care" | "landscaping" | "handyman" | "construction";
  jobTitle: string;
  scopeSummary: string;
  exclusions: string;
  assumptions: string;
  lineItems: FixedPriceLineItem[];
  discountCents: number;
  taxRatePercent: number;
  depositType: "none" | "fixed" | "percent";
  depositValue: number | null;
  paymentTerms: string;
  scheduleTerms: string;
  expirationDate: string;
}

export interface EstimateActionResult {
  estimateId: string;
  versionId: string;
  versionNumber?: number;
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
  versionStatus: EstimateVersionStatus;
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
  versionStatus: EstimateVersionStatus;
  jobId: string;
  jobNumber: string;
  draft: FixedPriceEstimatePayload & {
    subtotalCents: number;
    taxCents: number;
    totalCents: number;
    depositDueCents: number;
    fixedPriceStatement: string;
  };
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
  versionStatus: EstimateVersionStatus;
  pricingMethod: "fixed_price";
  serviceType: string;
  jobTitle: string;
  jobNumber: string;
  customerName: string;
  propertyAddress: string;
  scopeSummary: string;
  exclusions: string | null;
  assumptions: string | null;
  lineItems: FixedPriceLineItem[];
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

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
      ? payload.error
      : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload as T;
}

export function saveEstimateDraft(estimate: FixedPriceEstimatePayload, existingEstimateId?: string) {
  const path = existingEstimateId ? `/api/estimates/${encodeURIComponent(existingEstimateId)}` : "/api/estimates";
  return apiRequest<EstimateActionResult>(path, {
    method: existingEstimateId ? "PUT" : "POST",
    body: JSON.stringify(estimate),
  });
}

export function createEstimateRevision(estimateId: string, estimate: FixedPriceEstimatePayload) {
  return apiRequest<EstimateActionResult>(`/api/estimates/${encodeURIComponent(estimateId)}/revise`, {
    method: "POST",
    body: JSON.stringify(estimate),
  });
}

export function sendSavedEstimateByEmail(estimateId: string) {
  return apiRequest<EmailEstimateResult>(`/api/estimates/${encodeURIComponent(estimateId)}/send`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export async function getManagedEstimates(): Promise<ManagedEstimate[]> {
  const result = await apiRequest<{ estimates: ManagedEstimate[] }>("/api/estimates");
  return result.estimates;
}

export function getSavedEstimate(estimateId: string) {
  return apiRequest<SavedEstimate>(`/api/estimates/${encodeURIComponent(estimateId)}`);
}

export function getPublicEstimate(token: string) {
  return apiRequest<PublicEstimate>(`/api/estimates/public/${encodeURIComponent(token)}`);
}

export function acceptPublicEstimate(token: string, input: { signatureName: string; email: string; agreed: true }) {
  return apiRequest<{ accepted: true; acceptedAt: string; signatureName: string }>(`/api/estimates/public/${encodeURIComponent(token)}/accept`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function declinePublicEstimate(token: string, input: { name: string; reason: string }) {
  return apiRequest<{ declined: true; declinedAt: string }>(`/api/estimates/public/${encodeURIComponent(token)}/decline`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
