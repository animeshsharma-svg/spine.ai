import { test, expect } from "../_pw";
// SRC-ERX-024 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// It publishes; it leaves Drafts and appears on Live with the same title and RFX number.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-ERX-024: Draft project: reopen it and publish @writes", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. Click Events
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Click the Drafts tab
  await page.getByText('DRAFTS').first().click();
  // 4. Open the draft
  await page.getByRole('button', { name: 'Edit Draft' }).first().click();
  // 5. Check every field, add the schedule and click Publish
  await page.locator(".ant-modal-wrap button:has-text(\"Publish\")").first().click();
});
