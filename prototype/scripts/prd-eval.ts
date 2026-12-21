/**
 * THE PRD WRITER'S EVAL (15 Dec 2026): how close do the PRD screen's cases (src/routes/prd.ts) come to the cases an
 * experienced QA engineer wrote by hand for the same PRD — and are they compact, runnable and sensibly prioritised?
 *
 * A fixture is a folder eval/fixtures/<name>/ (git-ignored: client PRDs and sheets never go in the public repo) with
 *   prd.pdf | prd.md        the PRD
 *   golden.pdf | .csv | .xlsx   the hand-written cases
 * and, written on first use so later runs compare like with like:
 *   golden.json             the golden cases read out of the sheet (a PDF table is read by the model; check the count)
 *   structure.json          the PRD read into rules (frozen: a change to the WRITER is measured on the same rules;
 *                           --restructure reads the PRD again)
 *
 *   npx tsx scripts/prd-eval.ts --fixture crompton --label baseline            generate, judge, report
 *   npx tsx scripts/prd-eval.ts --fixture crompton --label old --cases <file>  judge cases written before (a run-cases set)
 *   npx tsx scripts/prd-eval.ts --fixture crompton --compare                   every run of the fixture, side by side
 *
 * Judging: each golden case gets the 6 generated cases nearest in meaning (embeddings), and a judge says full /
 * partial / miss with the ids and a reason. Generated cases no golden case matched are sorted by a judge into useful /
 * redundant / blocked. Every rule the coverage map calls NOT COVERED is checked against the cases' steps and
 * expected results: one they do exercise is a coverage-map false negative. The rest is counted in code.
 * Reports go to eval/results/<name>/<time>-<label>.json and .md (git-ignored).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import type { PrdDoc } from "../src/routes/prd.js";
import type { RunCase } from "../src/routes/runCases.js";
import { shapeOf } from "./prd-eval-shape.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// the AI keys live in prototype/.env, as for the server: loaded before the modules that read them
loadEnv({ path: join(ROOT, ".env") });
const { chat } = await import("../src/ai/llm.js");
const { embedMany } = await import("../src/rag/embedder.js");
const { structure, textOf, tidyText, writeCases, coverageOf } = await import("../src/routes/prd.js");
const { contradictions, isProcessRule, HARNESS_TAG } = await import("../src/prd/caseText.js");
const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const flag = (k: string) => process.argv.includes(`--${k}`);
const name = arg("fixture");
if (!name) {
  console.error("usage: --fixture <name> [--label <run label>] [--cases <run-cases json>] [--restructure] [--variants \"A, B, C\"] | --compare | --shape <report json>");
  process.exit(2);
}
const FIX = join(ROOT, "eval", "fixtures", name);
const OUT = join(ROOT, "eval", "results", name);
if (!existsSync(FIX)) {
  console.error(`no fixture folder ${FIX}`);
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });

export const TARGETS = {
  recallFull: 0.95, ratio: 1.3, runnable: 0.95, p0Share: 0.25, contradictions: 0, coverageFalseNeg: 0,
  // GEMSL benchmark (15 Dec): golden cases covered by a case QA can run alone; harness cases; placeholders in
  // expected results; every "for each" variant getting the same checks
  runnableRecall: 0.95, harnessShare: 0.1, placeholders: 0, variantGaps: 0,
  // auction benchmark (15 Dec): variants per case, an E2E case per main flow, no invented names, isolation + races P0
  maxVariants: 5, e2eFlowsMissing: 0, inventedNames: 0, secConcAtP0: 1,
};

/** The fixture's "for each" variants (tabs, request types…): eval/fixtures/<name>/variants.json or --variants "A, B". */
const variantsGiven = (): string[] => {
  const cli = arg("variants");
  if (cli) return cli.split(",").map((v) => v.trim()).filter(Boolean);
  const f = join(FIX, "variants.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
};
/** The fixture's main flows, one E2E case each: eval/fixtures/<name>/flows.json or --flows "Forward Dutch, Reverse Dutch". */
const flowsGiven = (): string[] => {
  const cli = arg("flows");
  if (cli) return cli.split(",").map((v) => v.trim()).filter(Boolean);
  const f = join(FIX, "flows.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
};
let prdTextCache: string | undefined;
/** The PRD's own text, for the invented-names check (read once). */
const prdText = (): string => {
  if (prdTextCache !== undefined) return prdTextCache;
  const src = fileIn("prd", ["pdf", "md", "txt", "docx"]);
  return (prdTextCache = src ? tidyText(textOf(src, readFileSync(src))) : "");
};
const shapeOpts = () => ({ variants: variantsGiven(), flows: flowsGiven(), prdText: prdText() });
/** A report with the shape checks (prd-eval-shape.ts) added: metrics merged, lists under "shape". */
const withShape = (r: any) => {
  const s = shapeOf(r.cases ?? [], r.matches ?? [], shapeOpts());
  return { ...r, metrics: { ...r.metrics, ...s.metrics }, shape: s.lists };
};

// ── compare ───────────────────────────────────────────────────────────────
if (flag("compare")) {
  const runs = readdirSync(OUT)
    .filter((f) => f.endsWith(".json") && !f.endsWith(".cases.json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(OUT, f), "utf8")))
    // runs saved before the shape checks get them worked out from their cases (no AI call)
    .map((r) => (r.shape ? r : withShape(r)));
  console.log(table(runs));
  process.exit(0);
}

// ── the shape checks on a saved report, printed (nothing is written, no AI call) ──
if (arg("shape")) {
  const r = withShape(JSON.parse(readFileSync(arg("shape")!, "utf8")));
  console.log(`${table([r])}\n\n${shapeDetails(r)}`);
  process.exit(0);
}

/** One judge call that answers JSON: two tries on the reason tier, then the fast tier. Null only after all three. */
async function judge(system: string, user: string, maxTokens: number): Promise<any> {
  for (const tier of ["reason", "reason", "fast"] as const) {
    const j = jsonOf(await chat([{ role: "system", content: system }, { role: "user", content: user }], { tier, temperature: 0, maxTokens, deadlineMs: 150_000 }).catch(() => ""));
    if (j) return j;
  }
  return null;
}
const jsonOf = (raw: string): any => {
  const m = raw.match(/\{[\s\S]*\}/)?.[0];
  try {
    return m ? JSON.parse(m) : null;
  } catch {
    return null;
  }
};
function fileIn(base: string, exts: string[]) {
  return exts.map((e) => join(FIX, `${base}.${e}`)).find(existsSync);
}
async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

// ── the golden cases ───────────────────────────────────────────────────────
interface Gold { id: string; module?: string; page?: string; component?: string; user?: string; scenario: string; description?: string; preconditions?: string; steps: string; testData?: string; expected: string; priority?: string }

const GOLD_SYSTEM = [
  "You read a QA team's TEST CASE SHEET that was exported to PDF; its table came out as text with cells of neighbouring rows interleaved. Rebuild every test case row faithfully.",
  "Each case starts with its id (e.g. INTAKE_TC01, TC_05). Use the columns the sheet has (Module, Page, Component, User, Test Scenario, Description, Preconditions, Test Steps, Test Data, Expected Result …). Put each piece of text with the case it belongs to: ids, scenario titles and step numbering are the anchors; the order of expected results follows the order of the cases.",
  "Never invent text. If a cell is unrecoverable, leave it \"\". Every id in the text must appear exactly once.",
  'Return JSON only: {"cases":[{"id":"","module":"","page":"","component":"","user":"","scenario":"","description":"","preconditions":"","steps":"","testData":"","expected":"","priority":""}]}',
].join("\n");

async function goldenCases(): Promise<Gold[]> {
  const cached = join(FIX, "golden.json");
  if (existsSync(cached)) return JSON.parse(readFileSync(cached, "utf8"));
  const pdf = fileIn("golden", ["pdf"]);
  if (!pdf) throw new Error("golden.json missing and no golden.pdf to read (CSV/XLSX: convert to golden.json first)");
  const text = textOf("golden.pdf", readFileSync(pdf));
  const ids = [...new Set(text.match(/\b[A-Z][A-Z0-9]*_?TC_?\d+\b/g) ?? [])];
  const j = jsonOf(await chat([{ role: "system", content: GOLD_SYSTEM }, { role: "user", content: `IDS IN THE TEXT (${ids.length}): ${ids.join(", ")}\n\nTHE SHEET'S TEXT:\n${text}` }], { tier: "reason", temperature: 0, maxTokens: 16000, deadlineMs: 300_000 }));
  const gold: Gold[] = (j?.cases ?? []).filter((c: any) => c?.id && (c.scenario || c.description || c.expected));
  if (!gold.length) throw new Error(`no golden case could be read from the PDF (${ids.length} ids in its text) — is the AI answering?`);
  writeFileSync(cached, JSON.stringify(gold, null, 2));
  console.log(`golden: ${gold.length} case(s) read from the PDF (${ids.length} ids in its text) → ${cached} — check it once against the PDF`);
  return gold;
}

// ── the PRD, read into rules once ─────────────────────────────────────────
async function prdDoc(): Promise<PrdDoc> {
  const cached = join(FIX, "structure.json");
  const src = fileIn("prd", ["pdf", "md", "txt", "docx"]);
  if (!src) throw new Error("no prd.pdf / prd.md in the fixture");
  const text = tidyText(textOf(src, readFileSync(src)));
  let s: any = !flag("restructure") && existsSync(cached) ? JSON.parse(readFileSync(cached, "utf8")) : undefined;
  if (!s) {
    s = await structure(text.slice(0, 60_000));
    writeFileSync(cached, JSON.stringify(s, null, 2));
  }
  const now = new Date().toISOString();
  return { id: `eval-${name}`, key: `eval-${name}`, name: `eval ${name}`, createdAt: now, updatedAt: now, chars: text.length, text, ...s } as PrdDoc;
}

// ── the judges ─────────────────────────────────────────────────────────────
const caseText = (c: RunCase) => `${c.id} [${c.priority} · ${c.type}] ${c.scenario}\n  pre: ${c.preconditions}\n  steps: ${c.steps.join(" | ")}\n  data: ${String(c.testData).replace(/\n/g, "; ")}\n  expected: ${c.expected}`;
const goldText = (g: Gold) => `${g.id} — ${g.scenario}${g.description ? ` · ${g.description}` : ""}\n  pre: ${g.preconditions ?? ""}\n  steps: ${g.steps}\n  data: ${g.testData ?? ""}\n  expected: ${g.expected}`;

const MATCH_SYSTEM = [
  "You compare ONE hand-written QA test case (the golden case) with candidate test cases a generator wrote for the same PRD.",
  "full: one candidate (or two together) checks the same behaviour with an expected result that would pass/fail on the same thing — wording, data and step detail may differ; a candidate that checks it for every variant (\"repeat for each …\") covers the golden case for any one variant.",
  "partial: a candidate checks most of it but misses a condition that matters (e.g. the golden case checks the FIRST open on a fresh page and the candidate only after switching; it checks the result but not the message).",
  "miss: no candidate checks it.",
  'Return JSON only: {"verdict":"full|partial|miss","ids":["TC-01.02"],"reason":"one sentence"}',
].join("\n");

const EXTRA_SYSTEM = [
  "You sort generated QA test cases that match NO hand-written case. For each: useful = a valid, distinct check of the PRD's behaviour a senior tester would keep; redundant = repeats another generated case's check (e.g. the same check for another variant, request type or tab) or adds nothing; blocked = cannot be run as written without developer tooling or reference data nobody has.",
  'Return JSON only: {"sort":{"TC-01.01":{"kind":"useful|redundant|blocked","reason":""}}}',
].join("\n");

const COVER_SYSTEM = [
  "A coverage map says no test case proves a PRD requirement. Decide whether any of the candidate cases DOES exercise it in its steps or expected result (the tester would see the requirement hold or fail while running it).",
  'Return JSON only: {"exercised":true|false,"ids":["TC-07.01"],"reason":"one sentence"}',
].join("\n");

const cos = (a: number[], b: number[]) => {
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return d / (Math.sqrt(na * nb) || 1);
};
const nearest = (q: number[], pool: number[][], k: number) => pool.map((v, i) => ({ i, s: cos(q, v) })).sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.i);

// ── the run ────────────────────────────────────────────────────────────────
async function main() {
  const t0 = Date.now();
  const label = arg("label") ?? "run";
  const gold = await goldenCases();
  const prd = await prdDoc();
  const rules = prd.features.flatMap((f) => f.rules);
  let cases: RunCase[];
  let openQuestions: string[] = [];
  let genMs = 0;
  const from = arg("cases");
  if (from) {
    const j = JSON.parse(readFileSync(from, "utf8"));
    cases = j.cases ?? j;
    console.log(`judging ${cases.length} case(s) from ${from}`);
  } else {
    console.log(`writing cases for ${name} (${rules.length} rules) …`);
    const g0 = Date.now();
    const w = await writeCases(prd);
    genMs = Date.now() - g0;
    cases = w.cases;
    openQuestions = w.openQuestions;
    // kept before judging: a judge that fails can be re-run on these with --cases, without writing them again
    const keep = join(OUT, `${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}-${label.replace(/[^\w.-]+/g, "_")}.cases.json`);
    writeFileSync(keep, JSON.stringify({ cases, openQuestions }, null, 2));
    console.log(`  saved to ${keep}`);
    console.log(`  ${cases.length} case(s) in ${Math.round(genMs / 1000)}s`);
  }
  const coverage = coverageOf(prd, cases);

  // 1. golden → generated
  const [gv, cv] = await Promise.all([embedMany(gold.map(goldText)), embedMany(cases.map(caseText))]);
  const matches = await pool(gold, 4, async (g, i) => {
    const cand = nearest(gv[i], cv, 6).map((k) => cases[k]);
    const j = await judge(MATCH_SYSTEM, `GOLDEN CASE:\n${goldText(g)}\n\nCANDIDATES:\n${cand.map(caseText).join("\n")}`, 600);
    if (!j) throw new Error(`the judge did not answer for ${g.id}`);
    const verdict = ["full", "partial", "miss"].includes(j?.verdict) ? j.verdict : "miss";
    return { gold: g.id, title: g.scenario || g.description, verdict, ids: (j?.ids ?? []).filter((x: string) => cases.some((c) => c.id === x)), reason: String(j?.reason ?? (j ? "" : "the judge did not answer")) };
  });
  const matchedIds = new Set(matches.filter((m) => m.verdict !== "miss").flatMap((m) => m.ids));

  // 2. generated cases no golden case matched
  const extra = cases.filter((c) => !matchedIds.has(c.id));
  const sorted: Record<string, { kind: string; reason: string }> = {};
  for (let k = 0; k < extra.length; k += 20) {
    const part = extra.slice(k, k + 20);
    const j = await judge(EXTRA_SYSTEM, `THE PRD'S RULES:\n${rules.map((r) => `${r.id}: ${r.text}`).join("\n")}\n\nTHE CASES TO SORT:\n${part.map(caseText).join("\n")}`, 4000);
    for (const c of part) sorted[c.id] = j?.sort?.[c.id] ?? { kind: "unsorted", reason: "the judge did not answer" };
  }

  // 3. coverage map: NOT COVERED rules the cases do exercise
  const notCovered = coverage.filter((x) => x.state === "NOT COVERED" && !isProcessRule(x.rule));
  const rv = notCovered.length ? await embedMany(notCovered.map((x) => x.rule.text)) : [];
  const coverCheck = await pool(notCovered, 4, async (x, i) => {
    const cand = nearest(rv[i], cv, 6).map((k) => cases[k]);
    const j = await judge(COVER_SYSTEM, `REQUIREMENT ${x.rule.id}: ${x.rule.text}\n\nCANDIDATES:\n${cand.map(caseText).join("\n")}`, 400);
    return { rule: x.rule.id, text: x.rule.text, exercised: !!j?.exercised, ids: j?.ids ?? [], reason: String(j?.reason ?? "") };
  });

  // 4. counted in code
  const n = cases.length;
  const full = matches.filter((m) => m.verdict === "full").length;
  const partial = matches.filter((m) => m.verdict === "partial").length;
  const harness = cases.filter((c) => c.harness || c.scenario.startsWith(HARNESS_TAG));
  const blocked = cases.filter((c) => /^blocked\b/i.test(c.status ?? "") || /\bBLOCKED\b/.test(c.scenario));
  const runnable = cases.filter((c) => !harness.includes(c) && !blocked.includes(c)).length;
  const contra = cases.map((c) => ({ id: c.id, issues: contradictions(c) })).filter((x) => x.issues.length);
  const kinds = (k: string) => Object.values(sorted).filter((s) => s.kind === k).length;
  const shape = shapeOf(cases, matches, shapeOpts());
  const report = {
    fixture: name,
    label,
    at: new Date().toISOString(),
    golden: gold.length,
    generated: n,
    rules: rules.length,
    productRules: rules.filter((r) => !isProcessRule(r)).length,
    metrics: {
      recallFull: full / gold.length,
      recallWeighted: (full + 0.5 * partial) / gold.length,
      full,
      partial,
      miss: gold.length - full - partial,
      precision: n ? cases.filter((c) => matchedIds.has(c.id)).length / n : 0,
      ratio: n / gold.length,
      runnable: n ? runnable / n : 0,
      harnessCases: harness.length,
      blockedCases: blocked.length,
      p0Share: n ? cases.filter((c) => c.priority === "P0").length / n : 0,
      contradictions: contra.length,
      coverageFalseNeg: coverCheck.filter((x) => x.exercised).length,
      coverageTrueMiss: coverCheck.filter((x) => !x.exercised).length,
      extraUseful: kinds("useful"),
      extraRedundant: kinds("redundant"),
      extraBlocked: kinds("blocked"),
      ...shape.metrics,
    },
    shape: shape.lists,
    genSeconds: Math.round(genMs / 1000),
    evalSeconds: Math.round((Date.now() - t0) / 1000),
    misses: matches.filter((m) => m.verdict !== "full"),
    matches,
    extra: Object.entries(sorted).map(([id, s]) => ({ id, ...s, title: cases.find((c) => c.id === id)?.scenario })),
    coverage: coverCheck,
    contradictionList: contra,
    openQuestions,
    cases,
  };
  const stamp = report.at.replace(/[:.]/g, "-").slice(0, 19);
  const base = join(OUT, `${stamp}-${label.replace(/[^\w.-]+/g, "_")}`);
  writeFileSync(`${base}.json`, JSON.stringify(report, null, 2));
  writeFileSync(`${base}.md`, `${table([report])}\n\n${details(report)}\n`);
  console.log(table([report]));
  console.log(`\nreport: ${base}.md`);
}

// ── tables ─────────────────────────────────────────────────────────────────
// function declarations, not consts: --compare and --shape call table() at the top, before a const here would exist
function pct(x: number) {
  return `${Math.round(x * 100)}%`;
}
function has(r: any, k: string) {
  return typeof r.metrics?.[k] === "number";
}
function table(runs: any[]): string {
  const rows: Array<[string, (r: any) => string, string]> = [
    ["Golden / generated", (r) => `${r.golden} / ${r.generated}`, ""],
    ["Recall (full)", (r) => `${pct(r.metrics.recallFull)} (${r.metrics.full} full, ${r.metrics.partial} partial)`, `≥ ${pct(TARGETS.recallFull)}`],
    ["Recall (full + ½ partial)", (r) => pct(r.metrics.recallWeighted), ""],
    ["Precision", (r) => pct(r.metrics.precision), ""],
    ["Case-count ratio", (r) => `${r.metrics.ratio.toFixed(2)}×`, `≤ ${TARGETS.ratio}×`],
    ["Runnable without dev help", (r) => `${pct(r.metrics.runnable)} (${r.metrics.harnessCases} harness, ${r.metrics.blockedCases} blocked)`, `≥ ${pct(TARGETS.runnable)}`],
    ["P0 share", (r) => pct(r.metrics.p0Share), `≤ ${pct(TARGETS.p0Share)}`],
    ["Contradictory notes", (r) => String(r.metrics.contradictions), "0"],
    ["Coverage-map false negatives", (r) => `${r.metrics.coverageFalseNeg} (${r.metrics.coverageTrueMiss} truly uncovered)`, "0"],
    ["Extra cases: useful / redundant / blocked", (r) => `${r.metrics.extraUseful} / ${r.metrics.extraRedundant} / ${r.metrics.extraBlocked}`, ""],
    // the shape checks (prd-eval-shape.ts); "—" for a run saved before them
    ["Runnable recall (golden covered by a case QA runs alone)", (r) => has(r, "runnableRecall") ? `${pct(r.metrics.runnableRecall)} (${r.metrics.onlyHarnessGolden} only via harness)` : "—", `≥ ${pct(TARGETS.runnableRecall)}`],
    ["Harness-tagged cases", (r) => has(r, "harnessShare") ? `${pct(r.metrics.harnessShare)} (${r.metrics.harnessTwins} twins of a plain case)` : "—", `≤ ${pct(TARGETS.harnessShare)}`],
    ["Placeholders in expected results", (r) => has(r, "placeholders") ? String(r.metrics.placeholders) : "—", "0"],
    ["Variant gaps (\"for each\" variants missing a check)", (r) => has(r, "variantGaps") ? (r.metrics.variants >= 2 ? `${r.metrics.variantGaps} over ${r.metrics.variants} variants` : "no variants") : "—", "0"],
    ["Groups stopped at the 10-case cap", (r) => has(r, "cappedGroups") ? String(r.metrics.cappedGroups) : "—", "0"],
    ["Edge share (plain sorting typed Edge)", (r) => has(r, "edgeShare") ? `${pct(r.metrics.edgeShare)} (${r.metrics.sortAsEdge})` : "—", ""],
    ["Priority inversions (edge above core)", (r) => has(r, "priorityInversions") ? String(r.metrics.priorityInversions) : "—", "0"],
    ["Max variants in one case", (r) => has(r, "maxVariants") ? `${r.metrics.maxVariants} (${r.metrics.casesOver5Variants} cases over 5)` : "—", `≤ ${TARGETS.maxVariants}`],
    ["End-to-end cases (main flows without one)", (r) => has(r, "e2eCases") ? `${r.metrics.e2eCases} (${r.metrics.e2eFlowsMissing} flows missing)` : "—", "≥ 1 per flow"],
    ["Invented client / org names", (r) => has(r, "inventedNames") ? String(r.metrics.inventedNames) : "—", "0"],
    ["Security / concurrency cases at P0", (r) => has(r, "secConcAtP0") ? `${pct(r.metrics.secConcAtP0)} (all floor kinds ${pct(r.metrics.floorAtP0)})` : "—", "100%"],
  ];
  const head = `| Metric | ${runs.map((r) => `${r.label} (${r.at.slice(5, 16).replace("T", " ")})`).join(" | ")} | Target |`;
  const sep = `|---|${runs.map(() => "---").join("|")}|---|`;
  return [`**${runs[0]?.fixture ?? ""}**`, "", head, sep, ...rows.map(([k, f, t]) => `| ${k} | ${runs.map(f).join(" | ")} | ${t} |`)].join("\n");
}
function details(r: any): string {
  return [
    "## Golden cases not fully covered",
    ...r.misses.map((m: any) => `- ${m.gold} (${m.verdict}) ${m.title} — ${m.reason}${m.ids.length ? ` [${m.ids.join(", ")}]` : ""}`),
    "",
    "## Coverage map: NOT COVERED rules",
    ...r.coverage.map((c: any) => `- ${c.rule} ${c.exercised ? "FALSE NEGATIVE" : "truly uncovered"}: ${c.text}${c.exercised ? ` — exercised by ${c.ids.join(", ")}` : ""}`),
    "",
    "## Contradictory notes",
    ...r.contradictionList.map((c: any) => `- ${c.id}: ${c.issues.join("; ")}`),
    "",
    "## Extra cases",
    ...r.extra.map((e: any) => `- ${e.id} ${e.kind}: ${e.title} — ${e.reason}`),
    "",
    shapeDetails(r),
  ].join("\n");
}
/** The lists behind the shape checks; a section is left out when it is empty. */
function shapeDetails(r: any): string {
  const s = r.shape;
  if (!s) return "";
  const title = (id: string) => (r.cases ?? []).find((c: any) => c.id === id)?.scenario ?? "";
  const sec = (head: string, lines: string[]) => (lines.length ? [`## ${head}`, ...lines, ""] : []);
  return [
    ...sec("Golden cases covered only by harness cases", s.onlyHarnessGolden.map((g: any) => `- ${g.gold}: ${g.ids.join(", ")}`)),
    ...sec("Harness twins (a DB re-check of a plain case)", s.harnessTwins.map((t: any) => `- ${t.id} re-checks ${t.twinOf}: ${title(t.id)}`)),
    ...sec("Placeholders in expected results", s.placeholders.map((p: any) => `- ${p.id}: ${p.found}`)),
    ...sec("Groups stopped at the 10-case cap", s.cappedGroups.map((g: string) => `- ${g}`)),
    ...sec(`Variant gaps (${s.variants.join(" / ")})`, s.variantGaps.map((g: any) => `- ${g.variant} has no "${g.missing}" (seen on ${g.seenOn.join(", ")}, e.g. ${g.example})`)),
    ...sec("Plain sorting typed Edge", s.sortAsEdge.length ? [`- ${s.sortAsEdge.join(", ")}`] : []),
    ...sec("Priority inversions", s.priorityInversions.map((p: any) => `- ${p.group}: ${p.edge} is ${p.edgePriority} but the core case ${p.core} is ${p.corePriority}`)),
    ...sec("Cases over 5 variants", (s.overCap ?? []).map((v: any) => `- ${v.id}: ${v.n} variants — ${title(v.id)}`)),
    ...sec("Main flows and their end-to-end cases", (s.e2eFlows ?? []).map((f: any) => `- ${f.flow}: ${f.ids.length ? f.ids.join(", ") : "NONE"}`)),
    ...sec("Invented client / org names", s.inventedNames ?? []),
    ...sec("Floor cases not at P0", (s.floorNotP0 ?? []).map((x: any) => `- ${x.id} ${x.priority} (${x.why}): ${title(x.id)}`)),
  ].join("\n").trim();
}

if (!flag("compare")) main().catch((e) => {
  console.error(e);
  process.exit(1);
});
