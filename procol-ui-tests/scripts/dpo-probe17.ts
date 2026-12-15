// The newest product bulk-upload job's error sheet: what GMMCO refused in the row the run uploaded (4 Dec 2026).
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
import * as XLSX from "xlsx";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/product/bulk-upload", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(8000);
const rows = await page.evaluate(`(() => Array.from(document.querySelectorAll("tbody tr")).slice(0,3).map(tr => (tr.innerText||"").replace(/\\s+/g," ").trim()))()`);
console.log("first rows:", JSON.stringify(rows));
const btn = page.locator("tbody tr").first().getByRole("button", { name: /download excel/i });
console.log("first-row download button:", await btn.count(), "disabled:", await btn.first().isDisabled().catch(() => "?"));
const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), btn.first().click()]);
const path = await dl.path();
const wb = XLSX.read(readFileSync(path!), { type: "buffer" });
for (const n of wb.SheetNames) {
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: "" }) as unknown as string[][];
  console.log("sheet", n, "rows", aoa.length);
  for (const r of aoa.slice(0, 4)) console.log("  ", JSON.stringify(r).slice(0, 900));
}
await browser.close();
