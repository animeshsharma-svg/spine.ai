// Upload ONE made product row to GMMCO's bulk upload with candidate values and read the job's error sheet (4 Dec 2026).
// Usage: npx tsx scripts/dpo-probe19.ts '{"Plant Location":"ADRIYALA",...}'  (overrides merged over the defaults below)
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
import * as XLSX from "xlsx";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const stamp = new Date().toISOString().slice(5, 16).replace(/[-T:]/g, "");
const row: Record<string, string> = {
  "SAP Material Description": `QA DPO Probe ${stamp}`, "Long Description": "QA DPO upload probe, do not use", UOM: "ea", "Plant Location": "ADRIYALA", Activity: "Fast",
  "Storage Location": "S001 - Yard", "Profit Center": "GODAVARIKHANI-EMP - GTS02EM", "HSN/SAC Code": "84821010", "Material Type": "NON OEM/OEM",
  "Material Tax Classification": "Taxable under GST", "Allowed for Direct PO": "YES", "Category(L1)": "Consumables", "Sub Category(L2)": "Other Consumables",
  "Type of Material(L3) / Type of Service(L3)": "Stationery", "Build/Application/Composition of Material(L4) / Description of service(L4)": "QA DPO Pooja Items",
  "Shape/Structure/Class of Material(L5) / Drawing Number": "QA DPO Test", "Specifications/Dimensions of Material-Make(L6)": "QA DPO Bolt VLV0K", "Type of Supplier": "L:Procured from a local supplier",
  ...(process.argv[2] ? JSON.parse(process.argv[2]) : {}),
};
const wb = XLSX.read(readFileSync("/Users/animesh/Desktop/procol/test-cases/dpo-compare/gmmco-product-template.xlsx"), { type: "buffer" });
const ws = wb.Sheets[wb.SheetNames[0]];
const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" }) as unknown as string[][];
const headers = aoa[0].map(String);
const out = headers.map((h) => row[h] ?? "");
const missing = Object.keys(row).filter((k) => !headers.includes(k));
if (missing.length) console.log("NOT template columns:", missing);
wb.Sheets[wb.SheetNames[0]] = XLSX.utils.aoa_to_sheet([headers, out]);
const path = join(tmpdir(), `QA-DPO-probe-${stamp}.xlsx`);
const { writeFileSync } = await import("node:fs"); writeFileSync(path, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log("row:", JSON.stringify(out));
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/product/bulk-upload", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(8000);
await page.getByRole("button", { name: /new upload/i }).first().click();
await page.waitForTimeout(1500);
await page.locator("input[type='file']").first().setInputFiles(path);
await page.waitForTimeout(1500);
await page.getByRole("button", { name: /^ok$/i }).first().click();
await page.waitForTimeout(3000);
console.log("toasts:", JSON.stringify(await page.evaluate(`(() => Array.from(document.querySelectorAll(".ant-message, .ant-notification, .ant-message-notice")).map(e => (e.innerText||"").trim()).filter(Boolean))()`)).slice(0, 300));
let first = "";
for (let i = 0; i < 24; i++) {
  await page.waitForTimeout(5000);
  await page.reload({ waitUntil: "domcontentloaded" }).catch(() => {});
  await page.waitForTimeout(4000);
  first = String(await page.evaluate(`(() => { const tr = document.querySelector("tbody tr"); return tr ? (tr.innerText||"").replace(/\\s+/g," ").trim() : ""; })()`));
  if (/completed|failed/i.test(first)) break;
}
console.log("first row:", first);
const btn = page.locator("tbody tr").first().getByRole("button", { name: /download excel/i });
if (!(await btn.first().isDisabled().catch(() => true))) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 20_000 }), btn.first().click()]);
  const ewb = XLSX.read(readFileSync((await dl.path())!), { type: "buffer" });
  const e = XLSX.utils.sheet_to_json(ewb.Sheets[ewb.SheetNames[0]], { header: 1, defval: "" }) as unknown as string[][];
  for (const r of e.slice(1)) console.log("ERROR:", JSON.stringify(r[0]));
} else console.log("no error sheet (Download Excel disabled) — the row was accepted");
await browser.close();
