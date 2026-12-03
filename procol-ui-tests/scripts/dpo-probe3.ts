// Which line items of the QA PRs are still open (tick-box visible), read-only.
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/purchase-requisitions?tab=active", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.locator("tr[data-row-key]").first().waitFor({ state: "visible", timeout: 90_000 });
await page.waitForTimeout(1500);
for (const pr of ["QADPO-PR-B", "QADPO-PR-B2", "QADPO-PR-A", "QADPO-PR-C", "QADPO-PR-D", "QADPO-PR-G"]) {
  const search = page.getByRole("button", { name: /^search/i }).first();
  await search.click().catch(() => {});
  const box = page.getByRole("textbox").filter({ visible: true }).last();
  await box.fill(pr).catch(() => {}); await page.keyboard.press("Enter"); await page.waitForTimeout(3000);
  const keys: string[] = await page.locator("tr[data-row-key]").evaluateAll((els, want) => els.filter((e) => ((e as HTMLElement).innerText ?? "").split(/\s+/).includes(want)).map((e) => e.getAttribute("data-row-key") ?? ""), pr);
  let href: string | null = null;
  for (const k of [...new Set(keys)].filter(Boolean)) { href = await page.locator(`tr[data-row-key="${k}"] a[href*='/purchase-requisitions/']`).first().getAttribute("href").catch(() => null); if (href) break; }
  console.log(`\n== ${pr}: ${href ?? "NOT FOUND"}`);
  if (!href) continue;
  await page.goto(`https://cpanel.ag-ri.in${href}`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.getByRole("button", { name: /purchase items/i }).first().waitFor({ state: "visible", timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(2500);
  console.log("  counts:", (await page.getByRole("button", { name: /^(open|in progress|completed)\s+\d+/i }).allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).join(" · "));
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
  for (const l of lines) console.log(`  ${l.box ? "[ ]" : "   "} ${l.text.slice(0, 110)}`);
  await page.goto("https://cpanel.ag-ri.in/purchase-requisitions?tab=active", { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.locator("tr[data-row-key]").first().waitFor({ state: "visible", timeout: 90_000 }).catch(() => {});
  await page.waitForTimeout(1000);
}
await browser.close();
