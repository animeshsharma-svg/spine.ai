// POF-001..006 on M3M NOIDA: our own RFQ (Project Purchase Template), QA vendors only — Vendor A (journey vendor) + Vendor B (QA_Platform Vendor 3) invited; built up to publish; quotes sent separately. CURRENCY=1 adds the INR+USD choice (CUR cases).
// create screen's currency choice sends it (configurations.currency_configuration, client-dashboard redux/orders/helpers.js).
// QA vendors only: Vendor A (the journey's vendor) and Vendor B (QA_Platform Vendor 3) invited; built up to publish —
// the quotes are sent separately (Vendor A in USD).
//   npx tsx scripts/poa/_cur.ts "<title>"
import "dotenv/config";
process.env.SPINE_QA_VENDORS_ONLY = "1";
import { openClientContext } from "../../src/executor.js";
import { runEventJourney } from "../../src/checks/eventJourney.js";
import { journeyPlan } from "../../src/checks/journeyModel.js";
import { qaVendorsOnly } from "../../src/checks/eventVendors.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const title = process.argv[2] ?? "QA POA-TI CUR multi-currency";
const client: any = await openClientContext(43569);
const email = String(client?.ctx?.vendor?.email ?? "");
if (!qaVendorsOnly(43569) || !/^qa_[a-z0-9_.-]+@example\.(com|org|net)$/i.test(email)) { console.log("REFUSED: no QA-only vendor set-up"); process.exit(1); }
console.log("journey vendor:", email, "| company", client?.ctx?.vendor?.companyId ?? client?.ctx?.vendorCompanyId ?? "?");
const INR = { name: "Indian Rupees (INR)", code: "INR", rate_in_base: 1, adjusted_precision: 2, original_adjusted_precision: 2, default_precision: 2, symbol: "₹", number_system: "INDIAN", currency_label: "₹" };
const USD = { name: "United States Dollar (USD)", code: "USD", rate_in_base: 95.659, adjusted_precision: 3, original_adjusted_precision: 3, default_precision: 2, symbol: "$", number_system: "INTERNATIONAL", currency_label: "$" };
const currency_configuration = { base_currency: { code: "INR", global_tick_size: 0.02 }, allowed_currencies: { INR, USD }, currency_mode: "multiple_currencies" };
const plan: any = journeyPlan(["events.rfq_only"] as any, { bidders: 1 } as any);
plan.steps = plan.steps.slice(0, plan.steps.indexOf("read_back") + 1);
console.log("steps:", plan.steps.join(" > "));
const r: any = await runEventJourney(client, plan, {
  stageSeconds: Number(process.env.STAGE_SECONDS ?? 420), title, eventVendors: false, quantity: 10, bidPrices: [100],
  alsoInvite: [encodeProcolId(75245)],
  choose: { pricingTemplateUuid: encodeProcolId(3134) },
  stageBody: process.env.CURRENCY !== "1" ? undefined : (body: any) => { body.configurations = { ...(body.configurations ?? {}), currency_configuration }; console.log("   (round allows INR + USD, base INR)"); },
  journeyBudgetMs: 12 * 60_000, onLine: (l: string) => console.log("  ", l),
} as any);
const j = r?.journey;
for (const s of j?.steps ?? []) console.log(`${s.kind}: ${s.verdict} ${String(s.actual ?? s.why ?? "").slice(0, 220)}`);
console.log("made:", JSON.stringify(j?.made ?? {}));
await client.dispose?.();
process.exit(0);
