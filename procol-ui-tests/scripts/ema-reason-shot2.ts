import { openBrowser, settle, WEB, sleep } from "./aw-lib";
const DIR = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals/shots";
const paths = process.argv.slice(2);
const { browser, page } = await openBrowser({ viewport: { width: 1440, height: 900 } });
for (const [n, p] of paths.entries()) {
  await page.goto(WEB + p, { waitUntil: "domcontentloaded", timeout: 120_000 }); await settle(page, 8000);
  for (const label of [/Approval History/i, /Approvals?$/i, /History/i]) { const t = page.getByText(label).first(); if (await t.count().catch(() => 0)) { await t.click().catch(() => {}); await sleep(3000); break; } }
  const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
  const i = text.indexOf("Price is 20%");
  if (i >= 0) { await page.getByText(/Price is 20%/).first().scrollIntoViewIfNeeded().catch(() => {}); await sleep(800); }
  await page.screenshot({ path: `${DIR}/EMA-BUG-03-${n + 1}-procol-page.png` });
  console.log(p, "→", i >= 0 ? text.slice(i - 100, i + 200) : "reason not on page", "| starts:", text.slice(0, 120));
}
await browser.close();
