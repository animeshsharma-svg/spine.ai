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
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright-core";
import type { SheetCase } from "../checks/sheetCases.js";

const PROTO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RCA = resolve(PROTO, "..");
const PROJECT = process.env.SPINE_AGENTS_PROJECT ?? "/Users/animesh/Desktop/procol"; // .mcp.json + .claude/agents + skills
const CHROME = process.env.SPINE_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SCHEMA = join(RCA, "agents", "headless", "case-result.schema.json");
const EVID = join(PROTO, "data", "evidence");

/** Is the agent engine usable here? (installed, the active Claude account signed in with a plan, not switched off) */
export function agentEngine(): { ok: boolean; why: string } {
  if (process.env.SPINE_EXECUTOR === "builtin") return { ok: false, why: "switched off (SPINE_EXECUTOR=builtin)" };
  if (!existsSync(join(PROJECT, ".mcp.json")) || !existsSync(SCHEMA)) return { ok: false, why: "the agent set-up is not on this computer" };
  const a = accountSignedIn();
  return a.ok ? { ok: true, why: `signed in (${activeAccount()}${a.org ? ` · ${a.org}` : ""})` } : { ok: false, why: "not signed in — run `claude auth login` (or agents/headless/add-account.sh) in a terminal and start spine from there" };
}

/** How many turns a case may take (the time box is the real limit; 60 lost three cases on 22 Dec). */
const MAX_TURNS = Math.max(30, Number(process.env.SPINE_CASE_MAX_TURNS) || 110);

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

/** spine's own eye on the same Chrome: the newest real page's screen, about once a second */
async function watchScreen(endpoint: string, frame: (b64: string) => void): Promise<() => Promise<void>> {
  let browser: Browser | null = null;
  let on = true, busy = false;
  try { browser = await chromium.connectOverCDP(endpoint, { timeout: 15_000 }); } catch { return async () => { /* no live view */ }; }
  const loop = async () => {
    while (on) {
      await sleep(900);
      if (busy || !browser) continue;
      busy = true;
      try {
        const pages = browser.contexts().flatMap((c) => c.pages()).filter((p) => !p.isClosed());
        const page = [...pages].reverse().find((p) => /^https?:/.test(p.url())) ?? pages[pages.length - 1];
        if (page) {
          const buf = await page.screenshot({ type: "jpeg", quality: 55, timeout: 4_000 });
          frame(buf.toString("base64"));
        }
      } catch { /* a page mid-navigation: next tick */ }
      busy = false;
    }
  };
  void loop();
  return async () => { on = false; try { await browser?.close(); } catch { /* the CDP link only */ } };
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

function caseText(c: SheetCase): string {
  const steps = String(c.steps ?? "").trim();
  const line = (k: string, v: unknown) => (v && String(v).trim() && !/^(none|-)$/i.test(String(v).trim()) ? `${k}: ${String(v).trim()}\n` : "");
  return [line("Case", c.id), line("Title", c.title), line("Module", c.module), line("Scenario", c.scenario), line("Role", c.role), line("Portal", c.portal),
    line("Pre-conditions", c.preconditions), line("Configs needed", c.configs), line("Test data", c.testData), `Test steps:\n${steps}\n`,
    line("Expected result", c.expected), line("Reference", c.reference)].join("");
}

function rules(company: number, run: string, visible: boolean, signedIn: boolean): string {
  return `You are the Procol execution agent, running ONE test case unattended for spine.ai. Nobody can answer questions during this run.
Company: ${company}. Run name: ${run} (call procol run_start with it once if it has no baseline yet).
Browser: the "browser" tools drive a Chrome that spine shows to the tester live${visible ? " (they are also watching its window)" : ""}. ${signedIn ? "It is ALREADY signed in to the company's buyer console and open on its home page — start the steps right away; sign in again (procol browser_signin, then browser_set_storage_state) only if a page shows the login screen or you need the vendor portal." : "Sign in first: procol browser_signin for the company's buyer, then browser_set_storage_state with the file it names, then open the page."} Never type a code or password.
Work fast: start on the steps at once; read the procol-execute skill only if you get stuck.
BIDDING OVER: a case that needs bidding / evaluation to be over gets a round built with spine_build_state state "closed" (or "closed_two_bids") — first, not after trying the menu. Many companies (PROCOL DEMO among them) do not offer "End Submission Time" in Settings: that is set-up, not a bug, not a reason to stop. On a live round this run built, procol_request PATCH /trade/<stage uuid> {"force_end": true, "remarks": "QA — end submission early"} ends submission (again: evaluation); refused → build a closed round instead.
TIME BOX: about ${Number(process.env.SPINE_CASE_TIMEOUT_MIN) || 25} minutes and about ${MAX_TURNS} actions for this case, then it is stopped. A verdict with what you did and saw is worth far more than running out: when most of the time or actions are used, STOP exploring and return the result JSON (steps not reached: ok false, how "skipped"). Never read spine's source code or study how spine's tools work inside — use them as they are. At most 3 minutes on the start state: if spine cannot build exactly what the case asks (more bidders, a rare state), build the nearest state it can (or use one on screen), run every written step that can run on it, and give the verdict with what you saw; say what was different.
1. Read the case. Decide its lane: ui (what the screen shows), api (a rule behind the screen), both.
2. Build the start state with spine_build_state or the procol tools — only records this run makes, above the run's baseline.
3. People: use the company's EXISTING vendors and team users — no separate QA team or QA vendors are needed. Pick the vendors and users the company already has (the ones its events usually invite, the team members its approval flows name). Vendor-side steps: sign in only a vendor that procol browser_signin can sign in; if a named vendor cannot be signed in, say so and use one that can.
4. Settings the case needs: only through config_read / config_switch, and config_restore right after; never a setting of class mails, integration or access.
5. Do the Test Steps exactly as written, in order, on the portal the case names. Never replace a written step by another step or a request; if only requests were possible for a screen step, the status is at best "Couldn't Tell".
6. Judge from the case's Expected Result (the PRD), never from the code. A suspected bug gets a control run first.
7. Approvals only by the record's own item_uuid. Never touch records this run did not make.
8. WHEN YOU ARE STUCK, ASK SPINE BEFORE YOU GIVE UP — the goal is a finished execution, not an early "Blocked":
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
HOW YOU TALK — the tester watches your words live, like a colleague narrating. Before every action write ONE short plain-English sentence with Procol's own screen words: what you are about to do and why ("Opening Purchase Requisitions to find an open PR line."). After every check write one sentence saying what you saw ("The PR shows 2 line items, both Open."). When you are stuck, say exactly where and why ("Stuck on step 4: there is no 'Details' on the line — checking the ⋮ menu next."). Never name tools, code or JSON in these sentences.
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

export interface AgentCaseResult {
  status: Verdict; why: string; ms: number;
  steps: Array<{ n: number; words: string; outcome: "done" | "failed" | "not reached" | "checked"; detail?: string }>;
  bug?: { title: string; severity: "Critical" | "High" | "Medium" | "Low"; whatHappened: string; expected: string; where?: string; shots: never[] };
  settings?: Array<{ key: string; from: unknown; to: unknown }>;
  sessionId?: string; turns?: number;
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
export async function runCaseWithAgent(c: SheetCase, o: { companyId: number; visible?: boolean; run?: string; timeoutMin?: number; model?: string },
  line: (l: string) => void, frame: (b64: string) => void, setStop: (fn: () => void) => void): Promise<AgentCaseResult> {
  const t0 = Date.now();
  const d = new Date();
  const run = o.run ?? `spine-${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}`;
  const out = join(EVID, run, "agent");
  mkdirSync(out, { recursive: true });
  line("» Getting a browser ready.");
  const chrome = await startChrome(!!o.visible);
  const stopWatching = await watchScreen(chrome.endpoint, frame);
  line("» Signing in to the buyer console.");
  const signedIn = await preSignIn(chrome.endpoint, o.companyId, line, chrome.dir);
  if (!signedIn) line("» I'll sign in from inside the run.");
  const all = JSON.parse(readFileSync(join(PROJECT, ".mcp.json"), "utf8")).mcpServers ?? {};
  const mcp = {
    mcpServers: {
      procol: all.procol, spine: all.spine,
      browser: { command: all.browser?.command ?? all["browser-headless"]?.command, args: ["--cdp-endpoint", chrome.endpoint, "--caps", "storage", "--output-dir", join(out, "browser")] },
    },
  };
  const mcpFile = join(chrome.dir, "mcp.json");
  writeFileSync(mcpFile, JSON.stringify(mcp), { mode: 0o600 });
  const args = ["-p", `Run this Procol test case now and return the result JSON.\n\n${caseText(c)}`,
    "--output-format", "stream-json", "--verbose", "--json-schema", readFileSync(SCHEMA, "utf8"), "--model", o.model ?? process.env.SPINE_AGENT_MODEL ?? "claude-opus-5-5", ...effortArgs(),
    "--max-turns", String(MAX_TURNS), "--permission-mode", "dontAsk", "--allowedTools", "mcp__procol", "mcp__spine", "mcp__browser", "Read", "Grep", "Glob",
    "--disallowedTools", "Bash", "Write", "Edit", "NotebookEdit", "WebFetch", "WebSearch", "--mcp-config", mcpFile, "--strict-mcp-config",
    "--append-system-prompt", rules(o.companyId, run, !!o.visible, signedIn), "--add-dir", RCA];
  const env = claudeEnv(); // the Claude plan, the active account (claude/account.ts)
  const child = spawn("claude", args, { cwd: PROJECT, env, stdio: ["ignore", "pipe", "pipe"] });
  let stopped = false;
  const stopAll = () => { stopped = true; try { child.kill("SIGTERM"); } catch { /* gone */ } };
  setStop(stopAll);
  const boxMin = o.timeoutMin ?? (Number(process.env.SPINE_CASE_TIMEOUT_MIN) || 25);
  let timedOut = false, lastSaid = "";
  const killer = setTimeout(() => { timedOut = true; line(`» Stopping: the case took longer than ${boxMin} minutes.`); try { child.kill("SIGTERM"); } catch { /* gone */ } }, boxMin * 60_000);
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
        if (blk.type === "text" && blk.text?.trim() && !blk.text.trim().startsWith("{")) for (const s of blk.text.trim().split("\n").map((x: string) => x.trim()).filter(Boolean).slice(0, 3)) { lastSaid = s.slice(0, 240); line(`» ${s.slice(0, 240)}`); }
        else if (blk.type === "tool_use") { const t = toolLine(blk.name, blk.input); if (t) line(t); }
      }
    }
  });
  child.stderr.on("data", (b) => { err += b; });
  await new Promise<void>((res) => child.on("close", () => res()));
  clearTimeout(killer);
  await stopWatching();
  try { chrome.proc.kill(); } catch { /* gone */ }
  setTimeout(() => { try { rmSync(chrome.dir, { recursive: true, force: true }); } catch { /* best effort */ } }, 2_000);
  try { writeFileSync(join(out, `${c.id.replace(/[^\w.-]/g, "_")}-${Date.now()}.stream.jsonl`), stream.join("\n")); } catch { /* best effort */ }

  let res = last?.structured_output ?? (() => { const m = String(last?.result ?? "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } })();
  // Out of turns or time with no verdict: the work is still in the session — ask it once, with no tools, for the result
  // from what it actually did (22 Dec: VOT-040 / 044 / 058 used all 60 turns and returned nothing).
  const outOfTurns = /max_turns/.test(String(last?.subtype ?? ""));
  let cutShort = "";
  if (!res && !stopped && sid && (timedOut || outOfTurns)) {
    line(`» ${timedOut ? "Out of time" : "Out of turns"} — writing up what was done and seen so far.`);
    const got = await salvageVerdict(sid, env);
    if (got) { res = got; cutShort = timedOut ? `ran out of its ${boxMin} minutes` : `used all its ${MAX_TURNS} turns`; }
  }
  const ms = Date.now() - t0;
  if (!res) {
    const text = `${last?.result ?? ""} ${err}`;
    const why = stopped ? "The run was stopped before this case finished."
      : LIMIT_RE.test(text) ? (switchToNextAccount(text) ? "The Claude account's limit was reached mid-case; spine moved to the next signed-in account, so run this case again." : "The agent's plan limit was reached and no other signed-in account is left, so the case did not finish.")
      : /authenticate|OAuth|log ?in/i.test(text) ? "The agent could not sign in on this computer, so the case did not run (start spine from a terminal where `claude auth status` is signed in)."
      : timedOut ? `The case ran out of its ${boxMin} minutes before it could give a verdict.${lastSaid ? ` It was at: ${lastSaid}` : ""}`
      : /max_turns/.test(String(last?.subtype ?? "")) ? `The case used all its turns before it could give a verdict.${lastSaid ? ` It was at: ${lastSaid}` : ""}`
      : `The case ended without a result (${String(last?.result || last?.subtype || err.replace(/Ignoring \d+ permissions\.allow entr[^\n]*\n?/g, "").trim() || "no answer").replace(/\s+/g, " ").slice(0, 200)}).${lastSaid ? ` It was at: ${lastSaid}` : ""}`;
    // why it stopped, for Argus: T = out of time / turns (a platform matter), never a product verdict
    return { status: stopped ? "Not run" : "Couldn't tell", why, ms, steps: [], trace: stopped ? undefined : { actual: why, questions: [], model: o.model ?? process.env.SPINE_AGENT_MODEL ?? "claude-opus-5-5", turns: last?.num_turns, minutes: Math.round(ms / 6000) / 10, sessionId: last?.session_id, steps: [], cause: timedOut || /max_turns/.test(String(last?.subtype ?? "")) ? "T" : "G" } };
  }
  const status = VERDICT[res.status] ?? "Couldn't tell";
  const steps = (Array.isArray(res.steps) ? res.steps : []).map((s: any, i: number) => ({
    n: Number(s.n) || i + 1, words: String(s.step ?? s.did ?? ""),
    outcome: (s.how === "skipped" ? "not reached" : s.ok ? (/check/i.test(String(s.step)) ? "checked" : "done") : "failed") as AgentCaseResult["steps"][number]["outcome"],
    detail: [s.did && s.did !== s.step ? `Did: ${s.did}` : "", s.saw ? `Saw: ${s.saw}` : ""].filter(Boolean).join(" · ") || undefined,
  }));
  const b = Array.isArray(res.bugs) && res.bugs[0];
  const why = [String(res.actual ?? "").trim(), cutShort ? `(The case ${cutShort}; this is what it had done and seen by then.)` : "", res.questions?.length ? `Question for a person: ${res.questions.join(" ")}` : ""].filter(Boolean).join(" ");
  line(`» ${status === "Pass" ? "Done — it passed." : `Done — ${status.toLowerCase()}.`} ${String(res.actual ?? "").slice(0, 200)}`);
  return {
    status, why: why || "The agent gave no words.", ms, steps,
    bug: b ? { title: String(b.title), severity: "Medium", whatHappened: String(b.actual ?? ""), expected: String(b.expected ?? ""), where: b.steps ? String(b.steps) : undefined, shots: [] } : undefined,
    settings: Array.isArray(res.settings_switched) ? res.settings_switched.map((x: any) => ({ key: String(x.key), from: x.from, to: x.to })) : undefined,
    sessionId: last?.session_id, turns: last?.num_turns,
    trace: {
      actual: String(res.actual ?? "").trim(), questions: Array.isArray(res.questions) ? res.questions.map((q: unknown) => String(q)).filter(Boolean) : [],
      model: o.model ?? process.env.SPINE_AGENT_MODEL ?? "claude-opus-5-5", turns: last?.num_turns, minutes: Math.round(ms / 6000) / 10, sessionId: last?.session_id,
      rfxPo: res.rfx_po ? String(res.rfx_po) : undefined,
      cause: status === "Pass" ? undefined : (String(res.cause ?? "").trim().match(/^[A-H]/)?.[0] ?? (cutShort ? "T" : undefined)),
      steps: (Array.isArray(res.steps) ? res.steps : []).map((x: any, i: number) => ({ n: Number(x.n) || i + 1, step: String(x.step ?? ""), did: String(x.did ?? ""), saw: String(x.saw ?? ""), ok: !!x.ok, ...(x.how === "skipped" ? { skipped: true } : {}) })),
    },
  };
}
