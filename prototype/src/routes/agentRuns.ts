/**
 * Agent runs (#/agents) — what the execution agents did, run by run (13 Dec 2026, handover part 3A).
 *   GET /api/agent-runs                 every agent run (summaries) + the team page link + the improvements log
 *   GET /api/agent-runs/run?run=        one run: cases (latest attempt each), causes, bugs, waiting, plan, chains, fixes
 *   GET /api/agent-runs/shot?run=&f=    a picture from inside that run's evidence folder (never outside it)
 *   GET /api/agent-runs/team            the four team-page tables (runs, bugs, waiting, fixes) — text only
 *   GET /api/agent-runs/bench           the benchmark: every round with its strict funnel (14 Dec 2026)
 *   GET /api/agent-runs/bench/case?run=&id=   one case of a bench run: route, spine's run, the agent's step trace
 *   GET /api/agent-runs/bench/file?run=&f=    a picture of a bench case (the run's evidence or spine's own evidence only)
 * Reads data/evidence/<run>/work/* written by the procol MCP tools; nothing here writes.
 */
import { createReadStream } from "node:fs";
import type { RouteHandler } from "./index.js";
import { agentRunDetail, agentRunShot, improvements, listAgentRuns, teamPageUrl, teamTables } from "../report/agentRuns.js";
import { benchCase, benchFile, benchOverview, caseRows } from "../report/bench.js";

export const handle: RouteHandler = async (ctx) => {
  if (!ctx.path.startsWith("/api/agent-runs")) return false;
  const sp = ctx.url.searchParams;
  if (ctx.path === "/api/agent-runs") return ctx.json({ runs: listAgentRuns(), teamPage: teamPageUrl(), fixes: improvements().slice(-40) }), true;
  if (ctx.path === "/api/agent-runs/run") {
    const d = agentRunDetail(sp.get("run") ?? "");
    return ctx.json(d ?? { why: "no such run" }, d ? 200 : 404), true;
  }
  if (ctx.path === "/api/agent-runs/shot") {
    const s = agentRunShot(sp.get("run") ?? "", sp.get("f") ?? "");
    if (!s) return ctx.json({ why: "no such picture" }, 404), true;
    ctx.res.writeHead(200, { "content-type": s.type, "cache-control": "no-store" });
    createReadStream(s.file).pipe(ctx.res);
    return true;
  }
  if (ctx.path === "/api/agent-runs/team") return ctx.json(teamTables()), true;
  if (ctx.path === "/api/agent-runs/bench") return ctx.json(benchOverview()), true;
  if (ctx.path === "/api/agent-runs/bench/cases") { try { return ctx.json({ rows: caseRows(sp.get("run") ?? "") }), true; } catch (e) { return ctx.json({ why: (e as Error).message }, 400), true; } }
  if (ctx.path === "/api/agent-runs/bench/case") {
    const c = benchCase(sp.get("run") ?? "", sp.get("id") ?? "");
    return ctx.json(c ?? { why: "no such case" }, c ? 200 : 404), true;
  }
  if (ctx.path === "/api/agent-runs/bench/file") {
    const s = benchFile(sp.get("run") ?? "", sp.get("f") ?? "");
    if (!s) return ctx.json({ why: "no such picture" }, 404), true;
    ctx.res.writeHead(200, { "content-type": s.type, "cache-control": "no-store" });
    createReadStream(s.file).pipe(ctx.res);
    return true;
  }
  return false;
};
