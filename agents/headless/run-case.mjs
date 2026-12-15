#!/usr/bin/env node
/**
 * Run ONE Procol test case through Claude Code in headless mode (claude -p), on the Claude plan you are signed into
 * (no API key), and get back a JSON result your QA platform can read.
 *
 *   node agents/headless/run-case.mjs --case SRC-PR-009                      # a case spine knows (fetched with spine_case)
 *   node agents/headless/run-case.mjs --case-file my-case.json               # a case object (Aanya's spine-cases.json shape works)
 *   node agents/headless/run-case.mjs --case SRC-PR-009 --browser chrome     # drive your real Chrome (Claude in Chrome)
 *   node agents/headless/run-case.mjs --case SRC-PR-009 --dry                # print the command, run nothing
 *
 * Options: --company <id> (default 198678 PROCOL DEMO) · --run <run name> (default headless-<ddmm>) · --model <id>
 *          (default claude-opus-5-5) · --max-turns <n> (default 40) · --timeout-min <n> (default 25) · --out <dir>
 *          · --browser playwright|visible|chrome (default playwright: headless, parallel-safe, signed in by browser_signin;
 *            visible = the same Playwright browser in a window you can watch; chrome = your own Chrome via Claude in Chrome)
 *          · --account <name> (a Claude sign-in named in agents/headless/accounts.json → its CLAUDE_CONFIG_DIR; default =
 *            the account `claude` is signed in with)
 *          · --quiet (no live lines; by default every tool call is printed as it happens, and the whole stream is saved
 *            as <out>/<case>.stream.jsonl)
 *
 * Exit codes: 0 = a result came back · 1 = the run failed (see the JSON) · 2 = plan limit or sign-in problem: stop
 * the batch and resume later · 3 = bad arguments.
 *
 * Safety: no --dangerously-skip-permissions / bypassPermissions. The session gets an explicit allow-list (the procol
 * and spine MCP tools, which carry the guards: our own records only, QA vendors only, approvals by item_uuid,
 * settings only through the config tools with restore) plus read-only file tools, and --permission-mode dontAsk,
 * so anything not on the list is refused instead of waiting for a click. No Bash, no file edits.
 */
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, unlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const RCA = resolve(HERE, "..", "..");                       // procol-rca-wt
const PROJECT = "/Users/animesh/Desktop/procol";              // where .mcp.json, .claude/agents and the skills live
const MCP_SOURCE = join(PROJECT, ".mcp.json");
const SCHEMA = join(HERE, "case-result.schema.json");

// ---------- arguments ----------
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : dflt; };
const flag = (name) => argv.includes(`--${name}`);
const today = new Date(); const ddmm = `${String(today.getDate()).padStart(2, "0")}${String(today.getMonth() + 1).padStart(2, "0")}`;
const caseId = opt("case");
const caseFile = opt("case-file");
const company = Number(opt("company", "198678"));
const run = opt("run", `headless-${ddmm}`);
const model = opt("model", "claude-opus-5-5");
const maxTurns = Number(opt("max-turns", "40"));
const timeoutMin = Number(opt("timeout-min", "25"));
const browser = opt("browser", "playwright");
const outDir = resolve(opt("out", join(RCA, "prototype", "data", "evidence", run, "headless")));
const dry = flag("dry");

const account = opt("account", "");
if ((!caseId && !caseFile) || !["playwright", "visible", "chrome"].includes(browser) || !/^[a-z0-9][a-z0-9_-]{1,60}$/i.test(run)) {
  console.error("usage: run-case.mjs (--case <ID> | --case-file <file.json>) [--company 198678] [--run name] [--browser playwright|chrome] [--model id] [--max-turns 40] [--timeout-min 25] [--out dir] [--dry]");
  process.exit(3);
}

// ---------- the case ----------
let caseObj = null;
if (caseFile) {
  const raw = JSON.parse(readFileSync(resolve(caseFile), "utf8"));
  caseObj = Array.isArray(raw?.cases) ? (caseId ? raw.cases.find((c) => c.id === caseId) : raw.cases[0]) : raw;
  if (!caseObj) { console.error(`case ${caseId} not found in ${caseFile}`); process.exit(3); }
}
const id = String(caseObj?.id ?? caseObj?.case_id ?? caseObj?.["TC ID"] ?? caseId);

function caseText(c) {
  if (!c) return `The case is ${id}. Read it in full with the spine tool spine_case {"id": "${id}"} before anything else — every column.`;
  const steps = Array.isArray(c.steps) ? c.steps.map((s, i) => `${i + 1}. ${s}`).join("\n") : String(c.steps ?? c["Test Steps"] ?? "");
  const line = (k, v) => (v ? `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}\n` : "");
  return [
    line("Case", id), line("Title", c.title ?? c["Test Case"]), line("Module", c.module ?? c["Module"]), line("Scenario", c.scenario ?? c["Test Scenario"]),
    line("Role", c.role), line("Portal", c.portal), line("Pre-conditions", c.preconditions ?? c["Preconditions"]),
    line("Configs needed", c.configs), line("Continues from", c.continuesFrom), line("Test data", c.data ?? c.testData ?? c["Test Data"]),
    `Test steps:\n${steps}\n`, line("Expected result", c.expected ?? c["Expected Result"]), line("Checks by surface", c.checks),
    line("Lane hint", c.lane), line("PRD rules", c.rules), line("Comment", c.comment),
  ].join("");
}

// ---------- MCP servers: only the ones this run needs, from the project's own .mcp.json ----------
const all = JSON.parse(readFileSync(MCP_SOURCE, "utf8")).mcpServers ?? {};
const servers = { procol: all.procol, spine: all.spine };
if (browser === "playwright") servers["browser-headless"] = all["browser-headless"];
if (browser === "visible") servers["browser"] = all["browser"];
for (const [k, v] of Object.entries(servers)) if (!v) { console.error(`MCP server "${k}" is missing from ${MCP_SOURCE}`); process.exit(3); }
const mcpFile = join(tmpdir(), `procol-headless-mcp-${process.pid}.json`);
writeFileSync(mcpFile, JSON.stringify({ mcpServers: servers }), { mode: 0o600 });

const browserTools = { playwright: "mcp__browser-headless", visible: "mcp__browser", chrome: "mcp__claude-in-chrome" }[browser];
const allowed = ["mcp__procol", "mcp__spine", browserTools, "Read", "Grep", "Glob"];
const denied = ["Bash", "Write", "Edit", "NotebookEdit", "WebFetch", "WebSearch"];

const rules = `You are the Procol execution agent, running ONE test case unattended. Nobody can answer questions during this run.
Company: ${company}. Run name: ${run} (call procol run_start with it once if it has no baseline yet). Browser: ${browser === "chrome" ? "Claude in Chrome (the user's own Chrome; never type a code or password, never sign anyone out)" : `the ${browser === "visible" ? "browser" : "browser-headless"} tools (sign in first with procol browser_signin and load it with browser_set_storage_state; never type a code or password)${browser === "visible" ? " — this browser is on the tester's screen, so they are watching it" : ""}`}.
Method: the procol-execute skill and /Users/animesh/Desktop/procol-rca-wt/docs/Execution_Playbook_2026-12-12.md (rules §3).
1. Read the case fully. Decide its lane: ui (what the screen shows), api (a rule behind the screen), both.
2. Build the start state with spine_build_state or the procol tools — only records this run makes, above the run's baseline. People: use the company's EXISTING vendors and team users (no separate QA team or QA vendors are needed); vendor-side steps sign in only a vendor that procol browser_signin can sign in.
3. Settings the case needs: only through config_read / config_switch, and config_restore right after; never a setting of class mails, integration or access.
4. Do the Test Steps exactly as written, in order, on the portal the case names — spine_run_case first, the browser where spine stops. Never replace a written step by another step or a request; if only requests were possible for a screen case, the status is at best "Couldn't Tell".
5. Judge from the case's Expected Result (the PRD), never from the code. A suspected bug gets a control run first.
6. Record the attempt with procol ledger_append (run ${run}, with the step trace).
7. Approvals only by the record's own item_uuid. Never touch records that are not ours. If something would need a person, stop that part and put it in "questions".
HOW YOU TALK (the tester watches your words live, like a colleague narrating): before every action write ONE short sentence in plain English with Procol's own screen words — what you are about to do and why ("Opening the event's Settings menu to look for Extend Submission Time."). After every check write one sentence saying what you saw ("The end time moved from 4:30 PM to 5:00 PM — 30 minutes, as the case expects."). When something fails or is missing, say it plainly and what you will try next. Never name tools, code, ids of tools or JSON in these sentences.
Your final answer is ONLY the JSON object of the result schema — no other words.`;

const prompt = `Run this Procol test case now and return the result JSON.\n\n${caseText(caseObj)}`;

const args = [
  "-p", prompt,
  "--output-format", "stream-json", "--verbose",
  "--json-schema", readFileSync(SCHEMA, "utf8"),
  "--model", model,
  "--max-turns", String(maxTurns),
  "--permission-mode", "dontAsk",
  "--allowedTools", ...allowed,
  "--disallowedTools", ...denied,
  "--mcp-config", mcpFile,
  "--strict-mcp-config",
  "--append-system-prompt", rules,
  "--add-dir", RCA,
  ...(browser === "chrome" ? ["--chrome"] : []),
];

// ---------- use the Claude plan, not an API key ----------
const env = { ...process.env };
for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"]) if (env[k]) { console.error(`note: ${k} is set in your shell — removed for this run so it uses your Claude plan, not API billing`); delete env[k]; }
if (account) {
  let accounts = {};
  try { accounts = JSON.parse(readFileSync(join(HERE, "accounts.json"), "utf8")).accounts ?? {}; } catch { /* none */ }
  const dir = accounts[account]?.configDir;
  if (!dir) { console.error(`no Claude account "${account}" in agents/headless/accounts.json`); process.exit(3); }
  env.CLAUDE_CONFIG_DIR = dir;
}

if (dry) {
  console.log(JSON.stringify({ cwd: PROJECT, command: "claude", args: args.map((a) => (a.length > 160 ? a.slice(0, 157) + "…" : a)), mcpServers: Object.keys(servers), out: outDir }, null, 1));
  try { unlinkSync(mcpFile); } catch { /* gone */ }
  process.exit(0);
}

// ---------- run ----------
mkdirSync(outDir, { recursive: true });
const started = Date.now();
console.error(`▶ ${id} · company ${company} · run ${run} · ${browser} · ${model}${account ? ` · account ${account}` : ""} · max ${maxTurns} turns`);
const child = spawn("claude", args, { cwd: PROJECT, env, stdio: ["ignore", "pipe", "pipe"] });
let stdout = "", stderr = "", pending = "", toolCalls = 0;
const quiet = flag("quiet");
const short = (v, n = 90) => { const s = typeof v === "string" ? v : JSON.stringify(v ?? ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
const tick = () => new Date().toTimeString().slice(0, 8);
// live progress: one line per tool call and per short note, as they happen (stream-json events). The same lines go to
// <out>/live.json (spine's Agent runs page shows it) and every raw event to <out>/<case>.stream.jsonl.
const streamFile = join(outDir, `${id}.stream.jsonl`);
const liveFile = join(outDir, "live.json");
writeFileSync(streamFile, "");
const recent = [];
let liveWrittenAt = 0;
const writeLive = (extra = {}, force = false) => {
  if (!force && Date.now() - liveWrittenAt < 1000) return;
  liveWrittenAt = Date.now();
  try { writeFileSync(liveFile, JSON.stringify({ case_id: id, run, company, browser, model, pid: process.pid, startedAt: new Date(started).toISOString(), updatedAt: new Date().toISOString(), state: "running", toolCalls, lines: recent.slice(-40), ...extra })); } catch { /* best effort */ }
};
writeLive({}, true);
function show(ev) {
  if (!ev || ev.type !== "assistant") return;
  for (const b of ev.message?.content ?? []) {
    let line = null;
    if (b.type === "tool_use") {
      toolCalls++;
      const name = String(b.name).replace(/^mcp__/, "").replace(/__/, " › ");
      const inp = b.input ?? {};
      const hint = inp.url ?? inp.path ?? inp.id ?? inp.case_id ?? inp.key ?? inp.element ?? inp.text ?? inp.sql ?? inp.query ?? (Object.keys(inp).length ? inp : "");
      line = { t: tick(), n: toolCalls, tool: name, hint: hint ? short(hint) : "" };
      if (!quiet) console.error(`  ${line.t}  ${String(toolCalls).padStart(3)} ${name}${line.hint ? `  ${line.hint}` : ""}`);
    } else if (b.type === "text" && b.text?.trim()) {
      const t = b.text.trim().split("\n")[0];
      if (!t.startsWith("{")) { line = { t: tick(), note: short(t, 160) }; if (!quiet) console.error(`  ${line.t}      ${line.note}`); }
    }
    if (line) recent.push(line);
  }
  writeLive();
}
child.stdout.on("data", (d) => {
  stdout += d; pending += d;
  let nl;
  while ((nl = pending.indexOf("\n")) >= 0) {
    const line = pending.slice(0, nl); pending = pending.slice(nl + 1);
    try { appendFileSync(streamFile, line + "\n"); } catch { /* best effort */ }
    try { show(JSON.parse(line)); } catch { /* partial */ }
  }
});
child.stderr.on("data", (d) => (stderr += d));
const killer = setTimeout(() => { stderr += `\n[run-case] stopped after ${timeoutMin} min`; child.kill("SIGTERM"); }, timeoutMin * 60_000);
const code = await new Promise((res) => child.on("close", res));
clearTimeout(killer);
try { unlinkSync(mcpFile); } catch { /* gone */ }

let meta = null;
for (const line of stdout.trim().split("\n").reverse()) { try { const ev = JSON.parse(line); if (ev?.type === "result") { meta = ev; break; } } catch { /* not JSON */ } }
let result = meta?.structured_output ?? null;
if (!result && typeof meta?.result === "string") { const m = meta.result.match(/\{[\s\S]*\}/); if (m) { try { result = JSON.parse(m[0]); } catch { /* prose */ } } }

const text = `${meta?.result ?? ""}\n${stderr}`;
const planStop = /usage limit|rate limit|limit reached|Failed to authenticate|OAuth|not logged in|log in again/i.test(text);
const record = {
  case_id: id, at: new Date().toISOString(), run, company, browser, model, account: account || "default",
  minutes: Math.round((Date.now() - started) / 600) / 100,
  ok: !!result && !meta?.is_error,
  result: result ?? { case_id: id, status: "Not Run", actual: planStop ? "stopped: Claude plan limit or sign-in" : "no result came back", steps: [] },
  session_id: meta?.session_id, num_turns: meta?.num_turns, is_error: meta?.is_error ?? true,
  models: Object.keys(meta?.modelUsage ?? {}),
  tokens: meta?.usage ? { in: meta.usage.input_tokens ?? 0, out: meta.usage.output_tokens ?? 0, cacheRead: meta.usage.cache_read_input_tokens ?? 0, cacheWrite: meta.usage.cache_creation_input_tokens ?? 0 } : undefined,
  reopen: meta?.session_id ? `claude --resume ${meta.session_id}` : undefined,
  permission_denials: meta?.permission_denials ?? [], exit_code: code,
  error: result ? undefined : (meta?.result ?? stderr).slice(0, 2000),
};
writeFileSync(join(outDir, `${id}.json`), JSON.stringify(record, null, 1));
appendFileSync(join(outDir, "results.jsonl"), JSON.stringify(record) + "\n");
writeLive({ state: "done", status: record.result.status, actual: record.result.actual, minutes: record.minutes, turns: record.num_turns, planStop }, true);
console.log(JSON.stringify(record.result, null, 1));
console.error(`■ ${id}: ${record.result.status} · ${record.minutes} min · ${record.num_turns ?? "?"} turns · ${record.models.join(", ") || model}${record.tokens ? ` · ${Math.round(record.tokens.out / 1000)}k tokens written` : ""}${record.reopen ? ` · reopen: ${record.reopen}` : ""}${record.permission_denials.length ? ` · ${record.permission_denials.length} tool calls refused (not on the allow-list)` : ""} → ${join(outDir, `${id}.json`)}`);
process.exit(planStop ? 2 : record.ok ? 0 : 1);
