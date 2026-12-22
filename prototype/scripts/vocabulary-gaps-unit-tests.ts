/**
 * 18 Dec: spine_record_gap replaced a case's whole gap list, so recording one new need deleted the case's older gaps.
 * The tool now ADDS (addVocabularyGaps); the compiler keeps REPLACE (recordVocabularyGaps) for recompiles.
 * Runs on a throwaway ledger (SPINE_VOCAB_GAPS_FILE), never the real one.
 *   npx tsx scripts/vocabulary-gaps-unit-tests.ts
 */
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "vocab-gaps-"));
const file = join(dir, "vocabulary-gaps.json");
process.env.SPINE_VOCAB_GAPS_FILE = file;
const { addVocabularyGaps, recordVocabularyGaps, readVocabularyGaps } = await import("../src/agents/vocabularyGaps.js");
const { tools } = await import("../../agents/spine-mcp/tools.js");

let failed = 0;
const ok = (name: string, cond: boolean, got?: unknown) => {
  console.log(`${cond ? "✓" : "✗"} ${name}${cond ? "" : ` — got ${JSON.stringify(got)}`}`);
  if (!cond) failed++;
};
const ledger = () => JSON.parse(readFileSync(file, "utf8")) as Array<{ need: string; askedBy: string[] }>;
const gapsOf = (id: string) => ledger().filter((g) => g.askedBy.includes(id)).map((g) => g.need).sort();

// ── add: one gap at a time keeps them all ──
writeFileSync(file, "[]");
addVocabularyGaps("A-1", ["no step for X"]);
addVocabularyGaps("A-1", ["no step for Y"]);
const r3 = addVocabularyGaps("A-1", ["no tool for Z"]);
ok("three single adds leave the case on three gaps", gapsOf("A-1").length === 3, gapsOf("A-1"));
ok("add reports the new one and the case's total", r3.added === 1 && r3.caseGaps === 3, r3);

// ── add: a repeat (other case / punctuation) is not a new gap ──
const again = addVocabularyGaps("A-1", ["No step for X."]);
ok("a repeated need is not added twice", again.added === 0 && ledger().length === 3, { again, n: ledger().length });

// ── add never touches other cases ──
addVocabularyGaps("B-1", ["no step for X", "only B needs this"]);
addVocabularyGaps("B-1", ["one more for B"]);
ok("adding to B keeps B's earlier gaps", gapsOf("B-1").length === 3, gapsOf("B-1"));
ok("adding to B keeps A's gaps", gapsOf("A-1").length === 3, gapsOf("A-1"));

// ── replace (the compiler's recompile) still forgets what the case no longer needs ──
recordVocabularyGaps("B-1", ["no step for X"]);
ok("replace leaves B only on the named gap", JSON.stringify(gapsOf("B-1")) === JSON.stringify(["no step for X"]), gapsOf("B-1"));
ok("replace deletes gaps nobody else asked for", !ledger().some((g) => g.need === "only B needs this" || g.need === "one more for B"), ledger());
ok("replace keeps a shared gap for the other case", gapsOf("A-1").includes("no step for X") && gapsOf("A-1").length === 3, gapsOf("A-1"));
recordVocabularyGaps("A-1", []);
ok("replace with nothing takes the case off everything", gapsOf("A-1").length === 0 && gapsOf("B-1").length === 1, ledger());

// ── the tool adds by default; replace:true is the old behaviour ──
writeFileSync(file, "[]");
await tools.spine_record_gap({ case_id: "T-1", needs: "gap one" });
const t2 = await tools.spine_record_gap({ case_id: "T-1", needs: ["gap two"] }) as any;
ok("spine_record_gap called twice keeps both gaps", gapsOf("T-1").length === 2 && t2.mode === "added" && t2.case_gaps === 2, { t2, gaps: gapsOf("T-1") });
const t3 = await tools.spine_record_gap({ case_id: "T-1", needs: ["gap three"], replace: true }) as any;
ok("spine_record_gap replace:true keeps only the list sent", JSON.stringify(gapsOf("T-1")) === JSON.stringify(["gap three"]) && t3.mode === "replaced", { t3, gaps: gapsOf("T-1") });

// ── an unreadable ledger is never overwritten ──
writeFileSync(file, '[{"need": "half a fi');
addVocabularyGaps("C-1", ["x"]);
recordVocabularyGaps("C-1", ["y"]);
ok("an unreadable ledger is left as it was", readFileSync(file, "utf8") === '[{"need": "half a fi', readFileSync(file, "utf8"));
ok("reading an unreadable ledger gives nothing (no crash)", readVocabularyGaps().length === 0);

// ── writes leave no temp files ──
ok("no temp files left", readdirSync(dir).every((f) => !f.endsWith(".tmp")), readdirSync(dir));

rmSync(dir, { recursive: true, force: true });
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
