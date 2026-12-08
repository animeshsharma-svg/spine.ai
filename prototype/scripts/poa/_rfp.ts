// STG-003 on M3M NOIDA: publish our own RFP-only event (QA vendor only) so "Add new Stage" can be tried on a normal event.
//   npx tsx scripts/poa/_rfp.ts "<title>"
import "dotenv/config";
process.env.SPINE_QA_VENDORS_ONLY = "1";
import { openClientContext } from "../../src/executor.js";
import { runEventJourney } from "../../src/checks/eventJourney.js";
import { journeyPlan } from "../../src/checks/journeyModel.js";
import { qaVendorsOnly } from "../../src/checks/eventVendors.js";
const title = process.argv[2] ?? "QA POA-TI STG-003 RFP";
const client: any = await openClientContext(43569);
const email = String(client?.ctx?.vendor?.email ?? "");
if (!qaVendorsOnly(43569) || !/^qa_[a-z0-9_.-]+@example\.(com|org|net)$/i.test(email)) {
  console.log("REFUSED: no QA-only vendor set-up for M3M — not building with a real supplier");
  process.exit(1);
}
const plan: any = journeyPlan(["events.rfp_only"] as any, { bidders: 1 } as any);
plan.steps = plan.steps.slice(0, plan.steps.indexOf("read_back") + 1);
console.log("steps:", plan.steps.join(" > "));
const r: any = await runEventJourney(client, plan, { stageSeconds: 3 * 3600, title, eventVendors: false, journeyBudgetMs: 10 * 60_000, onLine: (l: string) => console.log("  ", l) } as any);
const j = r?.journey;
for (const s of j?.steps ?? []) console.log(`${s.kind}: ${s.verdict} ${String(s.actual ?? s.why ?? "").slice(0, 200)}`);
console.log("made:", JSON.stringify(j?.made ?? {}));
await client.dispose?.();
process.exit(0);
