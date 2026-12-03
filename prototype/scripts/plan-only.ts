/**
 * Compile sheet cases WITHOUT running them: prints each plan's steps, coverage and repairs. For checking a
 * planner change against the cases a run stumbled on (3 Dec 2026, GMMCO Direct PO). Usage:
 *   SHEET_COMPANY_ID=47053 npx tsx scripts/plan-only.ts DEG-022 DEG-015
 */
import "dotenv/config";
import { sheetCases, sheetCaseProse } from "../src/checks/sheetCases.js";
import { compileTestCase } from "../src/agents/planner.js";

const ids = process.argv.slice(2);
const companyId = Number(process.env.SHEET_COMPANY_ID) || 47053;
const all = sheetCases();
for (const id of ids) {
  const c = all.find((x) => x.id === id);
  if (!c) { console.log(`${id}: not in the sheet store`); continue; }
  const prose = sheetCaseProse(c, companyId);
  const t0 = Date.now();
  const r = await compileTestCase(prose, "events", {});
  console.log(`\n===== ${id} — ${c.title}  [${r.coverage}, ${r.source}, ${((Date.now() - t0) / 1000).toFixed(0)}s]`);
  for (const [i, st] of ((r.plan as any)?.steps ?? []).entries()) console.log(`  ${i + 1}. ${st.step} ${JSON.stringify(st.args ?? {})}`);
  if (r.gaps?.length) console.log("  gaps:", r.gaps.join(" | "));
  const rep = (r as any).repairs ?? (r.plan as any)?.repairs;
  if (rep?.length) console.log("  repairs:", rep.join(" | "));
  if (r.warnings?.length) console.log("  warnings:", r.warnings.slice(0, 4).join(" | "));
}
