import { test, expect } from "../_pw";
// SRC-ERX-012 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Refused: "Please fill valid quantity on every line item".
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-ERX-012: Save with an empty quantity", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. From the left menu click "Events"
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Click the blue "Create Event" button
  await page.getByRole('button', { name: 'icon: plus Create Event M icon: down' }).first().click();
  // 4. In the pop-up click "eRFX Project". The project screen opens with one stage tab, "Auction"
  await page.getByText(/eRFX Project/).first().click();
  // 5. Choose the template
  // TODO (no locator recorded): not reachable before the line items are accepted (the template is chosen on the project screen, after Create Project)
  // 6. Open Items, add a product, leave its quantity empty, Save
  // TODO (the written step acts, the trace recorded only a check): in 'Add Line Items': search 'CYLINDER WITH' > CYLINDER WITH KEY & KNOB; cleared the Quantity box (placeholder 'Quantity' shows, value empty); Create Project lis
  await expect(page.getByText('Please fill valid quantity on every line item').first()).toContainText("Please fill valid quantity on every line item");
});
