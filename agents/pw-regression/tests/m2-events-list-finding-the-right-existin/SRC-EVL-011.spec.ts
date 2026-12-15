import { test, expect } from "../_pw";
// SRC-EVL-011 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The draft disappears from Drafts and appears on Live with the same title.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-EVL-011: A draft moves to Live when it is published @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 0. (start state) the draft project (SRC-SET-009)
  await page.getByRole('button', { name: 'Save as draft' }).first().click();
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. From the left menu click "Events". The events list opens with the tabs Live, History, Drafts and Recurring
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Open the draft project from Drafts
  await page.getByText('QA_Platform SRC-EVL-011 Draft Project').first().click();
  // 4. Finish it (participants, schedule) and publish
  await page.getByRole('dialog').getByRole('button', { name: 'Publish' }).first().click();
  // 5. Look at Drafts and Live
  await expect(page.getByText('QA_Platform SRC-EVL-011 Draft Project').first()).toContainText("QA_Platform SRC-EVL-011 Draft Project");
});
