/**
 * Headless Claude Code runs (15 Dec 2026) — the cases run by `agents/headless/run-case.mjs` / `run-batch.mjs`
 * (claude -p on the Claude plan), shown live on the Agent runs page, and started from it.
 *   GET  /api/headless                 live cases (agents write <run>/headless/live.json as they work), the batch running
 *                                      now, and the recent runs' results (results.jsonl)
 *   GET  /api/headless/case?run=&case= one finished case's record (result JSON: steps, bugs, questions, settings)
 *   POST /api/headless/start {ids | cases, browser: playwright|visible|chrome, account}   start a batch — case ids spine
 *                                      knows, or whole case objects (the regression page, Claude's own written cases) —
 *                                      from this computer only, one batch at a time
 *   GET  /api/headless/accounts        the Claude sign-ins a run may use (agents/headless/accounts.json; never secrets)
 *   POST /api/headless/stop            stop the running batch (and the Claude Code session it started)
 * Reads data/evidence/<run>/headless/*; writes only data/evidence/.headless-batch.json and the batch's log.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { RouteHandler } from "./index.js";

const PROTO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RCA = resolve(PROTO, "..");
const EVID = join(PROTO, "data", "evidence");
const BATCH_FILE = join(EVID, ".headless-batch.json");
const RUNNER = join(RCA, "agents", "headless", "run-batch.mjs");
const ACCOUNTS = join(RCA, "agents", "headless", "accounts.json");
const accounts = (): Record<string, { who?: string }> => { try { return readJson(ACCOUNTS)?.accounts ?? {}; } catch { return {}; } };
const LOCAL = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const SAFE_RUN = /^[a-z0-9][a-z0-9_-]{1,60}$/i;
const SAFE_CASE = /^[A-Za-z0-9][A-Za-z0-9_.-]{1,40}$/;

const readJson = (f: string): any => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

function headlessRuns(): Array<{ run: string; dir: string; mtime: number }> {
  if (!existsSync(EVID)) return [];
  const out: Array<{ run: string; dir: string; mtime: number }> = [];
  for (const run of readdirSync(EVID)) {
    if (!SAFE_RUN.test(run)) continue;
    const dir = join(EVID, run, "headless");
    try { if (statSync(dir).isDirectory()) out.push({ run, dir, mtime: statSync(dir).mtimeMs }); } catch { /* not one */ }
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

function results(dir: string) {
  const f = join(dir, "results.jsonl");
  if (!existsSync(f)) return [];
  const latest = new Map<string, any>();
  for (const l of readFileSync(f, "utf8").split("\n")) {
    try {
      const r = JSON.parse(l);
      latest.set(r.case_id, {
        case_id: r.case_id, at: r.at, status: r.result?.status ?? "Not Run", actual: r.result?.actual ?? r.error ?? "", minutes: r.minutes, turns: r.num_turns, ok: r.ok,
        refused: (r.permission_denials ?? []).length, browser: r.browser,
        model: Array.isArray(r.models) && r.models.length ? r.models.join(", ") : r.model, tokensOut: r.tokens?.out ?? null, cacheRead: r.tokens?.cacheRead ?? null,
        session: r.session_id ?? null,
      });
    } catch { /* partial line */ }
  }
  return [...latest.values()].sort((a, b) => (b.at > a.at ? 1 : -1));
}

function batchNow() {
  const b = readJson(BATCH_FILE);
  if (!b?.pid) return null;
  return { ...b, alive: alive(Number(b.pid)) };
}

export const handle: RouteHandler = async (ctx) => {
  if (!ctx.path.startsWith("/api/headless")) return false;
  const sp = ctx.url.searchParams;

  if (ctx.path === "/api/headless" && ctx.req.method === "GET") {
    const runs = headlessRuns().slice(0, 12);
    const live = runs
      .map((r) => readJson(join(r.dir, "live.json")))
      .filter((l) => l && Date.now() - Date.parse(l.updatedAt ?? 0) < 6 * 3600_000)
      .map((l) => ({ ...l, alive: l.state === "running" ? alive(Number(l.pid)) : false }))
      .sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : -1));
    return ctx.json({ live, batch: batchNow(), runs: runs.map((r) => ({ run: r.run, cases: results(r.dir) })).filter((r) => r.cases.length) }), true;
  }

  if (ctx.path === "/api/headless/accounts") {
    return ctx.json({ accounts: [{ name: "", label: "the account claude is signed in with" }, ...Object.entries(accounts()).map(([name, a]) => ({ name, label: a.who ?? name }))] }), true;
  }

  if (ctx.path === "/api/headless/case") {
    const run = sp.get("run") ?? "", id = sp.get("case") ?? "";
    if (!SAFE_RUN.test(run) || !SAFE_CASE.test(id)) return ctx.json({ why: "bad run or case" }, 400), true;
    const rec = readJson(join(EVID, run, "headless", `${id}.json`));
    return ctx.json(rec ?? { why: "no such case" }, rec ? 200 : 404), true;
  }

  if ((ctx.path === "/api/headless/start" || ctx.path === "/api/headless/stop") && ctx.req.method === "POST") {
    if (!LOCAL.has(ctx.req.socket.remoteAddress ?? "")) return ctx.json({ why: "only from this computer" }, 403), true;
    const b = batchNow();

    if (ctx.path === "/api/headless/stop") {
      if (!b?.alive) return ctx.json({ stopped: false, why: "nothing is running" }), true;
      try { process.kill(-Number(b.pid), "SIGTERM"); } catch { try { process.kill(Number(b.pid), "SIGTERM"); } catch { /* gone */ } }
      writeFileSync(BATCH_FILE, JSON.stringify({ ...b, stoppedAt: new Date().toISOString() }));
      return ctx.json({ stopped: true }), true;
    }

    if (b?.alive) return ctx.json({ started: false, why: `a batch is already running (${b.ids.join(", ")})` }, 409), true;
    const body = await ctx.body();
    // whole cases (regression page / Claude-written) are written to a case file; plain ids are fetched by spine_case
    const cases: any[] = Array.isArray(body.cases) ? body.cases.filter((c: any) => c && SAFE_CASE.test(String(c.id ?? ""))).slice(0, 50) : [];
    const ids = cases.length ? cases.map((c) => String(c.id)) : String(body.ids ?? "").split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
    if (!ids.length || ids.length > 50 || !ids.every((x) => SAFE_CASE.test(x))) return ctx.json({ started: false, why: "give 1–50 case ids like SRC-PR-009" }, 400), true;
    if (!existsSync(RUNNER)) return ctx.json({ started: false, why: "agents/headless/run-batch.mjs is not on this computer" }, 500), true;
    const browser = body.browser === "visible" || body.browser === "chrome" ? body.browser : body.chrome ? "chrome" : "playwright";
    const account = typeof body.account === "string" && body.account ? body.account : "";
    if (account && !accounts()[account]) return ctx.json({ started: false, why: `no Claude account named "${account}" in agents/headless/accounts.json` }, 400), true;
    const d = new Date();
    const run = `headless-${String(d.getDate()).padStart(2, "0")}${String(d.getMonth() + 1).padStart(2, "0")}`;
    const dir = join(EVID, run, "headless");
    mkdirSync(dir, { recursive: true });
    let caseFile = "";
    if (cases.length) { caseFile = join(dir, `cases-${Date.now()}.json`); writeFileSync(caseFile, JSON.stringify({ cases })); }
    const log = openSync(join(dir, "batch.log"), "a");
    const args = [RUNNER, ...(caseFile ? ["--cases", caseFile] : ["--ids", ids.join(",")]), "--run", run, "--browser", browser, ...(account ? ["--account", account] : [])];
    // its own process group, so it keeps going if spine restarts and Stop can end it with everything it started
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN; // the Claude plan, never API billing
    const child = spawn(process.execPath, args, { cwd: RCA, detached: true, stdio: ["ignore", log, log], env });
    child.unref();
    const rec = { pid: child.pid, run, ids, browser, account: account || "default", startedAt: new Date().toISOString() };
    writeFileSync(BATCH_FILE, JSON.stringify(rec));
    return ctx.json({ started: true, ...rec }), true;
  }

  return false;
};
