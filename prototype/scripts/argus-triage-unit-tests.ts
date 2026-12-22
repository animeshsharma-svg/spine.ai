/**
 * Argus triage — the plumbing, without a model:  npx tsx scripts/argus-triage-unit-tests.ts
 * A diagnosis groups cases by root cause, places the issue, and a fix is judged by those cases passing later.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "argus-triage-"));
process.env.ARGUS_DIAGNOSES_FILE = join(dir, "diagnoses.json");
const { cleanKey, readDiagnoses, writeDiagnoses, diagnosisFor } = await import("../src/argus/diagnoses.js");
const { readAnswer } = await import("../src/argus/triage.js");
const { autoBucket, fingerprint, group, stepLabel } = await import("../src/argus/patterns.js");
const { sinceFix } = await import("../src/argus/argus.js");

let failed = 0;
const ok = (name: string, cond: boolean, detail = "") => { console.log(`${cond ? "✓" : "✗"} ${name}${cond ? "" : ` — ${detail}`}`); if (!cond) failed++; };

// 1. the model's answer is read strictly
const items: any[] = [{ id: "run1:C-1" }, { id: "run1:C-2" }, { id: "run1:C-3" }];
const got = readAnswer('```json\n{"cases":[{"id":"run1:C-1","bucket":"platform","kind":"start-state","key":"Fresh Vendor Prospect start state!","title":"No fresh prospect","need":"Build one"},{"id":"ITEM run1:C-2","bucket":"Platform","kind":"weird","key":"fresh-vendor-prospect-start-state","title":"","need":""},{"id":"run1:C-3","bucket":"nobody","kind":"tool","key":"a-b","title":"x","need":"y"},{"id":"other:C-9","bucket":"procol","kind":"tool","key":"a-b-c","title":"x","need":"y"}]}\n```', items, "2026-12-22T00:00:00.000Z");
ok("a key is cleaned to kebab words", got["run1:C-1"]?.key === "fresh-vendor-prospect-start-state", JSON.stringify(got["run1:C-1"]));
ok("'ITEM ' before an id and a capital bucket are accepted", got["run1:C-2"]?.bucket === "platform" && got["run1:C-2"]?.kind === "step");
ok("an unknown bucket is dropped", !got["run1:C-3"]);
ok("an id that was not asked about is dropped", !got["other:C-9"]);
ok("cleanKey keeps at most 8 words", cleanKey("a b c d e f g h i j").split("-").length === 8);

// 2. the store round-trips, and a lookup is by run + case
writeDiagnoses({ cases: got, issues: { "fresh-vendor-prospect-start-state": { title: "No fresh prospect", need: "Build one", bucket: "platform", kind: "start-state", firstSeen: "2026-12-22T00:00:00.000Z" } } });
ok("a diagnosis is found by run and case", diagnosisFor("run1", "C-1")?.kind === "start-state" && !diagnosisFor("run1", "C-9"));
ok("the store keeps the issue", !!readDiagnoses().issues["fresh-vendor-prospect-start-state"]);

// 3. two cases with different words and one root cause are ONE issue, placed by the diagnosis
const base = { family: "sheet" as const, from: "this branch", passed: false, companyId: 1 };
const o1: any = { ...base, key: "sheet:run1:C-1", runId: "run1", at: "2026-12-22T01:00:00.000Z", ask: "C-1 · first", step: "Open prospect V3", reason: "QA VTR V3 is not a prospect.", failureClass: "inconclusive", diag: got["run1:C-1"] };
const o2: any = { ...base, key: "sheet:run1:C-2", runId: "run1", at: "2026-12-22T01:05:00.000Z", ask: "C-2 · second", step: "(no result)", reason: "V2 was already In Progress, started on 21 Dec.", failureClass: "inconclusive", diag: got["run1:C-2"] };
const o3: any = { ...base, key: "sheet:run1:C-7", runId: "run1", at: "2026-12-22T01:06:00.000Z", ask: "C-7 · other", step: "(no result)", reason: "Something else entirely.", failureClass: "inconclusive" };
ok("same root cause → same fingerprint", fingerprint(o1) === fingerprint(o2) && fingerprint(o1) !== fingerprint(o3));
ok("the diagnosis places the issue (not the 'inconclusive' rule)", autoBucket({ ...o1, diag: { ...o1.diag, bucket: "procol" } }).bucket === "procol" && autoBucket(o3).bucket === "platform");
const issues = group([o1, o2, o3]);
const root = issues.find((i) => i.diagKey === "fresh-vendor-prospect-start-state");
ok("one issue for the two cases", !!root && root.cases === 2 && root.runs === 1 && (root.caseIds ?? []).join() === "C-1,C-2", JSON.stringify(root && { cases: root.cases, ids: root.caseIds }));
ok("the issue carries the title and the need", root?.title === "No fresh prospect" && root?.need === "Build one" && stepLabel(root!.step) === "Root cause: fresh vendor prospect start state");
ok("a case with no diagnosis still groups by its words", issues.length === 2);

// 4. a fix is judged by THOSE cases passing later; the same root cause seen again = came back
const fixAt = "2026-12-22T02:00:00.000Z";
const later: any[] = [
  { ...base, passed: true, key: "sheet:run2:C-1", runId: "run2", at: "2026-12-22T03:00:00.000Z", okSteps: ["C-1", "Open prospect V3"] },
  { ...base, passed: true, key: "sheet:run2:C-9", runId: "run2", at: "2026-12-22T03:01:00.000Z", okSteps: ["C-9"] },
];
const s1 = sinceFix(root!, fixAt, [o1, o2, ...later]);
ok("a later pass of one of its cases counts, another case's pass does not", s1.passed === 1 && s1.again === 0, JSON.stringify(s1));
const again: any = { ...o2, key: "sheet:run3:C-2", runId: "run3", at: "2026-12-22T04:00:00.000Z" };
const root2 = group([o1, o2, again]).find((i) => i.diagKey)!;
ok("the root cause seen after the fix counts as hit again", sinceFix(root2, fixAt, [o1, o2, again]).again === 1);

rmSync(dir, { recursive: true, force: true });
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
