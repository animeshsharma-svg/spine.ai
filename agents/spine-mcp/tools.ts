// The `spine` tool set — one implementation, used by cli.ts (shell) and server.ts (MCP). Guards live in the modules.
import * as cfg from "./config.js";

const SPINE = process.env.SPINE_URL ?? "http://127.0.0.1:4340";
const SHEET = "procol-sourcing-test-cases-pr-to-po";

async function getJson(path: string): Promise<any> {
  const r = await fetch(`${SPINE}${path}`, { signal: AbortSignal.timeout(120000) });
  const t = await r.text();
  try { return JSON.parse(t); } catch { return { status: r.status, text: t.slice(0, 500) }; }
}

export const tools = {
  // ---- configuration (company settings) ----
  config_search: async ({ words, limit }: { words: string; limit?: number }) => ({ matches: cfg.search(words, limit ?? 8).map((m) => ({ key: m.key, name: m.name, risk: m.risk, hidden: m.hidden, default: m.default, description: m.description, score: m.score })) }),
  config_explain: async ({ key }: { key: string }) => cfg.explain(key) ?? { why: `${key} is not in agents/config/catalog.json` },
  config_read: async ({ company, key, keys }: { company: number; key?: string; keys?: string[] }) => {
    const list = keys ?? (key ? [key] : []);
    if (!list.length) return { why: "give key or keys" };
    return { settings: await Promise.all(list.map((k) => cfg.read(Number(company), k))) };
  },
  config_switch: async ({ run, company, key, value, cases, reason }: { run: string; company: number; key: string; value?: unknown; cases?: string[]; reason?: string }) => cfg.switchSetting(run, Number(company), key, value, cases ?? [], reason ?? ""),
  config_restore: async ({ run, company, key }: { run: string; company?: number; key?: string }) => ({ restored: await cfg.restore(run, company ? Number(company) : undefined, key) }),
  config_log: async ({ run }: { run: string }) => ({ pending: cfg.readPending(run), changes: cfg.changes(run) }),

  // ---- spine's executor (the 4340 server) ----
  spine_case: async ({ id, sheet }: { id: string; sheet?: string }) => getJson(`/api/sheets/case?sheet=${encodeURIComponent(sheet ?? SHEET)}&id=${encodeURIComponent(id)}`),
  spine_understand_case: async ({ ids, sheet, compile }: { ids: string[] | string; sheet?: string; compile?: boolean }) =>
    getJson(`/api/sheets/understand?sheet=${encodeURIComponent(sheet ?? SHEET)}&ids=${encodeURIComponent(Array.isArray(ids) ? ids.join(",") : ids)}&compile=${compile === false ? 0 : 1}`),
  /** API / screen / both, and whether spine's plan covers every step: full · partial · none (+ the gaps and the steps it would do). */
  spine_route_case: async ({ ids, sheet }: { ids: string[] | string; sheet?: string }) => {
    const u = await getJson(`/api/sheets/understand?sheet=${encodeURIComponent(sheet ?? SHEET)}&ids=${encodeURIComponent(Array.isArray(ids) ? ids.join(",") : ids)}&compile=1`);
    const list = (u.understood ?? []) as any[];
    // coverage "full" only when the plan holds a step that checks something (13 Dec: "full" plans with no assertion came back "Not run" from the runner)
    return { routes: list.map((x) => ({ id: x.id, layer: x.layer, coverage: (x.coverage === "full" && !(x.plannedSteps ?? []).some((st: any) => /^(expect|assert|check|read|verify)/i.test(String(st?.step ?? st?.name ?? st ?? "")))) ? "partial" : (x.coverage ?? (x.plannedSteps?.length ? "partial" : "none")), canRunHere: x.canRunHere, whyNot: x.whyNot, startState: x.startState, builtByApi: x.builtByApi, configs: x.configs, needsOtherIdentity: x.needsOtherIdentity, gaps: x.gaps ?? [], plannedSteps: x.plannedSteps ?? [], checks: x.checks ?? [] })) };
  },
  /** Run ONE case with spine's own runner (screen or API, as it routes it). Waits for the end; returns the verdict, the steps done, pictures, why it stopped, and the report link. One run at a time on the server. */
  spine_run_case: async ({ id, company, headed, timeout_s }: { id: string; company?: number; headed?: boolean; timeout_s?: number }) => {
    const url = `${SPINE}/api/sheets/single?text=${encodeURIComponent(id)}&c=${company ?? 198678}${headed ? "&headed=1" : ""}`;
    const res = await fetch(url, { headers: { accept: "text/event-stream" }, signal: AbortSignal.timeout((timeout_s ?? 1500) * 1000) });
    if (!res.ok || !res.body) return { error: `spine answered ${res.status}` };
    const out: any = { id, lines: [] as string[], steps: [] as any[], plan: [] as any[], asks: [] as any[], blocks: [] as any[] };
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = "";
    const handle = (ev: string, data: any) => {
      if (ev === "line" && data?.line) out.lines.push(String(data.line).slice(0, 300));
      else if (ev === "plan") out.plan = data.steps ?? [];
      else if (ev === "step") out.steps.push({ n: data.n, total: data.total, outcome: data.outcome, read: data.read });
      else if (ev === "case") out.case = { id: data.case?.id, title: data.case?.title, source: data.source, note: data.note };
      else if (ev === "understanding") out.route = { layer: data.layer, coverage: data.coverage, canRunHere: data.canRunHere, whyNot: data.whyNot, gaps: data.gaps };
      else if (ev === "case-done") { const r = data.result ?? {}; out.result = { status: r.status, why: r.why, steps: r.steps, shots: r.shots, bug: r.bug, settings: r.settings, event: r.event, planRunId: r.planRunId, ms: r.ms, lastUrl: r.lastUrl, failedStep: r.failedStep, ask: r.ask, api: r.api }; }
      else if (ev === "ask" || ev === "tester") out.asks.push(data.ask ?? data);
      else if (ev === "block") out.blocks.push({ cause: data.cause, say: data.say });
      else if (ev === "done") out.done = data;
      else if (ev === "run-error") out.error = data.line;
    };
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i: number;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
        const ev = chunk.match(/^event: (.+)$/m)?.[1] ?? "message";
        const dataLine = chunk.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        let data: any = dataLine; try { data = JSON.parse(dataLine); } catch { /* text */ }
        handle(ev, data);
      }
    }
    if (out.lines.length > 60) out.lines = [...out.lines.slice(0, 20), `… ${out.lines.length - 40} lines …`, ...out.lines.slice(-20)];
    out.status = out.result?.status ?? (out.done?.notRun ? "Not run" : out.error ? "Error" : "unknown");
    out.why = out.result?.why ?? out.done?.notRun ?? out.error;
    out.report = out.done?.report ? `${SPINE}${out.done.report}` : undefined;
    return out;
  },
  /** Tell spine what it lacked (a label, a step, a start state) so the lead can close it; goes into prototype/data/vocabulary-gaps.json.
   *  ADDS to the case's earlier gaps (one call per gap is fine). replace:true makes `needs` the case's whole list — the
   *  case leaves every gap not named, and gaps nobody else asked for are deleted (18 Dec: that default lost 6 gaps). */
  spine_record_gap: async ({ case_id, needs, replace }: { case_id: string; needs: string[] | string; replace?: boolean }) => {
    const { recordVocabularyGaps, addVocabularyGaps, readVocabularyGaps } = await import("../../prototype/src/agents/vocabularyGaps.js");
    const list = Array.isArray(needs) ? needs : [needs];
    if (replace) {
      recordVocabularyGaps(case_id, list);
      return { recorded: list.length, case_id, mode: "replaced", case_gaps: readVocabularyGaps().filter((g) => g.askedBy.includes(case_id)).length };
    }
    const { added, caseGaps } = addVocabularyGaps(case_id, list);
    return { recorded: list.length, new_for_case: added, case_id, mode: "added", case_gaps: caseGaps };
  },
  /** Build a start state with spine's builder (QA vendors only, approved companies only). state: draft | upcoming | live | bid | closed | proposal | awarded | converted | two_invited | two_bids | closed_two_bids | uninvited | withdrawn | amended | amendment | dutch | knockout | forward | masked | pr_rfq | ipa_*. Returns the ids made. */
  spine_build_state: async ({ run, company, state, title, shape, technical, auction, short }: { run: string; company: number; state: string; title: string; shape?: Record<string, unknown>; technical?: boolean; auction?: boolean; short?: boolean }) => {
    if (!run) return { error: "run is required (what is built is recorded under the run)" };
    const c = Number(company);
    const { readFileSync, appendFileSync, mkdirSync } = await import("node:fs");
    let approved = false;
    try { approved = JSON.parse(readFileSync(new URL("../../prototype/config/qa-workspaces.json", import.meta.url), "utf8")).approved?.some((a: any) => Number(a.companyId) === c && !a.readOnly); } catch { /* none */ }
    try { approved ||= JSON.parse(readFileSync(new URL("../approved-for-runs.json", import.meta.url), "utf8")).approved?.some((a: any) => Number(a.companyId) === c); } catch { /* none */ }
    if (!approved) return { error: `company ${c} is not approved for runs (qa-workspaces.json / agents/approved-for-runs.json)` };
    if (!/^QA[ _]/.test(title)) return { error: `title must start with "QA " (ours-only rule); got "${title}"` };
    process.env.SPINE_QA_VENDORS_ONLY = "1";
    const { buildUiState } = await import("../../prototype/src/ui/uiSetup.js");
    const lines: string[] = [];
    const strategy: any = short ? { dynamic: { on: "price", triggerMinutes: 4, extendByMinutes: 1, topBids: 1 } } : undefined;
    const r: any = await buildUiState(c, state as any, { shape: { ...(shape ?? {}), title }, title, technical, auction, strategy, onLine: (l) => lines.push(l.slice(0, 200)) });
    const ctx = r.context ?? {};
    const made = { ok: r.ok, why: r.why, state, title, company: c, eventGroupUuid: ctx.eventGroupUuid, stageUuid: ctx.stageUuid, eventTitle: ctx.title, vendor: ctx.vendorName, otherVendor: ctx.otherVendorName, made: ctx.made, values: ctx.values, builtInMs: ctx.builtInMs };
    const dir = cfg.runDir(run); mkdirSync(dir, { recursive: true });
    appendFileSync(`${dir}/built-states.jsonl`, JSON.stringify({ at: new Date().toISOString(), ...made }) + "\n");
    return { ...made, lines: lines.slice(-15) };
  },
};
export type ToolName = keyof typeof tools;
