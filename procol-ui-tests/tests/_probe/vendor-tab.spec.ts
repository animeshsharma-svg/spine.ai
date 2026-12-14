// one-off probe (14 Dec): QA Vendor 1 opens the event and clicks its RFQ tab — screenshots only, nothing submitted
import { test } from "@playwright/test";
import { VendorPortalPage } from "../../src/pages/VendorPortalPage.js";
test("vendor RFQ tab probe", async ({ page }) => {
  test.setTimeout(400_000);
  const out = process.env.PROBE_OUT!;
  const portal = new VendorPortalPage(page);
  await portal.goto();
  await portal.login("qa_1790820862139_v1@example.com");
  await portal.openEvent(process.env.PROBE_TITLE!);
  await page.waitForTimeout(8000);
  await page.screenshot({ path: `${out}/1-overview.png` });
  const tabs = page.getByRole("tab");
  console.log("tabs:", JSON.stringify(await tabs.allInnerTexts()));
  for (let i = 0; i < await tabs.count(); i++) console.log(i, await tabs.nth(i).getAttribute("aria-disabled"), await tabs.nth(i).getAttribute("aria-selected"), await tabs.nth(i).getAttribute("class"));
  await page.getByRole("tab", { name: /rfq/i }).first().click({ timeout: 15000 }).catch((e) => console.log("click failed:", e.message.split("\n")[0]));
  await page.waitForTimeout(12000);
  console.log("url after click:", page.url());
  await page.screenshot({ path: `${out}/2-after-rfq.png` });
});
