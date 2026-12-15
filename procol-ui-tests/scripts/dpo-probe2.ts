// The PR DETAILS page of a QADPO PR: where Create PO lives (Purchase Items? Actions?), signed in as the named buyer.
import { chromium } from "playwright";
import { signInUser } from "../src/db/dbLogin.js";
const OUT = "/Users/animesh/Desktop/procol/test-cases/dpo-compare/walk";
const browser = await chromium.launch({ headless: true });
const page = await browser.newContext({ viewport: { width: 1500, height: 950 } }).then((c) => c.newPage());
console.log("signed in:", (await signInUser(page, 47053, 20030, "Procol Support")).how);
await page.goto("https://cpanel.ag-ri.in/purchase-requisitions?tab=open", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.locator("tr[data-row-key]").first().waitFor({ state: "visible", timeout: 90_000 });
await page.waitForTimeout(1500);
async function dumpMenu(label: string) {
  await page.waitForTimeout(1200);
  const menu = page.locator(".ant-dropdown:visible, .ant-popover:visible, [role='menu']:visible").last();
  console.log(`  ${label} menu:`, (await menu.innerText().catch(() => "(none)")).replace(/\s+/g, " ").slice(0, 300));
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
for (const [pr, href] of [["QADPO-PR-DUP", "/purchase-requisitions/RGRRWEQ="]] as const) {
  console.log(`\n== ${pr} details page`);
  await page.goto(`https://cpanel.ag-ri.in${href}`, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForTimeout(8000);
  console.log("  url:", page.url());
  console.log("  buttons:", (await page.getByRole("button").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 30).join(" · "));
  console.log("  headings:", (await page.locator("h1,h2,h3,h4").allInnerTexts()).map((t) => t.trim()).filter(Boolean).slice(0, 10).join(" · "));
  console.log("  create po text anywhere:", await page.getByText(/create po/i).count());
  const boxes = page.locator("input[type='checkbox']").filter({ visible: true });
  console.log("  tick-boxes:", await boxes.count());
  if (await boxes.count() > 1) await boxes.nth(1).check({ force: true }).catch(() => {}); else if (await boxes.count()) await boxes.first().check({ force: true }).catch(() => {});
  await page.waitForTimeout(800);
  console.log("  buttons after tick:", (await page.getByRole("button").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 30).join(" · "));
  await page.screenshot({ path: `${OUT}/probe2-${pr}-details.png` }).catch(() => {});
  for (const name of [/purchase items/i, /^actions/i, /create po/i]) {
    const b = page.getByRole("button", { name }).first();
    if (!(await b.count())) { console.log(`  no button ${name}`); continue; }
    console.log(`  button ${name}: enabled=${await b.isEnabled().catch(() => "?")} text="${(await b.innerText().catch(() => "")).trim()}"`);
    await b.hover().catch(() => {}); await page.waitForTimeout(500);
    const tip = await page.locator(".ant-tooltip:visible").last().innerText().catch(() => ""); if (tip) console.log(`    tooltip: ${tip.replace(/\s+/g, " ").slice(0, 120)}`);
    if (await b.isEnabled().catch(() => false)) { await b.click().catch(() => {}); await dumpMenu(String(name)); }
  }
}
await browser.close();
