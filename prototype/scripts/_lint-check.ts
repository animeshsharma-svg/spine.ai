// What the lint makes of a sheet case's words with NO model plan (the deterministic chains): npx tsx scripts/_lint-check.ts DEG-042 DEG-028
import "dotenv/config";
import { sheetCases, sheetCaseProse } from "../src/checks/sheetCases.js";
import { lintPlan } from "../src/agents/planner.js";
const all = sheetCases();
for (const id of process.argv.slice(2)) {
  const c = all.find((x) => x.id === id);
  if (!c) { console.log(id, "not found"); continue; }
  const prose = sheetCaseProse(c, 47053);
  const { plan, repairs } = lintPlan({ title: c.title, steps: [] }, prose);
  console.log(`== ${id} ${c.title}`);
  for (const r of repairs) console.log("  repair:", r.slice(0, 300));
  for (const [i, st] of plan.steps.entries()) console.log(`  ${i + 1}. ${st.step} ${JSON.stringify(st.args ?? {}).slice(0, 260)}`);
}
