// Opens the requester's Approvals page, finds RFX-2164 under All Approvals and screenshots where the rejection reason is shown.
import { openBrowser, settle, WEB, sleep } from "./aw-lib";
const DIR = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals/shots";
const { browser, page } = await openBrowser({ viewport: { width: 1440, height: 900 } });
await page.goto(WEB + "/approvals?viewType=initiator", { waitUntil: "domcontentloaded", timeout: 120_000 }); await settle(page, 7000);
const all = page.getByText(/^All Approvals/).first(); if (await all.count()) { await all.click(); await sleep(5000); }
const row = page.locator("tr", { hasText: "RFX-2164" }).first();
console.log("row found", await row.count());
if (await row.count()) { await row.click(); await sleep(6000); }
await page.screenshot({ path: `${DIR}/EMA-BUG-03-1-procol-rejection-reason.png` });
const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
const i = text.indexOf("Price is 20%");
console.log("reason shown:", i >= 0 ? text.slice(i - 80, i + 220) : "NOT FOUND", "\nurl:", page.url());
await browser.close();
