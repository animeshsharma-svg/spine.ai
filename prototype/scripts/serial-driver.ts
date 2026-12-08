/**
 * Serial bidding run — one long-lived headless page in spine's own browser,
 * driven step by step over a local port (127.0.0.1 only), for screens that take
 * many steps (the create screen, Convert to Auction, the auction team's draft).
 *
 *   npx tsx scripts/serial-driver.ts --state slr      (session from .auth/serial-slr.json; see serial-slr.ts login)
 *
 *   curl -s localhost:4398/goto  -d '{"url":"https://cpanel.ag-ri.in/orders"}'
 *   curl -s localhost:4398/eval  -d '{"js":"document.title"}'          (async allowed; value returned as JSON)
 *   curl -s localhost:4398/click -d '{"x":100,"y":200}' | -d '{"text":"Publish"}' | -d '{"sel":"button:has-text(\"Save\")"}'
 *   curl -s localhost:4398/type  -d '{"text":"QA SER"}'    /key -d '{"key":"Enter"}'
 *   curl -s localhost:4398/shot  -d '{"out":"SER-SLR-001-1"}'           (evidence shots folder; no out = scratch shot)
 *   curl -s localhost:4398/text  -d '{"chars":3000}'
 *
 * A pop-up (window.open) becomes the current page, as a person would follow it.
 * Never types a login: the session comes from the kept state file.
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

import { PROCOL_TEST } from "../src/executor.js";

const ROOT = join(PROCOL_TEST, "..");
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const state = join(ROOT, "procol-ui-tests", ".auth", `serial-${arg("state") ?? "slr"}.json`);
if (!existsSync(state)) throw new Error(`no kept session at ${state} — sign in first`);
const SHOTS = join(ROOT, "prototype", "data", "evidence", "serial", "shots");
const SCRATCH = arg("scratch") ?? join(ROOT, "prototype", "data", "evidence", "serial", "scratch");
mkdirSync(SCRATCH, { recursive: true });
const PORT = Number(arg("port") ?? 4398);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: state });
let page: Page = await ctx.newPage();
// /net: API calls seen since the last /netclear — url, status, ms since clear, and the body of calls matching NET_KEEP
const net: Array<{ url: string; status: number; ms: number; body?: string }> = [];
let netT0 = Date.now();
const NET_KEEP = /new_request_config|order_details|trade\/details|\/v1\/trade\/[^/?]+\?|draft/;
const watchNet = (p: Page) => p.on("response", async (r) => {
  const url = r.url();
  if (!/sec-api|\/api\//.test(url)) return;
  const row: { url: string; status: number; ms: number; body?: string } = { url: url.replace(/^https?:\/\/[^/]+/, ""), status: r.status(), ms: Date.now() - netT0 };
  if (NET_KEEP.test(url)) row.body = await r.text().catch(() => "");
  net.push(row);
});
watchNet(page);
ctx.on("page", (p) => { page = p; watchNet(p); console.log(`followed a new page: ${p.url()}`); });
let n = 0;

async function run(path: string, b: any): Promise<unknown> {
  switch (path) {
    case "/goto": await page.goto(b.url, { waitUntil: "domcontentloaded" }); await page.waitForTimeout(b.wait ?? 3000); return page.url();
    case "/eval": return page.evaluate(`(async () => { ${/\breturn\b/.test(b.js) ? b.js : `return (${b.js})`} })()`);
    case "/click":
      if (b.text) await page.getByText(b.text, { exact: !!b.exact }).nth(b.nth ?? 0).click({ timeout: b.timeout ?? 10_000 });
      else if (b.sel) await page.locator(b.sel).nth(b.nth ?? 0).click({ timeout: b.timeout ?? 10_000 });
      else await page.mouse.click(b.x, b.y, { clickCount: b.count ?? 1 });
      await page.waitForTimeout(b.wait ?? 1200);
      return "ok";
    case "/type": await page.keyboard.type(b.text, { delay: 30 }); await page.waitForTimeout(b.wait ?? 800); return "ok";
    case "/key": await page.keyboard.press(b.key); await page.waitForTimeout(b.wait ?? 800); return "ok";
    case "/wait": await page.waitForTimeout(b.ms ?? 2000); return "ok";
    case "/shot": {
      const file = b.out ? join(SHOTS, `${b.out}.png`) : join(SCRATCH, `s${++n}.png`);
      await page.screenshot({ path: file, fullPage: !!b.full });
      return file;
    }
    case "/text": return (await page.locator("body").innerText()).replace(/\n{2,}/g, "\n").slice(b.from ?? 0, (b.from ?? 0) + (b.chars ?? 3000));
    case "/url": return page.url();
    case "/delay": { // hold matching API responses back by ms (test only); {pattern:"", ms:0} clears
      await ctx.unrouteAll({ behavior: "ignoreErrors" });
      if (b.pattern) { const re = new RegExp(b.pattern); await ctx.route((u) => re.test(u.toString()), async (r) => { await new Promise((ok) => setTimeout(ok, b.ms ?? 5000)); await r.continue(); }); }
      return `delay ${b.pattern || "off"}`;
    }
    case "/netclear": net.length = 0; netT0 = Date.now(); return "cleared";
    case "/net": return net.map((n) => ({ ...n, body: n.body ? (b.full ? n.body : n.body.slice(0, b.chars ?? 300)) : undefined }));
    case "/save": await ctx.storageState({ path: state }); return "saved";
    case "/quit": await ctx.storageState({ path: state }); setTimeout(() => browser.close().then(() => process.exit(0)), 100); return "bye";
    default: throw new Error(`unknown ${path}`);
  }
}

createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", async () => {
    try {
      const out = await run(req.url ?? "", raw ? JSON.parse(raw) : {});
      res.end(typeof out === "string" ? out : JSON.stringify(out));
    } catch (e) {
      res.statusCode = 500;
      res.end(`ERR ${(e as Error).message.split("\n")[0]}`);
    }
  });
}).listen(PORT, "127.0.0.1", () => console.log(`serial driver on 127.0.0.1:${PORT} (${arg("state") ?? "slr"})`));
