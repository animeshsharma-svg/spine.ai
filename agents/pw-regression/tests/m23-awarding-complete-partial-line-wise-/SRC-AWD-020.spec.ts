import { test, expect } from "../_pw";
// SRC-AWD-020 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// The allocation and proposal show Vendor B 6 × 90 = 540; 4 units stay un-awarded. The proposal is rejected; no PO is created; the buyer can start awarding again from Master QCS.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-AWD-020: Two bids: award only 6 of the 10 units to B (partial award); approver rejects @writes @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 1. Log in buyer
  // TODO (no locator recorded): session of buyer 97902 Procol Support (198678)
  // 2. Events
  await page.goto("");
  // 3. Search and open closed RFQ
  await expect(page.getByText('QA_Platform SRC-AWD-020 closed RFQ two bids').first()).toBeVisible();
  // 4. Master QCS -> Start Awarding
  await page.getByRole('button',{name:'Start Awarding'}).first().click();
  // 5. Allocate 6 of 10 to B
  await expect(page.getByRole('tooltip').getByRole('button',{name:'Award'}).first()).toBeVisible();
  // 6. Awarded Vendors (1/2)
  await expect(page.locator("button 'Awarded Vendors (1/2)'").first()).toBeVisible();
  // 7. Create Proposal
  await page.getByRole('button',{name:'Create Proposal'}).first().click();
  // 8. Submit Proposal
  await expect(page.getByRole('dialog').locator('.editor-input').first()).toBeVisible();
  // 9. Approver rejects with remark
  await expect(page.getByRole('button',{name:'Reject'}).first()).toBeVisible();
  // 10. Expected: 4 un-awarded, no PO, award again
  await page.getByText('Bid Selection Proposal').first().click();
});
