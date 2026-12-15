// What a product's page shows for "Allowed for Direct PO": a YES-uploaded one, a 2 Dec Yes one, a form-made No one (4 Dec 2026).
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
import { descriptionValue } from "../src/plan/generic/run.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
for (const name of ["QA DPO Upload 12032056", "QA DPO Bulk Yes 2", "QA DPO Bearing"]) {
  await page.goto("https://cpanel.ag-ri.in/products", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForTimeout(8000);
  const box = page.getByPlaceholder(/search/i).first(); await box.click(); await box.fill(name); await box.press("Enter");
  await page.waitForTimeout(6000);
  await page.getByText(name, { exact: true }).first().click();
  await page.waitForTimeout(8000);
  const T = `(() => { const t = document.body.innerText.replace(/\\s+/g," "); const i = t.indexOf("Allowed for Direct PO"); return { url: location.pathname + location.search, around: i < 0 ? "(not on page)" : t.slice(Math.max(0,i-120), i+80) }; })()`;
  console.log(`== ${name}:`, JSON.stringify(await page.evaluate(T)));
  console.log("   descriptionValue:", JSON.stringify(await descriptionValue(page, "Allowed for Direct PO")));
  console.log("   element:", JSON.stringify(await page.evaluate(`(() => { const e = Array.from(document.querySelectorAll("body *")).find(x => x.children.length <= 1 && /^allowed for direct po:?$/i.test((x.textContent||"").trim())); if (!e) return null; const p = e.parentElement; return { tag: e.tagName, cls: e.className, parentHtml: (p.outerHTML||"").slice(0, 500) }; })()`)));
}
await browser.close();
