/**
 * RUN A WHOLE SHEET ON ITS OWN — module after module in flow order, every case one by one, with self-repair,
 * until the end; a person starts it once and reads the reports.
 *
 * The campaign keeps its place in data/sheet-campaigns/<id>.json (which module, which cases are done), so a
 * server restart (the dashboard reloads when its code changes), a closed browser or a crash does not lose the
 * run: on start-up a campaign that was running carries on from the next case. Each module gets its own sheet
 * run and report (sheetRunner / sheetReport); the campaign report adds them up, lists every bug and the
 * automation backlog. One campaign at a time; it waits for any other sheet run to finish.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { sheetCases, type SheetCase } from "./sheetCases.js";
import { activeSheetRun, loadSheetRun, questionsOf, runSheetCases, stopSheetRun, type SheetRunCase } from "./sheetRunner.js";
import { backlog } from "./selfRepair.js";
import { notify, summaryWords, tally } from "./watchdog.js";
import { closeAgentBrowser } from "../claude/claudeCase.js";

const here = dirname(fileURLToPath(import.meta.url));
const DIR = join(here, "..", "..", "data", "sheet-campaigns");

export interface CampaignModule { key: string; name: string; ids: string[]; done: string[]; runIds: string[]; status: "waiting" | "running" | "done" }
export interface Campaign {
  id: string;
  sheet: string;
  companyId: number;
  status: "running" | "done" | "stopped";
  startedAt: string;
  endedAt?: string;
  modules: CampaignModule[];
  current?: { module: string; caseId: string; title: string; index: number; total: number };
}

const modKey = (m: string) => m.match(/^(\d+[A-Z]?)/)?.[1] ?? m;
const order = (k: string) => {
  const m = k.match(/^(\d+)([A-Z]?)/);
  return m ? Number(m[1]) * 10 + (m[2] ? m[2].charCodeAt(0) - 64 : 0) : 9999;
};

let live: { id: string; stopped: boolean } | null = null;
let lastFrame: string | null = null;
let sideLive = false; // the vendor portal's pane is live: its frames are the picture
export function campaignFrame(): string | null {
  return lastFrame;
}

function save(c: Campaign): void {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(join(DIR, `${c.id}.json`), JSON.stringify(c, null, 1));
}
export function loadCampaign(id: string): Campaign | null {
  const f = join(DIR, `${id.replace(/[^\w.-]/g, "")}.json`);
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as Campaign) : null;
}
export function listCampaigns(): Campaign[] {
  if (!existsSync(DIR)) return [];
  return readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => ({ f, t: statSync(join(DIR, f)).mtimeMs })).sort((a, b) => b.t - a.t).map(({ f }) => JSON.parse(readFileSync(join(DIR, f), "utf8")) as Campaign);
}
export function activeCampaign(): Campaign | null {
  return live ? loadCampaign(live.id) : null;
}

/**
 * The modules of a sheet in flow order, starting at `from` (e.g. "3" = Create event), wrapping round so the
 * modules before it run last. `only` limits to those module keys.
 */
export function planModules(sheet: string, from?: string, only?: string[]): CampaignModule[] {
  const cases = sheetCases(sheet);
  const byMod = new Map<string, { name: string; ids: string[] }>();
  for (const c of cases) {
    const k = modKey(c.module);
    if (only?.length && !only.includes(k)) continue;
    const m = byMod.get(k) ?? { name: c.module, ids: [] };
    m.ids.push(c.id);
    byMod.set(k, m);
  }
  const keys = [...byMod.keys()].sort((a, b) => order(a) - order(b));
  const start = from ? Math.max(0, keys.findIndex((k) => order(k) >= order(from))) : 0;
  const ordered = [...keys.slice(start), ...keys.slice(0, start)];
  return ordered.map((k) => ({ key: k, name: byMod.get(k)!.name, ids: byMod.get(k)!.ids, done: [], runIds: [], status: "waiting" }));
}

export function startCampaign(input: { sheet: string; companyId: number; from?: string; only?: string[] }): Campaign {
  if (live) throw new Error(`a campaign is already running (${live.id}) — stop it first`);
  const modules = planModules(input.sheet, input.from, input.only);
  if (!modules.length) throw new Error("no cases in that sheet for those modules");
  const c: Campaign = { id: `camp-${Date.now().toString(36)}`, sheet: input.sheet, companyId: input.companyId, status: "running", startedAt: new Date().toISOString(), modules };
  save(c);
  void drive(c.id);
  return c;
}

export function stopCampaign(id?: string): boolean {
  if (!live || (id && live.id !== id)) return false;
  live.stopped = true;
  const run = activeSheetRun();
  if (run) stopSheetRun(run);
  const c = loadCampaign(live.id);
  if (c) {
    c.status = "stopped";
    c.endedAt = new Date().toISOString();
    c.current = undefined;
    save(c);
  }
  return true;
}

/** Carry on a campaign that was running when the server stopped. Called once at start-up. */
export function resumeCampaigns(): void {
  const running = listCampaigns().find((c) => c.status === "running");
  if (running && !live) setTimeout(() => void drive(running.id), 15_000);
}

async function drive(id: string): Promise<void> {
  if (live) return;
  live = { id, stopped: false };
  try {
    for (;;) {
      const c = loadCampaign(id);
      if (!c || c.status !== "running" || live.stopped) break;
      const mod = c.modules.find((m) => m.status !== "done");
      if (!mod) {
        c.status = "done";
        c.endedAt = new Date().toISOString();
        c.current = undefined;
        save(c);
        // ONE summary for the whole sheet (19 Dec 2026): what passed, failed, the bugs, what needs the tester
        { const res = campaignResults(c); const total = c.modules.reduce((n, m) => n + m.ids.length, 0);
          notify(`spine · whole sheet ${c.sheet}`, summaryWords(tally(res, total, false)), { kind: "campaign", id: c.id, link: `http://localhost:${process.env.PORT ?? "4320"}/api/sheets/campaign/report?id=${c.id}` }); }
        break;
      }
      // wait for any other sheet run (a person's single case) to finish
      while (activeSheetRun()) await new Promise((r) => setTimeout(r, 10_000));
      const all = sheetCases(c.sheet);
      const todo = mod.ids.filter((x) => !mod.done.includes(x)).map((x) => all.find((k) => k.id === x)).filter((k): k is SheetCase => !!k);
      if (!todo.length) {
        mod.status = "done";
        save(c);
        continue;
      }
      mod.status = "running";
      save(c);
      await runSheetCases(todo, {
        companyId: c.companyId,
        sheet: c.sheet,
        repair: true,
        quiet: true, // the campaign tells the tester once, at its end
        browserKey: c.id, // one signed-in browser for every module (21 Dec 2026: it signed in again for each case)
        emit: (e) => {
          // the picture follows the vendor's browser while its pane is live, then the buyer's again (17 Dec 2026:
          // both browsers' frames went into one picture and it flickered between them)
          if (e.type === "frame") {
            const f = e as { frame?: string; pane?: string; state?: string };
            if (f.pane === "side") {
              if (f.state) sideLive = f.state === "live";
              else if (f.frame) sideLive = true;
              if (f.frame) lastFrame = f.frame;
            } else if (!sideLive && f.frame) lastFrame = f.frame;
          }
          const cur = loadCampaign(id);
          if (!cur) return;
          const m = cur.modules.find((x) => x.key === mod.key)!;
          if (e.type === "case-start") {
            const run = activeSheetRun();
            if (run && !m.runIds.includes(run)) m.runIds.push(run);
            cur.current = { module: m.name, caseId: e.id, title: e.title, index: m.done.length + 1, total: m.ids.length };
            save(cur);
          }
          if (e.type === "case-done" && !(e.result.status === "Not run" && /run was stopped/.test(e.result.why))) {
            if (!m.done.includes(e.result.id)) m.done.push(e.result.id);
            save(cur);
          }
        },
      }).catch(() => undefined);
      const after = loadCampaign(id);
      if (!after || live.stopped) break;
      const m = after.modules.find((x) => x.key === mod.key)!;
      if (m.ids.every((x) => m.done.includes(x))) m.status = "done";
      save(after);
    }
  } finally {
    live = null;
    closeAgentBrowser(id);
  }
}

/** Every finished case of the campaign, latest result per case. */
export function campaignResults(c: Campaign): Array<SheetRunCase & { moduleKey: string; runId: string }> {
  const out = new Map<string, SheetRunCase & { moduleKey: string; runId: string }>();
  for (const m of c.modules)
    for (const rid of m.runIds) {
      const run = loadSheetRun(rid);
      for (const r of run?.cases ?? []) if (!(r.status === "Not run" && /run was stopped/.test(r.why))) out.set(r.id, { ...r, moduleKey: m.key, runId: rid });
    }
  return [...out.values()];
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
/** One plain sentence for why a case ended the way it did (17 Dec 2026, the tester on the old report: "i dont understand anything"). */
function plainWhy(status: string, why: string): string {
  const w = String(why ?? "").replace(/\s+/g, " ").trim();
  let m = w.match(/could not do step (\d+) \(.*?\)\s*:\s*(.+?)(?:\.\s*The app did not refuse anything.*)?$/i);
  if (m) return `Got stuck at step ${m[1]}: ${m[2].replace(/\.$/, "")}. This is the automation's problem, not a bug in Procol.`;
  m = w.match(/^Blocked at step (\d+) .*?it was not done — (?:no step for:\s*)?(.+?)(?:\.?\s*The \d+ steps? after it.*|\.?\s*The case's check was never made.*)?$/i);
  if (m) return `Stopped at step ${m[1]}: the automation does not know how to do this yet — “${((t) => (t.length > 160 ? `${t.slice(0, 160)}…` : t))(m[2].replace(/[.…]+$/, ""))}”. Nothing was checked.`;
  if (/run was stopped/i.test(w)) return "You stopped the run before this case finished.";
  return w.length > 320 ? `${w.slice(0, 320)}…` : w;
}
const LABEL: Record<string, [string, string]> = {
  Pass: ["Passed", "ok"], Fail: ["Failed", "bad"], "Partly checked": ["Partly checked", "warn"],
  "Couldn't tell": ["Couldn't judge", "grey"], "Not run": ["Didn't run", "grey"],
};
export function renderCampaignReport(c: Campaign): string {
  const res = campaignResults(c);
  const n = (v: string) => res.filter((r) => r.status === v).length;
  const bugs = res.filter((r) => r.bug);
  const bl = backlog().filter((b) => c.modules.some((m) => m.ids.includes(b.caseId)));
  const total = c.modules.reduce((k, m) => k + m.ids.length, 0);
  const judged = n("Pass") + n("Fail") + n("Partly checked");
  const notJudged = res.length - judged;
  const notStarted = c.modules.filter((m) => !res.some((r) => r.moduleKey === m.key));
  const when = new Date(c.startedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const head = c.status === "running" ? `Running — ${res.length} of ${total} cases done so far` : c.status === "stopped" ? `Stopped after ${res.length} of ${total} cases` : `Finished — ${res.length} of ${total} cases run`;
  const lead = !res.length
    ? "No case has finished yet."
    : !judged
    ? `No result yet: ${res.length === 1 ? "the case that ran" : `none of the ${res.length} cases that ran`} got far enough to be judged.`
    : `${n("Pass")} passed, ${n("Fail")} failed${n("Partly checked") ? `, ${n("Partly checked")} partly checked` : ""}${notJudged ? `; ${notJudged} could not be judged` : ""}.`;
  const tile = (num: number, label: string, cls = "") => `<div class="tile ${cls}"><b>${num}</b><span>${label}</span></div>`;
  const card = (r: (typeof res)[number]) => {
    const [label, cls] = LABEL[r.status] ?? [r.status, "grey"];
    return `<article class="case"><div class="top"><span class="chip ${cls}">${esc(label)}</span><b>${esc(r.id)}</b> ${esc(r.title)}</div>
<p>${esc(plainWhy(r.status, r.why))}</p>${r.repaired ? `<p class="muted">The automation rebuilt its steps once and tried again — this is the second try.</p>` : ""}
${r.bug ? `<p class="bad"><b>Bug:</b> ${esc(r.bug.whatHappened)}</p>` : ""}<a href="/api/sheets/report?run=${esc(r.runId)}#c-${esc(r.id)}" target="_blank" rel="noopener">Steps and screenshots →</a></article>`;
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sheet run — ${esc(c.sheet)}</title>
<style>:root{color-scheme:light;--bg:#f5f6f8;--paper:#fff;--ink:#17212c;--muted:#5d6876;--line:#e1e5ea;--ok:#1b7a4a;--okb:#e5f4ec;--bad:#b42318;--badb:#fdecea;--warn:#8a5a00;--warnb:#fdf3dc;--greyb:#eef0f3;--accent:#0d5a8f}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;padding:28px max(16px,3vw) 60px}main{max-width:900px;margin:0 auto;display:grid;gap:22px}
h1{margin:4px 0 6px;font-size:1.6rem}h2{margin:0 0 10px;font-size:1.05rem}.muted{color:var(--muted)}p{margin:4px 0}a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
.tiles{display:flex;gap:10px;flex-wrap:wrap}.tile{background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:10px 16px;min-width:110px}.tile b{display:block;font-size:1.4rem}.tile span{color:var(--muted);font-size:.85rem}
.tile.ok b{color:var(--ok)}.tile.bad b{color:var(--bad)}
.mod{margin-top:14px}.mod h3{margin:0 0 6px;font-size:.95rem;color:var(--muted);font-weight:600}
.case{background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:12px 16px;margin-bottom:8px}.case .top{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap}.case p{color:var(--ink)}
.chip{font-size:.78rem;font-weight:600;border-radius:999px;padding:1px 10px}.chip.ok{background:var(--okb);color:var(--ok)}.chip.bad{background:var(--badb);color:var(--bad)}.chip.warn{background:var(--warnb);color:var(--warn)}.chip.grey{background:var(--greyb);color:var(--muted)}
.bad{color:var(--bad)}details{background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:10px 16px}summary{cursor:pointer;font-weight:600}details ul{margin:8px 0 0;padding-left:18px}details li{margin:4px 0}</style></head><body><main>
<header><div class="muted">${esc(c.sheet)} · started ${esc(when)}</div><h1>${esc(head)}</h1><p>${esc(lead)}</p></header>
<div class="tiles">${tile(n("Pass"), "passed", "ok")}${tile(n("Fail"), "failed", "bad")}${tile(bugs.length, "bugs found", bugs.length ? "bad" : "")}${tile(notJudged, "couldn't be judged")}${tile(total - res.length, "not started")}</div>
${res.length ? `<section><h2>The cases that ran</h2>${c.modules.filter((m) => res.some((r) => r.moduleKey === m.key)).map((m) => `<div class="mod"><h3>${esc(m.name)}</h3>${res.filter((r) => r.moduleKey === m.key).map(card).join("")}</div>`).join("")}</section>` : ""}
${((qs) => qs.length ? `<details open><summary>Questions for you — ${qs.length} case${qs.length === 1 ? "" : "s"}</summary><p class="muted">Nobody was asked while the run went on. Answer these and run those cases again.</p><ul>${qs.map((r) => `<li><b>${esc(r.id)}</b> ${esc(r.title)}<ul>${questionsOf(r).map((q) => `<li>${esc(q)}</li>`).join("")}</ul></li>`).join("")}</ul></details>` : "")(res.filter((r) => questionsOf(r).length))}
${notStarted.length ? `<details><summary>Not started yet — ${total - res.length} cases in ${notStarted.length} modules</summary><ul>${notStarted.map((m) => `<li>${esc(m.name)} <span class="muted">· ${m.ids.length} case${m.ids.length === 1 ? "" : "s"}</span></li>`).join("")}</ul></details>` : ""}
${bl.length ? `<details><summary>Steps the automation can't do yet — ${bl.length} cases</summary><p class="muted">Cases from this sheet (from any run) that stopped because a step was missing or a button couldn't be found.</p><ul>${bl.map((b) => `<li><b>${esc(b.caseId)}</b> ${esc(b.title)} <span class="muted">— ${esc(plainWhy("", b.what))}</span></li>`).join("")}</ul></details>` : ""}
</main></body></html>`;
}

/**
 * "run everything starting with create event", "run the awarding module", "test bid submit and counter offers"
 * → which modules to run and where to start. Null when the words are not a request to run sheet modules.
 */
export function campaignIntent(text: string, sheet: string): { from?: string; only?: string[]; names: string[] } | null {
  const t = text.toLowerCase().trim();
  if (!/^(?:\S+\s+){0,4}?(run|test|execute|start|kick off|begin|go through)\b/.test(t)) return null;
  if (!/\bmodules?\b|\beverything\b|\ball (the )?(test )?cases\b|\bwhole sheet\b|\bentire sheet\b|\bthe sheet\b|\bin order\b/.test(t)) return null;
  const mods = planModules(sheet);
  const tok = (s: string) => s.toLowerCase().replace(/^\d+[a-z]?\.\s*/, "").split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !["event", "events", "test", "cases", "with", "from", "what", "each", "every", "this"].includes(w));
  const said = new Set(tok(t));
  const hits = mods.filter((m) => {
    const name = m.name.toLowerCase();
    if (/create event/.test(t) && /create event/.test(name)) return true;
    if (/bid submit|submit(ting)? (a )?bid/.test(t) && /submitting a bid/.test(name)) return true;
    const head = tok(name.split(" — ")[0]);
    return head.length > 0 && head.every((w) => said.has(w));
  });
  const everything = /\beverything\b|\ball (the )?(test )?cases\b|\bwhole sheet\b|\bentire sheet\b|\bthe sheet\b|\bin order\b|\ball modules\b/.test(t);
  if (!hits.length && !everything) return null;
  if (everything) return { from: hits[0]?.key, names: hits.map((h) => h.name) };
  return { only: hits.map((h) => h.key), names: hits.map((h) => h.name) };
}
