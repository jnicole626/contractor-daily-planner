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

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "include",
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

export function approveEstimateInternally(estimateId: string, approverName = "Office approval") {
  return apiRequest<{ alreadyApproved: boolean; estimateId: string; jobId: string; estimateNumber: string; approverName?: string }>(`/api/estimates/${encodeURIComponent(estimateId)}/approve`, {
    method: "POST",
    body: JSON.stringify({ approverName }),
  });
}

export async function getManagedEstimates(): Promise<ManagedEstimate[]> {
  const result = await apiRequest<{ estimates: ManagedEstimate[] }>("/api/estimates");
  return result.estimates;
}

export function getSavedEstimate(estimateId: string) {
  return apiRequest<SavedEstimate>(`/api/estimates/${encodeURIComponent(estimateId)}`);
}
