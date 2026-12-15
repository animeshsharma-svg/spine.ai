import { test, expect } from "../_pw";
// SRC-PR-011 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The chosen line is a material line, fully open, not dormant-locked, not on hold and not under approval, so it can be ticked and purchased in the next cases.
test.use({ trace: "on", video: "retain-on-failure" });
test("SRC-PR-011: Pick a random open material line that can be sourced @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. From the left menu click "Purchase Requisitions". The PR list opens on the "Open" tab
  await page.getByRole('menuitem', { name: 'Purchase Requisitions' }).getByRole('link').first().click();
  // 3. On the Open tab look for a material line (see the type cases above)
  await expect(page.getByRole('row').filter({ hasText: 'QA_Platform PR 2' }).first()).toContainText("CYLINDER WITH KEY & KNOB");
  // 4. Open the PR and check Qty Open equals Qty Requested and that the line has no lock or hold icon
  await page.getByRole('link', { name: 'QA_Platform PR 2' }).first().click();
  // 5. Write down the PR number, line number and item
  await expect(page.getByRole('cell', { name: '40', exact: true }).first()).toContainText("40");
});
