import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/approvals", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(9000);
console.log("url:", page.url(), "tabs:", JSON.stringify(await page.evaluate(`Array.from(document.querySelectorAll("[role=tab], .ant-tabs-tab, .ant-radio-button-wrapper")).map(e => e.innerText.trim()).filter(Boolean)`)));
for (const t of ["Pending on me", "Initiated by me"]) {
  const tab = page.getByText(new RegExp(`^\\s*${t}`, "i")).first();
  if (await tab.count()) { await tab.click(); await page.waitForTimeout(5000); }
  const rows = await page.evaluate(`Array.from(document.querySelectorAll("tbody tr, .ant-table-row, [role=row]")).slice(0, 6).map(tr => (tr.innerText||"").replace(/\\s+/g," ").trim().slice(0,160))`);
  console.log(`== ${t}:`, JSON.stringify(rows));
  console.log("   headers:", JSON.stringify(await page.evaluate(`Array.from(document.querySelectorAll("th")).map(e => e.innerText.trim()).filter(Boolean)`)));
  console.log("   buttons:", JSON.stringify(await page.evaluate(`Array.from(document.querySelectorAll("button")).map(b => b.innerText.trim()).filter(Boolean).slice(0,25)`)));
}
await page.screenshot({ path: "/Users/animesh/Desktop/procol/test-cases/dpo-compare/approvals.png" });
await browser.close();
