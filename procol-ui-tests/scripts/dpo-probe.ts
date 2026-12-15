// What the Purchase Items menu holds for a QADPO PR on GMMCO (signed in as the named buyer, read-only clicks).
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const OUT = "/Users/animesh/Desktop/procol/test-cases/dpo-compare/walk";
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
const page = await ctx.newPage();
console.log("signed in:", JSON.stringify(await signInUser(page, 47053, 20030, "Procol Support")));
await page.goto("https://cpanel.ag-ri.in/purchase-requisitions?tab=open", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.locator("tr[data-row-key]").first().waitFor({ state: "visible", timeout: 90_000 }).catch(() => console.log("no rows after 90 s"));
await page.waitForTimeout(2000);
console.log("rows on page:", await page.locator("tr[data-row-key]").count());
for (const t of (await page.locator("tr[data-row-key]").allInnerTexts()).slice(0, 4)) console.log("  first rows:", t.replace(/\s+/g, " ").slice(0, 120));
console.log("url:", page.url());
async function dumpMenu(label: string) {
  await page.waitForTimeout(1200);
  const menu = page.locator(".ant-dropdown:visible, .ant-popover:visible, [role='menu']:visible").last();
  console.log(`  ${label} menu text:`, (await menu.innerText().catch(() => "(none)")).replace(/\s+/g, " ").slice(0, 300));
  const items = menu.locator("li, [role='menuitem'], button");
  for (let i = 0; i < Math.min(await items.count(), 8); i++) {
    const it = items.nth(i); const t = (await it.innerText().catch(() => "")).replace(/\s+/g, " ").trim(); if (!t) continue;
    await it.hover({ force: true }).catch(() => {}); await page.waitForTimeout(600);
    const tip = await page.locator(".ant-tooltip:visible").last().innerText().catch(() => "");
    const dis = await it.evaluate((e) => (e as HTMLElement).getAttribute("aria-disabled") || (e as HTMLElement).className.includes("disabled") || false).catch(() => "?");
    console.log(`    item "${t}" disabled=${dis} tooltip="${tip.replace(/\s+/g, " ").slice(0, 120)}"`);
  }
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
}
for (const pr of ["QADPO-PR-B", "QADPO-PR-DUP", "QADPO-PR-BIG"]) {
  const rows = page.locator("tr[data-row-key]").filter({ hasText: pr + " " });
  const n = await rows.count();
  console.log(`\n== ${pr}: ${n} row element(s)`);
  if (!n) continue;
  const texts = await rows.allInnerTexts();
  for (const t of texts.slice(0, 6)) console.log("  row:", t.replace(/\s+/g, " ").slice(0, 140));
  // tick every line item of this PR (the frozen-column copy holds the box)
  const keys = [...new Set(await rows.evaluateAll((els) => els.map((e) => e.getAttribute("data-row-key") || "")))].filter(Boolean).slice(0, 1); // ONE line item
  for (const k of keys) {
    const box = page.locator(`tr[data-row-key="${k}"] input[type='checkbox']`).filter({ visible: true }).first();
    if (await box.count()) await box.check({ force: true }).catch(() => {});
  }
  await page.waitForTimeout(800);
  const pi = page.getByRole("button", { name: /purchase items/i }).first();
  console.log("  Purchase Items enabled:", await pi.isEnabled().catch(() => "?"), "| text:", (await pi.innerText().catch(() => "")).trim());
  await pi.click().catch((e) => console.log("  click failed:", String(e).slice(0, 100)));
  await page.waitForTimeout(1500);
  const menu = page.locator(".ant-dropdown:visible, .ant-popover:visible, [role='menu']:visible").last();
  const html = await menu.evaluate((e) => e.outerHTML).catch(() => "(no menu)");
  console.log("  menu text:", (await menu.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 300));
  console.log("  menu html:", html.replace(/\s+/g, " ").slice(0, 1800));
  await page.screenshot({ path: `${OUT}/probe-${pr}.png` }).catch(() => {});
  // hover each item to catch a tooltip
  const items = menu.locator("li, [role='menuitem'], .ant-dropdown-menu-item, button, span.ant-dropdown-menu-title-content");
  const c = await items.count();
  for (let i = 0; i < Math.min(c, 6); i++) {
    const it = items.nth(i);
    const t = (await it.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
    if (!t) continue;
    await it.hover({ force: true }).catch(() => {});
    await page.waitForTimeout(700);
    const tip = await page.locator(".ant-tooltip:visible").last().innerText().catch(() => "");
    const dis = await it.evaluate((e) => (e as HTMLElement).getAttribute("aria-disabled") || (e as HTMLElement).className.includes("disabled") || (e as HTMLButtonElement).disabled || false).catch(() => "?");
    console.log(`  item "${t}" disabled=${dis} tooltip="${tip.replace(/\s+/g, " ").slice(0, 120)}"`);
  }
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  const act = page.getByRole("button", { name: /^actions/i }).first();
  console.log("  Actions enabled:", await act.isEnabled().catch(() => "?"));
  await act.click().catch(() => {}); await dumpMenu("Actions");
  const pi2 = page.getByRole("button", { name: /purchase items/i }).first(); await pi2.click().catch(() => {}); await dumpMenu("Purchase Items (one line)");
  // untick
  for (const k of keys) { const box = page.locator(`tr[data-row-key="${k}"] input[type='checkbox']`).filter({ visible: true }).first(); if (await box.count()) await box.uncheck({ force: true }).catch(() => {}); }
  await page.waitForTimeout(500);
}
await browser.close();
