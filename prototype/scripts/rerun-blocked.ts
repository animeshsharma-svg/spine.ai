/**
 * RUN AGAIN WHAT DID NOT RUN — by cause.
 *
 *   npx tsx scripts/rerun-blocked.ts <run id>                         what stopped that run's cases, one line per cause
 *   npx tsx scripts/rerun-blocked.ts <run id> --cause model --max 12  run 12 of the cases that cause stopped, again
 *   … --company 198678 (default) · --layer api|ui · --saved (only cases with saved steps) · --switch (settings may be
 *     switched for this run on a known test company, and are put back)
 *
 * Prints each case's reason before and its result now, then the tally. The new run is saved like any sheet run.
 */
import "dotenv/config";
import { hasSavedSteps, loadSheetRun, preflight, preflightWords, runSheetCases } from "../src/checks/sheetRunner.js";
import { causeOf, groupBlocks } from "../src/checks/runBlocks.js";
import { restorePendingSettings } from "../src/checks/companySettings.js";

const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const run = loadSheetRun(args[0] ?? "");
if (!run) { console.error("No such run. Give a run id from data/sheet-runs (without .json)."); process.exit(1); }
const groups = groupBlocks(run.cases);
if (!opt("cause")) {
  console.log(`${run.id}: ${run.cases.length} cases. What stopped the ones that did not run:`);
  for (const g of groups) console.log(`  ${String(g.count).padStart(5)}  ${g.cause.padEnd(15)} ${g.title} — ${g.fix}${g.settings ? `\n         ${g.settings.slice(0, 6).map((s) => `${s.key} (${s.cases})`).join(", ")}` : ""}`);
  process.exit(0);
}
const company = Number(opt("company")) || 198678;
const max = Number(opt("max")) || 10;
let picked = run.cases.filter((r) => causeOf(r.status, r.why) === opt("cause") && r.case).filter((r) => !opt("layer") || r.layer === opt("layer"));
if (args.includes("--saved")) picked = picked.filter((r) => hasSavedSteps(r.case!));
picked = picked.slice(0, max);
if (!picked.length) { console.error("No case of that kind in the run."); process.exit(1); }
const before = new Map(picked.map((r) => [r.id, `${r.status} — ${r.why.slice(0, 110)}`]));
const cases = picked.map((r) => r.case!);
const pf = preflightWords(await preflight(cases, company));
console.log("Before I run:"); for (const l of pf.lines) console.log("  " + l); if (pf.ask) console.log("  ? " + pf.ask.text + " " + pf.ask.why);
const out = new Set(pf.out.flatMap((o) => o.ids).concat(pf.ask && !args.includes("--switch") ? pf.ask.ids : []));
await restorePendingSettings().catch(() => undefined);
const again = await runSheetCases(cases.filter((c) => !out.has(c.id)), {
  companyId: company, sheet: `rerun-${run.id}`, headed: false, repair: "light", understand: false, switchSettings: args.includes("--switch"),
  emit: (e: any) => {
    if (e.type === "block") console.log(`  ‖ ${e.say}`);
    else if (e.type === "case-done") console.log(`\n${e.result.id}  ${e.result.title.slice(0, 80)}\n  before: ${before.get(e.result.id)}\n  now:    ${e.result.status} — ${String(e.result.why).slice(0, 200)}`);
  },
});
const tally: Record<string, number> = {};
for (const c of again.cases) tally[c.status] = (tally[c.status] ?? 0) + 1;
console.log(`\n${again.id}: ${JSON.stringify(tally)}${out.size ? ` · ${out.size} left out before the run` : ""}`);
for (const g of again.blocks ?? []) console.log(`  still not run: ${g.count} — ${g.title}`);
process.exit(0);
