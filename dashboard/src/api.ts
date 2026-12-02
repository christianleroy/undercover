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
  instructions: () => request<Instructions>("/instructions"),
};
