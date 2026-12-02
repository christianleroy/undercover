import { expect, test } from "@playwright/test";

test("the queue lists every claim in order, all waiting", async ({ page }) => {
  await page.goto("/");
  const rows = page.getByRole("row").filter({ has: page.getByRole("cell") });
  await expect(rows).toHaveCount(25);
  await expect(rows.first()).toContainText("CLM-1001");
  await expect(rows.last()).toContainText("CLM-1025");
  await expect(page.getByRole("term")).toHaveText([
    "Waiting",
    "In progress",
    "Waiting for sign-off",
    "Decided",
  ]);
  await expect(page.getByRole("definition")).toHaveText(["25", "0", "0", "0"]);
});

test("a claim opens from the queue", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "CLM-1002" }).click();
  await expect(page).toHaveURL(/\/claims\/CLM-1002$/);
  await expect(page.getByRole("heading", { name: "CLM-1002" })).toBeVisible();
});
