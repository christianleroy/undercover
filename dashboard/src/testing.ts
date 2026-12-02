import { vi } from "vitest";
import type {
  Claim,
  ClaimHistory,
  ClaimSummary,
  Decision,
  Handler,
  Policy,
  Step,
} from "./api";

/**
 * Stand in for the backend: each path under /api answers with its body, or
 * with a Response that a function returns, for answers that change.
 */
export function stubApi(routes: Record<string, unknown>) {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    const path = url.replace(/^\/api/, "");
    const route = routes[path];
    if (typeof route === "function") {
      return Promise.resolve((route as (init?: RequestInit) => Response)(init));
    }
    return Promise.resolve(
      path in routes
        ? Response.json(route)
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

export const CLAIM: Claim = {
  claim_id: "CLM-1002",
  policy_id: "POL-2002",
  customer_id: "CUS-3002",
  customer_name: "Tom Becker",
  claim_type: "baggage",
  submitted_on: "2026-07-20",
  incident_date: "2026-06-21",
  incident_location: "Frankfurt, Germany",
  summary: "Suitcase lost on a connecting flight",
  story: "My suitcase never arrived in Prague.",
  items: [
    { description: "Hard-shell suitcase", category: "luggage", amount: 280 },
    { description: "Wool suit", category: "clothing", amount: 870 },
  ],
  amount_claimed: 1150,
  documents: [
    {
      name: "Northwind Airlines lost baggage report",
      type: "carrier_report",
      content: "One checked bag not delivered.",
    },
  ],
  status: "waiting",
  thread_id: null,
  decision: null,
  payment: null,
};

export const DECISION: Decision = {
  outcome: "approve",
  payout: 1250,
  reason: "The bag was lost by the carrier and the items are covered.",
  policy_section: "Section 5, Baggage and Personal Effects",
  decided_at: "2026-12-02T04:22:11+00:00",
};

export const APPROVED: Claim = {
  ...CLAIM,
  status: "awaiting_sign_off",
  thread_id: "thread-1",
  decision: DECISION,
};

export const POLICY: Policy = {
  policy_id: "POL-2002",
  plan: "premium",
  plan_limits: { name: "UnderCover Premium" },
  add_ons: ["electronics_plus"],
  purchased_on: "2026-05-01",
  trip: {
    destination: "Prague, Czech Republic",
    departs_on: "2026-06-20",
    returns_on: "2026-06-29",
    trip_cost: 2650,
  },
  travelers: ["Tom Becker"],
};

export const HISTORY: ClaimHistory = {
  customer_id: "CUS-3002",
  name: "Tom Becker",
  customer_since: "2022-06-30",
  previous_claims: [
    {
      claim_id: "CLM-0238",
      filed_on: "2023-05-08",
      claim_type: "trip_delay",
      summary: "Seven hour delay leaving Chicago",
      outcome: "approved",
      amount_paid: 215,
    },
  ],
};

export const STEPS: Step[] = [
  {
    step_id: 1,
    thread_id: "thread-1",
    kind: "tool",
    title: "Read the claim",
    detail: 'Input: {"claim_id": "CLM-1002"}',
    created_at: "2026-12-02T04:22:06+00:00",
  },
  {
    step_id: 2,
    thread_id: "thread-1",
    kind: "message",
    title: "Summary",
    detail: "Approved CLM-1002 for $1,250.00.",
    created_at: "2026-12-02T04:22:14+00:00",
  },
];

export const HANDLERS: Handler[] = [
  {
    handler_id: "HND-01",
    name: "Dana Whitfield",
    role: "Senior Claims Handler",
  },
  { handler_id: "HND-02", name: "Marcus Oyelaran", role: "Claims Handler" },
];
