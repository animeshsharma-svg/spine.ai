// CHK-011 on M3M NOIDA: a BOQ event of our own (the "BOQ" template, marked boq_based_rfx as the screen does), QA vendor
// only: published → the QA vendor quotes → closed → award submitted (the approval and the PO follow separately).
//   npx tsx scripts/poa/_boq.ts "<title>"
import "dotenv/config";
process.env.SPINE_QA_VENDORS_ONLY = "1";
import { openClientContext } from "../../src/executor.js";
import { runEventJourney } from "../../src/checks/eventJourney.js";
import { journeyPlan } from "../../src/checks/journeyModel.js";
import { qaVendorsOnly } from "../../src/checks/eventVendors.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const title = process.argv[2] ?? "QA POA-TI CHK-011 BOQ";
const client: any = await openClientContext(43569);
const email = String(client?.ctx?.vendor?.email ?? "");
if (!qaVendorsOnly(43569) || !/^qa_[a-z0-9_.-]+@example\.(com|org|net)$/i.test(email)) { console.log("REFUSED: no QA-only vendor set-up"); process.exit(1); }
// the screen's create request for a BOQ project carries config: {boq_based_rfx: true} (client-dashboard redux/project/actions.js)
const api = client.ctx.buyerApi;
const attempt = api.attempt.bind(api);
api.attempt = (method: string, path: string, opts: any) => {
  if (method === "POST" && /\/event_groups\/?$/.test(path) && opts?.body && typeof opts.body === "object") {
    opts.body.config = { ...(opts.body.config ?? {}), boq_based_rfx: true };
    console.log("   (create request marked as a BOQ project)");
  }
  return attempt(method, path, opts);
};
const plan: any = journeyPlan(["events.rfq_only"] as any, { bidders: 1 } as any);
const r: any = await runEventJourney(client, plan, { stageSeconds: 180, title, eventVendors: false, quantity: 10, bidPrices: [100], choose: { pricingTemplateUuid: encodeProcolId(6180) }, journeyBudgetMs: 14 * 60_000, onLine: (l: string) => console.log("  ", l) } as any);
const j = r?.journey;
for (const s of j?.steps ?? []) console.log(`${s.kind}: ${s.verdict} ${String(s.actual ?? s.why ?? "").slice(0, 220)}`);
console.log("made:", JSON.stringify(j?.made ?? {}));
await client.dispose?.();
process.exit(0);
