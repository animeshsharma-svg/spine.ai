import { test, expect } from "../_pw";
// SRC-QCS-022 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// A is rank 1 (highest offer), B rank 2.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-QCS-022: Master QCS of a finished forward auction @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/orders");
  // 2. From the left menu click Events
  await page.goto("https://cpanel.ag-ri.in/orders");
  // 3. Find a finished forward auction with A 110, B 105: Search Title, click it
  await page.getByRole('textbox', { name: 'Search Title' }).first().fill("QA_Platform SRC-QCS-022 forward RA");
  // 4. Click the Master QCS tab
  await page.getByRole('tab', { name: 'Master QCS' }).first().click();
});
