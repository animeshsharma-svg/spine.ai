import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
import { fillRequiredFields } from "../src/support/requiredFields.js";
import { formRefusal } from "../src/plan/generic/run.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/products/add", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(6000);
const sweep = await fillRequiredFields(page, { values: { "SAP Material Description": "QA DPO Probe10" }, skip: /material tax/i });
console.log("filled:", sweep.filled.map((f) => f.field).join(" · "));
await page.getByRole("button", { name: /^create$/i }).first().click({ timeout: 5000 });
const t0 = Date.now();
const COUNT = `(() => Array.from(document.querySelectorAll(".ant-form-explain, .has-error")).filter((e) => e.getClientRects().length > 0).map((e) => e.className + ":" + (e.innerText || "").trim().slice(0, 40)))()`;
for (let i = 0; i < 40; i++) {
  const r = (await page.evaluate(COUNT).catch((e) => [`ERR ${String(e.message).slice(0, 60)}`])) as string[];
  if (r.length) { console.log(`explain/has-error at +${Date.now() - t0}ms:`, JSON.stringify(r).slice(0, 300)); break; }
  await page.waitForTimeout(250);
}
const t1 = Date.now();
const said = await formRefusal(page);
console.log(`formRefusal (${Date.now() - t1}ms):`, said || "(nothing)");
await browser.close();
