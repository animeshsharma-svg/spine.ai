// Step 4 of the bug-finding metric, first pass: grade every (bug, session) pair Exact / Near / Area / None.
//
//   cd /Users/animesh/Desktop/procol-rca-wt/prototype && npx tsx scripts/metric-judge.ts [--only F01-B-1] [--redo]
//
// The judge model sees the bug (spine never does) and the 12 cases of that session closest to it in words, and must
// quote the step and the expected result it relies on. A quote that is not in the case's own text lowers the grade
// to the next one down (the rubric: when unsure, the lower grade). Every Exact and Near is then read by a person
// (judging-check.csv); this pass only decides where to look. Only the main model may judge: a fallback answer is
// thrown away and the pair is left for the next run.
import "dotenv/config";
import { existsSync, readFileSync, readdirSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import * as XLSX from "xlsx";
import { chat, lastProviderUsed, usageReport } from "../src/ai/llm.js";

const ROOT = "/Users/animesh/Desktop/procol/test-cases/spine-metric";
const KEY = JSON.parse(readFileSync("/Users/animesh/Desktop/procol/test-cases/bug-hunt/spine_metric_key.json", "utf8"));
const OUT = join(ROOT, "judging.jsonl");
const args = process.argv.slice(2);
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;

// ── the bugs, with their repro words ───────────────────────────────────────────────────────────────────────────
function csv(text: string): Record<string, string>[] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (c !== "\r") cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [h, ...rest] = rows;
  return rest.filter((r) => r.length > 1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""])));
}
const rules = csv(readFileSync(join(ROOT, "prd-rules.csv"), "utf8"));
const repro: Record<string, { steps: string; expected: string; actual: string }> = {};
{
  const wb = XLSX.read(readFileSync("/Users/animesh/Desktop/procol/test-cases/Platform_Bug_Hunt.xlsx"), { type: "buffer" });
  const ws = wb.Sheets["How to reproduce"];
  if (ws) for (const r of XLSX.utils.sheet_to_json<Record<string, string>>(ws, { defval: "" })) {
    const k = Object.keys(r);
    const get = (re: RegExp) => String(r[k.find((x) => re.test(x)) ?? ""] ?? "");
    repro[get(/^Bug ID/)] = { steps: get(/^Steps/), expected: get(/^Expected/), actual: get(/^Actual/) };
  }
}
const keyOf = (id: string) => (Array.isArray(KEY) ? KEY.find((b: any) => b.id === id) : KEY[id] ?? KEY.bugs?.[id]) ?? {};

// ── a session's cases ──────────────────────────────────────────────────────────────────────────────────────────
interface Case { id: string; module: string; title: string; pre: string; configs: string; data: string; steps: string; expected: string; text: string }
function casesOf(key: string): Case[] {
  const wb = XLSX.read(readFileSync(join(ROOT, "sessions", key, "cases.xlsx")), { type: "buffer" });
  const out: Case[] = [];
  for (const name of wb.SheetNames) {
    for (const r of XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[name], { defval: "" })) {
      const k = Object.keys(r);
      const get = (re: RegExp) => String(r[k.find((x) => re.test(x)) ?? ""] ?? "").trim();
      const id = get(/^(Test (Case )?ID|Scenario ID|ID)$/i);
      const steps = get(/^(Test )?Steps/i), expected = get(/^Expected/i);
      if (!id || (!steps && !expected)) continue;
      const c = { id, module: get(/^Module/i), title: get(/^(Test Case|Test Case Title|Title|Test Scenario)$/i), pre: get(/^Pre-?conditions/i), configs: get(/^Configs/i), data: get(/^Test Data/i), steps, expected, text: "" };
      // the value that triggers a bug is often in Test Data ("Award Quantity: left empty"), the switch in Configs Needed
      c.text = `${c.title} ${c.pre} ${c.configs} ${c.data} ${c.steps} ${c.expected}`;
      out.push(c);
    }
    if (out.length) break; // the first sheet with cases is the case sheet
  }
  return out;
}
const STOP = new Set("the a an and or of to in on for is are be by with as at it its this that from not no can when then their his her vendor buyer event".split(" "));
const toks = (s: string) => String(s).toLowerCase().replace(/[^a-z0-9₹%.\- ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
function closest(cases: Case[], about: string, n = 20): Case[] {
  const q = new Set(toks(about));
  return cases.map((c) => { const t = toks(c.text); const hit = t.filter((w) => q.has(w)); return { c, s: new Set(hit).size + hit.length * 0.1 }; })
    .sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.c);
}

const RUBRIC = `You judge whether a test-case sheet written by a tool contains a case that would catch a known bug. Grade from the WRITTEN WORDS ONLY.

Grades:
- Exact: following the case's own steps, as written, a tester would do the thing that triggers the bug, AND the case's expected result is the correct behaviour — so the case would end Fail while the bug exists. If you must add a step in your head to reach the bug, it is NOT Exact.
- Near: the case tests the right rule on the right screen, but its steps as written do not reach the trigger. It would Pass today.
- Area: a case touches the same screen or field but checks something else.
- None: nothing related.

Rules: a case that would need a hand-made API request, two people clicking at the same moment, or another client's data cannot be Exact unless its steps really say that. When unsure between two grades, take the lower one. An expected result "Record what happens — the document does not say" is not a correct-behaviour expectation: such a case is at most Near.

Answer JSON only: {"case":"the best case's id, or empty for None","grade":"Exact|Near|Area|None","step":"the exact step sentence(s) (or test data) from that case that reach the situation, copied word for word","expected":"the exact expected-result words from that case, copied word for word","why":"one sentence"}`;

const norm = (s: string) => String(s).toLowerCase().replace(/[“”"'‘’]/g, "").replace(/\s+/g, " ").trim();
const DOWN: Record<string, string> = { Exact: "Near", Near: "Area", Area: "None", None: "None" };

/**
 * Two passes to keep the cost down (30 Nov: the reasoning model costs ~0.29 USD a pair — 252 pairs would leave too
 * little of the week's budget for the runs): the fast main model (LUNA) grades every pair; a pair it grades Exact, Near
 * or Area is graded again by the reasoning model (ASTRA) and that grade is the one kept. A fast "None" stays None.
 * --one-pass: the reasoning model for every pair (as before).
 */
async function judge(sessionKey: string, bugId: string, cases: Case[]): Promise<any> {
  if (args.includes("--one-pass")) return judgeWith("reason", sessionKey, bugId, cases);
  const first = await judgeWith("fast", sessionKey, bugId, cases);
  if (!first) return null;
  if (first.grade === "None" && first.model_grade === "None") return { ...first, pass: "fast only (None)" };
  // the second look gets the case the first pass chose and the 7 closest — a third of the words, the same choice of cases
  const second = await judgeWith("reason", sessionKey, bugId, cases, 8, first.case);
  if (!second) return null;
  return { ...second, pass: "fast, then reasoning", fast_grade: first.grade, fast_case: first.case };
}

async function judgeWith(tier: "fast" | "reason", sessionKey: string, bugId: string, cases: Case[], poolSize = 20, mustHave = ""): Promise<any> {
  const r = rules.find((x) => x.bug === bugId)!;
  const k = keyOf(bugId);
  const rp = repro[bugId] ?? { steps: "", expected: "", actual: "" };
  const bugText = `BUG ${bugId}: ${k.bug ?? ""}\nHow it is reached: ${rp.steps.slice(0, 900)}\nRight behaviour: ${rp.expected.slice(0, 300)}\nWhat happens instead: ${rp.actual.slice(0, 300)}\nThe rule in the PRD: ${r.prd_sentence}`;
  const near = closest(cases, `${k.bug ?? ""} ${rp.steps} ${rp.expected} ${r.prd_sentence}`, poolSize);
  const must = mustHave ? cases.find((c) => c.id === mustHave) : undefined;
  const pool = must && !near.includes(must) ? [must, ...near.slice(0, poolSize - 1)] : near;
  const list = pool.map((c) => `[${c.id}] (${c.module}) ${c.title}\n  Pre-conditions: ${c.pre.slice(0, 300)}${c.configs && !/^none$/i.test(c.configs) ? `\n  Configs needed: ${c.configs.slice(0, 200)}` : ""}${c.data && !/^none$/i.test(c.data) ? `\n  Test data: ${c.data.slice(0, 300)}` : ""}\n  Steps: ${c.steps.slice(0, 900)}\n  Expected: ${c.expected.slice(0, 400)}`).join("\n\n");
  const raw = await chat([{ role: "system", content: RUBRIC }, { role: "user", content: `${bugText}\n\nTHE CASES (the ${pool.length} closest in words, out of ${cases.length}):\n\n${list}` }], { tier, temperature: 0, maxTokens: 1500, timeoutMs: 120_000 }).catch((e) => `ERR ${e.message}`);
  if (!/^slingring/.test(lastProviderUsed)) return null;
  const m = raw.match(/\{[\s\S]*\}/); let j: any = null; try { j = m ? JSON.parse(m[0]) : null; } catch { j = null; }
  if (!j) return null;
  let grade = ["Exact", "Near", "Area", "None"].includes(j.grade) ? j.grade : "None";
  const c = pool.find((x) => x.id === j.case);
  const notes: string[] = [];
  if (grade !== "None" && !c) { notes.push("case id not among the cases"); grade = "None"; }
  if (c && (grade === "Exact" || grade === "Near")) {
    const okStep = j.step && norm(c.steps + " " + c.pre + " " + c.data + " " + c.configs).includes(norm(j.step).slice(0, 60));
    const okExp = j.expected && norm(c.expected).includes(norm(j.expected).slice(0, 60));
    if (!okStep || !okExp) { notes.push(`quote not found in the case (${!okStep ? "step" : ""}${!okStep && !okExp ? "+" : ""}${!okExp ? "expected" : ""}) — lowered`); grade = DOWN[grade]; }
  }
  return { session: sessionKey, bug: bugId, grade, model_grade: j.grade, case: c?.id ?? "", step: j.step ?? "", expected: j.expected ?? "", why: j.why ?? "", notes: notes.join("; "), pool: pool.length, cases: cases.length, by: lastProviderUsed, at: new Date().toISOString() };
}

const done = new Set(existsSync(OUT) && !args.includes("--redo") ? readFileSync(OUT, "utf8").split("\n").filter(Boolean).map((l) => { const j = JSON.parse(l); return `${j.session}|${j.bug}`; }) : []);
const sessions = readdirSync(join(ROOT, "sessions")).filter((d) => /^F\d\d-[AB]-\d$/.test(d) && existsSync(join(ROOT, "sessions", d, "meta.json")) && (!only || d === only)).sort();
let n = 0;
for (const s of sessions) {
  const fid = s.slice(0, 3);
  const bugs = rules.filter((r) => r.prd === fid).map((r) => r.bug);
  const cases = casesOf(s);
  for (const b of bugs) {
    if (done.has(`${s}|${b}`)) continue;
    const r = await judge(s, b, cases);
    if (!r) { console.log(`${s} ${b}: no main-model answer — left for the next run`); continue; }
    appendFileSync(OUT, JSON.stringify(r) + "\n"); n++;
    console.log(`${s} ${b}: ${r.grade}${r.case ? ` (${r.case})` : ""}${r.notes ? ` — ${r.notes}` : ""}`);
  }
}
console.log(`judged ${n} pairs`);
{
  const u = usageReport();
  const parts = Object.entries(u.byModel).map(([m, t]) => `${m}: ${t.calls} calls, ${t.promptTokens} in / ${t.completionTokens} out`).join("; ");
  console.log("model cost of this run: USD " + u.totalUsd.toFixed(2) + " (" + parts + ")");
}
process.exit(0);
