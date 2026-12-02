export type Status =
  "waiting" | "in_progress" | "awaiting_sign_off" | "decided";
export type Outcome = "approve" | "decline" | "refer";

export interface ClaimSummary {
  claim_id: string;
  customer_name: string;
  claim_type: string;
  amount_claimed: number;
  submitted_on: string;
  summary: string;
  status: Status;
  outcome: Outcome | null;
  payout: number | null;
}

export interface ClaimItem {
  description: string;
  category: string;
  amount: number;
}

export interface ClaimDocument {
  name: string;
  type: string;
  content: string;
}

export interface Decision {
  outcome: Outcome;
  payout: number;
  reason: string;
  policy_section: string;
  decided_at: string;
}

export interface Payment {
  amount: number;
  paid_at: string;
  signed_off_by: string | null;
}

export interface Claim {
  claim_id: string;
  policy_id: string;
  customer_id: string;
  customer_name: string;
  claim_type: string;
  submitted_on: string;
  incident_date: string;
  incident_location: string;
  summary: string;
  story: string;
  items: ClaimItem[];
  amount_claimed: number;
  documents: ClaimDocument[];
  status: Status;
  thread_id: string | null;
  decision: Decision | null;
  payment: Payment | null;
}

export interface Policy {
  policy_id: string;
  plan: string;
  plan_limits: { name: string };
  add_ons: string[];
  purchased_on: string;
  trip: {
    destination: string;
    departs_on: string;
    returns_on: string;
    trip_cost: number;
  };
  travelers: string[];
}

export interface PreviousClaim {
  claim_id: string;
  filed_on: string;
  claim_type: string;
  summary: string;
  outcome: string;
  amount_paid: number;
}

export interface ClaimHistory {
  customer_id: string;
  name: string;
  customer_since: string;
  previous_claims: PreviousClaim[];
}

export interface Step {
  step_id: number;
  thread_id: string;
  kind: "tool" | "message";
  title: string;
  detail: string;
  created_at: string;
}

export interface Handler {
  handler_id: string;
  name: string;
  role: string;
}

export interface Instructions {
  instructions: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function detailOf(body: unknown, fallback: string): string {
  if (typeof body === "object" && body !== null && "detail" in body) {
    return typeof body.detail === "string" ? body.detail : fallback;
  }
  return fallback;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, init);
  const body: unknown = await response.json();
  if (!response.ok) {
    throw new ApiError(response.status, detailOf(body, response.statusText));
  }
  return body as T;
}

export const api = {
  claims: () => request<ClaimSummary[]>("/claims"),
  claim: (claimId: string) => request<Claim>(`/claims/${claimId}`),
  steps: (claimId: string) => request<Step[]>(`/claims/${claimId}/steps`),
  policy: (policyId: string) => request<Policy>(`/policies/${policyId}`),
  history: (customerId: string) =>
    request<ClaimHistory>(`/customers/${customerId}/claim-history`),
  handlers: () => request<Handler[]>("/handlers"),
  instructions: () => request<Instructions>("/instructions"),
  signOff: (claimId: string, handlerId: string) =>
    request<Payment>(`/claims/${claimId}/sign-off`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handler_id: handlerId }),
    }),
};
