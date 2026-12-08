// CHK-011 on M3M NOIDA: a knockout (or dutch) auction event of our own, QA vendor only, bid → closed → award submitted.
//   npx tsx scripts/poa/_ko.ts <knockout|dutch> "<title>"
import "dotenv/config";
process.env.SPINE_QA_VENDORS_ONLY = "1";
import { openClientContext } from "../../src/executor.js";
import { runEventJourney } from "../../src/checks/eventJourney.js";
import { journeyPlan } from "../../src/checks/journeyModel.js";
import { qaVendorsOnly } from "../../src/checks/eventVendors.js";
import { strategyFor } from "../../src/ui/uiSetup.js";
const kind = (process.argv[2] ?? "knockout") as "knockout" | "dutch";
const title = process.argv[3] ?? `QA POA-TI CHK-011 ${kind}`;
const client: any = await openClientContext(43569);
const email = String(client?.ctx?.vendor?.email ?? "");
if (!qaVendorsOnly(43569) || !/^qa_[a-z0-9_.-]+@example\.(com|org|net)$/i.test(email)) { console.log("REFUSED: no QA-only vendor set-up"); process.exit(1); }
const plan: any = journeyPlan(["events.auction_only"] as any, { bidders: 1 } as any);
const quantity = 10, price = 100;
const cfg = strategyFor(kind, price * quantity);
console.log("auction settings:", JSON.stringify(cfg));
const stageBody = (body: Record<string, any>, stage: string) => { if (stage === "rfp") return; body.configurations ??= {}; Object.assign(body.configurations, cfg); };
const r: any = await runEventJourney(client, plan, { stageSeconds: 240, title, eventVendors: false, quantity, bidPrices: [price], stageBody, journeyBudgetMs: 14 * 60_000, onLine: (l: string) => console.log("  ", l) } as any);
const j = r?.journey;
for (const s of j?.steps ?? []) console.log(`${s.kind}: ${s.verdict} ${String(s.actual ?? s.why ?? "").slice(0, 220)}`);
console.log("made:", JSON.stringify(j?.made ?? {}));
await client.dispose?.();
process.exit(0);
