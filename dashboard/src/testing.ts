import { vi } from "vitest";
import type { ClaimSummary } from "./api";

/** Stand in for the backend: each path under /api answers with its body. */
export function stubApi(routes: Record<string, unknown>) {
  const fetchMock = vi.fn((url: string) => {
    const path = url.replace(/^\/api/, "");
    return Promise.resolve(
      path in routes
        ? Response.json(routes[path])
        : Response.json({ detail: `No route ${path}` }, { status: 404 }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export const CLAIMS: ClaimSummary[] = [
  {
    claim_id: "CLM-1001",
    customer_name: "Maya Patel",
    claim_type: "trip_delay",
    amount_claimed: 420,
    submitted_on: "2026-06-24",
    summary: "Flight home canceled",
    status: "decided",
    outcome: "approve",
    payout: 420,
  },
  {
    claim_id: "CLM-1002",
    customer_name: "Tom Becker",
    claim_type: "baggage",
    amount_claimed: 1150,
    submitted_on: "2026-07-20",
    summary: "Suitcase lost",
    status: "awaiting_sign_off",
    outcome: "approve",
    payout: 1250,
  },
  {
    claim_id: "CLM-1003",
    customer_name: "Aiko Tanaka",
    claim_type: "emergency_medical",
    amount_claimed: 3800,
    submitted_on: "2026-07-06",
    summary: "Fall abroad",
    status: "decided",
    outcome: "decline",
    payout: 0,
  },
  {
    claim_id: "CLM-1004",
    customer_name: "Sam Ortiz",
    claim_type: "baggage_delay",
    amount_claimed: 186,
    submitted_on: "2026-07-10",
    summary: "Bag late",
    status: "waiting",
    outcome: null,
    payout: null,
  },
];
