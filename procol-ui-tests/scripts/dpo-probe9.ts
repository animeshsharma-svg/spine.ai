import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
import { fillRequiredFields, scanRequired } from "../src/support/requiredFields.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/products/add", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(6000);
console.log("MTC selected-value markup:", await page.evaluate(() => { const lab = Array.from(document.querySelectorAll<HTMLElement>("label")).find((l) => /material tax classification/i.test(l.innerText)); const it = lab?.closest(".ant-form-item"); const v = it?.querySelector(".ant-select-selection-selected-value, .ant-select-selection__placeholder, .ant-select-selection__rendered > div"); return v ? `${v.className} | text="${(v as HTMLElement).innerText}" | style=${(v as HTMLElement).getAttribute("style")}` : "(none)"; }));
const sweep = await fillRequiredFields(page, { values: { "SAP Material Description": "QA DPO Probe9" }, skip: /material tax/i });
console.log("filled (MTC skipped on purpose):", sweep.filled.map((f) => f.field).join(" · "));
console.log("scan after:", (await scanRequired(page)).map((f) => `${f.label}(${f.kind})`).join(" · ") || "(nothing)");
await page.getByRole("button", { name: /^create$/i }).first().click({ timeout: 5000 });
const t0 = Date.now();
let seenAt = -1;
for (let i = 0; i < 60; i++) {
  const r = await page.evaluate(() => { const vis = (e: Element) => e.getClientRects().length > 0; return Array.from(document.querySelectorAll(".ant-form-explain")).filter(vis).map((e) => (e as HTMLElement).innerText.trim()); }).catch((e) => `ERR ${e.message.slice(0, 80)}`);
  if (Array.isArray(r) ? r.length : true) { seenAt = Date.now() - t0; console.log(`explain at +${seenAt}ms:`, JSON.stringify(r).slice(0, 200)); break; }
  await page.waitForTimeout(250);
}
if (seenAt < 0) console.log("no explain within 15 s; url:", page.url());
await browser.close();
