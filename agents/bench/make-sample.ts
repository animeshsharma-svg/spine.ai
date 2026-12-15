/**
 * The fixed yardstick for the benchmark (14 Dec 2026): 120 cases from the sourcing PR→PO sheet, 10 per module from
 * 12 modules that walk the main flow (PR → event → vendors → schedule → time changes → vendor bid → counter offer →
 * comparison → award → settings by state). Chosen ONCE by a fixed hash, so every round is measured on the same 120.
 *   prototype/node_modules/.bin/tsx agents/bench/make-sample.ts            (refuses to overwrite sample.json)
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = join(here, "sample.json");
const QUEUE = join(here, "../../prototype/data/evidence/night-1213/work/queue.json");
const SEED = "bench-1213";
const MODULES = ["1.", "2.", "3.", "5.", "6.", "7.", "13.", "17.", "21.", "22.", "23.", "37."];

if (existsSync(OUT) && !process.argv.includes("--force")) { console.log(`${OUT} exists — the sample is fixed; pass --force only to start a new yardstick`); process.exit(0); }
const rows: any[] = JSON.parse(readFileSync(QUEUE, "utf8"));
const rank = (id: string) => createHash("sha1").update(`${SEED}:${id}`).digest("hex");
const picked: any[] = [];
for (const m of MODULES) {
  const inMod = rows.filter((r) => String(r.Module).startsWith(m + " "));
  if (inMod.length < 10) throw new Error(`module ${m} has only ${inMod.length} cases`);
  const ten = [...inMod].sort((a, b) => rank(a["Test Case ID"]).localeCompare(rank(b["Test Case ID"]))).slice(0, 10);
  // keep the sheet's own order inside a module (flow order), so set-ups come before their users
  ten.sort((a, b) => inMod.indexOf(a) - inMod.indexOf(b));
  picked.push(...ten.map((r) => ({ id: r["Test Case ID"], module: r.Module, title: r["Test Case Title"], priority: r.Priority })));
}
writeFileSync(OUT, JSON.stringify({ seed: SEED, source: "docs/test-cases/Procol-Sourcing-Test-Cases-PR-to-PO.xlsx (sheet procol-sourcing-test-cases-pr-to-po)", modules: MODULES, made: new Date().toISOString(), cases: picked }, null, 1));
console.log(`sample.json: ${picked.length} cases from ${MODULES.length} modules`);
