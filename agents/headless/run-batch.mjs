#!/usr/bin/env node
/**
 * Run many Procol test cases through headless Claude Code, ONE AT A TIME (the Claude plan's limit is shared), and
 * resume where it stopped. Each case is a separate `run-case.mjs` call, so one bad case never takes the batch down.
 *
 *   node agents/headless/run-batch.mjs --cases agents/bench/sample.json --limit 10
 *   node agents/headless/run-batch.mjs --cases test-cases/from-aanya/<prd>/spine-cases.json --run bench-1512-aanya-x
 *   node agents/headless/run-batch.mjs --ids SRC-PR-009,SRC-CRE-014 --browser chrome
 *
 * Options: --cases <file> (an array, or {cases:[…]}: bench sample, Aanya's spine-cases.json, any list with "id")
 *          · --ids A,B,C · --only-module <text> · --limit N · --run <name> · --company <id> · --browser · --model
 *          · --max-turns · --timeout-min · --pause-sec <seconds between cases, default 20> · --dry
 * Already-finished cases (in <out>/results.jsonl with a result) are skipped, so re-running the same command resumes.
 * A plan-limit / sign-in stop (exit 2) ends the batch with a message saying when to rerun.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const RCA = resolve(HERE, "..", "..");
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : d; };
const flag = (n) => argv.includes(`--${n}`);
const today = new Date(); const ddmm = `${String(today.getDate()).padStart(2, "0")}${String(today.getMonth() + 1).padStart(2, "0")}`;
const run = opt("run", `headless-${ddmm}`);
const out = resolve(opt("out", join(RCA, "prototype", "data", "evidence", run, "headless")));
const pauseSec = Number(opt("pause-sec", "20"));
const limit = Number(opt("limit", "0"));

// ---------- which cases ----------
let list = [];
let caseFile = opt("cases");
if (caseFile) {
  caseFile = resolve(caseFile);
  const raw = JSON.parse(readFileSync(caseFile, "utf8"));
  list = (Array.isArray(raw) ? raw : raw.cases ?? []).map((c) => (typeof c === "string" ? { id: c } : c));
}
const ids = opt("ids");
if (ids) { const want = ids.split(",").map((s) => s.trim()).filter(Boolean); list = list.length ? list.filter((c) => want.includes(c.id)) : want.map((id) => ({ id })); }
const mod = opt("only-module");
if (mod) list = list.filter((c) => String(c.module ?? "").toLowerCase().includes(mod.toLowerCase()));
if (!list.length) { console.error("no cases — give --cases <file> and/or --ids A,B"); process.exit(3); }

// a case is run "inline" (its whole text sent) when the file holds more than an id + title, else spine fetches it
const full = (c) => !!(c.steps || c["Test Steps"] || c.expected || c["Expected Result"]);

const done = new Set();
const resultsFile = join(out, "results.jsonl");
if (existsSync(resultsFile)) for (const l of readFileSync(resultsFile, "utf8").split("\n")) { try { const r = JSON.parse(l); if (r.ok) done.add(r.case_id); } catch { /* skip */ } }
let todo = list.filter((c) => !done.has(String(c.id)));
if (limit) todo = todo.slice(0, limit);
console.error(`${list.length} cases · ${done.size} already done · ${todo.length} to run now · run ${run} · results → ${out}`);

const pass = ["company", "browser", "model", "max-turns", "timeout-min", "account"].flatMap((k) => (opt(k) ? [`--${k}`, opt(k)] : []));
const summary = { run, startedAt: new Date().toISOString(), counts: {}, cases: [] };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [i, c] of todo.entries()) {
  const args = [join(HERE, "run-case.mjs"), "--run", run, "--out", out, ...pass, ...(full(c) && caseFile ? ["--case-file", caseFile, "--case", String(c.id)] : ["--case", String(c.id)]), ...(flag("dry") ? ["--dry"] : [])];
  console.error(`\n[${i + 1}/${todo.length}] ${c.id}${c.title ? ` — ${c.title}` : ""}`);
  const code = await new Promise((res) => { const p = spawn(process.execPath, args, { stdio: ["ignore", "pipe", "inherit"] }); let o = ""; p.stdout.on("data", (d) => (o += d)); p.on("close", (k) => { try { const r = JSON.parse(o); summary.cases.push({ id: c.id, status: r.status, actual: r.actual }); summary.counts[r.status] = (summary.counts[r.status] ?? 0) + 1; } catch { /* dry or no JSON */ } res(k); }); });
  if (flag("dry")) { summary.cases = []; summary.counts = {}; break; }
  if (code === 2) { console.error(`\n⏸ stopped: the Claude plan limit or the sign-in stopped the run. Rerun the same command later — finished cases are skipped.`); break; }
  if (i < todo.length - 1) await sleep(pauseSec * 1000);
}

summary.endedAt = new Date().toISOString();
if (!flag("dry") && existsSync(out)) writeFileSync(join(out, `summary-${Date.now()}.json`), JSON.stringify(summary, null, 1));
console.error(`\nDone: ${Object.entries(summary.counts).map(([k, v]) => `${v} ${k}`).join(" · ") || "nothing run"} → ${out}`);
