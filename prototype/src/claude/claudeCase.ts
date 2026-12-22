/**
 * THE AGENT RUNS A CASE (16 Dec 2026) — the engine behind every browser case (Home's quick check and run, the regression
 * suite, test sheets) when Claude Code is available. The screens do not change and do not name it.
 *
 * - One headless Claude Code session per case (claude -p on this Mac's Claude plan sign-in — never an API key), with
 *   spine's tools (procol + spine MCP servers: our own records only, settings switched and put back, sign-in by session
 *   reuse, nothing typed) and a Playwright MCP browser.
 * - The browser is a Chrome spine starts itself with a debugging port: the agent drives it through Playwright MCP
 *   (--cdp-endpoint) and spine watches the same Chrome and sends its screen to the page as live frames (~1 a second),
 *   so the tester sees every click as it happens. "Playwright view" on = the Chrome window is shown on the Mac too.
 * - The agent says in plain English what it is about to do and what it saw; those sentences go to the page as they
 *   come (lines starting "» ", which Home shows word for word).
 * - Its JSON result becomes the runner's own case result (status, why, steps with outcomes, a bug when it found one).
 * Switch off with SPINE_EXECUTOR=builtin; when Claude Code is not installed or not signed in, the built-in runner runs.
 */
import { accountSignedIn, activeAccount, claudeEnv, effortArgs, LIMIT_RE, switchToNextAccount } from "./account.js";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { commonStepsPrompt, saveFastWay } from "../checks/commonSteps.js";
import { extractRecordings, saveRecording } from "./recordings.js";
import { chromium, type Browser } from "playwright-core";
import type { SheetCase } from "../checks/sheetCases.js";
import { correctionWords } from "./stepCorrections.js";
import { toolServers, toolServersMissing } from "./toolServers.js";

const PROTO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RCA = resolve(PROTO, "..");
// .mcp.json + the skills; this checkout unless set (19 Dec 2026: it named Animesh's laptop, so the engine was off on every other Mac)
const PROJECT = process.env.SPINE_AGENTS_PROJECT ?? RCA;
const CHROME = process.env.SPINE_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SCHEMA = join(RCA, "agents", "headless", "case-result.schema.json");
/** the one file runs may upload when a form wants a document (22 Dec: "supporting docs are required, how will u attach?") */
const TEST_DOC = join(PROTO, "data", "fixtures", "test-docs", "Test-Supporting-Document.pdf");
const EVID = join(PROTO, "data", "evidence");

/** Is the agent engine usable here? (installed, the active Claude account signed in with a plan, not switched off) */
export function agentEngine(): { ok: boolean; why: string } {
  if (process.env.SPINE_EXECUTOR === "builtin") return { ok: false, why: "switched off (SPINE_EXECUTOR=builtin)" };
  if (!existsSync(join(PROJECT, ".mcp.json")) || !existsSync(SCHEMA)) return { ok: false, why: "the agent set-up is not on this computer" };
  const missing = toolServersMissing();
  if (missing) return { ok: false, why: missing };
  const a = accountSignedIn();
  return a.ok ? { ok: true, why: `signed in (${activeAccount()}${a.org ? ` · ${a.org}` : ""})` } : { ok: false, why: "not signed in — run `claude auth login` (or agents/headless/add-account.sh) in a terminal and start spine from there" };
}


/** Ask a session that ran out of turns / time for its result, from what it already did — no tools, one answer, 2 minutes. */
function salvageVerdict(sessionId: string, env: NodeJS.ProcessEnv): Promise<any | null> {
  return new Promise((done) => {
    const args = ["-p", "You are out of time. Do NOT call any tool. Return the result JSON now, from what you actually did and saw in this session: each written step with what was done and seen (a step you did not reach: ok false, how \"skipped\"), the status that the evidence supports (Couldn't Tell when the expected result was never reached), the cause letter, and your questions.",
      "--resume", sessionId, "--output-format", "json", "--json-schema", readFileSync(SCHEMA, "utf8"), "--max-turns", "3", "--permission-mode", "dontAsk", "--strict-mcp-config",
      "--disallowedTools", "Bash", "Write", "Edit", "Read", "Grep", "Glob", "NotebookEdit", "WebFetch", "WebSearch"];
    let o = "";
    const c = spawn("claude", args, { cwd: PROJECT, env, stdio: ["ignore", "pipe", "ignore"] });
    const t = setTimeout(() => { try { c.kill("SIGTERM"); } catch { /* gone */ } }, 120_000);
    c.stdout.on("data", (b) => (o += b));
    const end = () => { clearTimeout(t); try { const j = JSON.parse(o); done(j?.structured_output ?? null); } catch { done(null); } };
    c.on("close", end); c.on("error", () => { clearTimeout(t); done(null); });
  });
}

type Verdict = "Pass" | "Fail" | "Partly checked" | "Couldn't tell" | "Not run";
const VERDICT: Record<string, Verdict> = { Pass: "Pass", Fail: "Fail", Observation: "Partly checked", "Couldn't Tell": "Couldn't tell", Blocked: "Couldn't tell", "Not Run": "Not run" };
const tick = () => new Date().toTimeString().slice(0, 8);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** a Chrome with a debugging port, in a fresh profile; resolves its CDP address */
async function startChrome(visible: boolean): Promise<{ proc: ChildProcess; endpoint: string; dir: string }> {
  const dir = mkdtempSync(join(tmpdir(), "spine-agent-chrome-"));
  const args = [`--user-data-dir=${dir}`, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--disable-features=Translate", "--window-size=1440,900", ...(visible ? [] : ["--headless=new"]), "about:blank"];
  const proc = spawn(CHROME, args, { stdio: "ignore", detached: false });
  const portFile = join(dir, "DevToolsActivePort");
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  if (!existsSync(portFile)) { try { proc.kill(); } catch { /* gone */ } throw new Error("Chrome did not start"); }
  const port = readFileSync(portFile, "utf8").split("\n")[0].trim();
  return { proc, endpoint: `http://127.0.0.1:${port}`, dir };
}

/**
 * ONE CHROME PER RUN (21 Dec 2026, Aanya: "for every testcase to run you're logging in again and again"). A run's cases
 * share one Chrome (key = the sheet run id): the first case signs in the buyer and the vendor, the next ones find the
 * browser already signed in. A case that ended without a result (frozen, stopped) closes it, so the next try starts
 * clean; the run closes it at its end (closeAgentBrowser), and an idle one closes itself after 20 minutes.
 */
type Shared = { chrome: { proc: ChildProcess; endpoint: string; dir: string }; idle?: NodeJS.Timeout };
const shared = new Map<string, Shared>();
async function chromeFor(key: string | undefined, visible: boolean): Promise<{ chrome: Shared["chrome"]; reused: boolean }> {
  const had = key ? shared.get(key) : undefined;
  if (had && had.chrome.proc.exitCode === null && !had.chrome.proc.killed) { clearTimeout(had.idle); return { chrome: had.chrome, reused: true }; }
  const chrome = await startChrome(visible);
  if (key) shared.set(key, { chrome });
  return { chrome, reused: false };
}
function closeChrome(chrome: Shared["chrome"]): void {
  try { chrome.proc.kill(); } catch { /* gone */ }
  setTimeout(() => { try { rmSync(chrome.dir, { recursive: true, force: true }); } catch { /* best effort */ } }, 2_000);
}
/** the run is over (or its browser went bad): close its shared Chrome */
export function closeAgentBrowser(key: string): void {
  const s = shared.get(key);
  if (!s) return;
  shared.delete(key); clearTimeout(s.idle);
  closeChrome(s.chrome);
}
function parkChrome(key: string): void {
  const s = shared.get(key);
  if (s) { clearTimeout(s.idle); s.idle = setTimeout(() => closeAgentBrowser(key), 20 * 60_000); }
}

// the server stopping (a restart) closes the shared Chromes too — they outlived it before (21 Dec: 4 left running)
for (const sig of ["SIGTERM", "SIGINT"] as const) process.once(sig, () => { for (const k of [...shared.keys()]) { const c = shared.get(k)!.chrome; try { c.proc.kill(); } catch { /* gone */ } try { rmSync(c.dir, { recursive: true, force: true }); } catch { /* best effort */ } } process.exit(0); });

/** the vendor that signs in for vendor-side steps on this client (agents/approved-vendors.json — its Internal Procol Vendor) */
function vendorFor(company: number): { vendorCompany: number; vendorName: string } | null {
  try {
    const a = (JSON.parse(readFileSync(join(RCA, "agents", "approved-vendors.json"), "utf8")).approved ?? []).find((x: any) => Number(x.buyer) === company);
    return a ? { vendorCompany: Number(a.vendorCompany), vendorName: String(a.vendorName) } : null;
  } catch { return null; }
}

/**
 * TAKE CONTROL of the agent's browser (21 Dec 2026, Aanya: "give take control button here as well").
 * Taking control writes a hold file; the browser tools' PreToolUse hook waits while it exists, so the agent pauses
 * before its next browser action. The tester's clicks, scrolls and keys (on the live pictures, in fractions of the
 * picture) go straight into the same Chrome over CDP. Handing back removes the file: the hook then refuses that one
 * call with "the tester changed the page — snapshot first", and the agent carries on from the page as it was left.
 */
const agentLive: { caseId: string; holdFile: string; held: boolean; since: number; heldMs: number; browser: Browser | null; say: ((l: string) => void) | null } =
  { caseId: "", holdFile: "", held: false, since: 0, heldMs: 0, browser: null, say: null };
export function agentControlState(): { live: string | null; held: boolean } {
  return { live: agentLive.caseId || null, held: !!agentLive.caseId && agentLive.held };
}
export function setAgentHold(held: boolean): { ok: boolean; held: boolean; error?: string } {
  if (!agentLive.caseId || !agentLive.holdFile) return { ok: false, held: false, error: "No agent case is running, so there is nothing to take control of." };
  if (held === agentLive.held) return { ok: true, held };
  if (held) {
    writeFileSync(agentLive.holdFile, String(Date.now()));
    Object.assign(agentLive, { held: true, since: Date.now() });
    agentLive.say?.("» You have the browser. I pause before my next browser step; hand it back when you're done.");
  } else {
    rmSync(agentLive.holdFile, { force: true });
    agentLive.heldMs += Date.now() - agentLive.since;
    agentLive.held = false;
    agentLive.say?.("» You handed the browser back. Carrying on from the page as you left it.");
  }
  return { ok: true, held };
}
const isVendorUrl = (u: string) => /^https?:\/\/quotes\./.test(u);
function livePages(browser: Browser) {
  const pages = browser.contexts().flatMap((c) => c.pages()).filter((p) => !p.isClosed() && /^https?:/.test(p.url()));
  const buyer = [...pages].reverse().find((p) => !isVendorUrl(p.url()));
  const vendor = [...pages].reverse().find((p) => isVendorUrl(p.url()));
  return { buyer, vendor };
}
export type AgentInput = { t: "click" | "wheel" | "key" | "type" | "nav"; pane?: "side"; fx?: number; fy?: number; count?: number; dx?: number; dy?: number; key?: string; text?: string; to?: "back" | "forward" | "reload" };
/** what the tester does while holding the browser, done in the agent's real Chrome */
export async function agentInput(events: AgentInput[]): Promise<{ ok: boolean; error?: string }> {
  if (!agentLive.held || !agentLive.browser) return { ok: false, error: "Take control first." };
  const { buyer, vendor } = livePages(agentLive.browser);
  for (const e of events.slice(0, 200)) {
    const page = e.pane === "side" ? vendor : (buyer ?? vendor);
    if (!page) continue;
    try {
      const [w, h] = await page.evaluate(() => [innerWidth, innerHeight]);
      const x = Math.max(0, Math.min(1, Number(e.fx) || 0)) * w, y = Math.max(0, Math.min(1, Number(e.fy) || 0)) * h;
      if (e.t === "click") await page.mouse.click(x, y, { clickCount: Math.min(3, Math.max(1, Number(e.count) || 1)) });
      else if (e.t === "wheel") { await page.mouse.move(x, y); await page.mouse.wheel(Number(e.dx) || 0, Number(e.dy) || 0); }
      else if (e.t === "key" && e.key) await page.keyboard.press(String(e.key));
      else if (e.t === "type" && e.text) await page.keyboard.type(String(e.text));
      else if (e.t === "nav") await (e.to === "back" ? page.goBack({ timeout: 15_000 }) : e.to === "forward" ? page.goForward({ timeout: 15_000 }) : page.reload({ timeout: 30_000 }));
    } catch (err) { return { ok: false, error: (err as Error).message.slice(0, 160) }; }
  }
  return { ok: true };
}

/**
 * spine's own eye on the same Chrome, about once a second: the buyer's newest page as the main picture and the vendor
 * portal's tab (quotes.ag-ri.in) as a second one beside it (21 Dec: "open buyer and vendor portal side by side").
 * A tab that cannot be pictured this tick (a background tab mid-load) keeps its last picture.
 */
async function watchScreen(endpoint: string, frame: (b64: string, pane?: "side") => void): Promise<() => Promise<void>> {
  let browser: Browser | null = null;
  let on = true, busy = false;
  try { browser = await chromium.connectOverCDP(endpoint, { timeout: 15_000 }); } catch { return async () => { /* no live view */ }; }
  agentLive.browser = browser;
  const loop = async () => {
    while (on) {
      await sleep(agentLive.held ? 350 : 900);
      if (busy || !browser) continue;
      busy = true;
      try {
        const { buyer, vendor } = livePages(browser);
        const main = buyer ?? vendor;
        if (main) {
          try { frame((await main.screenshot({ type: "jpeg", quality: 55, timeout: 4_000 })).toString("base64")); } catch { /* next tick */ }
        }
        if (buyer && vendor) {
          try { frame((await vendor.screenshot({ type: "jpeg", quality: 55, timeout: 2_500 })).toString("base64"), "side"); } catch { /* keeps its last picture */ }
        }
      } catch { /* a page mid-navigation: next tick */ }
      busy = false;
    }
  };
  void loop();
  return async () => { on = false; if (agentLive.browser === browser) agentLive.browser = null; try { await browser?.close(); } catch { /* the CDP link only */ } };
}


/** SIGN THE BROWSER IN BEFORE THE AGENT STARTS (16 Dec): the company's buyer session, reused (nothing typed), put into
 *  the Chrome and the buyer console opened — the live view shows Procol within seconds instead of a blank page. */
async function preSignIn(endpoint: string, company: number, line: (l: string) => void, dir: string): Promise<boolean> {
  // the procol-ui-tests beside this checkout (any teammate's machine), else the main checkout's next to it
  const UI = process.env.SPINE_UI_TESTS ?? [join(RCA, "procol-ui-tests"), join(RCA, "..", "procol", "procol-ui-tests")].find((d) => existsSync(join(d, "node_modules")) && existsSync(join(d, "scripts", "poa", "browser-session.ts"))) ?? join(RCA, "procol-ui-tests");
  let user = "auto";
  try { const w = JSON.parse(readFileSync(join(PROTO, "config", "qa-workspaces.json"), "utf8")); const a = (w.approved ?? []).find((x: any) => Number(x.companyId) === company); if (a?.buyerUserId) user = String(a.buyerUserId); } catch { /* auto */ }
  const out = join(dir, "state.json");
  const ok = await new Promise<boolean>((res) => {
    const p = spawn(join(PROTO, "node_modules", ".bin", "tsx"), ["scripts/poa/browser-session.ts", String(company), user, out], { cwd: UI, stdio: "ignore" });
    const t = setTimeout(() => { try { p.kill(); } catch { /* gone */ } res(false); }, 25_000);
    p.on("close", (code) => { clearTimeout(t); res(code === 0 && existsSync(out)); });
    p.on("error", () => { clearTimeout(t); res(false); });
  });
  if (!ok) return false;
  let browser: Browser | null = null;
  try {
    const state = JSON.parse(readFileSync(out, "utf8"));
    browser = await chromium.connectOverCDP(endpoint, { timeout: 15_000 });
    const ctx = browser.contexts()[0];
    const page = ctx.pages()[0] ?? (await ctx.newPage());
    for (const o of state.origins ?? []) {
      await page.goto(`${o.origin}/`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      await page.evaluate((items: Array<{ name: string; value: string }>) => { for (const i of items) localStorage.setItem(i.name, i.value); }, o.localStorage ?? []);
      await page.goto(`${o.origin}/`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    }
    line("» Signed in — the buyer console is open.");
    return true;
  } catch { return false; }
  finally { try { rmSync(out, { force: true }); } catch { /* best effort */ } try { await browser?.close(); } catch { /* the CDP link only */ } }
}

function caseText(c: SheetCase, companyId: number): string {
  const steps = (Array.isArray(c.steps) ? c.steps.map((x, i) => `${i + 1}. ${String(x).replace(/^\d+[.)]\s*/, "").trim()}`).join("\n") : String(c.steps ?? "")).trim();
  const fix = correctionWords(companyId, c.id);
  const line = (k: string, v: unknown) => (v && String(v).trim() && !/^(none|-)$/i.test(String(v).trim()) ? `${k}: ${String(v).trim()}\n` : "");
  return [line("Case", c.id), line("Title", c.title), line("Module", c.module), line("Scenario", c.scenario), line("Role", c.role), line("Portal", c.portal),
    line("Pre-conditions", c.preconditions), line("Configs needed", c.configs), line("Test data", c.testData), `Test steps:\n${steps}\n`,
    line("Expected result", c.expected), line("Reference", c.reference), fix ? `\n${fix}\n` : "",
    commonStepsPrompt(companyId, `${c.title} ${steps} ${c.expected} ${c.preconditions}`)].join("");
}

/** the company's own buyer site when it is not cpanel (procol-ui-tests/.plans/company-sites.json, e.g. KFIN's preview frontend) */
function site(company: number): string {
  try {
    const u = JSON.parse(readFileSync(join(RCA, "procol-ui-tests", ".plans", "company-sites.json"), "utf8"))?.[String(company)]?.appUrl;
    return u ? `\nSite: this company is tested on ${String(u).replace(/\/$/, "")} (not cpanel.ag-ri.in) — open every buyer page there; browser_signin puts the sign-in on that site too.` : "";
  } catch { return ""; }
}

/**
 * What the earlier cases of this run found, from their saved results (21 Dec: "it takes too much time for even 1
 * testcase" — case 006 spent 30 of its 94 turns grepping old stream logs for the PO numbers earlier cases had made).
 */
function earlierResults(out: string, caseId: string): string {
  try {
    const files = readdirSync(out).filter((f) => f.endsWith(".stream.jsonl") && !f.startsWith(`${caseId.replace(/[^\w.-]/g, "_")}-`))
      .map((f) => ({ f, t: statSync(join(out, f)).mtimeMs })).sort((a, b) => b.t - a.t).slice(0, 8);
    const lines: string[] = [];
    for (const { f } of files) {
      const raw = readFileSync(join(out, f), "utf8").trimEnd();
      const last = raw.slice(raw.lastIndexOf("\n") + 1);
      const r = JSON.parse(last)?.structured_output;
      if (r?.case_id && r?.actual) lines.push(`- ${r.case_id} (${r.status}): ${String(r.actual).replace(/\s+/g, " ").slice(0, 400)}`);
    }
    return lines.length ? `\nEARLIER CASES OF THIS RUN (newest first) — the records they made or used are named here; use these instead of searching for them:\n${lines.join("\n")}\n` : "";
  } catch { return ""; }
}

function rules(company: number, run: string, visible: boolean, reused = false, preSigned = false): string {
  const vendor = vendorFor(company);
  return `You are the Procol execution agent, running ONE test case unattended for spine.ai. Nobody can answer questions during this run.
Company: ${company}. Run name: ${run} (call procol run_start with it once if it has no baseline yet).
Browser: the "browser" tools drive a Chrome that spine shows to the tester live${visible ? " (they are also watching its window)" : ""}. ${reused ? "This Chrome is SHARED by every case of this run and an earlier case has ALREADY SIGNED IT IN (buyer, and vendor if it was needed). Open the page you need straight away; sign in again only if you land on a login page." : `This Chrome stays open for the next cases of this run, so sign in ONCE, for both sides: ${preSigned ? "spine has ALREADY signed in the company's buyer console (it is open on its home page)" : "procol browser_signin for the company's buyer"}${vendor ? `${preSigned ? "; for the vendor side," : " and"} procol browser_signin app "vendor" with vendor_company ${vendor.vendorCompany} (${vendor.vendorName})` : ""}, then ONE browser_set_storage_state with the file it names — the sign-ins stay in it — then open the page.`} Never type a code or password.
Vendor side: a step on the Vendor Portal (or "log in as the vendor") is done on https://quotes.ag-ri.in in a second browser tab, ${vendor ? `signed in as this client's Internal Procol Vendor (company ${vendor.vendorCompany}, ${vendor.vendorName}) — use records whose vendor is this vendor, so the vendor can see them` : "signed in as a vendor procol browser_signin can sign in"}. Never skip or fake a vendor step; switch tabs between buyer and vendor, do not sign out.
Method: the procol-qa and procol-setup skills (.claude/skills in this project).${site(company)}
0. PLAN FIRST — after the reads you need (the skills, the records to use) and BEFORE your first browser step, call procol show_plan with your plan, one string per thing you will do on screen ("Buyer portal: open Purchase Order 6500001256", "Vendor portal: open Purchase Orders and find it"), in Procol's screen words, naming the portal and the record. The tester sees it live and may correct it. Then follow it; if it changes, call show_plan again.
BIDDING OVER: a case that needs bidding / evaluation to be over gets a round built with spine_build_state state "closed" (or "closed_two_bids") — first, not after trying the menu. Many companies (PROCOL DEMO among them) do not offer "End Submission Time" in Settings: that is set-up, not a bug, not a reason to stop. On a live round this run built, procol_request PATCH /trade/<stage uuid> {"force_end": true, "remarks": "QA — end submission early"} ends submission (again: evaluation); refused → build a closed round instead.
TIME BOX: about ${Number(process.env.SPINE_CASE_TIMEOUT_MIN) || 25} minutes and a limited number of actions (about a hundred) for this case, then it is stopped. A verdict with what you did and saw is worth far more than running out: when most of the time or actions are used, STOP exploring and return the result JSON (steps not reached: ok false, how "skipped"). Never read spine's source code or study how spine's tools work inside — use them as they are. At most 3 minutes on the start state: if spine cannot build exactly what the case asks (more bidders, a rare state), build the nearest state it can (or use one on screen), run every written step that can run on it, and give the verdict with what you saw; say what was different.
1. Read the case. Decide its lane: ui (what the screen shows), api (a rule behind the screen), both.
2. Build the start state with spine_build_state or the procol tools — only records this run makes, above the run's baseline.
3. People: use the company's EXISTING team users — no separate QA team is needed. Vendor: ${vendor ? `the client's Internal Procol Vendor (company ${vendor.vendorCompany}) for anything the vendor must see or do; pick or make records with that vendor on them` : "only a vendor that procol browser_signin can sign in; if a named vendor cannot be signed in, say so and use one that can"}.
4. Settings the case needs: only through config_read / config_switch, and config_restore right after; never a setting of class mails, integration or access.
5. Do the Test Steps exactly as written, in order, on the portal the case names. Never replace a written step by another step or a request; if only requests were possible for a screen step, the status is at best "Couldn't Tell".
6. Judge from the case's Expected Result (the PRD), never from the code. A suspected bug gets a control run first.
7. Approvals only by the record's own item_uuid. Never touch records this run did not make.
ATTACHMENTS: when a form needs a document (Supporting Document, attachment, upload), click its upload control so the file chooser opens, then browser_file_upload with ${TEST_DOC} — a test PDF made for this. Never upload anything else from this computer.
HOW YOU TALK — the tester watches your words live, like a colleague narrating. Once your plan is shown, START EVERY SENTENCE WITH THE NUMBER OF THE PLAN STEP it belongs to, in square brackets — "[3] Setting Status to Approved." — so the plan ticks off on the tester's screen as you go. Before every action write ONE short plain-English sentence with Procol's own screen words: what you are about to do and why ("Opening Purchase Requisitions to find an open PR line."). After every check write one sentence saying what you saw ("The PR shows 2 line items, both Open."). When you are stuck, say exactly where and why ("Stuck on step 4: there is no 'Details' on the line — checking the ⋮ menu next."). Never name tools, code or JSON in these sentences.
8. Nobody answers during the run. When the case leaves a choice open (which record, which vendor, which value), take the most sensible one yourself, say which in "actual", and put the question in "questions". Use "Not Run" only when no safe choice exists.
SPEED — the tester waits for every turn, so spend as few as you can:
- Never search or read old run logs, evidence or .stream.jsonl files; what earlier cases found is in the case message. Look records up with procol db_select (one query that gets everything you need, not one per field).
- Read the skills once, only the part you need. All tools are already loaded.
- Fill a form's fields with ONE browser_fill_form call, not a click and type per field. Use browser_snapshot only when you need the page's refs.
- Spine already shows the screen live: call browser_take_screenshot only at a check of the Expected Result (the evidence), never to look around.
9. WHEN YOU ARE STUCK, ASK SPINE BEFORE YOU GIVE UP — the goal is a finished execution, not an early "Blocked":
   - can't find a control or the way to a screen → spine_understand_case / spine_route_case (spine's map of Procol's screens and the steps it knows), then try again;
   - the start state is missing or wrong (no live / closed RFQ, no quotes, no awarding proposal) → spine_build_state, or the procol tools spine uses;
   - a record the case names is used up or in the wrong state (a leftover of an earlier run) → build a FRESH one and carry on with it: qa_prospect (a
     vendor prospect with city + categories), qa_prospect → start_onboarding → vendor_signup → vendor_form (an onboarding with the form filled),
     qa_team (read / create / save a "QA …" team; also to SEND a team save the product must refuse). Never stop on a leftover;
   - a setting is needed → config_search / config_explain / config_read, then config_switch (and config_restore after); if spine refuses the switch, run the rest of the case and say which setting it needs;
   - a step will not go through on screen → spine_run_case (spine's own runner does that case's steps), then continue from where it left the screen;
   - a vendor-side step → procol browser_signin for one of the company's vendors;
   - a second person, the test mailbox, "can this person act?", a QA vendor's onboarding form, a screen that fights clicks → the
     procol helper tools: helper_signin, can_act, mail_search / mail_open, vendor_signup, vendor_form / vendor_form_read,
     start_onboarding, vendor_bulk_sheet, screen_snippet (run the code it returns with the browser's run-code tool).
   Only after spine could not help, mark the step as not done and carry on with the next steps. Status "Blocked" only when nothing at all could run; record each gap with spine_record_gap.
Your final answer is ONLY the JSON object of the result schema — no other words.`;
}

/** plain words for the few tool calls worth a line of their own (everything else is in the agent's own sentences) */
function toolLine(name: string, input: any): string | null {
  const n = name.replace(/^mcp__/, "");
  if (/browser_signin/.test(n)) return "Signing in";
  if (/config_switch/.test(n)) return `Switching a setting for this one (I put it back after): ${input?.key ?? ""}`;
  if (/config_restore/.test(n)) return "Putting a setting back";
  if (/spine_build_state/.test(n)) return "Setting up an event to test on";
  if (/browser_navigate$/.test(n) && input?.url) return `» Opening ${String(input.url).replace(/^https?:\/\//, "").slice(0, 90)}`;
  return null;
}

/** 22 Dec: CT-6 saved six named evidence pictures and the report showed none — pick up this case's pictures. */
function caseShots(out: string, caseId: string, since: number): Array<{ file: string; caption: string }> {
  const pre = `${caseId.replace(/[^\w.-]/g, "_")}-`;
  try {
    return readdirSync(out).filter((f) => f.startsWith(pre) && /\.(png|jpe?g)$/i.test(f))
      .map((f) => ({ f, t: statSync(join(out, f)).mtimeMs })).filter((x) => x.t >= since - 1000).sort((a, b) => a.t - b.t)
      .map(({ f }) => {
        const rest = f.slice(pre.length).replace(/\.(png|jpe?g)$/i, "");
        const m = rest.match(/^step-?(\d+)-?(.*)$/i);
        const words = (m ? m[2] : rest).replace(/[-_]+/g, " ").trim();
        return { file: join(out, f), caption: m ? `Step ${m[1]}${words ? ` — ${words}` : ""}` : words || f };
      });
  } catch { return []; }
}

export interface AgentCaseResult {
  status: Verdict; why: string; ms: number;
  steps: Array<{ n: number; words: string; outcome: "done" | "failed" | "not reached" | "checked"; detail?: string }>;
  bug?: { title: string; severity: "Critical" | "High" | "Medium" | "Low"; whatHappened: string; expected: string; where?: string; shots: never[] };
  settings?: Array<{ key: string; from: unknown; to: unknown }>;
  sessionId?: string; turns?: number;
  /** what only a person can answer — listed together in the run report (unattended runs, 19 Dec 2026) */
  questions?: string[];
  /** the evidence pictures the agent saved for this case (<case>-stepN-what.png in the run's agent folder) */
  shots?: Array<{ file: string; caption: string }>;
  /** the agent's own record of the case, shown on Home the way Agent runs shows it (16 Dec): what happened, each written
   *  step with what was done and seen, questions for a person, time · turns · model, session */
  trace?: AgentTrace;
}
export interface AgentTrace {
  actual: string; questions: string[]; model: string; turns?: number; minutes: number; sessionId?: string; rfxPo?: string;
  /** when not a Pass, the agent's own cause: A start state · B missing step/tool · C second person · D screen read · E setting/workflow
   *  · F environment · G tool bug · H judging doubt · T out of time / turns (set by spine). Argus's triage reads it. */
  cause?: string;
  steps: Array<{ n: number; step: string; did: string; saw: string; ok: boolean; skipped?: boolean }>;
}

/**
 * Run one case with the agent. line(text) = a line for the page ("» …" = the agent's own words, shown as written);
 * frame(b64) = a live picture; setStop(fn) gives the runner a way to stop it.
 */
export async function runCaseWithAgent(c: SheetCase, o: { companyId: number; visible?: boolean; run?: string; timeoutMin?: number; model?: string; browserKey?: string; onPlan?: (steps: string[]) => void; onStep?: (n: number, end?: boolean) => void },
  line: (l: string) => void, frame: (b64: string, pane?: "side") => void, setStop: (fn: () => void) => void): Promise<AgentCaseResult> {
  const t0 = Date.now();
  const d = new Date();
  const run = o.run ?? `spine-${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}`;
  const out = join(EVID, run, "agent");
  mkdirSync(out, { recursive: true });
  const { chrome, reused } = await chromeFor(o.browserKey, !!o.visible);
  line(reused ? "» Reading the case — the browser is already open and signed in from the last case." : "» Getting a browser ready and reading the case.");
  const stopWatching = await watchScreen(chrome.endpoint, frame);
  // a fresh Chrome: spine signs the buyer in before the agent starts (16 Dec, Animesh); a shared one already is
  let preSigned = false;
  if (!reused) {
    line("» Signing in to the buyer console.");
    preSigned = await preSignIn(chrome.endpoint, o.companyId, line, chrome.dir);
    if (!preSigned) line("» I'll sign in from inside the run.");
  }
  // the tool servers from this checkout's own folders, the spine server on this spine's port (toolServers.ts, 22 Dec)
  const all = toolServers();
  const planFlag = join(out, `.plan-${c.id.replace(/[^\w.-]/g, "_")}-${t0}`);
  const mcp = {
    mcpServers: {
      procol: { ...all.procol, env: { ...(all.procol.env ?? {}), SPINE_PLAN_FLAG: planFlag, SPINE_CDP: chrome.endpoint, SPINE_RUN: run } }, spine: all.spine,
      browser: { command: all.browser.command, args: ["--cdp-endpoint", chrome.endpoint, "--caps", "storage", "--output-dir", join(out, "browser")] },
    },
  };
  // (planFlag is defined above, with the tool servers)
  // THE PLAN COMES FIRST, enforced (21 Dec 2026: asked in words, the agent still clicked first): every browser tool is
  // refused until spine has seen the "PLAN:" message (it writes planFlag then), so the tester always sees the plan
  // before the first click
  let lastStep = 0, timedOut = false;
  /** the agent's own sentences, with the plan step each belongs to — kept so a case cut off still shows what it did */
  const said: Array<{ n: number; text: string }> = [];
  let planNow: string[] = [];
  const holdFile = `${planFlag}.hold`;
  Object.assign(agentLive, { caseId: c.id, holdFile, held: false, since: 0, heldMs: 0, say: line });
  const holdCheck = `if [ -f '${holdFile}' ]; then while [ -f '${holdFile}' ]; do sleep 1; done; echo 'The tester took control of the browser and has handed it back. The page may have changed: take a browser_snapshot first, then carry on from where it is. Say in "actual" which steps the tester did by hand.' >&2; exit 2; fi; `;
  const hookSettings = JSON.stringify({ hooks: { PreToolUse: [{ matcher: "mcp__browser__.*", hooks: [{ type: "command", timeout: 7200, command: holdCheck + `test -f '${planFlag}' || { n=$(cat '${planFlag}.n' 2>/dev/null || echo 0); n=$((n+1)); echo $n > '${planFlag}.n'; [ $n -gt 3 ] && exit 0; echo 'Locked: call the procol show_plan tool first with your plan (one string per screen step: portal, screen, record). A plan in your thinking or in text does not count. The browser unlocks as soon as show_plan is called. Do not work around the browser with scripts.' >&2; exit 2; }` }] }] } });
  const mcpFile = join(chrome.dir, "mcp.json");
  writeFileSync(mcpFile, JSON.stringify(mcp), { mode: 0o600 });
  const args = ["-p", `Run this Procol test case now and return the result JSON.\n\n${caseText(c, o.companyId)}${earlierResults(out, c.id)}\nBEFORE YOUR FIRST BROWSER STEP (after any look-ups), call the procol show_plan tool with every step you will do on screen, in order — the portal (Buyer / Vendor), the screen, the record (e.g. "Vendor portal: open Purchase Orders and open PO 6600000681"). The tester checks it live and may correct it. The browser tools stay locked until you call it; never replace the browser with scripts to get round it.`,
    "--output-format", "stream-json", "--verbose", "--json-schema", readFileSync(SCHEMA, "utf8"), "--model", o.model ?? process.env.SPINE_AGENT_MODEL ?? "claude-opus-5-5",
    "--max-turns", String(Number(process.env.SPINE_AGENT_MAX_TURNS) || (/COMMON STEPS/.test(caseText(c, o.companyId)) ? 220 : 120)), "--permission-mode", "dontAsk", "--allowedTools", "mcp__procol", "mcp__spine", "mcp__browser", "Read", "Grep", "Glob",
    "--disallowedTools", "Bash", "Write", "Edit", "NotebookEdit", "WebFetch", "WebSearch", `Read(/${EVID}/**/*.stream.jsonl)`,
    ...(process.env.SPINE_AGENT_EFFORT ? ["--effort", process.env.SPINE_AGENT_EFFORT] : effortArgs()), "--mcp-config", mcpFile, "--strict-mcp-config",
    "--append-system-prompt", rules(o.companyId, run, !!o.visible, reused, preSigned), "--add-dir", RCA, "--settings", hookSettings];
  const env = claudeEnv(); // the Claude plan, the active account (claude/account.ts) — never API billing
  // a request that gets no answer (the Mac slept, the network dropped) is tried again after 3 minutes, not the CLI's
  // default 10 — which is also when the watchdog gave up, so the retry never came (19–20 Dec GMMCO: 25 cases lost)
  env.API_TIMEOUT_MS = env.API_TIMEOUT_MS ?? "180000";
  // every tool's schema up front: the agent spent 3–5 turns a case on ToolSearch before it could click (21 Dec)
  env.ENABLE_TOOL_SEARCH = env.ENABLE_TOOL_SEARCH ?? "false";
  const child = spawn("claude", args, { cwd: PROJECT, env, stdio: ["ignore", "pipe", "pipe"] });
  let stopped = false;
  const stopAll = () => { stopped = true; try { child.kill("SIGTERM"); } catch { /* gone */ } };
  setStop(stopAll);
  // the time limit does not count the minutes the tester held the browser; while held, a line every minute keeps
  // the watchdog from taking the pause for a frozen case
  // 22 Dec: CT-2 (two POs, three IRs) was stopped at 25 min one step from the end; common-step cases get 45
  const limitMin = o.timeoutMin ?? (/COMMON STEPS/.test(caseText(c, o.companyId)) ? 45 : Number(process.env.SPINE_CASE_TIMEOUT_MIN) || 25);
  const limitMs = limitMin * 60_000;
  let heldTick = 0;
  const killer = setInterval(() => {
    if (agentLive.caseId === c.id && agentLive.held) { if (++heldTick % 4 === 0) line("» Paused: you have the browser."); return; }
    const heldMs = agentLive.caseId === c.id ? agentLive.heldMs : 0;
    if (Date.now() - t0 - heldMs > limitMs) { clearInterval(killer); timedOut = true; line(`» Stopping: the case took longer than ${limitMin} minutes.`); stopAll(); }
  }, 15_000);
  let pending = "", last: any = null, err = "", sid = "";
  const stream: string[] = [];
  child.stdout.on("data", (b) => {
    pending += b;
    let nl: number;
    while ((nl = pending.indexOf("\n")) >= 0) {
      const raw = pending.slice(0, nl); pending = pending.slice(nl + 1);
      stream.push(raw);
      let ev: any; try { ev = JSON.parse(raw); } catch { continue; }
      if (typeof ev.session_id === "string" && ev.session_id) sid = ev.session_id;
      if (ev.type === "result") { last = ev; continue; }
      if (ev.type !== "assistant") continue;
      for (const blk of ev.message?.content ?? []) {
        if (blk.type === "text" && /(^|\n)\s*[#*]*\s*(my |the |here'?s my )?plan\b[^\n]*:?/i.test(blk.text ?? "") && (blk.text.match(/^\s*\d+[.)]\s+/gm) ?? []).length >= 2) {
          // the agent's plan: shown as a list beside the case's written steps, where the tester can correct it
          const steps = blk.text.split("\n").map((x: string) => x.trim()).filter((x: string) => /^\d+[.)]\s+/.test(x)).map((x: string) => x.replace(/^\d+[.)]\s+/, "").replace(/\*\*/g, "").slice(0, 300));
          if (steps.length) { try { writeFileSync(planFlag, "seen"); } catch { /* the hook keeps asking */ } planNow = steps; o.onPlan?.(steps); line(`» My plan: ${steps.length} steps (shown beside the case — correct them if they are wrong).`); }
        } else if (blk.type === "text" && blk.text?.trim() && !blk.text.trim().startsWith("{")) for (const s of blk.text.trim().split("\n").map((x: string) => x.trim()).filter(Boolean).slice(0, 3)) {
          // "[3] Opening PO A…" = working on plan step 3: the plan box ticks off the steps before it (22 Dec)
          const m = s.match(/^\[(\d{1,2})\]\s*(.*)$/);
          if (m) { lastStep = Math.max(lastStep, Number(m[1])); o.onStep?.(Number(m[1])); said.push({ n: Number(m[1]), text: m[2] }); line(`» Step ${m[1]} · ${m[2].slice(0, 230)}`); }
          else { said.push({ n: lastStep, text: s }); line(`» ${s.slice(0, 240)}`); }
        }
        else if (blk.type === "tool_use" && /show_plan$/.test(blk.name) && Array.isArray(blk.input?.steps)) {
          const steps = blk.input.steps.map((x: unknown) => String(x).replace(/^\d+[.)]\s*/, "").slice(0, 300)).filter(Boolean);
          if (steps.length) { planNow = steps; o.onPlan?.(steps); line(`» My plan: ${steps.length} steps (shown beside the case — correct them if they are wrong).`); }
        }
        else if (blk.type === "tool_use") { const t = toolLine(blk.name, blk.input); if (t) line(t); }
      }
    }
  });
  child.stderr.on("data", (b) => { err += b; });
  await new Promise<void>((res) => child.on("close", () => res()));
  clearInterval(killer);
  if (agentLive.caseId === c.id) { try { rmSync(holdFile, { force: true }); } catch { /* gone */ } Object.assign(agentLive, { caseId: "", holdFile: "", held: false, say: null }); }
  await stopWatching();
  try { rmSync(planFlag, { force: true }); rmSync(`${planFlag}.n`, { force: true }); } catch { /* gone */ }
  // a shared Chrome stays for the next case — unless this one ended without a result (frozen / stopped: start clean)
  const clean = !!last && !stopped;
  if (o.browserKey && clean) parkChrome(o.browserKey);
  else if (o.browserKey) closeAgentBrowser(o.browserKey);
  else closeChrome(chrome);
  try { writeFileSync(join(out, `${c.id.replace(/[^\w.-]/g, "_")}-${Date.now()}.stream.jsonl`), stream.join("\n")); } catch { /* best effort */ }
  // the common-step blocks done by hand in this case become recordings the next run replays without the AI (22 Dec)
  try {
    for (const r of extractRecordings(stream, o.companyId, `run ${run} ${c.id}`)) {
      saveRecording(r);
      line(`» Recorded ${r.block} (${r.steps.length} steps) — the next run replays it in seconds.`);
    }
  } catch { /* a recording is a bonus */ }

  let res = last?.structured_output ?? (() => { const m = String(last?.result ?? "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } })();
  // Out of turns or time with no verdict: the work is still in the session — ask it once, with no tools, for the result
  // from what it actually did (22 Dec: VOT-040 / 044 / 058 used all 60 turns and returned nothing).
  const outOfTurns = /max_turns/.test(String(last?.subtype ?? ""));
  let cutShort = "";
  if (!res && sid && (timedOut || (outOfTurns && !stopped))) {
    line(`» ${timedOut ? "Out of time" : "Out of turns"} — writing up what was done and seen so far.`);
    const got = await salvageVerdict(sid, env);
    if (got) { res = got; cutShort = timedOut ? `ran out of its ${limitMin} minutes` : `used all its ${last?.num_turns ?? "allowed"} turns`; }
  }
  const ms = Date.now() - t0;
  if (!res) {
    // why it stopped, for Argus: T = out of time / turns (a platform matter), never a product verdict
    const stopTrace = (why: string): AgentTrace => ({ actual: why, questions: [], model: o.model ?? process.env.SPINE_AGENT_MODEL ?? "claude-opus-5-5", turns: last?.num_turns, minutes: Math.round(ms / 6000) / 10, sessionId: last?.session_id, steps: [], cause: timedOut || /max_turns/.test(String(last?.subtype ?? "")) ? "T" : "G" });
    err = err.split("\n").filter((l) => !/workspace has not been trusted|Ignoring \d+ permissions/i.test(l)).join("\n").trim();
    const text = `${last?.result ?? ""} ${err}`;
    const why = stopped ? "The run was stopped before this case finished."
      : LIMIT_RE.test(text) ? (switchToNextAccount(text) ? "The Claude account's limit was reached mid-case; spine moved to the next signed-in account, so run this case again." : "The agent's plan limit was reached and no other signed-in account is left, so the case did not finish.")
      : /authenticate|OAuth|log ?in/i.test(text) ? "The agent could not sign in on this computer, so the case did not run (start spine from a terminal where `claude auth status` is signed in)."
      : last?.subtype === "error_max_turns" ? `The agent used all its ${last?.num_turns ?? "allowed"} moves before it finished, so there is no verdict. This is the automation's limit, not a bug in Procol.`
      : `The case ended without a result (${String(last?.result ?? err ?? "no answer").replace(/\s+/g, " ").slice(0, 200)}).`;
    // 22 Dec ("not runnn???? i saw everyything runn"): a case cut off by the time limit or a stop keeps what it did —
    // the plan steps it got through, each with the agent's own words — and is "Couldn't tell", never "Not run"
    if (said.length) {
      const words = (n: number) => said.filter((x) => x.n === n).map((x) => x.text).join(" ").replace(/\s+/g, " ").slice(0, 900);
      const plan = planNow.length ? planNow : [];
      const steps: AgentCaseResult["steps"] = plan.length
        ? plan.map((p, i) => ({ n: i + 1, words: p, outcome: (i + 1 < lastStep ? "done" : i + 1 === lastStep ? "failed" : "not reached") as AgentCaseResult["steps"][number]["outcome"], detail: words(i + 1) || undefined }))
        : [{ n: 1, words: "What it did before it was stopped", outcome: "failed", detail: said.slice(-15).map((x) => x.text).join(" · ").slice(0, 1500) }];
      const cut = timedOut ? `It was stopped by the ${limitMin}-minute case limit` : stopped ? "It was stopped" : "It ended without a verdict";
      const at = lastStep && plan.length ? ` on plan step ${lastStep} of ${plan.length}` : "";
      const cutWhy = `${cut}${at}, so there is no verdict — what it did up to there is in the steps. Last: ${said[said.length - 1].text.slice(0, 240)}`;
      return { status: "Couldn't tell", why: cutWhy, ms, steps, shots: caseShots(out, c.id, t0), trace: stopped ? undefined : stopTrace(cutWhy) };
    }
    return { status: stopped ? "Not run" : "Couldn't tell", why, ms, steps: [], trace: stopped ? undefined : stopTrace(why) };
  }
  const status = VERDICT[res.status] ?? "Couldn't tell";
  const steps = (Array.isArray(res.steps) ? res.steps : []).map((s: any, i: number) => ({
    n: Number(s.n) || i + 1, words: String(s.step ?? s.did ?? ""),
    outcome: (s.how === "skipped" ? "not reached" : s.ok ? (/check/i.test(String(s.step)) ? "checked" : "done") : "failed") as AgentCaseResult["steps"][number]["outcome"],
    detail: [s.did && s.did !== s.step ? `Did: ${s.did}` : "", s.saw ? `Saw: ${s.saw}` : ""].filter(Boolean).join(" · ") || undefined,
  }));
  // what the agent learned about the client's common steps: next run does the block its fastest way (22 Dec)
  if (Array.isArray(res.learned)) for (const l of res.learned) {
    if (l?.block && Array.isArray(l.how) && saveFastWay(o.companyId, String(l.block), l.how.map(String), `run ${run} ${c.id}`)) line(`» Saved the fast way for ${String(l.block).toUpperCase()} — the next run does it straight away.`);
  }
  const b = Array.isArray(res.bugs) && res.bugs[0];
  const why = [String(res.actual ?? "").trim(), cutShort ? `(The case ${cutShort}; this is what it had done and seen by then.)` : "", res.questions?.length ? `Question for a person: ${res.questions.join(" ")}` : ""].filter(Boolean).join(" ");
  if (lastStep) o.onStep?.(lastStep, true);
  line(`» ${status === "Pass" ? "Done — it passed." : `Done — ${status.toLowerCase()}.`} ${String(res.actual ?? "").slice(0, 200)}`);
  return {
    status, why: why || "The agent gave no words.", ms, steps,
    bug: b ? { title: String(b.title), severity: "Medium", whatHappened: String(b.actual ?? ""), expected: String(b.expected ?? ""), where: b.steps ? String(b.steps) : undefined, shots: [] } : undefined,
    settings: Array.isArray(res.settings_switched) ? res.settings_switched.map((x: any) => ({ key: String(x.key), from: x.from, to: x.to })) : undefined,
    sessionId: last?.session_id, turns: last?.num_turns,
    questions: Array.isArray(res.questions) ? res.questions.map((q: unknown) => String(q).trim()).filter(Boolean) : undefined,
    shots: caseShots(out, c.id, t0),
    trace: {
      actual: String(res.actual ?? "").trim(), questions: Array.isArray(res.questions) ? res.questions.map((q: unknown) => String(q)).filter(Boolean) : [],
      model: o.model ?? process.env.SPINE_AGENT_MODEL ?? "claude-opus-5-5", turns: last?.num_turns, minutes: Math.round(ms / 6000) / 10, sessionId: last?.session_id,
      rfxPo: res.rfx_po ? String(res.rfx_po) : undefined,
      cause: status === "Pass" ? undefined : (String(res.cause ?? "").trim().match(/^[A-H]/)?.[0] ?? (cutShort ? "T" : undefined)),
      steps: (Array.isArray(res.steps) ? res.steps : []).map((x: any, i: number) => ({ n: Number(x.n) || i + 1, step: String(x.step ?? ""), did: String(x.did ?? ""), saw: String(x.saw ?? ""), ok: !!x.ok, ...(x.how === "skipped" ? { skipped: true } : {}) })),
    },
  };
}
