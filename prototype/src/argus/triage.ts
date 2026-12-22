/**
 * ARGUS — the triage (22 Dec 2026): the first step of the healing loop.
 *
 *   run a sheet (Home / regression)            each case is run by the execution agent, which leaves prose
 *     → TRIAGE (here)                          reads every case that did not pass and says: whose problem
 *                                              (platform / procol / setup / environment) and WHICH root cause
 *                                              (one stable key per root cause, reused across cases and runs)
 *     → Argus groups by that key               15 cases with one root cause = one issue, counted honestly
 *     → platform issues go to Claude Code      a brief in docs/argus/inbox, written without a button (argus.ts)
 *     → the fix                                the /argus skill or agents/heal/heal.mjs, then `fix-ready`
 *     → the next runs verify it                Verified after 3 passes of those cases, Came back when seen again
 *
 * Why a model and not rules: the agent writes each failure in its own words ("QA VTR V3 is not a prospect…",
 * "V2 was already In Progress…") — one root cause (no fresh prospect could be built), no two sentences alike.
 * The triage is the only place Argus asks a model; everything after it is counting.
 * Nothing here edits code or a run's record. It writes data/argus/diagnoses.json only.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chat } from "../ai/llm.js";
import { parseJsonObject } from "../hubspot/slingringFast.js";
import { readVocabularyGaps } from "../agents/vocabularyGaps.js";
import { cleanKey, DIAG_BUCKETS, readDiagnoses, writeDiagnoses, type DiagBucket, type Diagnosis } from "./diagnoses.js";
import { OWN_DATA } from "./sources.js";

const DAY = 86_400_000;
const CAUSE: Record<string, string> = { A: "start state", B: "missing step / tool", C: "second person", D: "screen read", E: "setting / workflow", F: "environment", G: "tool bug", H: "judging doubt", T: "out of time or turns" };
const KINDS = ["start-state", "tool", "step", "screen", "time", "no-result", "judging", "product-crash", "product-behaviour", "policy", "case", "environment"];
const cut = (s: unknown, n: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export interface TriageItem { id: string; runId: string; caseId: string; sheet: string; title: string; status: string; cause?: string; why: string; failed: string[]; questions: string[]; gaps: string[] }

/** Cases the agent ran that did not pass and have no diagnosis yet — newest runs first, last `days` days. */
export function pendingTriage(days = 3, maxRuns = 12): TriageItem[] {
  const dir = join(OWN_DATA, "sheet-runs");
  let files: Array<{ f: string; m: number }> = [];
  try { files = readdirSync(dir).filter((n) => n.endsWith(".json")).map((n) => ({ f: join(dir, n), m: statSync(join(dir, n)).mtimeMs })); } catch { return []; }
  const known = readDiagnoses().cases;
  const gapsBy = new Map<string, string[]>();
  let gapsRead = false;
  const out: TriageItem[] = [];
  for (const { f } of files.filter((x) => Date.now() - x.m < days * DAY).sort((a, b) => b.m - a.m).slice(0, maxRuns)) {
    let d: any; try { d = JSON.parse(readFileSync(f, "utf8")); } catch { continue; }
    if (!d || typeof d.id !== "string" || !Array.isArray(d.cases)) continue;
    for (const c of d.cases) {
      if (!c?.agent || c.status === "Pass" || typeof c.id !== "string" || known[`${d.id}:${c.id}`]) continue;
      if (!gapsRead) { // the gaps the agent recorded with spine_record_gap, per case (read once, only when needed)
        gapsRead = true;
        for (const g of readVocabularyGaps()) if (Date.now() - Date.parse(g.lastSeen) < (days + 1) * DAY) for (const who of g.askedBy) gapsBy.set(who, [...(gapsBy.get(who) ?? []), g.need]);
      }
      const steps: any[] = Array.isArray(c.agent.steps) ? c.agent.steps : [];
      out.push({
        id: `${d.id}:${c.id}`, runId: d.id, caseId: c.id, sheet: String(d.sheet ?? ""), title: cut(c.title, 140), status: String(c.status), cause: c.agent.cause,
        why: cut(c.agent.actual || c.why, 700),
        failed: steps.filter((s) => !s.ok).slice(0, 3).map((s) => cut(`${s.step} → ${s.saw || s.did || ""}`, 220)),
        questions: (Array.isArray(c.agent.questions) ? c.agent.questions : []).slice(0, 2).map((q: unknown) => cut(q, 220)),
        gaps: (gapsBy.get(c.id) ?? []).slice(-3).map((g) => cut(g, 240)),
      });
    }
  }
  return out;
}

const SYSTEM = `You are Argus's triage for spine.ai, Procol's QA platform. Each ITEM is a test case that spine's execution agent ran on Procol (UAT) and that did NOT pass, with the agent's own words. For each item decide whose problem it is and which ISSUE it belongs to, so that items with the same ROOT CAUSE share ONE issue key.

bucket — exactly one of:
- "platform": spine (the test platform, its agent and tools) could not do what a careful human tester could. It could not build or find the start state (a fresh record was needed and spine has no way to make one; a leftover of an earlier run was in the way), it has no tool / step / permission for an action, it lost its way on a screen, it ran out of time or turns, it ended without a result, or it judged wrongly.
- "procol": the PRODUCT is wrong — a crash or 5xx, a wrong or missing message, behaviour against the expected result. A real finding, also when the product's bug is what stopped the case.
- "setup": only a person can arrange it and it is not spine's to fix — an approval that would reach real people, a hidden setting that needs the staff console, something the tester forbade on this company; or the case itself assumes something the product does not have (then start the title with "Case:").
- "environment": network, VPN, sign-in codes, plan limits.
Prefer "platform" over "setup" whenever a tool or a builder could have arranged it (a fresh vendor, a second login, a team, a file).

kind — one of: ${KINDS.join(" | ")}
key — the ROOT CAUSE as 3–6 lower-case words joined by "-": the missing capability, or the bug. No case ids, names of test records, numbers or dates. Examples: "fresh-vendor-prospect-start-state", "non-admin-start-onboarding-500", "case-ran-out-of-time". REUSE a key from KNOWN ISSUES whenever the root cause is the same; two items of this batch with one root cause get the SAME key.
title — one plain line a tester understands (no code words).
need — platform: one sentence, what spine must be able to do so these cases run ("Create a fresh QA vendor prospect with chosen categories and city before the case starts"). procol: what is wrong, in one sentence. setup / environment: what a person must arrange.

Answer with ONE JSON object and nothing else: {"cases":[{"id":"<the item's id>","bucket":"…","kind":"…","key":"…","title":"…","need":"…"}]}`;

function userText(items: TriageItem[], knownIssues: Array<{ key: string; title: string; need: string; bucket: string }>): string {
  const known = knownIssues.length ? knownIssues.map((k) => `- ${k.key} [${k.bucket}] — ${k.title} — ${k.need}`).join("\n") : "(none yet)";
  const body = items.map((i) => [
    `ITEM ${i.id}`,
    `case: ${i.title}`,
    `ended: ${i.status}${i.cause ? ` · the agent's own cause: ${CAUSE[i.cause] ?? i.cause}` : ""}`,
    `what the agent said: ${i.why}`,
    i.failed.length ? `steps that did not go through:\n${i.failed.map((f) => `  - ${f}`).join("\n")}` : "",
    i.questions.length ? `its questions:\n${i.questions.map((q) => `  - ${q}`).join("\n")}` : "",
    i.gaps.length ? `what it recorded spine lacked:\n${i.gaps.map((g) => `  - ${g}`).join("\n")}` : "",
  ].filter(Boolean).join("\n")).join("\n\n");
  return `KNOWN ISSUES (reuse these keys when the root cause is the same):\n${known}\n\nITEMS:\n\n${body}`;
}

/** Read one model answer into diagnoses; anything malformed is dropped (that case stays pending). */
export function readAnswer(raw: string, items: TriageItem[], now = new Date().toISOString()): Record<string, Diagnosis> {
  const j = parseJsonObject(raw) as any;
  const list: any[] = Array.isArray(j?.cases) ? j.cases : [];
  const ids = new Set(items.map((i) => i.id));
  const out: Record<string, Diagnosis> = {};
  for (const x of list) {
    const id = String(x?.id ?? "").replace(/^ITEM\s+/i, "").trim();
    const bucket = String(x?.bucket ?? "").toLowerCase() as DiagBucket;
    const key = cleanKey(x?.key);
    if (!ids.has(id) || !DIAG_BUCKETS.includes(bucket) || key.split("-").length < 2) continue;
    out[id] = { bucket, kind: KINDS.includes(String(x?.kind)) ? String(x.kind) : "step", key, title: cut(x?.title, 140) || key.replace(/-/g, " "), need: cut(x?.need, 300), at: now };
  }
  return out;
}

let running: Promise<{ pending: number; diagnosed: number; issues: string[] }> | null = null;
/** Diagnose the pending cases (15 a call, at most `maxCalls` calls). Safe to call often: one at a time, nothing to do = no model call. */
export function triage(opts: { maxCalls?: number; days?: number; ask?: (system: string, user: string) => Promise<string> } = {}): Promise<{ pending: number; diagnosed: number; issues: string[] }> {
  if (running) return running;
  running = (async () => {
    const items = pendingTriage(opts.days);
    if (!items.length) return { pending: 0, diagnosed: 0, issues: [] };
    const ask = opts.ask ?? ((system: string, user: string) => chat([{ role: "system", content: system }, { role: "user", content: user }], { tier: "reason", temperature: 0.1, maxTokens: 5000, timeoutMs: 420_000 }));
    let diagnosed = 0;
    const touched = new Set<string>();
    for (let n = 0; n < (opts.maxCalls ?? 4) && n * 15 < items.length; n++) {
      const batch = items.slice(n * 15, n * 15 + 15);
      const store = readDiagnoses();
      // the keys worth offering: the newest 60 issues
      const known = Object.entries(store.issues).sort((a, b) => b[1].firstSeen.localeCompare(a[1].firstSeen)).slice(0, 60).map(([key, v]) => ({ key, title: v.title, need: v.need, bucket: v.bucket }));
      let raw = "";
      try { raw = await ask(SYSTEM, userText(batch, known)); } catch (e) { raw = `(the model call failed: ${(e as Error).message})`; } // no model: the cases stay pending
      const got = readAnswer(raw, batch);
      // keep the last answer that could not be used, so "diagnosed 0" can be explained
      if (!Object.keys(got).length) { try { writeFileSync(join(OWN_DATA, "argus", "triage-last.txt"), `${new Date().toISOString()} — ${batch.length} item(s), nothing usable came back:\n${raw.slice(0, 4000)}\n`); } catch { /* best effort */ } break; }
      const next = { cases: { ...store.cases }, issues: { ...store.issues } };
      for (const [id, dg] of Object.entries(got)) {
        // an issue keeps the bucket and words it was first given, so a key never changes meaning between batches
        const first = next.issues[dg.key];
        if (first) { dg.bucket = first.bucket; dg.kind = first.kind; dg.title = first.title; dg.need = first.need; } else next.issues[dg.key] = { title: dg.title, need: dg.need, bucket: dg.bucket, kind: dg.kind, firstSeen: dg.at };
        next.cases[id] = dg; diagnosed++; touched.add(dg.key);
      }
      writeDiagnoses(next);
    }
    return { pending: items.length, diagnosed, issues: [...touched] };
  })().finally(() => { running = null; });
  return running;
}
