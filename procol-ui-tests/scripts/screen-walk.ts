/**
 * SCREEN WALK — a long-running browser a tester (or the platform) drives step by step over HTTP (18 Nov 2026,
 * In-Principle Approval on Amity: 194 cases in 3–4 hours means walking a few shared projects on screen, many cases
 * per walk, instead of one fresh project per case).
 *
 * One signed-in browser context per person, kept open between requests: "buyer" (the company's named buyer) or a
 * QA identity key / persona words ("approver_a", "Anita Rao", …) from prototype/data/qa-identities.json.
 *
 *   COMPANY_ID=55379 npx tsx scripts/screen-walk.ts            # listens on :4399
 *   curl -s localhost:4399/run -d '{"as":"buyer","steps":[{"go":"/project/<uuid>/master_qcs"},{"shot":"x"}]}'
 *
 * Steps (each answers with what it saw — nothing is judged here):
 *   {go: path}                      open a path of the console (or a full URL)
 *   {click: words, role?, within?, nth?, force?}  click by role+name, else by text ("within":"dialog" scopes to the open pop-up)
 *   {hover: words, role?}           hover, then report the visible tooltip
 *   {fill: label|placeholder, value} fill a field;  {type: text} keyboard typing;  {press: key}
 *   {editor: text}                  type into the first rich-text editor in the open pop-up / page
 *   {upload: path, within?}         set a file on the first file input
 *   {wait: ms}                      pause;  {shot: name} screenshot (path returned)
 *   {text: "page"|"dialog"}         visible text (trimmed);  {buttons: true} buttons with enabled/disabled
 *   {toasts: true}                  messages on screen;  {url: true} where the tab is
 *   {eval: js}                      DEBUG ONLY — read something off the page
 * Never prints a token or login code.
 */
import { createServer } from "node:http";
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type BrowserContext, type Page, type Locator } from "@playwright/test";

import { CONFIG } from "../src/config.js";
import { loginAsCompany, signInUser } from "../src/db/dbLogin.js";
import { identityFor } from "../src/db/identities.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "evidence", "ipa-walk");
mkdirSync(OUT, { recursive: true });
const COMPANY = Number(process.env.COMPANY_ID);
const PORT = Number(process.env.WALK_PORT ?? 4399);
const APP = CONFIG.appUrl.replace(/\/$/, "");

let browser: Browser;
const people = new Map<string, { ctx: BrowserContext; page: Page; who: string }>();

async function personPage(as: string): Promise<{ page: Page; who: string }> {
  const key = as.trim().toLowerCase();
  const have = people.get(key);
  if (have && !have.page.isClosed()) return have;
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 950 } });
  const page = await ctx.newPage();
  let who = "buyer";
  if (key === "buyer") {
    await loginAsCompany(page, COMPANY);
  } else {
    const id = identityFor(COMPANY, as);
    if (!id) throw new Error(`no QA identity for "${as}"`);
    who = id.name;
    await signInUser(page, COMPANY, id.userId, id.name);
  }
  const p = { ctx, page, who };
  people.set(key, p);
  return p;
}

const rx = (s: string, exact = false) => new RegExp(exact ? `^\\s*${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$` : s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
const DIALOG = ".ant-modal-wrap:not([style*='display: none']) .ant-modal-content, .ant-drawer-open .ant-drawer-content, [role='dialog']";

function scope(page: Page, within?: string): Page | Locator {
  if (within === "dialog") return page.locator(DIALOG).filter({ visible: true }).last();
  if (within) return page.locator(within).filter({ visible: true }).first();
  return page;
}

async function find(page: Page, s: any): Promise<Locator> {
  const root = scope(page, s.within);
  const words: string = s.click ?? s.hover;
  const tries: Locator[] = [];
  if (s.role) tries.push(root.getByRole(s.role, { name: rx(words, !!s.exact) }));
  else {
    for (const role of ["button", "tab", "link", "menuitem", "radio", "checkbox", "option"] as const) tries.push(root.getByRole(role, { name: rx(words, !!s.exact) }));
    tries.push(root.getByText(rx(words, !!s.exact)));
  }
  for (const t of tries) {
    const vis = t.filter({ visible: true });
    const n = await vis.count().catch(() => 0);
    if (n) return vis.nth(Math.min(s.nth ?? 0, n - 1));
  }
  throw new Error(`not on screen: "${words}"${s.within ? ` (within ${s.within})` : ""}`);
}

async function tooltip(page: Page): Promise<string> {
  await page.waitForTimeout(700);
  return ((await page.locator(".ant-tooltip:not(.ant-tooltip-hidden) .ant-tooltip-inner, .ant-popover:not(.ant-popover-hidden) .ant-popover-inner").filter({ visible: true }).allInnerTexts().catch(() => [])) as string[])
    .map((t) => t.trim()).filter(Boolean).join(" | ");
}

async function step(page: Page, s: any): Promise<any> {
  if (s.go) {
    const url = /^https?:/.test(s.go) ? s.go : `${APP}${s.go.startsWith("/") ? "" : "/"}${s.go}`;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(s.settle ?? 2500);
    return { go: new URL(page.url()).pathname + new URL(page.url()).search };
  }
  if (s.click) {
    const el = await find(page, s);
    await el.scrollIntoViewIfNeeded({ timeout: 3_000 }).catch(() => {});
    const disabled = await el.isDisabled().catch(() => false);
    if (disabled && !s.force) return { click: s.click, disabled: true };
    await el.click({ timeout: 8_000, force: !!s.force });
    await page.waitForTimeout(s.settle ?? 1200);
    return { click: s.click, ok: true };
  }
  if (s.hover) {
    const el = await find(page, s);
    await el.scrollIntoViewIfNeeded({ timeout: 3_000 }).catch(() => {});
    // a disabled antd button sits in a span wrapper that owns the tooltip
    await el.hover({ force: true, timeout: 5_000 }).catch(() => {});
    let tip = await tooltip(page);
    if (!tip) {
      await el.locator("xpath=..").hover({ force: true, timeout: 3_000 }).catch(() => {});
      tip = await tooltip(page);
    }
    return { hover: s.hover, tooltip: tip, disabled: await el.isDisabled().catch(() => false) };
  }
  if (s.fill !== undefined) {
    const root = scope(page, s.within);
    const cands = [root.getByLabel(rx(s.fill)), root.getByPlaceholder(rx(s.fill)), root.getByRole("textbox", { name: rx(s.fill) })];
    for (const c of cands) {
      const v = c.filter({ visible: true });
      if (await v.count().catch(() => 0)) {
        await v.first().fill(String(s.value), { timeout: 5_000 });
        return { fill: s.fill, ok: true };
      }
    }
    throw new Error(`no field "${s.fill}"`);
  }
  if (s.editor !== undefined) {
    const root = scope(page, s.within ?? "dialog");
    const ed = root.locator("[contenteditable='true'], .ql-editor, textarea").filter({ visible: true }).first();
    await ed.click({ timeout: 5_000 });
    await page.keyboard.type(String(s.editor));
    return { editor: true };
  }
  if (s.type !== undefined) {
    await page.keyboard.type(String(s.type));
    return { type: true };
  }
  if (s.press) {
    await page.keyboard.press(s.press);
    await page.waitForTimeout(600);
    return { press: s.press };
  }
  if (s.upload) {
    const root = scope(page, s.within);
    await root.locator("input[type='file']").first().setInputFiles(s.upload);
    await page.waitForTimeout(2500);
    return { upload: true };
  }
  if (s.wait) {
    await page.waitForTimeout(Number(s.wait));
    return { wait: s.wait };
  }
  if (s.shot) {
    const file = join(OUT, `${s.shot}.png`);
    await page.screenshot({ path: file, fullPage: !!s.full });
    return { shot: file };
  }
  if (s.text) {
    const root = s.text === "dialog" ? page.locator(DIALOG).filter({ visible: true }).last() : page.locator("body");
    const t = ((await root.innerText({ timeout: 5_000 }).catch(() => "")) || "").replace(/\n{2,}/g, "\n").trim();
    return { text: t.slice(0, s.max ?? 4000) };
  }
  if (s.buttons) {
    const root = scope(page, s.within);
    const bs = root.getByRole("button").filter({ visible: true });
    const out: string[] = [];
    for (let i = 0; i < Math.min(await bs.count(), 80); i++) {
      const b = bs.nth(i);
      const name = ((await b.innerText().catch(() => "")) || (await b.getAttribute("aria-label").catch(() => "")) || "").replace(/\s+/g, " ").trim();
      if (name) out.push(`${name}${(await b.isDisabled().catch(() => false)) ? " [disabled]" : ""}`);
    }
    return { buttons: out };
  }
  if (s.toasts) {
    await page.waitForTimeout(s.wait ?? 0);
    return { toasts: (await page.locator(".ant-message-notice, .ant-notification-notice, .ant-form-item-explain, .ant-form-explain").filter({ visible: true }).allInnerTexts().catch(() => [])).map((t) => t.trim()).filter(Boolean) };
  }
  if (s.url) return { url: page.url() };
  if (s.eval) return { eval: await page.evaluate(s.eval).catch((e) => `error: ${(e as Error).message}`) };
  if (s.close) {
    const p = people.get(String(s.close).toLowerCase());
    await p?.ctx.close().catch(() => {});
    people.delete(String(s.close).toLowerCase());
    return { closed: s.close };
  }
  throw new Error(`unknown step ${JSON.stringify(s)}`);
}

browser = await chromium.launch({ headless: process.env.WALK_HEADED !== "1" });
createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", async () => {
    const out: any[] = [];
    try {
      const { as = "buyer", steps = [] } = JSON.parse(body || "{}");
      const { page, who } = await personPage(as);
      out.push({ as: who });
      for (const s of steps) {
        try {
          out.push(await step(page, s));
        } catch (e) {
          out.push({ step: s, error: (e as Error).message.split("\n")[0] });
          if (!s.soft) break;
        }
      }
    } catch (e) {
      out.push({ error: (e as Error).message.split("\n")[0] });
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(out, null, 1));
  });
}).listen(PORT, () => console.log(`screen-walk on :${PORT} for company ${COMPANY} (${APP})`));
