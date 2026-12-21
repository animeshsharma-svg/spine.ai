/**
 * The report of a test-case sheet run (sheetRunner.ts): the counts, every bug with its screenshots and the
 * app's own words, then every case with what was done and why it ended as it did — and the same sheet back
 * in its 13 columns with Status filled in.
 */
import * as XLSX from "xlsx";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { SheetRun, SheetRunCase, SheetVerdict } from "../checks/sheetRunner.js";
import { questionsOf } from "../checks/sheetRunner.js";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const img = (file: string) => `/api/ui-evidence?path=${encodeURIComponent(file)}`;
const ORDER: SheetVerdict[] = ["Fail", "Couldn't tell", "Partly checked", "Not run", "Pass"];
const TONE: Record<SheetVerdict, string> = { Pass: "ok", Fail: "bad", "Partly checked": "warn", "Couldn't tell": "idle", "Not run": "idle" };
const dur = (ms: number) => (ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`);

function shots(list: Array<{ file: string; caption: string }>): string {
  if (!list.length) return "";
  return `<div class="shots">${list.map((s) => `<figure><a href="${img(s.file)}" target="_blank" rel="noopener"><img loading="lazy" src="${img(s.file)}" alt="${esc(s.caption)}"></a><figcaption>${esc(s.caption)}</figcaption></figure>`).join("")}</div>`;
}

// ── AN API CASE'S FULL RUN (Aanya, 15 Dec: "fix the report — all steps, all requests, data validations, field
// validations"). An own flow run through the API saves its journey in data/runs/<apiRunId>.json: every step with the
// request sent, the answer, and the checks made on it. The report shows all of it, grouped the way a tester reads it.
const RUNS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "runs");
type Assertion = { id?: string; path?: string; op: string; title?: string; humanTitle?: string; expected?: string; humanExpected?: string; actual?: string; humanActual?: string; pass: boolean | null; skipped?: boolean; severity?: string };
type JourneyStep = { n: number; kind?: string; actor?: string; title: string; expected?: string; actual?: string; verdict?: string; ms?: number; status?: number; call?: { method: string; path: string; body?: unknown }; alsoCalled?: Array<{ method: string; path: string; body?: unknown }>; response?: unknown; produced?: Record<string, unknown>; choices?: Record<string, unknown>; assertions?: { total: number; passed: number; failed: number; skipped: number; results: Assertion[] } };
function apiJourney(id: string | undefined): { steps: JourneyStep[]; label?: string; title?: string; outcome?: string; durationMs?: number; waitedMs?: number } | null {
  if (!id || !/^[\w.:-]+$/.test(id)) return null;
  const f = join(RUNS_DIR, `${id}.json`);
  if (!existsSync(f)) return null;
  try { const r = JSON.parse(readFileSync(f, "utf8")); return r?.journey?.steps?.length ? r.journey : null; } catch { return null; }
}
const SECRET = /token|otp|password|passwd|secret|session|auth|api[_-]?key|access[_-]?key|phone|mobile|signature|cookie/i;
function masked(v: unknown, depth = 0): unknown {
  if (depth > 8) return "…";
  if (Array.isArray(v)) return v.slice(0, 25).map((x) => masked(x, depth + 1)).concat(v.length > 25 ? [`… ${v.length - 25} more`] : []);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, SECRET.test(k) ? "•••" : masked(x, depth + 1)]));
  if (typeof v === "string") return v.replace(/([?&](Signature|Key-Pair-Id|X-Amz-[\w-]+|token)=)[^&\s"]+/gi, "$1•••").slice(0, 400);
  return v;
}
const pretty = (v: unknown, max = 6000) => { const t = JSON.stringify(masked(v), null, 2) ?? ""; return t.length > max ? `${t.slice(0, max)}\n… (cut, ${t.length - max} more characters)` : t; };
const KIND: Record<string, "request" | "field" | "data"> = { status_2xx: "request", max_ms: "request", json_body: "request", exists: "field", type_is: "field", non_empty: "field", format: "field", equals_request: "data", equals_made: "data", one_of: "data", value_matches: "data" };
const KIND_WORDS = { request: "The request", field: "Field checks (present, right type, right format)", data: "Data checks (values match what was sent, made or allowed)" } as const;
function checkRows(list: Assertion[]): string {
  return `<table class="chk"><thead><tr><th></th><th>Check</th><th>Field</th><th>Expected</th><th>Actual</th></tr></thead><tbody>${list.map((a) => {
    const st = a.skipped || a.pass === null ? "skip" : a.pass ? "yes" : "no";
    return `<tr class="${st}"><td>${st === "yes" ? "✓" : st === "no" ? "✗" : "–"}</td><td>${esc(a.humanTitle || a.title || a.op)}</td><td><code>${esc(a.path || "")}</code></td><td>${esc(a.humanExpected || a.expected || "")}</td><td>${esc(a.humanActual || a.actual || "")}</td></tr>`;
  }).join("")}</tbody></table>`;
}
function journeyStep(st: JourneyStep): string {
  const res = st.assertions?.results ?? [];
  const bad = res.filter((a) => a.pass === false && !a.skipped).length;
  const ok = st.verdict === "worked" || st.verdict === "passed";
  const groups = (["request", "field", "data"] as const).map((k) => [k, res.filter((a) => (KIND[a.op] ?? "data") === k)] as const).filter(([, l]) => l.length);
  const tally = (l: readonly Assertion[]) => { const y = l.filter((a) => a.pass === true).length, n = l.filter((a) => a.pass === false && !a.skipped).length, sk = l.length - y - n; return `${y} ✓${n ? ` · ${n} ✗` : ""}${sk ? ` · ${sk} skipped` : ""}`; };
  const calls = [...(st.alsoCalled ?? []), ...(st.call ? [st.call] : [])];
  return `<li class="js ${bad || !ok ? "bad" : "ok"}">
<div class="js-head"><span class="js-n">${st.n}</span><b>${esc(st.title)}</b>${st.actor ? `<span class="who">${esc(st.actor)}</span>` : ""}<span class="pill ${bad || !ok ? "bad" : "ok"}">${esc(bad ? `${bad} check${bad === 1 ? "" : "s"} failed` : st.verdict || "")}</span></div>
${calls.length ? calls.map((c, i) => `<div class="req"><span class="m">${esc(c.method)}</span><code>${esc(c.path)}</code>${i === calls.length - 1 && st.status != null ? `<span class="code ${st.status >= 400 ? "no" : "yes"}">${st.status}</span><span class="muted">${st.ms != null ? `${st.ms} ms` : ""}</span>` : ""}</div>`).join("") : `<div class="muted">No request — ${esc(st.kind === "wait_close" ? "the run waited for the bidding window to close" : "a step of the run itself")}${st.ms ? ` (${Math.round(st.ms / 1000)} s)` : ""}.</div>`}
<div class="ea"><div><b>Expected:</b> ${esc(st.expected || "")}</div><div><b>Actual:</b> ${esc(st.actual || "")}</div></div>
${st.produced && Object.keys(st.produced).length ? `<div class="muted"><b>Ids made:</b> ${Object.entries(st.produced).map(([k, v]) => `${esc(k)} = <code>${esc(String(v))}</code>`).join(" · ")}</div>` : ""}
${groups.map(([k, l]) => `<details class="grp"${l.some((a) => a.pass === false && !a.skipped) ? " open" : ""}><summary>${KIND_WORDS[k]} — ${tally(l)}</summary>${checkRows(l)}</details>`).join("")}
${calls.some((c) => c.body !== undefined) ? `<details class="grp"><summary>Request body</summary>${calls.filter((c) => c.body !== undefined).map((c) => `<pre>${esc(pretty(c.body))}</pre>`).join("")}</details>` : ""}
${st.response !== undefined ? `<details class="grp"><summary>Response</summary><pre>${esc(pretty(st.response))}</pre></details>` : ""}
</li>`;
}
function apiRunBlock(c: SheetRunCase): string {
  const j = apiJourney((c as SheetRunCase & { apiRunId?: string }).apiRunId);
  if (!j) return "";
  const all = j.steps.flatMap((s) => s.assertions?.results ?? []);
  const reqs = j.steps.reduce((n, s) => n + (s.call ? 1 : 0) + (s.alsoCalled?.length ?? 0), 0);
  const by = (k: string) => all.filter((a) => (KIND[a.op] ?? "data") === k);
  const sum = (l: Assertion[]) => ({ y: l.filter((a) => a.pass === true).length, n: l.filter((a) => a.pass === false && !a.skipped).length });
  const f = sum(by("field")), d = sum(by("data")), q = sum(by("request"));
  return `<div class="jr"><h4>Every step and request (${j.steps.length} steps · ${reqs} requests · ${all.length} checks)</h4>
<div class="facts small"><div class="fact"><b>${reqs}</b>requests</div><div class="fact ${q.n ? "bad" : "ok"}"><b>${q.y}/${q.y + q.n}</b>request checks</div><div class="fact ${f.n ? "bad" : "ok"}"><b>${f.y}/${f.y + f.n}</b>field checks</div><div class="fact ${d.n ? "bad" : "ok"}"><b>${d.y}/${d.y + d.n}</b>data checks</div>${j.durationMs ? `<div class="fact"><b>${dur(j.durationMs)}</b>run time${j.waitedMs ? ` (${dur(j.waitedMs)} waiting)` : ""}</div>` : ""}</div>
<ol class="journey">${j.steps.map(journeyStep).join("")}</ol></div>`;
}

function caseBlock(c: SheetRunCase, open = false): string {
  const api = c.api
    ? `<div class="api">${c.api.steps
        .map((s) => `<div class="apistep"><b>${esc(s.title)}</b><div>Sent: ${esc(s.sent)}</div><div>Came back: ${esc(s.cameBack)}${s.appSaid ? ` — the app said ${esc(s.appSaid)}` : ""}</div>${s.checks.length ? `<ul>${s.checks.map((k) => `<li class="${k.ok === false ? "no" : k.ok ? "yes" : "maybe"}">${k.ok === false ? "✗" : k.ok ? "✓" : "?"} ${esc(k.text)}${k.ok === false && k.actual ? ` — it was ${esc(k.actual)}` : ""}</li>`).join("")}</ul>` : ""}</div>`)
        .join("")}</div>`
    : "";
  const journey = apiRunBlock(c);
  return `<details class="case ${TONE[c.status]}" id="c-${esc(c.id)}"${open ? " open" : ""}><summary><span class="id">${esc(c.id)}</span><span class="t">${esc(c.title)}</span><span class="pill ${TONE[c.status]}">${esc(c.status)}</span></summary>
<div class="body"><p class="why">${esc(c.why)}</p>${c.settings?.length ? `<p class="muted"><b>Company settings for this case:</b> ${c.settings.map((x) => `${esc(x.key)} switched from ${esc(JSON.stringify(x.from))} to ${esc(JSON.stringify(x.to))}`).join("; ")} — switched back afterwards.</p>` : ""}${c.repaired ? `<p class="muted"><b>Repaired by the agent:</b> ${esc(c.repaired.how)}. Before the repair: ${esc(c.repaired.before)}</p>` : ""}${c.startedFrom ? `<p class="muted">Started from: ${esc(c.startedFrom)}</p>` : ""}
<div class="cols"><div><h4>What the case says</h4><ol>${c.case.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol><p><b>Expected:</b> ${esc(c.case.expected)}</p></div>
${journey ? "" : `<div><h4>What the run did</h4>${c.steps.length ? `<ol class="did">${c.steps.map((s) => `<li class="${s.outcome}"><span>${esc(s.words)}</span>${s.detail ? `<em>${esc(s.detail)}</em>` : ""}</li>`).join("")}</ol>` : `<p class="muted">Nothing was run.</p>`}</div>`}</div>${journey}${api}${shots(c.shots)}</div></details>`;
}

export function renderSheetReport(run: SheetRun): string {
  const counts = Object.fromEntries(ORDER.map((v) => [v, run.cases.filter((c) => c.status === v).length])) as Record<SheetVerdict, number>;
  const bugs = run.cases.filter((c) => c.bug);
  const ms = run.endedAt ? new Date(run.endedAt).getTime() - new Date(run.startedAt).getTime() : run.cases.reduce((n, c) => n + c.ms, 0);
  const ui = run.cases.filter((c) => c.layer === "ui").length;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test sheet report — ${esc(run.sheet)}</title>
<style>
:root{--bg:#f4f6f9;--paper:#fff;--ink:#17212c;--muted:#5a6676;--line:#dce2e9;--ok:#1b7a4a;--ok-bg:#e3f4ea;--bad:#b42318;--bad-bg:#fde8e6;--warn:#94600a;--warn-bg:#fff1d6;--idle:#5b6675;--idle-bg:#eef0f3;--accent:#0d5a8f}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px max(16px,3vw) 60px}
main{max-width:1180px;margin:0 auto;display:grid;gap:18px}h1{margin:0;font-size:1.7rem}h2{margin:8px 0 4px;font-size:1.15rem}h4{margin:0 0 6px;font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.muted{color:var(--muted)}.facts{display:flex;flex-wrap:wrap;gap:10px}.fact{background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:10px 14px;min-width:110px}.fact b{display:block;font-size:1.5rem;font-variant-numeric:tabular-nums}
.fact.bad b{color:var(--bad)}.fact.ok b{color:var(--ok)}.fact.warn b{color:var(--warn)}
.bug{background:var(--paper);border:1px solid var(--line);border-left:4px solid var(--bad);border-radius:10px;padding:14px 16px;display:grid;gap:6px}
.bug .sev{font-size:.75rem;font-weight:700;color:var(--bad);text-transform:uppercase;letter-spacing:.06em}
.case{background:var(--paper);border:1px solid var(--line);border-radius:10px;margin-bottom:6px}.case>summary{display:grid;grid-template-columns:8em minmax(0,1fr) auto;gap:10px;padding:10px 12px;cursor:pointer;list-style:none}.case>summary::-webkit-details-marker{display:none}
.id{font-family:ui-monospace,Menlo,monospace;font-size:.82rem;color:var(--muted)}.t{font-weight:600}
.pill{font-size:.75rem;font-weight:700;border-radius:999px;padding:2px 10px;white-space:nowrap}.pill.ok{color:var(--ok);background:var(--ok-bg)}.pill.bad{color:var(--bad);background:var(--bad-bg)}.pill.warn{color:var(--warn);background:var(--warn-bg)}.pill.idle{color:var(--idle);background:var(--idle-bg)}
.body{border-top:1px solid var(--line);padding:12px 14px;display:grid;gap:10px}.why{margin:0;font-weight:500}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}ol{margin:0;padding-left:1.5em}
.did li.failed{color:var(--bad)}.did li.not\\ reached,.did li[class="not reached"]{color:var(--muted)}.did em{display:block;font-style:normal;font-size:.88rem}
.shots{display:flex;flex-wrap:wrap;gap:10px}.shots figure{margin:0;width:260px;max-width:100%}.shots img{width:100%;border-radius:8px;border:1px solid var(--line)}.shots figcaption{font-size:.8rem;color:var(--muted)}
.api{display:grid;gap:8px}.apistep{border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:.92rem}.apistep ul{margin:4px 0 0;padding-left:1.1em;list-style:none}.yes{color:var(--ok)}.no{color:var(--bad)}.maybe{color:var(--muted)}
table{border-collapse:collapse;width:100%;font-size:.9rem;background:var(--paper)}th,td{border-bottom:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
a{color:var(--accent)}
.jr{display:grid;gap:10px}.facts.small .fact{min-width:90px;padding:8px 12px}.facts.small .fact b{font-size:1.15rem}
.journey{list-style:none;padding:0;margin:0;display:grid;gap:8px}.js{border:1px solid var(--line);border-left:4px solid var(--ok);border-radius:8px;padding:10px 12px;display:grid;gap:6px}.js.bad{border-left-color:var(--bad)}
.js-head{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.js-n{font:600 .8rem ui-monospace,Menlo,monospace;color:var(--muted);min-width:1.6em}.who{font-size:.75rem;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:0 8px}.js-head .pill{margin-left:auto}
.req{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline;font-size:.9rem}.req .m{font:700 .78rem ui-monospace,Menlo,monospace;color:var(--muted);min-width:3.6em}.req code{word-break:break-all}.req .code{font:700 .85rem ui-monospace,Menlo,monospace}.code.yes{color:var(--ok)}.code.no{color:var(--bad)}
.ea{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:4px 16px;font-size:.92rem}
.grp>summary{cursor:pointer;font-size:.88rem;color:var(--accent)}.grp pre{background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:8px;font-size:.78rem;overflow:auto;max-height:360px;margin:6px 0 0}
table.chk{font-size:.83rem;margin-top:6px}table.chk td:first-child{width:1.5em;font-weight:700}tr.yes td:first-child{color:var(--ok)}tr.no td{color:var(--bad)}tr.skip td{color:var(--muted)}table.chk code{font-size:.78rem;word-break:break-all}
</style></head><body><main>
<header><div class="muted">Test sheet run · ${esc(run.sheet)} · ${esc(new Date(run.startedAt).toLocaleString())} · company ${run.companyId}</div><h1>${run.cases.length} test case${run.cases.length === 1 ? "" : "s"} run one by one — ${counts.Pass} passed, ${counts.Fail} failed</h1>
<p class="muted">${ui} through the browser and ${run.cases.length - ui} through the API, in ${dur(ms)}${run.status === "stopped" ? ". The run was stopped before the end" : ""}. A failed case is one where the screen or the app contradicted the expected result; when the automation itself could not do a step the case is marked "Couldn't tell" and is not counted as a bug.</p></header>
${run.summary ? `<p style="font-size:1.02rem;border-left:4px solid var(--accent);padding:6px 12px;margin:0 0 12px">${esc(run.summary)}</p>` : ""}
<div class="facts"><div class="fact ok"><b>${counts.Pass}</b>passed</div><div class="fact bad"><b>${counts.Fail}</b>failed</div><div class="fact warn"><b>${counts["Partly checked"]}</b>partly checked</div><div class="fact"><b>${counts["Couldn't tell"]}</b>couldn't tell</div><div class="fact"><b>${counts["Not run"]}</b>not run</div><div class="fact bad"><b>${bugs.length}</b>bugs found</div></div>
${((qs) => qs.length ? `<section id="questions"><h2>Questions for you (${qs.length})</h2><p class="muted">Nobody was asked while the run went on. Each case below took its best guess or stopped at the question; answer them here and run those cases again.</p><ol>${qs.map((c) => `<li><a href="#c-${esc(c.id)}"><b>${esc(c.id)}</b></a> · ${esc(c.title)} <span class="muted">(${esc(c.status)})</span><ul>${questionsOf(c).map((q) => `<li>${esc(q)}</li>`).join("")}</ul></li>`).join("")}</ol></section>` : "")(run.cases.filter((c) => questionsOf(c).length))}
${run.continued?.length ? `<p class="muted">This run carried on ${run.continued.length === 1 ? "once" : `${run.continued.length} times`} after a stop: ${run.continued.map((k) => `${esc(new Date(k.at).toLocaleString())} (${k.how === "continue" ? "Continue pressed" : "the server restarted"}, ${k.left} left)`).join("; ")}.</p>` : ""}
${bugs.length ? `<section><h2>Bugs found</h2><div style="display:grid;gap:10px">${bugs.map((c, i) => `<article class="bug"><span class="sev">Bug ${i + 1} · ${esc(c.bug!.severity)} · ${esc(c.id)}</span><b>${esc(c.bug!.title)}</b><div><b>What happened:</b> ${esc(c.bug!.whatHappened)}</div><div><b>What should happen:</b> ${esc(c.bug!.expected)}</div>${c.bug!.appSaid ? `<div><b>The app said:</b> “${esc(c.bug!.appSaid)}”${c.bug!.rule ? ` (from ${esc(c.bug!.rule)})` : ""}</div>` : ""}${c.bug!.where ? `<div class="muted">Where: ${esc(c.bug!.where)}</div>` : ""}<div><b>Steps to reproduce:</b><ol>${c.case.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>${shots(c.bug!.shots)}<a href="#c-${esc(c.id)}">See the full run of ${esc(c.id)}</a></article>`).join("")}</div></section>` : `<section><h2>No bugs found</h2><p class="muted">No case was contradicted by the screen or the app.</p></section>`}
<section><h2>Every case</h2>${ORDER.flatMap((v) => run.cases.filter((c) => c.status === v)).map((c) => caseBlock(c, run.cases.length <= 5)).join("")}</section>
</main></body></html>`;
}

const COLS = ["Test Case ID", "Module", "Scenario", "Test Case Title", "User Role", "Portal", "Pre-conditions", "Configs Needed", "Test Data", "Test Steps", "Expected Result", "Priority", "Test Type", "Status"];
function statusCell(c: SheetRunCase): string {
  return c.status === "Pass" ? "Pass" : `${c.status} — ${c.why}`;
}

/** The sheet back in its 13 columns with Status filled, plus "Run details" and "Bugs". */
export function exportSheetRun(run: SheetRun, format: "xlsx" | "csv"): { body: Buffer | string; mime: string; name: string } {
  const rows = run.cases.map((c) => ({
    "Test Case ID": c.id, Module: c.case.module, Scenario: c.case.scenario, "Test Case Title": c.case.title, "User Role": c.case.role, Portal: c.case.portal,
    "Pre-conditions": c.case.preconditions, "Configs Needed": c.case.configs ?? "None", "Test Data": c.case.testData, "Test Steps": c.case.steps.map((s, i) => `${i + 1}. ${s}`).join("\n"),
    "Expected Result": c.case.expected, Priority: c.case.priority, "Test Type": c.case.testType, Status: statusCell(c),
  }));
  const name = `${run.sheet}-results-${run.id}`;
  if (format === "csv") {
    const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    return { body: "﻿" + [COLS.map(q).join(","), ...rows.map((r) => COLS.map((h) => q((r as any)[h])).join(","))].join("\n"), mime: "text/csv; charset=utf-8", name: `${name}.csv` };
  }
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows, { header: COLS });
  (ws as any)["!cols"] = [14, 30, 26, 46, 18, 18, 36, 40, 24, 80, 70, 10, 11, 60].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, ws, "Test Cases");
  const det = XLSX.utils.json_to_sheet(run.cases.map((c) => ({
    "Test Case ID": c.id, Status: c.status, "Why": c.why, "Started from": c.startedFrom ?? "", "What the run did": c.steps.map((s) => `${s.n}. ${s.words} — ${s.outcome}${s.outcome === "failed" && s.detail ? `: ${s.detail}` : ""}`).join("\n"),
    Screenshots: c.shots.map((s) => `${s.caption}: ${s.file}`).join("\n"), "Time (s)": Math.round(c.ms / 1000),
  })));
  (det as any)["!cols"] = [14, 14, 70, 40, 90, 60, 8].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, det, "Run details");
  const bugs = run.cases.filter((c) => c.bug);
  const bs = XLSX.utils.json_to_sheet(bugs.map((c, i) => ({
    "Bug": i + 1, "Test Case ID": c.id, Severity: c.bug!.severity, Title: c.bug!.title, "What happened": c.bug!.whatHappened, "What should happen": c.bug!.expected,
    "The app said": c.bug!.appSaid ?? "", Where: c.bug!.where ?? "", "Steps to reproduce": c.case.steps.map((s, k) => `${k + 1}. ${s}`).join("\n"), Screenshots: c.bug!.shots.map((s) => s.file).join("\n"),
  })), { header: ["Bug", "Test Case ID", "Severity", "Title", "What happened", "What should happen", "The app said", "Where", "Steps to reproduce", "Screenshots"] });
  (bs as any)["!cols"] = [5, 14, 10, 50, 70, 60, 40, 40, 70, 60].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, bs, "Bugs");
  return { body: XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer, mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", name: `${name}.xlsx` };
}
