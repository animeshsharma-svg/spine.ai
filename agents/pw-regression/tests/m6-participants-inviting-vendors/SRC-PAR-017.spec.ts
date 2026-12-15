import { test, expect } from "../_pw";
// SRC-PAR-017 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Only vendors from that city are listed; clearing the filter shows all.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-PAR-017: Filter participants by city after publish @writes", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in (buyer)
  // TODO (no locator recorded): saved console session
  // 2. Events
  await page.getByRole('menuitem', { name: 'Events' }).first().click();
  // 3. Create Event
  await page.getByRole('button', { name: /Create Event/ }).first().click();
  // 4. Single Stage
  await page.getByText(/Single Stage/).first().click();
  // 5. RFQ
  await page.getByRole('radio', { name: 'RFQ' }).first().click();
  // 6. RFQ template
  await page.locator("[data-testid='template-item-RFFEaw==']").first().click();
  // 7. CYLINDER WITH KEY & KNOB
  await expect(page.getByTestId('sheet-cell-1-product').getByRole('textbox').first()).toBeVisible();
  // 8. Qty 10, Plant Name (LOC-0001)
  // TODO (no locator recorded): 10 + Tab, Plant Name(LOC-0001)
  // 9. Publish with mapped vendors
  await page.getByRole('button', { name: 'Publish', exact: true }).first().click();
  // 10. Participants tab > Filter by city
  await page.getByRole('option', { name: 'Mumbai' }).first().selectOption("Mumbai");
});
