// PO amendment testing (M3M NOIDA): do a list of screen steps as the buyer (support login, live session — no code typed)
// and photograph each one. Steps come from a JSON file or inline JSON:
//   npx tsx scripts/poa/poa-do.ts <steps.json | '[...]'> <evidence prefix, e.g. ../prototype/data/evidence/poa-ti/STD-001>
// Step shapes:
//   {"go": "/purchase-order-flexi"}                          open a page (path or full URL)
//   {"click": "Amend"}                                         click the first visible element whose text is exactly this
//   {"clickHas": "Start Awarding"}                             …whose text contains this
//   {"clickRole": "button", "name": "Submit"}                  by role and accessible name (exact)
//   {"clickSel": "css selector"}                               by CSS selector (first visible)
//   {"fill": "placeholder or label text", "value": "60"}       type into the input found by placeholder, label or aria-label
//   {"fillSel": "css", "value": "x"}                           type into the input found by CSS
//   {"press": "Enter"}                                         a key
//   {"wait": 3000}                                             milliseconds
//   {"shot": "name"}                                           screenshot <prefix>-<name>.png (full page with "full": true)
//   {"texts": true}                                            print the page's visible buttons, tabs and toasts
//   {"dump": "css"}                                            print the text of every element that matches
//   {"stopIf": "text"}                                         stop the run here if this text is on the page
// Every step prints what happened; toasts (the app's messages) are printed after each click; the console's API calls
// that did not answer 2xx are printed with their reply's message. Nothing secret is printed.
import { chromium, Page } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { openConsoleAs } from "./consoleSession.js";

const [stepsArg, prefix, ...rest] = process.argv.slice(2);
const steps: any[] = stepsArg.trim().startsWith("[") ? JSON.parse(stepsArg) : JSON.parse(readFileSync(stepsArg, "utf8"));
const company = Number(rest.includes("--company") ? rest[rest.indexOf("--company") + 1] : 43569);
const user = Number(rest.includes("--user") ? rest[rest.indexOf("--user") + 1] : 20454);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
const page = await ctx.newPage();
const calls: Array<{ at: number; method: string; status: number; url: string; body?: string; req?: string }> = [];
page.on("response", async (r) => {
  const u = r.url();
  if (!/sec-api\.ag-ri\.in/.test(u)) return;
  const method = r.request().method();
  const entry: any = { at: Date.now(), method, status: r.status(), url: u.replace(/^https:\/\/sec-api\.ag-ri\.in\/api/, "") };
  if (method !== "GET" || r.status() >= 300 || /master|qcs|proposal|award/i.test(u)) {
    entry.body = (await r.text().catch(() => "")).slice(0, 600);
    entry.req = (r.request().postData() ?? "").slice(0, 600);
  }
  calls.push(entry);
});
// POA_CONSOLE=1: also print the page's console errors and uncaught errors (to see why a click does nothing)
if (process.env.POA_CONSOLE === "1") {
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log(`   console ${m.type()}: ${m.text().slice(0, 300)}`); });
  page.on("pageerror", (e) => console.log(`   page error: ${String(e?.message ?? e).slice(0, 400)}`));
}
// --vendor <session file>: open the VENDOR portal (quotes.ag-ri.in) as one of our QA test vendors, with the session
// _vsession.ts saved (nothing is typed into the login page, nothing secret printed); relative "go" paths then use the portal.
const vendorFile = rest.includes("--vendor") ? rest[rest.indexOf("--vendor") + 1] : "";
const BASE = vendorFile ? "https://quotes.ag-ri.in" : "https://cpanel.ag-ri.in";
if (vendorFile) {
  const vs = JSON.parse(readFileSync(vendorFile, "utf8"));
  await page.addInitScript((d: any) => {
    try {
      if (!location.hostname.startsWith("quotes.")) return;
      localStorage.setItem("procol_web_token", JSON.stringify(d.session)); // the portal's app reads this key as a JSON string
      localStorage.setItem("procol_access_token", d.session); // its library chunk reads this one as a plain string
      localStorage.setItem("procol_web_user_profile", JSON.stringify(d.user));
      localStorage.setItem("procol_login_validity", JSON.stringify(Math.floor(Date.now() / 1000)));
    } catch { /* ignore */ }
  }, { session: vs.session, user: vs.user });
  console.log(`vendor portal as ${vs.user?.first_name ?? "?"} of ${vs.user?.company?.name ?? "?"}`);
} else {
  const who = await openConsoleAs(page, company, user);
  console.log(`signed in from the live session of user ${who.userId} (${who.profileName}) on ${who.company}`);
}

async function toasts(p: Page): Promise<string[]> {
  return p.locator('[class*="toast" i]:visible, [role="alert"]:visible, [class*="notification-notice" i]:visible, [class*="Toastify" i] :visible, [class*="message-notice" i]:visible')
    .evaluateAll((els) => [...new Set(els.map((e) => (e.textContent || "").trim()).filter((t) => t && t.length < 400))]).catch(() => []);
}
async function dismissPopups(p: Page) {
  for (const t of [/^not now$/i, /^got it$/i]) {
    const b = p.getByRole("button", { name: t }).first();
    if (await b.isVisible().catch(() => false)) await b.click().catch(() => {});
  }
}
let n = 0;
let last = Date.now();
const log: string[] = [];
const out = (s: string) => { console.log(s); log.push(s); };
for (const s of steps) {
  n++;
  const t0 = Date.now();
  try {
    if (s.go) {
      await page.goto(s.go.startsWith("http") ? s.go : `${BASE}${s.go}`, { waitUntil: "domcontentloaded", timeout: Number(process.env.POA_GOTO_MS ?? 90000) });
      await page.waitForLoadState("networkidle", { timeout: 25_000 }).catch(() => {});
      await page.waitForTimeout(s.wait ?? 3500);
      await dismissPopups(page);
      out(`${n}. opened ${page.url()}`);
    } else if (s.download) {
      // {"download": {"clickHas": "Download Report"} | {"clickSel": "..."}, "save": "/path/file.xlsx"} — click and keep the file the app gives
      const d = s.download;
      const loc = d.clickSel ? page.locator(`${d.clickSel}:visible`).nth(d.nth ?? 0)
        : d.clickHas ? page.getByText(d.clickHas).locator("visible=true").nth(d.nth ?? 0)
        : page.getByText(d.click, { exact: true }).locator("visible=true").nth(d.nth ?? 0);
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: s.timeout ?? 90_000 }), loc.click()]);
      const path = s.save ?? `${prefix}-${dl.suggestedFilename()}`;
      await dl.saveAs(path);
      out(`${n}. downloaded "${dl.suggestedFilename()}" → ${path}`);
    } else if (s.upload) {
      // {"upload": "input[type=file] css", "file": "/path/file.xlsx"} — give a file to a file input (no file picker)
      await page.locator(s.upload).nth(s.nth ?? 0).setInputFiles(s.file);
      await page.waitForTimeout(s.wait ?? 3000);
      const t = await toasts(page);
      out(`${n}. uploaded ${s.file}${t.length ? ` — the app says: ${t.join(" | ")}` : ""}`);
    } else if (s.click || s.clickHas || s.clickRole || s.clickSel) {
      await dismissPopups(page);
      const loc = s.clickSel ? page.locator(`${s.clickSel}:visible`).nth(s.nth ?? 0)
        : s.clickRole ? page.getByRole(s.clickRole, { name: s.name, exact: s.exact ?? true }).nth(s.nth ?? 0)
        : s.click ? page.getByText(s.click, { exact: true }).locator("visible=true").nth(s.nth ?? 0)
        : page.getByText(s.clickHas).locator("visible=true").nth(s.nth ?? 0);
      await loc.click({ timeout: s.timeout ?? 10_000 });
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      await page.waitForTimeout(s.wait ?? 2000);
      const t = await toasts(page);
      out(`${n}. clicked ${JSON.stringify(s.click ?? s.clickHas ?? s.name ?? s.clickSel)}${t.length ? ` — the app says: ${t.join(" | ")}` : ""}`);
    } else if (s.fill || s.fillSel) {
      const loc = s.fillSel ? page.locator(`${s.fillSel}:visible`).nth(s.nth ?? 0)
        : page.getByPlaceholder(s.fill).or(page.getByLabel(s.fill)).locator("visible=true").nth(s.nth ?? 0);
      await loc.click({ timeout: 8000 }).catch(() => {});
      await loc.fill(String(s.value), { timeout: 8000 });
      await page.waitForTimeout(s.wait ?? 800);
      out(`${n}. typed "${s.value}" into ${JSON.stringify(s.fill ?? s.fillSel)}`);
    } else if (s.rowCell) {
      // {"rowCell": "Tax Code", "x": 400} — click the value cell on the row whose label reads exactly this (PO form grid)
      const lab = page.locator(`xpath=//span[normalize-space(text())="${s.rowCell}"]`).nth(s.nth ?? 0);
      await lab.scrollIntoViewIfNeeded().catch(() => {});
      const b = await lab.boundingBox();
      if (!b) throw new Error(`row "${s.rowCell}" not found`);
      await page.mouse.click(s.x ?? 400, b.y + b.height / 2);
      if (s.wait) await page.waitForTimeout(s.wait);
      out(`${n}. clicked the value cell of "${s.rowCell}"`);
    } else if (s.xy) {
      // {"xy": [x, y]} — click at a point of the page (grids drawn without inputs, e.g. the PO form)
      await page.mouse.click(s.xy[0], s.xy[1], s.double ? { clickCount: 2 } : {});
      if (s.wait) await page.waitForTimeout(s.wait);
      out(`${n}. clicked at ${s.xy.join(",")}`);
    } else if (s.type !== undefined) {
      await page.keyboard.type(String(s.type), { delay: 40 });
      await page.waitForTimeout(s.wait ?? 1500);
      out(`${n}. typed "${s.type}"`);
    } else if (s.press) {
      await page.keyboard.press(s.press);
      await page.waitForTimeout(s.wait ?? 1200);
      out(`${n}. pressed ${s.press}`);
    } else if (s.wait) {
      await page.waitForTimeout(s.wait);
      out(`${n}. waited ${s.wait} ms`);
    } else if (s.shot) {
      await dismissPopups(page);
      const file = `${prefix}-${s.shot}.png`;
      await page.screenshot({ path: file, fullPage: !!s.full });
      out(`${n}. screenshot ${file}`);
    } else if (s.texts) {
      const texts = await page.locator("button:visible, [role=button]:visible, [role=tab]:visible, [role=menuitem]:visible, a:visible").evaluateAll((els) => [...new Set(els.map((e) => (e.textContent || "").trim()).filter((t) => t && t.length < 50))]);
      out(`${n}. on screen: ${texts.slice(0, 120).join(" | ")}`);
      const t = await toasts(page);
      if (t.length) out(`   messages: ${t.join(" | ")}`);
    } else if (s.dump) {
      const texts = await page.locator(`${s.dump}`).evaluateAll((els) => els.map((e) => (e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean));
      out(`${n}. ${s.dump}: ${texts.slice(0, s.max ?? 40).join(" ¦ ")}`);
    } else if (s.cell) {
      // a Procol sheet cell: {"cell": "price", "row": 0, "value": "10", "within": ".MuiDrawer-paper"} (row 0 = first line)
      const scope = s.within ? page.locator(`${s.within}:visible`).last() : page;
      const cell = scope.locator(`[data-testid="sheet-cell-${(s.row ?? 0) + 1}-${s.cell}"]`).first();
      await cell.scrollIntoViewIfNeeded().catch(() => {});
      await cell.click({ timeout: 8000 });
      await page.waitForTimeout(250);
      const input = cell.locator("input, textarea").first();
      if (await input.isVisible().catch(() => false)) await input.fill(String(s.value));
      else {
        await cell.dblclick({ timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(250);
        const inp = cell.locator("input, textarea").first();
        if (await inp.isVisible().catch(() => false)) await inp.fill(String(s.value));
        else await page.keyboard.type(String(s.value));
      }
      await page.keyboard.press(s.commit ?? "Enter");
      await page.waitForTimeout(s.wait ?? 700);
      const shown = (await cell.textContent().catch(() => "")) ?? "";
      out(`${n}. typed "${s.value}" into the ${s.cell} cell of line ${(s.row ?? 0) + 1} — the cell shows "${shown.trim()}"`);
    } else if (s.scrollX !== undefined) {
      // {"scrollX": 1200, "at": [800, 400]} — wheel the grid under that point sideways (wide sheets hide right-hand columns)
      const [x, y] = s.at ?? [800, 400];
      await page.mouse.move(x, y);
      await page.mouse.wheel(Number(s.scrollX), 0);
      await page.waitForTimeout(s.wait ?? 1200);
      out(`${n}. scrolled sideways ${s.scrollX}px at ${x},${y}`);
    } else if (s.scroll !== undefined) {
      // {"scroll": 1500, "at": [800, 600]} — wheel the page (or the grid under that point) down by that many pixels
      const [x, y] = s.at ?? [800, 600];
      await page.mouse.move(x, y);
      await page.mouse.wheel(0, Number(s.scroll));
      await page.waitForTimeout(s.wait ?? 1200);
      out(`${n}. scrolled ${s.scroll}px at ${x},${y}`);
    } else if (s.html) {
      const h = await page.locator(s.html).nth(s.nth ?? 0).evaluate((e) => e.outerHTML).catch((e) => `none: ${e}`);
      out(`${n}. html of ${s.html}: ${String(h).replace(/\s+/g, " ").slice(0, s.max ?? 3000)}`);
    } else if (s.calls) {
      const re = new RegExp(s.calls, "i");
      for (const c of calls.filter((c) => re.test(c.url)).slice(-25)) out(`   call ${c.method} ${c.status} ${c.url.slice(0, 160)}`);
    } else if (s.stopIf) {
      if (await page.getByText(s.stopIf).first().isVisible().catch(() => false)) { out(`${n}. "${s.stopIf}" is on the page — stopping`); break; }
      out(`${n}. "${s.stopIf}" not on the page — going on`);
    }
  } catch (e) {
    out(`${n}. FAILED ${JSON.stringify(s)}: ${String((e as Error).message).split("\n")[0].slice(0, 200)}`);
    await page.screenshot({ path: `${prefix}-failed-${n}.png` }).catch(() => {});
    if (!s.optional) break;
  }
  const bad = calls.filter((c) => c.at >= last && (c.status >= 300 || c.method !== "GET"));
  for (const c of bad) out(`   API ${c.method} ${c.status} ${c.url.slice(0, 120)}${c.status >= 300 ? ` → ${c.body?.replace(/\s+/g, " ").slice(0, 300)}` : ""}`);
  last = Date.now();
  void t0;
}
writeFileSync(`${prefix}-log.json`, JSON.stringify({ steps, log, calls: calls.filter((c) => c.method !== "GET" || c.status >= 300) }, null, 1));
await browser.close();
