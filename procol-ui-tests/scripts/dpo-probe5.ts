// Read-only: PR-B2's line items now, and the newest purchase orders (did the last run make a PO?).
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/purchase-requisitions/Z2dRWEQ=", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.getByRole("button", { name: /purchase items/i }).first().waitFor({ state: "visible", timeout: 60_000 });
await page.waitForTimeout(3000);
console.log("buttons:", (await page.getByRole("button").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean).join(" · "));
const lines = await page.evaluate(() => {
  const byKey = new Map<string, { key: string; text: string; box: boolean }>();
  document.querySelectorAll("tr[data-row-key]").forEach((tr) => {
    const key = tr.getAttribute("data-row-key") ?? ""; const cur = byKey.get(key) ?? { key, text: "", box: false };
    const t = ((tr as HTMLElement).innerText ?? "").replace(/\s+/g, " ").trim(); if (t.length > cur.text.length) cur.text = t;
    const b = tr.querySelector("input[type='checkbox']") as HTMLElement | null; if (b && b.offsetParent !== null) cur.box = true;
    byKey.set(key, cur);
  });
  return [...byKey.values()].filter((l) => l.key);
});
for (const l of lines) console.log(`  ${l.box ? "[ ]" : "   "} ${l.text.slice(0, 160)}`);
await page.goto("https://cpanel.ag-ri.in/purchase-orders", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(8000);
console.log("PO page url:", page.url());
const rows = await page.locator("tr[data-row-key], .ant-table-row").allInnerTexts().catch(() => []);
console.log("PO rows:", rows.length);
for (const r of rows.slice(0, 8)) console.log("  ", r.replace(/\s+/g, " ").slice(0, 170));
await page.screenshot({ path: "/Users/animesh/Desktop/procol/test-cases/dpo-compare/walk/probe5-pos.png" }).catch(() => {});
await browser.close();
