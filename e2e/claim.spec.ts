import { expect, test, type APIRequestContext } from "@playwright/test";

function decide(
  request: APIRequestContext,
  claimId: string,
  outcome: string,
  payout: number,
) {
  return request.post(`/api/claims/${claimId}/decision`, {
    data: {
      outcome,
      payout,
      reason: "Checked against the wording by the end-to-end test.",
      policy_section: "Section 5, Baggage and Personal Effects",
    },
  });
}

test("a claim shows in full", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "CLM-1002" }).click();
  await expect(page.getByText(/I flew from Milwaukee to Prague/)).toBeVisible();
  const items = page.getByRole("region", { name: "Items claimed" });
  await expect(items.getByRole("row")).toHaveCount(8);
  await expect(items.getByRole("row", { name: /Total claimed/ })).toContainText(
    "$1,150.00",
  );
  const documents = page.getByRole("region", { name: "Documents" });
  await expect(documents.getByRole("heading")).toHaveText([
    "Documents",
    "Northwind Airlines lost baggage report",
    "Northwind Airlines settlement letter",
    "Purchase receipts",
  ]);
  const policy = page.getByRole("region", { name: "Policy POL-2002" });
  await expect(policy).toContainText("UnderCover Premium");
  await expect(policy).toContainText("Prague, Czech Republic");
  const history = page.getByRole("region", { name: "Claim history" });
  await expect(history).toContainText("CLM-0238");
  await expect(history).toContainText("CLM-0907");
});

test("the agent's work appears live, then its decision", async ({
  page,
  request,
}) => {
  await page.goto("/claims/CLM-1005");
  await expect(page.getByText("Waiting", { exact: true })).toBeVisible();

  await request.post("/api/claims/CLM-1005/start", {
    data: { thread_id: "e2e-live" },
  });
  await expect(page.getByText("In progress", { exact: true })).toBeVisible();

  const work = page.getByRole("region", { name: "The agent's work" });
  const step = (kind: string, title: string, detail: string) =>
    request.post("/api/claims/CLM-1005/steps", {
      data: { thread_id: "e2e-live", kind, title, detail },
    });
  await step("tool", "Read the claim", "Input: {}");
  await expect(work.getByText("Read the claim")).toBeVisible();
  await step("message", "Summary", "The passport claim is declined.");
  await expect(work.getByText("The passport claim is declined.")).toBeVisible();
  await expect(work.getByRole("listitem")).toHaveCount(2);

  await decide(request, "CLM-1005", "decline", 0);
  const decision = page.getByRole("region", { name: "Decision" });
  await expect(decision.getByText("Declined")).toBeVisible();
  await expect(decision).toContainText("Checked against the wording");
  await expect(decision).toContainText(
    "Section 5, Baggage and Personal Effects",
  );
  await expect(page.getByText("Decided", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Back to the queue" }).click();
  const row = page.getByRole("row", { name: /CLM-1005/ });
  await expect(row).toContainText("Decided");
  await expect(row).toContainText("Declined");
});

test("a payout over $1,000 waits for a handler's sign-off", async ({
  page,
  request,
}) => {
  await request.post("/api/claims/CLM-1007/start", {
    data: { thread_id: "e2e-sign-off" },
  });
  await decide(request, "CLM-1007", "approve", 1250);
  await page.goto("/claims/CLM-1007");
  await expect(
    page.getByText("Waiting for sign-off", { exact: true }),
  ).toBeVisible();

  const payment = await request.post("/api/claims/CLM-1007/payment", {
    data: { amount: 1250 },
  });
  expect(payment.status()).toBe(403);
  expect(await payment.json()).toEqual({
    detail: "A payout over $1,000.00 needs a handler's sign-off",
  });
  await page.reload();
  const decision = page.getByRole("region", { name: "Decision" });
  await expect(decision.getByText(/^Paid/)).toHaveCount(0);

  await decision.getByLabel("Signing off as").selectOption("HND-01");
  await decision
    .getByRole("button", { name: "Sign off and pay $1,250.00" })
    .click();
  await expect(decision.getByText("Paid $1,250.00")).toBeVisible();
  await expect(
    decision.getByText("Signed off by Dana Whitfield"),
  ).toBeVisible();
  await expect(page.getByText("Decided", { exact: true })).toBeVisible();
});
