// SUR-002 on M3M NOIDA: a normal RFQ of our own (Project Purchase Template), the QA vendor quoting ITSELF,
// QA vendor only: published → the vendor quotes in its own portal → closed → award submitted.
//   npx tsx scripts/poa/_own.ts "<title>"
import "dotenv/config";
process.env.SPINE_QA_VENDORS_ONLY = "1";
import { openClientContext } from "../../src/executor.js";
import { runEventJourney } from "../../src/checks/eventJourney.js";
import { journeyPlan } from "../../src/checks/journeyModel.js";
import { qaVendorsOnly } from "../../src/checks/eventVendors.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const title = process.argv[2] ?? "QA POA-TI SUR-002 own quote";
const client: any = await openClientContext(43569);
const email = String(client?.ctx?.vendor?.email ?? "");
if (!qaVendorsOnly(43569) || !/^qa_[a-z0-9_.-]+@example\.(com|org|net)$/i.test(email)) { console.log("REFUSED: no QA-only vendor set-up"); process.exit(1); }
const plan: any = journeyPlan(["events.rfq_only"] as any, { bidders: 1 } as any);
const r: any = await runEventJourney(client, plan, { stageSeconds: 180, title, eventVendors: false, quantity: 10, bidPrices: [100], choose: { pricingTemplateUuid: encodeProcolId(3134) }, journeyBudgetMs: 14 * 60_000, onLine: (l: string) => console.log("  ", l) } as any);
const j = r?.journey;
for (const s of j?.steps ?? []) console.log(`${s.kind}: ${s.verdict} ${String(s.actual ?? s.why ?? "").slice(0, 220)}`);
console.log("made:", JSON.stringify(j?.made ?? {}));
await client.dispose?.();
process.exit(0);
