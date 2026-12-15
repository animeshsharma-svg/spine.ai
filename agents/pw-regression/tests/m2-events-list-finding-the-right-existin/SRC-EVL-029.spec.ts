import { test, expect } from "../_pw";
// SRC-EVL-029 — generated from the agent's step trace (the actions it did on the screen). Expected (the oracle):
// Nothing is found on any tab: report that the given event does not exist instead of picking a random one.
test.use({ trace: "on", video: "retain-on-failure" });
test.fixme("SRC-EVL-029: The given event does not exist @needs-state", async ({ page }) => {
  test.setTimeout(180_000); // an agent trace is a few screens: 3 minutes, not the spine plans' 15 (R4 suite: three 15-min hangs)
  // 0. (test data) the given title / number
  // TODO (no locator recorded): chose title 'QA_Platform SRC-EVL-029 NO SUCH EVENT' and number 'RFX-99999'; db_select event_groups 198678: 0 rows
  // 1. Log in to Procol (buyer side) with the buyer user
  await page.goto("https://cpanel.ag-ri.in/");
  // 2. From the left menu click "Events"
  await page.getByRole('menuitem', { name: 'Events' }).getByRole('link').first().click();
  // 3. Search the given title / number on Live, History and Drafts
  await page.getByRole('textbox', { name: 'Search Title' }).first().fill("QA_Platform SRC-EVL-029 NO SUCH EVENT");
});
