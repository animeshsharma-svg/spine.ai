/**
 * Serial bidding run — the vendor side of the screen, as QA SER V1/V2/V3 on
 * the supplier portal (quotes.ag-ri.in), in spine's own headless browser.
 *
 *   npx tsx scripts/serial-vendor.ts login --v 1
 *       sign in on screen (email → code from the UAT code lookup), keep the
 *       session in procol-ui-tests/.auth/serial-v1.json, photograph /events
 *   npx tsx scripts/serial-vendor.ts shot --v 1 [--url /events] --out SER-BID-001-3
 *       open a page with the kept session, photograph it, print its text
 *
 * Only the three serial-run addresses. Codes are never printed.
 */
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Page } from "playwright";

import { PROCOL_TEST } from "../src/executor.js";

const ROOT = join(PROCOL_TEST, "..");
const AUTH = join(ROOT, "procol-ui-tests", ".auth");
const SHOTS = join(ROOT, "prototype", "data", "evidence", "serial", "shots");
const PORTAL = "https://quotes.ag-ri.in";
const COMPANY = 68835;

const cmd = process.argv[2];
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const v = Number(arg("v"));
if (![1, 2, 3].includes(v)) throw new Error("--v 1|2|3");
const email = `qa_ser_v${v}@example.com`;
const statePath = join(AUTH, `serial-v${v}.json`);
mkdirSync(SHOTS, { recursive: true });

async function text(page: Page): Promise<string> {
  return (await page.locator("body").innerText().catch(() => "")).replace(/\n{2,}/g, "\n").slice(0, Number(arg("chars") ?? 4000));
}

async function login(page: Page): Promise<void> {
  const { loginOtpCandidates } = await import(pathToFileURL(join(PROCOL_TEST, "src", "auth", "uatOtp.ts")).href);
  const codes: Array<{ otp: string; source?: string }> = await loginOtpCandidates({ email }, COMPANY);
  await page.goto(`${PORTAL}/login`, { waitUntil: "domcontentloaded" });
  await page.getByText(/continue with email/i).first().click({ timeout: 30_000 });
  await page.getByPlaceholder(/email/i).fill(email);
  await page.getByRole("button", { name: /send otp/i }).click();
  const box = page.getByPlaceholder(/otp/i);
  await box.waitFor({ timeout: 30_000 });
  for (const c of codes.slice(0, 4)) {
    await box.fill(c.otp);
    await page.getByRole("button", { name: /^log ?in$/i }).click();
    const left = await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 15_000 }).then(() => true, () => false);
    if (left) { console.log(`signed in as V${v} (code from ${c.source ?? "lookup"})`); return; }
  }
  throw new Error(`V${v} could not sign in with ${codes.length} looked-up codes`);
}

/** Events list → the card of this RFX → the stage tab (e.g. "RFQ-317"), if named. */
async function openEvent(page: Page, rfx: string, stage?: string): Promise<void> {
  // --url opens the event directly (an event whose evaluation is over drops off the events list)
  await page.goto(`${PORTAL}${arg("url") ?? "/events"}`, { waitUntil: "domcontentloaded" });
  if (page.url().includes("/login")) throw new Error(`V${v}'s kept session has expired — run login again`);
  if (!arg("url")) await page.getByText(rfx, { exact: true }).first().click({ timeout: 30_000 });
  await page.waitForTimeout(4000);
  // "Lot 1,Auction" walks into a lot's tab first, then its stage
  for (const name of stage?.split(",") ?? []) {
    // inside a lot the stages are buttons, not tabs
    await page.getByRole("tab", { name, exact: !!stage?.includes(",") }).first().click({ timeout: 8_000 })
      .catch(() => page.getByRole("button", { name, exact: true }).first().click({ timeout: 8_000 }))
      .catch(() => console.log(`no tab ${name}`));
    await page.waitForTimeout(3000);
  }
  const buttons = (await page.getByRole("button").allTextContents()).map((t) => t.trim()).filter(Boolean);
  const tabs = (await page.getByRole("tab").allTextContents()).map((t) => t.trim()).filter(Boolean);
  console.log(`tabs: ${tabs.join(" | ")}\nbuttons: ${[...new Set(buttons)].slice(0, 25).join(" | ")}`);
}

/** Type one price per line item (rows in sheet order) and submit the quote. */
async function quote(page: Page, prices: number[]): Promise<void> {
  await page.screenshot({ path: join(SHOTS, `${arg("out") ?? `vendor-v${v}`}-before.png`) });
  // react-data-grid: cells carry aria-colindex; the first column is a row checkbox.
  const hdr: Array<{ t: string; c: string }> = await page.evaluate(() =>
    [...document.querySelectorAll("[role='columnheader']")].map((h) => ({ t: (h as HTMLElement).innerText.replace(/\s+/g, " ").trim(), c: h.getAttribute("aria-colindex") ?? "" })),
  );
  const col = (re: RegExp) => hdr.find((h) => re.test(h.t))?.c ?? "";
  const [priceCol, qtyCol, reqCol, prodCol] = [col(/^price/i), col(/quantity available/i), col(/quantity requested/i), col(/^product$/i)];
  console.log(`columns: ${hdr.map((h) => `${h.c}:${h.t}`).join(" | ")}`);
  const rows = page.locator("[role='row']").filter({ has: page.locator("[role='gridcell']") });
  const n = await rows.count();
  let k = 0;
  for (let i = 0; i < n && k < prices.length; i++) {
    const row = rows.nth(i);
    const at = (c: string) => row.locator(`[role='gridcell'][aria-colindex='${c}']`).first();
    const firstText = (await at(prodCol).innerText().catch(() => "")).trim();
    if (!firstText) continue;
    const put = async (c: string, value: string) => {
      if (!c || prices[k] === 0) return;
      const cell = at(c);
      await cell.dblclick().catch(() => {});
      await page.waitForTimeout(300);
      const input = cell.locator("input, textarea").first();
      if (await input.count()) await input.fill(value);
      else await page.keyboard.type(value);
      await page.keyboard.press("Enter").catch(() => {});
      await page.waitForTimeout(300);
    };
    await put(priceCol, String(prices[k]));
    const have = qtyCol ? (await at(qtyCol).innerText().catch(() => "")).replace(/[^\d.]/g, "") : "x";
    if (qtyCol && !have) await put(qtyCol, reqCol ? (await at(reqCol).innerText()).replace(/[^\d.]/g, "") : "1");
    console.log(`row ${k + 1} "${firstText.slice(0, 40)}": price ${prices[k] || "not quoted"}`);
    k++;
  }
  const submit = page.getByRole("button", { name: /submit quote|submit bid|update quote|revise quote/i }).first();
  if (await submit.isDisabled().catch(() => false)) {
    // the event's terms, if any, each carry a checkbox below the sheet (not the grid's row boxes)
    const terms = page.getByText(/terms and conditions/i).first().locator("xpath=following::input[@type='checkbox']");
    for (let i = 0; i < Math.min(await terms.count().catch(() => 0), 20); i++) await terms.nth(i).check({ force: true }).catch(() => {});
    await page.waitForTimeout(800);
  }
  await page.screenshot({ path: join(SHOTS, `${arg("out") ?? `vendor-v${v}`}-filled.png`) });
  await submit.click({ timeout: 10_000 });
  await page.waitForTimeout(1500);
  const confirm = page.locator(".ant-modal-content, [role='dialog']").getByRole("button", { name: /submit|confirm|yes|proceed/i }).first();
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  const toast = await page.locator(".ant-message, .ant-notification, [class*='toast' i]").first().innerText({ timeout: 8000 }).catch(() => "");
  console.log(`after submit: ${toast.replace(/\s+/g, " ").trim() || "(no toast)"}`);
}

const clock = () => new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata" });

/** The panels a serial auction shows, as one line each: "Live Bidding …", "Upcoming Bidding 2", … */
async function panels(page: Page): Promise<string> {
  const t = await page.locator("body").innerText().catch(() => "");
  const lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.filter((l) => /(live|upcoming|ended) bidding|ends in|starting in|^\d+m : \d+s$|not allowed|bid (placed|submitted|updated)|rank/i.test(l)).slice(0, 20).join(" ¦ ");
}

/** The grid row (react-data-grid) whose Product cell contains `item`. */
async function rowOf(page: Page, item: string) {
  const hdr: Array<{ t: string; c: string }> = await page.evaluate(() =>
    [...document.querySelectorAll("[role='columnheader']")].map((h) => ({ t: (h as HTMLElement).innerText.replace(/\s+/g, " ").trim(), c: h.getAttribute("aria-colindex") ?? "" })),
  );
  const priceCol = hdr.find((h) => /^price/i.test(h.t))?.c ?? "";
  // "Name#2" picks the 2nd row with that name (the same product on two rows)
  const [, name, nth] = item.match(/^(.*?)(?:#(\d+))?$/)!;
  const row = page.locator("[role='row']").filter({ hasText: name }).nth(Number(nth ?? 1) - 1);
  return { row, price: row.locator(`[role='gridcell'][aria-colindex='${priceCol}']`).first() };
}

async function bid(page: Page, item: string, price: string): Promise<void> {
  const out = arg("out") ?? `vendor-v${v}-bid`;
  console.log(`[${clock()}] before: ${await panels(page)}`);
  await page.screenshot({ path: join(SHOTS, `${out}-before.png`) });
  const { price: cell } = await rowOf(page, item);
  await cell.dblclick({ timeout: 10_000 });
  await page.waitForTimeout(400);
  const input = cell.locator("input, textarea").first();
  if (!(await input.count())) { console.log(`[${clock()}] the price cell of "${item}" opened no input (read-only)`); return; }
  await input.fill(price);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  if (process.argv.includes("--nosubmit")) {
    // a typed but unsent price (draft): leave without pressing Revise Bid
    await page.screenshot({ path: join(SHOTS, `${out}-typed.png`) });
    console.log(`[${clock()}] typed ${price} on "${item}", not submitted: ${await panels(page)}`);
    return;
  }
  const at = arg("submitAt"); // HH:MM:SS (IST): hold the typed price until then, page left open
  if (at) {
    const [h, m, s] = at.split(":").map(Number);
    const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const target = new Date(now); target.setHours(h, m, s ?? 0, 0);
    if (target > now) await page.waitForTimeout(target.getTime() - now.getTime());
    console.log(`[${clock()}] submitting now: ${await panels(page)}`);
  }
  // The bottom bar's "Revise Bid" sends the typed prices (the ▶ left of a row is only a marker).
  const submit = page.getByRole("button", { name: /revise bid|submit bid|place bid|update bid|submit quote/i }).first();
  if (await submit.isVisible().catch(() => false)) await submit.click({ timeout: 10_000 });
  else {
    const box = await rowOf(page, item).then((r) => r.row.boundingBox());
    if (!box) throw new Error(`no row for ${item}`);
    await page.mouse.click(box.x - 28, box.y + box.height / 2);
    console.log(`[${clock()}] pressed the row's ▶ at the left of "${item}"`);
  }
  await page.waitForTimeout(1200);
  const confirm = page.locator(".ant-modal-content, [role='dialog']").getByRole("button", { name: /submit|confirm|yes|proceed/i }).first();
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  const msg = await page.locator(".ant-message-notice, .ant-notification-notice").first().innerText({ timeout: 8000 }).catch(() => "");
  console.log(`[${clock()}] bid ${price} on "${item}" → ${msg.replace(/\s+/g, " ").trim() || "(no message)"}`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: join(SHOTS, `${out}-after.png`) });
  console.log(`[${clock()}] after: ${await panels(page)}`);
}

async function tryEdit(page: Page, item: string): Promise<void> {
  const panel = arg("expand"); // "Ended Bidding" | "Upcoming Bidding"
  if (panel) {
    await page.getByText(panel).first().click({ timeout: 10_000 });
    await page.waitForTimeout(1500);
  }
  const found = await rowOf(page, item);
  // in another panel the columns sit elsewhere: find the price cell by the text it shows (e.g. "₹ 460")
  const cell = arg("celltext") ? found.row.locator("[role='gridcell']", { hasText: arg("celltext")! }).first() : found.price;
  const before = (await cell.innerText().catch(() => "")).trim();
  await cell.dblclick({ timeout: 5_000 }).catch(async (e) => { console.log(`normal double-click refused: ${String(e).split("\n").find((l) => /intercepts|not enabled|not visible|not stable/.test(l)) ?? String(e).slice(0, 100)}`); await cell.dblclick({ force: true, timeout: 5_000 }).catch(() => {}); });
  await page.waitForTimeout(500);
  const editable = (await cell.locator("input, textarea").count()) > 0;
  console.log(`[${clock()}] price cell of "${item}" (shows "${before}") editable after double-click: ${editable}`);
  await page.screenshot({ path: join(SHOTS, `${arg("out") ?? `vendor-v${v}-tryedit`}.png`) });
}

/** Keep the page open (no reload) and photograph it at each HH:MM:SS (IST). */
async function watch(page: Page, times: string[]): Promise<void> {
  for (const [i, t] of times.entries()) {
    const [h, m, s] = t.split(":").map(Number);
    const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const target = new Date(now); target.setHours(h, m, s ?? 0, 0);
    const wait = target.getTime() - now.getTime();
    if (wait > 0) await page.waitForTimeout(wait);
    await page.screenshot({ path: join(SHOTS, `${arg("out") ?? `vendor-v${v}-watch`}-${i + 1}.png`) });
    console.log(`[${clock()}] ${await panels(page)}`);
  }
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  storageState: cmd !== "login" && existsSync(statePath) ? statePath : undefined,
});
const page = await context.newPage();
try {
  if (cmd === "login") {
    await login(page);
    await context.storageState({ path: statePath });
    await page.goto(`${PORTAL}/events`, { waitUntil: "domcontentloaded" });
  } else if (cmd === "shot") {
    await page.goto(`${PORTAL}${arg("url") ?? "/events"}`, { waitUntil: "domcontentloaded" });
    if (page.url().includes("/login")) throw new Error(`V${v}'s kept session has expired — run login again`);
  } else if (cmd === "accept" || cmd === "decline") {
    // the vendor answers a pending counter offer from the auction tab
    await openEvent(page, arg("rfx")!, arg("stage"));
    await page.screenshot({ path: join(SHOTS, `${arg("out") ?? `vendor-v${v}-${cmd}`}-before.png`) });
    await page.getByRole("button", { name: cmd === "accept" ? /accept offer/i : /^decline$/i }).first().click({ timeout: 10_000 });
    await page.waitForTimeout(1500);
    const dlg = page.locator(".ant-modal-content, [role='dialog']").last();
    if (await dlg.isVisible().catch(() => false)) {
      console.log(`[${clock()}] dialog: ${(await dlg.innerText()).replace(/\s+/g, " ").slice(0, 300)}`);
      const remark = dlg.locator("textarea").first();
      if (await remark.isVisible().catch(() => false)) await remark.fill(`QA SER ${cmd} counter offer`);
      await dlg.getByRole("button", { name: /accept|decline|confirm|yes|submit|ok/i }).last().click({ timeout: 10_000 });
    }
    const msg = await page.locator(".ant-message-notice, .ant-notification-notice").first().innerText({ timeout: 8000 }).catch(() => "");
    console.log(`[${clock()}] ${cmd} → ${msg.replace(/\s+/g, " ").trim() || "(no message)"}`);
    await page.waitForTimeout(2000);
  } else if (["open", "quote", "bid", "watch", "tryedit"].includes(cmd)) {
    await openEvent(page, arg("rfx")!, arg("stage"));
    if (cmd === "quote") await quote(page, arg("prices")!.split(",").map(Number));
    if (cmd === "bid") await bid(page, arg("item")!, arg("price")!);
    if (cmd === "tryedit") await tryEdit(page, arg("item")!);
    if (cmd === "watch") await watch(page, arg("at")!.split(","));
    if (arg("eval")) console.log(`eval: ${JSON.stringify(await page.evaluate(arg("eval")!)).slice(0, 4000)}`);
  } else throw new Error(`unknown command ${cmd}`);
  await page.waitForTimeout(Number(arg("wait") ?? 5000));
  const out = arg("out") ?? `vendor-v${v}-${cmd}`;
  await page.screenshot({ path: join(SHOTS, `${out}.png`), fullPage: arg("full") === "1" });
  console.log(`url ${page.url()}\nshot ${out}.png\n--- page text ---\n${await text(page)}`);
} finally {
  await browser.close();
}
