/**
 * THE REGRESSION SUITE (public/regression.js) — every case the platform holds, module-wise, in plain words,
 * with the set-up chain that connects them; a selection runs through the sheet runner.
 *
 *   GET  /api/regression                      the suite: modules, set-up nodes, every case as a compact row
 *   GET  /api/regression/case?key=            one case in full (plain steps, expected, pre-conditions) + how it runs
 *   POST /api/regression/rebuild              read the three stores again (new sheets, sessions, plans)
 *   POST /api/regression/run {keys, companyId, headed?}   SSE: order, then the sheet runner's events, then done
 *   GET  /api/regression/runs                 past suite runs, newest first
 */
import type { RouteHandler } from "./index.js";
import { buildSuite, loadSuite, runOrder, runRow, suiteCase, STAGES } from "../regression/suite.js";
import { learnFromRun } from "../session/learn.js";
import { activeSheetRun, answerRunAsk, listSheetRuns, preflight, preflightWords, runSheetCases } from "../checks/sheetRunner.js";
import { sheetPrep } from "../checks/sheetCases.js";
import { restorePendingSettings } from "../checks/companySettings.js";
import { listPacks, packState } from "../packs/index.js";
import { waitMin } from "../checks/unattended.js";

/**
 * THE RUN ON SCREEN, AFTER A RELOAD (13 Dec): every event of the current suite run is kept here (the browser pictures
 * as the latest one only), so a page opened or reloaded mid-run reads them back from GET /api/regression/live?since=n
 * and shows the same side-by-side view. One run at a time, like the runner.
 */
const live: { runKeys: string[]; events: any[]; frame: string | null; side: { frame?: string; label?: string; state?: string }; done: boolean; startedAt: string } = { runKeys: [], events: [], frame: null, side: {}, done: true, startedAt: "" };
function keep(e: any): void {
  if (e?.type === "frame") {
    if (e.pane === "side") { if (e.frame) live.side.frame = e.frame; if (e.label) live.side.label = e.label; if (e.state) live.side.state = e.state; }
    else if (e.frame) live.frame = e.frame;
    return;
  }
  live.events.push(e);
  if (live.events.length > 2000) live.events.splice(0, live.events.length - 2000);
}

const COLUMNS = ["key", "id", "module", "feature", "stage", "layer", "priority", "kind", "title", "state", "needs", "runnable", "source", "prev", "part"] as const;

export const handle: RouteHandler = async (ctx) => {
  if (!ctx.path.startsWith("/api/regression")) return false;
  const sp = ctx.url.searchParams;
  const m = ctx.req.method ?? "GET";

  if (ctx.path === "/api/regression" && m === "GET") {
    const s = loadSuite();
    return ctx.json({
      builtAt: s.builtAt, counts: s.counts, stages: STAGES, modules: s.modules, setup: s.setup, columns: COLUMNS,
      rows: s.cases.map((c) => COLUMNS.map((k) => c[k])),
      active: activeSheetRun(),
      // the feature packs: one click ticks a pack's cases; a pack runs on its own company
      packs: listPacks().map((p) => ({ id: p.id, label: p.label, what: p.what, companyId: p.companyId, companyName: p.companyName, also: p.alsoCompany?.companyName, minutes: p.minutes, keys: p.cases.map((c) => c.id), events: Object.values(packState(p.id)?.events ?? {}).map((e: any) => ({ ref: e.ref, title: e.title })) })),
    }), true;
  }
  if (ctx.path === "/api/regression/case") {
    const c = suiteCase(sp.get("key") ?? "");
    if (!c) return ctx.json({ why: `No case ${sp.get("key")} in the suite.` }, 404), true;
    const row = runRow(c.key);
    let startsFrom = "From scratch — the steps create what they need";
    if (row) {
      if (row.layer === "api") startsFrom = "API — the requests build what they need";
      else { try { const p = sheetPrep(row); if (p) startsFrom = p.unbuilt ? `Needs an event the API cannot build yet — ${p.unbuilt}` : `${p.why} — built by API, opened on ${p.screenWhat}`; } catch { /* as from scratch */ } }
    }
    return ctx.json({ case: c, startsFrom, runSteps: row?.steps ?? [] }), true;
  }
  if (ctx.path === "/api/regression/rebuild" && m === "POST") {
    const s = buildSuite();
    return ctx.json({ builtAt: s.builtAt, counts: s.counts }), true;
  }
  if (ctx.path === "/api/regression/runs") {
    return ctx.json({ runs: listSheetRuns().filter((r) => String((r as { sheet?: string }).sheet ?? "").startsWith("regression-")) }), true;
  }
  // BEFORE THE RUN: what stands in the way of the ticked cases on this company, in groups (nothing is changed)
  if (ctx.path === "/api/regression/preflight" && m === "POST") {
    const b = await ctx.body();
    const keys: string[] = Array.isArray(b?.keys) ? b.keys.map(String) : [];
    const companyId = Number(b?.companyId) || 198678;
    const rows = runOrder(keys).ids.map((k) => runRow(k)).filter((r): r is NonNullable<typeof r> => !!r);
    if (!rows.length) return ctx.json({ why: "Nothing is ticked — tick at least one case." }, 400), true;
    try {
      const p = await preflight(rows, companyId);
      return ctx.json({ view: preflightWords(p), counts: { total: p.total, ready: p.ready, toWrite: p.toWrite, modelUp: p.modelUp } }), true;
    } catch (e) {
      return ctx.json({ why: String((e as Error).message).slice(0, 200) }, 500), true;
    }
  }
  // the tester's answer to a question the run asked (a choice's value, or their own words)
  if (ctx.path === "/api/regression/answer" && m === "POST") {
    const b = await ctx.body();
    const ok = answerRunAsk(activeSheetRun(), String(b?.ask ?? ""), String(b?.value ?? "").slice(0, 600));
    return ctx.json(ok ? { ok: true } : { ok: false, why: "That run is over. Run the test case again." }, ok ? 200 : 409), true;
  }
  if (ctx.path === "/api/regression/run" && m === "POST") {
    const b = await ctx.body();
    const keys: string[] = Array.isArray(b?.keys) ? b.keys.map(String) : [];
    // a feature pack runs on its own company (the pack's cases say so), whatever the page's client picker shows
    const pack = b?.pack ? listPacks().find((p) => p.id === String(b.pack)) : undefined;
    const companyId = pack ? pack.companyId : Number(b?.companyId) || 198678;
    const out = ctx.sse();
    let closed = false;
    ctx.req.on("close", () => { closed = true; });
    const emit = (e: any) => { keep(e); if (!closed) out.send(e.type ?? "line", e); };
    try {
      if (!activeSheetRun() && keys.length) Object.assign(live, { runKeys: keys, events: [], frame: null, side: {}, done: false, startedAt: new Date().toISOString() });
      if (!keys.length) { emit({ type: "error", why: "Nothing is ticked — tick at least one case." }); return out.end(), true; }
      if (activeSheetRun()) { emit({ type: "error", why: `A run is already going (${activeSheetRun()}) — wait for it or stop it on Test sheets.` }); return out.end(), true; }
      const order = runOrder(keys);
      // cases the tester left out before the run (a setting that cannot be switched here, or one they said no to)
      const leaveOut = new Set<string>(Array.isArray(b?.leaveOut) ? b.leaveOut.map(String) : []);
      const rows = order.ids.map((k) => runRow(k)).filter((r): r is NonNullable<typeof r> => !!r).filter((r) => !leaveOut.has(r.id));
      if (leaveOut.size) emit({ type: "line", line: `${leaveOut.size} case(s) left out, as chosen before the run.` });
      emit({ type: "order", ids: order.ids, setupCases: order.setupCases, unknown: order.unknown, total: rows.length, note: pack ? `${rows.length} automation(s) of “${pack.label}”, in the flow's order, on ${pack.companyName}.` : `${rows.length} case(s), set-up first, then the flow's stages in order, P0 first.` });
      if (!rows.length) { emit({ type: "error", why: "None of the ticked keys is a case the runner can take." }); return out.end(), true; }
      await restorePendingSettings().catch(() => undefined);
      const sheet = `regression-${Date.now().toString(36)}`;
      // ask as you go: a stuck case is set aside with one question (the "ask" event) and the run goes on; the page
      // answers through POST /api/regression/answer
      const run = await runSheetCases(rows, { companyId, sheet, headed: !!b?.headed, repair: true, switchSettings: b?.switchSettings === true, understand: !pack, companyName: pack?.companyName, onAsk: () => {}, askWaitMin: waitMin(Number(process.env.SHEET_ASK_WAIT_MIN ?? 5)), emit });
      const tally: Record<string, number> = {};
      for (const c of run.cases) tally[c.status] = (tally[c.status] ?? 0) + 1;
      await learnFromRun(run, (l) => emit({ type: "line", line: l }));
      emit({ type: "finished", run: run.id, sheet, tally, blocks: (run.blocks ?? []).map((g) => ({ title: g.title, fix: g.fix, count: g.count })), bugs: run.cases.filter((c) => c.bug).map((c) => ({ caseId: c.id, title: c.bug!.title })), bugsLink: `#/bugs?run=${run.id}`, report: `/api/sheets/report?run=${run.id}`, workbook: `/api/sheets/export?run=${run.id}` });
    } catch (e) {
      emit({ type: "error", why: String((e as Error).message).slice(0, 300) });
    } finally {
      if (live.runKeys === keys) live.done = true;
      out.end();
    }
    return true;
  }
  if (ctx.path === "/api/regression/live" && m === "GET") {
    const since = Math.max(0, Number(sp.get("since")) || 0);
    return ctx.json({ active: activeSheetRun(), done: live.done, startedAt: live.startedAt, keys: live.runKeys, total: live.events.length, events: live.events.slice(since), frame: sp.get("frame") === "0" ? null : live.frame, side: sp.get("frame") === "0" ? {} : live.side }), true;
  }
  return ctx.json({ why: `Nothing at ${ctx.path} for ${m}.` }, 404), true;
};
