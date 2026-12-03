// What the screen and the server say when Create PO is pressed on a mixed PR (QADPO-PR-B2): toasts for 20 s + the request.
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
const net: string[] = [];
page.on("response", async (r) => { const u = r.url(); if (/flexi_order|purchase_request|create_po/i.test(u)) { let b = ""; try { b = (await r.text()).slice(0, 300); } catch {} net.push(`${Math.round(performance.now())}ms ${r.request().method()} ${r.status()} ${u.replace(/^https:\/\/[^/]+/, "")} ${b.replace(/\s+/g, " ")}`); } });
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/purchase-requisitions/Z2dRWEQ=", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.getByRole("button", { name: /purchase items/i }).first().waitFor({ state: "visible", timeout: 60_000 });
await page.waitForTimeout(2500);
const openBtn = page.getByRole("button", { name: /^open\s+\d+/i }).first(); if (await openBtn.count()) await openBtn.click().catch(() => {});
await page.waitForTimeout(1000);
const boxes = page.locator("tr[data-row-key] input[type='checkbox']").filter({ visible: true });
console.log("tick-boxes:", await boxes.count());
for (let i = 0; i < await boxes.count(); i++) await boxes.nth(i).check({ force: true }).catch(() => {});
await page.waitForTimeout(800);
await page.getByRole("button", { name: /purchase items/i }).first().click();
await page.waitForTimeout(1200);
const item = page.getByRole("menuitem", { name: /create po/i }).first();
console.log("Create PO item:", await item.count(), "disabled:", await item.getAttribute("aria-disabled").catch(() => null), "class:", (await item.getAttribute("class").catch(() => "")));
const t0 = Date.now();
await item.click({ force: true });
const seen = new Set<string>();
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(500);
  const msgs = await page.locator(".ant-message, .ant-notification, [role='alert'], .ant-modal:visible, .ant-drawer:visible, .ant-alert").allInnerTexts().catch(() => []);
  for (const m of msgs) { const t = m.replace(/\s+/g, " ").trim(); if (t && !seen.has(t)) { seen.add(t); console.log(`  +${Date.now() - t0}ms screen: ${t.slice(0, 200)}`); } }
  const u = page.url(); if (!/purchase-requisitions\/Z2dRWEQ=/.test(u) && !seen.has("url:" + u)) { seen.add("url:" + u); console.log(`  +${Date.now() - t0}ms url: ${u}`); }
}
console.log("network:"); for (const n of net) console.log("  ", n.slice(0, 400));
await page.screenshot({ path: "/Users/animesh/Desktop/procol/test-cases/dpo-compare/walk/probe4.png" }).catch(() => {});
await browser.close();
