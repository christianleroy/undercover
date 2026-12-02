import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, expect, it, vi } from "vitest";
import type { Claim } from "../api";
import {
  APPROVED,
  CLAIM,
  DECISION,
  HANDLERS,
  HISTORY,
  POLICY,
  STEPS,
  stubApi,
} from "../testing";
import { ClaimPage } from "./ClaimPage";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function show(claim: Claim, routes: Record<string, unknown> = {}) {
  const fetchMock = stubApi({
    "/claims/CLM-1002": claim,
    "/claims/CLM-1002/steps": claim.thread_id ? STEPS : [],
    "/policies/POL-2002": POLICY,
    "/customers/CUS-3002/claim-history": HISTORY,
    "/handlers": HANDLERS,
    ...routes,
  });
  render(
    <MemoryRouter initialEntries={["/claims/CLM-1002"]}>
      <Routes>
        <Route path="/claims/:claimId" element={<ClaimPage />} />
      </Routes>
    </MemoryRouter>,
  );
  return fetchMock;
}

function panel(name: string) {
  return within(screen.getByRole("region", { name }));
}

it("shows the claim in full with its policy and history", async () => {
  show(CLAIM);
  expect(
    await screen.findByRole("heading", { name: "CLM-1002" }),
  ).toBeDefined();
  expect(screen.getAllByText("Waiting")).toHaveLength(1);
  expect(
    screen.getByText(/Baggage for Tom Becker: Suitcase lost on a connecting/),
  ).toBeDefined();
  expect(
    panel("The customer's story").getByText(/never arrived/),
  ).toBeDefined();
  const items = panel("Items claimed");
  expect(items.getByText("Wool suit")).toBeDefined();
  expect(items.getByText("Clothing")).toBeDefined();
  expect(items.getByText("$1,150.00")).toBeDefined();
  const documents = panel("Documents");
  expect(
    documents.getByText("Northwind Airlines lost baggage report"),
  ).toBeDefined();
  expect(documents.getByText("Carrier report")).toBeDefined();
  const policy = panel("Policy POL-2002");
  expect(await policy.findByText("UnderCover Premium")).toBeDefined();
  expect(policy.getByText("Electronics plus")).toBeDefined();
  expect(
    policy.getByText("Prague, Czech Republic, Jun 20, 2026 to Jun 29, 2026"),
  ).toBeDefined();
  expect(policy.getByText("$2,650.00")).toBeDefined();
  const history = panel("Claim history");
  expect(
    await history.findByText(/a customer since Jun 30, 2022/),
  ).toBeDefined();
  expect(history.getByText(/Seven hour delay leaving Chicago/)).toBeDefined();
  expect(panel("Decision").getByText("No decision yet.")).toBeDefined();
  expect(
    panel("The agent's work").getByText(
      "The agent hasn't worked this claim yet.",
    ),
  ).toBeDefined();
});

it("shows the agent at work on a claim in progress", async () => {
  show({ ...CLAIM, status: "in_progress", thread_id: "thread-1" });
  const work = within(
    await screen.findByRole("region", { name: "The agent's work" }),
  );
  expect(await work.findByText("Read the claim")).toBeDefined();
  expect(work.getByText('Input: {"claim_id": "CLM-1002"}')).toBeDefined();
  expect(work.getByText("Approved CLM-1002 for $1,250.00.")).toBeDefined();
  expect(work.getByRole("status").textContent).toBe(
    "The agent is working on this claim.",
  );
});

it("signs off a payout over the limit as the chosen handler", async () => {
  let claim: Claim = APPROVED;
  const fetchMock = show(claim, {
    "/claims/CLM-1002": () => Response.json(claim),
    "/claims/CLM-1002/sign-off": () => {
      claim = {
        ...APPROVED,
        status: "decided",
        payment: {
          amount: 1250,
          paid_at: "2026-12-02T05:00:00+00:00",
          signed_off_by: "Dana Whitfield",
        },
      };
      return Response.json(claim.payment);
    },
  });
  const decision = within(
    await screen.findByRole("region", { name: "Decision" }),
  );
  expect(decision.getByText("Approved")).toBeDefined();
  expect(decision.getByText("$1,250.00")).toBeDefined();
  expect(decision.getByText(/The bag was lost by the carrier/)).toBeDefined();
  expect(
    decision.getByText(/Section 5, Baggage and Personal Effects/),
  ).toBeDefined();
  const button = decision.getByRole("button", {
    name: "Sign off and pay $1,250.00",
  });
  expect(button).toHaveProperty("disabled", true);
  await decision.findByRole("option", {
    name: "Dana Whitfield, Senior Claims Handler",
  });
  fireEvent.change(decision.getByLabelText("Signing off as"), {
    target: { value: "HND-01" },
  });
  fireEvent.click(button);
  expect(
    await decision.findByText("Signed off by Dana Whitfield"),
  ).toBeDefined();
  expect(decision.getByText("Paid $1,250.00")).toBeDefined();
  expect(screen.getByText("Decided")).toBeDefined();
  const signOff = fetchMock.mock.calls.find(([url]) =>
    url.endsWith("/sign-off"),
  );
  expect(signOff?.[1]?.body).toBe('{"handler_id":"HND-01"}');
});

it("shows why a sign-off was refused", async () => {
  show(APPROVED, {
    "/claims/CLM-1002/sign-off": () =>
      Response.json({ detail: "No handler HND-01" }, { status: 404 }),
  });
  const decision = within(
    await screen.findByRole("region", { name: "Decision" }),
  );
  await decision.findByRole("option", { name: /Dana Whitfield/ });
  fireEvent.change(decision.getByLabelText("Signing off as"), {
    target: { value: "HND-01" },
  });
  fireEvent.click(decision.getByRole("button"));
  expect((await decision.findByRole("alert")).textContent).toBe(
    "No handler HND-01",
  );
});

it("shows a paid approval within the limit", async () => {
  show({
    ...APPROVED,
    status: "decided",
    decision: { ...DECISION, payout: 420 },
    payment: {
      amount: 420,
      paid_at: "2026-12-02T04:22:13+00:00",
      signed_off_by: null,
    },
  });
  const decision = within(
    await screen.findByRole("region", { name: "Decision" }),
  );
  expect(decision.getByText("Paid $420.00")).toBeDefined();
  expect(decision.queryByText(/Signed off by/)).toBeNull();
  expect(decision.queryByRole("button")).toBeNull();
});

it("says when an approval was never paid", async () => {
  show({ ...APPROVED, status: "decided" }, { "/claims/CLM-1002/steps": [] });
  const decision = within(
    await screen.findByRole("region", { name: "Decision" }),
  );
  expect(decision.getByText("Not paid yet.")).toBeDefined();
  expect(
    panel("The agent's work").getByText("No steps recorded."),
  ).toBeDefined();
});

it("shows a declined claim without a payout", async () => {
  show({
    ...APPROVED,
    status: "decided",
    decision: { ...DECISION, outcome: "decline", payout: 0 },
  });
  const decision = within(
    await screen.findByRole("region", { name: "Decision" }),
  );
  expect(decision.getByText("Declined")).toBeDefined();
  expect(decision.queryByText("$0.00")).toBeNull();
  expect(decision.queryByText(/Paid|Not paid/)).toBeNull();
});

it("shows a customer with no earlier claims", async () => {
  show(CLAIM, {
    "/customers/CUS-3002/claim-history": { ...HISTORY, previous_claims: [] },
    "/policies/POL-2002": { ...POLICY, add_ons: [] },
  });
  await screen.findByRole("heading", { name: "CLM-1002" });
  expect(
    await panel("Claim history").findByText("No earlier claims."),
  ).toBeDefined();
  expect(await panel("Policy POL-2002").findByText("None")).toBeDefined();
});
