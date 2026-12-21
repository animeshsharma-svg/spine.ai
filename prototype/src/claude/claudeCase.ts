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
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright-core";
import type { SheetCase } from "../checks/sheetCases.js";
import { correctionWords } from "./stepCorrections.js";

const PROTO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RCA = resolve(PROTO, "..");
// .mcp.json + the skills; this checkout unless set (19 Dec 2026: it named Animesh's laptop, so the engine was off on every other Mac)
const PROJECT = process.env.SPINE_AGENTS_PROJECT ?? RCA;
const CHROME = process.env.SPINE_CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SCHEMA = join(RCA, "agents", "headless", "case-result.schema.json");
const EVID = join(PROTO, "data", "evidence");

let ready: { ok: boolean; why: string } | null = null;
/** Is the agent engine usable here? (installed, signed in with the Claude plan, not switched off) */
export function agentEngine(): { ok: boolean; why: string } {
  if (ready) return ready;
  if (process.env.SPINE_EXECUTOR === "builtin") return (ready = { ok: false, why: "switched off (SPINE_EXECUTOR=builtin)" });
  if (!existsSync(join(PROJECT, ".mcp.json")) || !existsSync(SCHEMA)) return (ready = { ok: false, why: "the agent set-up is not on this computer" });
  try {
    const r = spawnSync("claude", ["auth", "status"], { encoding: "utf8", timeout: 20_000 });
    const s = JSON.parse(r.stdout || "{}");
    ready = s.loggedIn && s.authMethod === "claude.ai" ? { ok: true, why: `signed in (${s.orgName ?? "plan"})` } : { ok: false, why: "not signed in — run `claude auth login` in a terminal and start spine from there" };
  } catch { ready = { ok: false, why: "the agent program is not installed" }; }
  return ready;
}

type Verdict = "Pass" | "Fail" | "Partly checked" | "Couldn't tell" | "Not run";
const VERDICT: Record<string, Verdict> = { Pass: "Pass", Fail: "Fail", Observation: "Partly checked", "Couldn't Tell": "Couldn't tell", Blocked: "Not run", "Not Run": "Not run" };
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

function caseText(c: SheetCase, companyId: number): string {
  const steps = (Array.isArray(c.steps) ? c.steps.map((x, i) => `${i + 1}. ${String(x).replace(/^\d+[.)]\s*/, "").trim()}`).join("\n") : String(c.steps ?? "")).trim();
  const fix = correctionWords(companyId, c.id);
  const line = (k: string, v: unknown) => (v && String(v).trim() && !/^(none|-)$/i.test(String(v).trim()) ? `${k}: ${String(v).trim()}\n` : "");
  return [line("Case", c.id), line("Title", c.title), line("Module", c.module), line("Scenario", c.scenario), line("Role", c.role), line("Portal", c.portal),
    line("Pre-conditions", c.preconditions), line("Configs needed", c.configs), line("Test data", c.testData), `Test steps:\n${steps}\n`,
    line("Expected result", c.expected), line("Reference", c.reference), fix ? `\n${fix}\n` : ""].join("");
}

/** the company's own buyer site when it is not cpanel (procol-ui-tests/.plans/company-sites.json, e.g. KFIN's preview frontend) */
function site(company: number): string {
  try {
    const u = JSON.parse(readFileSync(join(RCA, "procol-ui-tests", ".plans", "company-sites.json"), "utf8"))?.[String(company)]?.appUrl;
    return u ? `\nSite: this company is tested on ${String(u).replace(/\/$/, "")} (not cpanel.ag-ri.in) — open every buyer page there; browser_signin puts the sign-in on that site too.` : "";
  } catch { return ""; }
}

function rules(company: number, run: string, visible: boolean, reused = false): string {
  const vendor = vendorFor(company);
  return `You are the Procol execution agent, running ONE test case unattended for spine.ai. Nobody can answer questions during this run.
Company: ${company}. Run name: ${run} (call procol run_start with it once if it has no baseline yet).
Browser: the "browser" tools drive a Chrome that spine shows to the tester live${visible ? " (they are also watching its window)" : ""}. ${reused ? "This Chrome is SHARED by every case of this run and an earlier case has ALREADY SIGNED IT IN (buyer, and vendor if it was needed). Open the page you need straight away; sign in again only if you land on a login page." : `This Chrome stays open for the next cases of this run, so sign in ONCE, for both sides: procol browser_signin for the company's buyer${vendor ? ` and procol browser_signin app "vendor" with vendor_company ${vendor.vendorCompany} (${vendor.vendorName})` : ""}, then ONE browser_set_storage_state with the file it names — both sign-ins stay in it — then open the page.`} Never type a code or password.
Vendor side: a step on the Vendor Portal (or "log in as the vendor") is done on https://quotes.ag-ri.in in a second browser tab, ${vendor ? `signed in as this client's Internal Procol Vendor (company ${vendor.vendorCompany}, ${vendor.vendorName}) — use records whose vendor is this vendor, so the vendor can see them` : "signed in as a vendor procol browser_signin can sign in"}. Never skip or fake a vendor step; switch tabs between buyer and vendor, do not sign out.
Method: the procol-qa and procol-setup skills (.claude/skills in this project).${site(company)}
0. PLAN FIRST — after the reads you need (the skills, the records to use) and BEFORE your first browser step, call procol show_plan with your plan, one string per thing you will do on screen ("Buyer portal: open Purchase Order 6500001256", "Vendor portal: open Purchase Orders and find it"), in Procol's screen words, naming the portal and the record. The tester sees it live and may correct it. Then follow it; if it changes, call show_plan again.
1. Read the case. Decide its lane: ui (what the screen shows), api (a rule behind the screen), both.
2. Build the start state with spine_build_state or the procol tools — only records this run makes, above the run's baseline.
3. People: use the company's EXISTING team users — no separate QA team is needed. Vendor: ${vendor ? `the client's Internal Procol Vendor (company ${vendor.vendorCompany}) for anything the vendor must see or do; pick or make records with that vendor on them` : "only a vendor that procol browser_signin can sign in; if a named vendor cannot be signed in, say so and use one that can"}.
4. Settings the case needs: only through config_read / config_switch, and config_restore right after; never a setting of class mails, integration or access.
5. Do the Test Steps exactly as written, in order, on the portal the case names. Never replace a written step by another step or a request; if only requests were possible for a screen step, the status is at best "Couldn't Tell".
6. Judge from the case's Expected Result (the PRD), never from the code. A suspected bug gets a control run first.
7. Approvals only by the record's own item_uuid. Never touch records this run did not make.
HOW YOU TALK — the tester watches your words live, like a colleague narrating. Before every action write ONE short plain-English sentence with Procol's own screen words: what you are about to do and why ("Opening Purchase Requisitions to find an open PR line."). After every check write one sentence saying what you saw ("The PR shows 2 line items, both Open."). When you are stuck, say exactly where and why ("Stuck on step 4: there is no 'Details' on the line — checking the ⋮ menu next."). Never name tools, code or JSON in these sentences.
8. Nobody answers during the run. When the case leaves a choice open (which record, which vendor, which value), take the most sensible one yourself, say which in "actual", and put the question in "questions". Use "Not Run" only when no safe choice exists.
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
  /** what only a person can answer — listed together in the run report (unattended runs, 19 Dec 2026) */
  questions?: string[];
}

/**
 * Run one case with the agent. line(text) = a line for the page ("» …" = the agent's own words, shown as written);
 * frame(b64) = a live picture; setStop(fn) gives the runner a way to stop it.
 */
export async function runCaseWithAgent(c: SheetCase, o: { companyId: number; visible?: boolean; run?: string; timeoutMin?: number; model?: string; browserKey?: string; onPlan?: (steps: string[]) => void },
  line: (l: string) => void, frame: (b64: string) => void, setStop: (fn: () => void) => void): Promise<AgentCaseResult> {
  const t0 = Date.now();
  const d = new Date();
  const run = o.run ?? `spine-${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}`;
  const out = join(EVID, run, "agent");
  mkdirSync(out, { recursive: true });
  const { chrome, reused } = await chromeFor(o.browserKey, !!o.visible);
  line(reused ? "» Reading the case — the browser is already open and signed in from the last case." : "» Getting a browser ready and reading the case.");
  const stopWatching = await watchScreen(chrome.endpoint, frame);
  const all = JSON.parse(readFileSync(join(PROJECT, ".mcp.json"), "utf8")).mcpServers ?? {};
  const planFlag = join(out, `.plan-${c.id.replace(/[^\w.-]/g, "_")}-${t0}`);
  const mcp = {
    mcpServers: {
      procol: { ...all.procol, env: { ...(all.procol?.env ?? {}), SPINE_PLAN_FLAG: planFlag } }, spine: all.spine,
      browser: { command: all.browser?.command ?? all["browser-headless"]?.command, args: ["--cdp-endpoint", chrome.endpoint, "--caps", "storage", "--output-dir", join(out, "browser")] },
    },
  };
  // (planFlag is defined above, with the tool servers)
  // THE PLAN COMES FIRST, enforced (21 Dec 2026: asked in words, the agent still clicked first): every browser tool is
  // refused until spine has seen the "PLAN:" message (it writes planFlag then), so the tester always sees the plan
  // before the first click
  const hookSettings = JSON.stringify({ hooks: { PreToolUse: [{ matcher: "mcp__browser__.*", hooks: [{ type: "command", command: `test -f '${planFlag}' || { n=$(cat '${planFlag}.n' 2>/dev/null || echo 0); n=$((n+1)); echo $n > '${planFlag}.n'; [ $n -gt 3 ] && exit 0; echo 'Locked: call the procol show_plan tool first with your plan (one string per screen step: portal, screen, record). A plan in your thinking or in text does not count. The browser unlocks as soon as show_plan is called. Do not work around the browser with scripts.' >&2; exit 2; }` }] }] } });
  const mcpFile = join(chrome.dir, "mcp.json");
  writeFileSync(mcpFile, JSON.stringify(mcp), { mode: 0o600 });
  const args = ["-p", `Run this Procol test case now and return the result JSON.\n\n${caseText(c, o.companyId)}\nBEFORE YOUR FIRST BROWSER STEP (after any look-ups), call the procol show_plan tool with every step you will do on screen, in order — the portal (Buyer / Vendor), the screen, the record (e.g. "Vendor portal: open Purchase Orders and open PO 6600000681"). The tester checks it live and may correct it. The browser tools stay locked until you call it; never replace the browser with scripts to get round it.`,
    "--output-format", "stream-json", "--verbose", "--json-schema", readFileSync(SCHEMA, "utf8"), "--model", o.model ?? process.env.SPINE_AGENT_MODEL ?? "claude-opus-5-5",
    "--max-turns", String(Number(process.env.SPINE_AGENT_MAX_TURNS) || 120), "--permission-mode", "dontAsk", "--allowedTools", "mcp__procol", "mcp__spine", "mcp__browser", "Read", "Grep", "Glob",
    "--disallowedTools", "Bash", "Write", "Edit", "NotebookEdit", "WebFetch", "WebSearch", "--mcp-config", mcpFile, "--strict-mcp-config",
    "--append-system-prompt", rules(o.companyId, run, !!o.visible, reused), "--add-dir", RCA, "--settings", hookSettings];
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN; // the Claude plan, never API billing
  // a request that gets no answer (the Mac slept, the network dropped) is tried again after 3 minutes, not the CLI's
  // default 10 — which is also when the watchdog gave up, so the retry never came (19–20 Dec GMMCO: 25 cases lost)
  env.API_TIMEOUT_MS = env.API_TIMEOUT_MS ?? "180000";
  const child = spawn("claude", args, { cwd: PROJECT, env, stdio: ["ignore", "pipe", "pipe"] });
  let stopped = false;
  const stopAll = () => { stopped = true; try { child.kill("SIGTERM"); } catch { /* gone */ } };
  setStop(stopAll);
  const killer = setTimeout(() => { line(`» Stopping: the case took longer than ${o.timeoutMin ?? 25} minutes.`); stopAll(); }, (o.timeoutMin ?? 25) * 60_000);
  let pending = "", last: any = null, err = "";
  const stream: string[] = [];
  child.stdout.on("data", (b) => {
    pending += b;
    let nl: number;
    while ((nl = pending.indexOf("\n")) >= 0) {
      const raw = pending.slice(0, nl); pending = pending.slice(nl + 1);
      stream.push(raw);
      let ev: any; try { ev = JSON.parse(raw); } catch { continue; }
      if (ev.type === "result") { last = ev; continue; }
      if (ev.type !== "assistant") continue;
      for (const blk of ev.message?.content ?? []) {
        if (blk.type === "text" && /(^|\n)\s*[#*]*\s*(my |the |here'?s my )?plan\b[^\n]*:?/i.test(blk.text ?? "") && (blk.text.match(/^\s*\d+[.)]\s+/gm) ?? []).length >= 2) {
          // the agent's plan: shown as a list beside the case's written steps, where the tester can correct it
          const steps = blk.text.split("\n").map((x: string) => x.trim()).filter((x: string) => /^\d+[.)]\s+/.test(x)).map((x: string) => x.replace(/^\d+[.)]\s+/, "").replace(/\*\*/g, "").slice(0, 300));
          if (steps.length) { try { writeFileSync(planFlag, "seen"); } catch { /* the hook keeps asking */ } o.onPlan?.(steps); line(`» My plan: ${steps.length} steps (shown beside the case — correct them if they are wrong).`); }
        } else if (blk.type === "text" && blk.text?.trim() && !blk.text.trim().startsWith("{")) for (const s of blk.text.trim().split("\n").map((x: string) => x.trim()).filter(Boolean).slice(0, 3)) line(`» ${s.slice(0, 240)}`);
        else if (blk.type === "tool_use" && /show_plan$/.test(blk.name) && Array.isArray(blk.input?.steps)) {
          const steps = blk.input.steps.map((x: unknown) => String(x).replace(/^\d+[.)]\s*/, "").slice(0, 300)).filter(Boolean);
          if (steps.length) { o.onPlan?.(steps); line(`» My plan: ${steps.length} steps (shown beside the case — correct them if they are wrong).`); }
        }
        else if (blk.type === "tool_use") { const t = toolLine(blk.name, blk.input); if (t) line(t); }
      }
    }
  });
  child.stderr.on("data", (b) => { err += b; });
  await new Promise<void>((res) => child.on("close", () => res()));
  clearTimeout(killer);
  await stopWatching();
  try { rmSync(planFlag, { force: true }); rmSync(`${planFlag}.n`, { force: true }); } catch { /* gone */ }
  // a shared Chrome stays for the next case — unless this one ended without a result (frozen / stopped: start clean)
  const clean = !!last && !stopped;
  if (o.browserKey && clean) parkChrome(o.browserKey);
  else if (o.browserKey) closeAgentBrowser(o.browserKey);
  else closeChrome(chrome);
  try { writeFileSync(join(out, `${c.id.replace(/[^\w.-]/g, "_")}-${Date.now()}.stream.jsonl`), stream.join("\n")); } catch { /* best effort */ }

  const res = last?.structured_output ?? (() => { const m = String(last?.result ?? "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } })();
  const ms = Date.now() - t0;
  if (!res) {
    err = err.split("\n").filter((l) => !/workspace has not been trusted|Ignoring \d+ permissions/i.test(l)).join("\n").trim();
    const text = `${last?.result ?? ""} ${err}`;
    const why = stopped ? "The run was stopped before this case finished."
      : /usage limit|rate limit|limit reached/i.test(text) ? "The agent's plan limit was reached, so the case did not finish. It runs again after the limit resets."
      : /authenticate|OAuth|log ?in/i.test(text) ? "The agent could not sign in on this computer, so the case did not run (start spine from a terminal where `claude auth status` is signed in)."
      : last?.subtype === "error_max_turns" ? `The agent used all its ${last?.num_turns ?? "allowed"} moves before it finished, so there is no verdict. This is the automation's limit, not a bug in Procol.`
      : `The case ended without a result (${String(last?.result ?? err ?? "no answer").replace(/\s+/g, " ").slice(0, 200)}).`;
    return { status: stopped ? "Not run" : "Couldn't tell", why, ms, steps: [] };
  }
  const status = VERDICT[res.status] ?? "Couldn't tell";
  const steps = (Array.isArray(res.steps) ? res.steps : []).map((s: any, i: number) => ({
    n: Number(s.n) || i + 1, words: String(s.step ?? s.did ?? ""),
    outcome: (s.how === "skipped" ? "not reached" : s.ok ? (/check/i.test(String(s.step)) ? "checked" : "done") : "failed") as AgentCaseResult["steps"][number]["outcome"],
    detail: [s.did && s.did !== s.step ? `Did: ${s.did}` : "", s.saw ? `Saw: ${s.saw}` : ""].filter(Boolean).join(" · ") || undefined,
  }));
  const b = Array.isArray(res.bugs) && res.bugs[0];
  const why = [String(res.actual ?? "").trim(), res.questions?.length ? `Question for a person: ${res.questions.join(" ")}` : ""].filter(Boolean).join(" ");
  line(`» ${status === "Pass" ? "Done — it passed." : `Done — ${status.toLowerCase()}.`} ${String(res.actual ?? "").slice(0, 200)}`);
  return {
    status, why: why || "The agent gave no words.", ms, steps,
    bug: b ? { title: String(b.title), severity: "Medium", whatHappened: String(b.actual ?? ""), expected: String(b.expected ?? ""), where: b.steps ? String(b.steps) : undefined, shots: [] } : undefined,
    settings: Array.isArray(res.settings_switched) ? res.settings_switched.map((x: any) => ({ key: String(x.key), from: x.from, to: x.to })) : undefined,
    sessionId: last?.session_id, turns: last?.num_turns,
    questions: Array.isArray(res.questions) ? res.questions.map((q: unknown) => String(q).trim()).filter(Boolean) : undefined,
  };
}
