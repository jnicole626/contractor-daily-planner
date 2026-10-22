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

export type CustomerRecord = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  properties: CustomerProperty[];
};

export type DirectJobInput = {
  customerId: string;
  propertyId: string;
  serviceType: 'lawn_care' | 'landscaping' | 'handyman' | 'construction';
  title: string;
  description: string;
  fixedPriceCents: number | null;
  serviceDate: string;
  scheduledStart: string;
  scheduledEnd: string;
  assignedCrew: string;
  dispatchNotes: string;
  internalNotes: string;
  status: 'scheduled';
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

export function createCustomer(input: {
  name: string;
  email: string;
  phone: string;
  property: { addressLine1: string; addressLine2: string; city: string; region: string; postalCode: string; accessNotes: string };
}) {
  return request<{ customer: CustomerRecord; property: CustomerProperty }>('/api/customers', { method: 'POST', body: JSON.stringify(input) });
}

export function createDirectJob(input: DirectJobInput) {
  return request<{ job: { id: string; jobNumber: string; title: string } }>('/api/jobs', { method: 'POST', body: JSON.stringify(input) });
}
