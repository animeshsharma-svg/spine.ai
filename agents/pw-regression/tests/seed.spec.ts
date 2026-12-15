import { test, expect } from "./_pw";
// Seed for the Playwright planner / generator: the buyer console, signed in (saved session), on the Purchase Order list.
test("seed: signed-in buyer console", async ({ page }) => {
  await page.goto("/purchase-order-flexi");
  await expect(page.getByRole("tab", { name: "Purchase Order", exact: true })).toBeVisible();
});
