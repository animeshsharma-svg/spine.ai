/**
 * READ THE BUGS FOUND SO FAR and keep the side effects among them ("this action also changes that place").
 *
 *   npx tsx scripts/learn-side-effects.ts            the bugs of every saved sheet run (latest per case), 40 at most
 *   npx tsx scripts/learn-side-effects.ts --max 80
 *   npx tsx scripts/learn-side-effects.ts --show     the rows known now (seed + learned), nothing is asked
 *
 * Rows go to data/learned/side-effects.json (this machine only). The seed rows a person wrote stay in
 * prompts/side-effects.md. A row worth keeping for the team is copied there by hand.
 */
import "dotenv/config";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { learnFromBugs, sideEffectCount, type BugToRead } from "../src/session/learn.js";
import { sideEffects } from "../src/session/skill.js";

const args = process.argv.slice(2);
if (args.includes("--show")) {
  for (const r of sideEffects()) console.log(`${r.learned ? "learned" : "seed   "} | ${r.when} → ${r.check}`);
  console.log(sideEffectCount());
  process.exit(0);
}
const max = Number(args[args.indexOf("--max") + 1]) || 40;
const RUNS = join(import.meta.dirname, "..", "data", "sheet-runs");
const seen = new Map<string, BugToRead>();
for (const f of readdirSync(RUNS).filter((x) => x.endsWith(".json")).sort()) {
  try {
    const run = JSON.parse(readFileSync(join(RUNS, f), "utf8"));
    for (const c of run.cases ?? []) {
      const b = c.bug;
      if (!b?.title || /server answered with an error|\b5\d\d\b/i.test(b.title)) continue;
      seen.set(String(b.title).toLowerCase().slice(0, 80), { title: b.title, whatHappened: b.whatHappened, expected: b.expected, steps: c.case?.steps, module: c.module, caseId: c.id });
    }
  } catch { /* a damaged run file */ }
}
const bugs = [...seen.values()];
console.log(`${bugs.length} distinct bugs in the saved runs; reading ${Math.min(max, bugs.length)}.`);
const before = sideEffectCount();
const kept = await learnFromBugs(bugs, max, (l) => console.log("  " + l));
console.log(`Kept ${kept.length} new row(s). Known now: ${sideEffectCount().total} (${before.total} before).`);
process.exit(0);
