/**
 * Stage-Based Tie Ranking (#18139) on DLF Hospitality 43386, UAT — set-up a tester would otherwise click through:
 * an RFQ sent ONLY to the shared Demo test vendors the case names, each of whom signs in and quotes its own price.
 * The cases themselves (ranks on Master QCS, End Submission Time, Start Awarding …) are checked on screen.
 *
 *   npx tsx scripts/tie-setup.ts --title "QA TIE TIE-LIV-003" --prices 1000,1000,1100,1100,1300 \
 *       [--vendors Demo1,Demo2,Demo3,Demo4,Demo6] [--qty 10] [--minutes 60] [--eval 10] [--state bid|invited]
 *       [--pr <PR line id of a PR this run uploaded, item text "QA TIE …">]
 *       [--gsts 18,12,… GST % per vendor, in --vendors order]
 *       [--type rfq (default) | auction | rfp_rfq | rfp_auction | convert]   (convert = RFQ, then Convert to Auction)
 *       [--lines 2 --line-prices 1000/500,1000/600,…]  (per vendor, one price per line, "/"-separated)
 *       [--strategy rank|price|traffic_light] [--sell] [--mask] [--closing lot]   (event types, TIE-TYP-*, 24 Nov 2026)
 *       [--template <pricing template id>]  (DLF: 5323 "Project Procurement Template" leaves quotes revisable;
 *       6696 "Discount Based Template" has Lock Quote After Submission ON, so a vendor's Revise Quote stays greyed out)
 *
 * --eval is the evaluation time in minutes after the submission time (0 = none).
 * --also Demo3,Demo4 invites more Demo vendors who do not quote (for surrogate bids placed later on screen).
 *
 * --state invited stops after the publish (nobody quotes); bid (default) stops after the last vendor's bid.
 * Vendors are pinned by name (never Procol's suggested, real DLF vendors). Never prints a login code or a token.
 */
import "dotenv/config";
import { openClientContext } from "../src/executor.js";
import { runEventJourney } from "../src/checks/eventJourney.js";
import { journeyPlan } from "../src/checks/journeyModel.js";
import { decodeId, encodeId } from "../src/checks/procolIds.js";
import { strategyFor } from "../src/ui/uiSetup.js";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PROCOL_TEST } from "../src/executor.js";
const { query: procolQuery } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);

const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
// --company 198678: the control company (PROCOL DEMO, 'Use Stage Based Tie Ranking' OFF) with its own qa_…@example.com
// vendors ("QA_Platform Vendor 1" …) — TIE-OFF-* cases, 24 Nov 2026. Default DLF Hospitality with the Demo vendors.
const COMPANY = Number(arg("company") ?? 43386);
const DLF = COMPANY === 43386;
const title = arg("title");
if (!title || !/^QA TIE /.test(title)) throw new Error('--title must start "QA TIE " (cleanup finds the events by it)');
const names = (arg("vendors") ?? "Demo1,Demo2,Demo3,Demo4,Demo6").split(",").map((s) => s.trim());
const idle = (arg("also") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const prices = (arg("prices") ?? "").split(",").filter(Boolean).map(Number).filter((n) => Number.isFinite(n));
const linePrices = arg("line-prices") ? String(arg("line-prices")).split(",").map((v) => v.split("/").map(Number)) : undefined;
const TYPES: Record<string, string[]> = {
  rfq: ["events.rfq_only"], auction: ["events.auction_only"], rfp_rfq: ["events.rfp_rfq"], rfp_auction: ["events.rfp_auction"],
  convert: ["events.rfq_only", "auction.convert"],
};
const type = arg("type") ?? "rfq";
if (!TYPES[type]) throw new Error(`--type ${type}: one of ${Object.keys(TYPES).join(", ")}`);
const flag = (k: string) => args.includes(`--${k}`);
const state = arg("state") ?? "bid";
if (state === "bid" && !linePrices && prices.length !== names.length) throw new Error(`${names.length} vendors but ${prices.length} prices`);
const ALLOWED = DLF ? /^Demo(1|2|3|4|6|10|11)$/ : /^QA_Platform Vendor \d+ \d+$/;
for (const n of [...names, ...idle]) if (!ALLOWED.test(n)) throw new Error(`${n} is not one of ${DLF ? "DLF's shared test vendors (Demo1/2/3/4/6/10/11)" : "this company's QA_Platform test vendors"}`);

// Each Demo vendor company on DLF's list and one active procol.in login of it (read-only).
const rows: any[] = await procolQuery(
  `select c.id, c.name, min(u.email) as email
     from companies c
     join buyer_seller_company_mappings b on b.dealing_with_company_id = c.id and b.client_company_id = $1
     join user_company_mappings m on m.company_id = c.id and m.status = 1
     join users u on u.id = m.user_id and u.status = 1 and u.email like $3
    where c.name = any($2)
    group by c.id, c.name`,
  [COMPANY, [...names, ...idle], DLF ? "%@procol.in" : "qa\\_%@example.com"],
);
const lookup = (n: string) => {
  const r = rows.find((x) => x.name === n);
  if (!r) throw new Error(`${n}: no active procol.in login on DLF's vendor list`);
  return { companyUuid: encodeId(Number(r.id)), email: String(r.email), name: String(r.name) };
};
const vendors = names.map(lookup);
const idleVendors = idle.map(lookup);

// --pr <PR line id>: the event is made FROM that purchase request line (its product, unit, open quantity and
// location), as the console's Purchase Items → Start New Project does — DLF's ERP takes a PO only for PR lines
// (24 Nov 2026). Only a PR line this run uploaded is accepted: its item text starts "QA TIE" (the PR number itself
// must follow the ERP's property-number-yyyyMMdd shape, so it cannot carry the mark).
const prLineId = arg("pr") ? Number(arg("pr")) : 0;
let fromPr: any;
if (prLineId) {
  const [l] = await procolQuery(
    `select pri.id, pri.purchase_request_id as pr_id, pr.data->>'prNo' as pr_no, pri.data->>'itemText' as item_text, pri.product_id, pri.quantity_requested as qty,
            pri.data->>'uom' as uom, pri.data->>'prLno' as lno, pri.data->>'material' as code, pri.data->>'materialDesc' as name,
            pri.buyer_hub_id, (select q.id from product_qualities q where q.product_id = pri.product_id and q.status = 1 order by q.id limit 1) as quality_id
       from purchase_request_items pri join purchase_requests pr on pr.id = pri.purchase_request_id
      where pri.id = $1 and pr.company_id = $2`,
    [prLineId, COMPANY],
  );
  if (!l) throw new Error(`PR line ${prLineId} is not on DLF`);
  // --erp-pr <the same line id>: an ERP-made PR line, used only when the tester named it for this (24 Nov 2026: the
  // ERP refuses a PO for any PR it did not make itself; Animesh said "Yes, use one" — line 206939, DGOLF-4088)
  const erpOk = Number(arg("erp-pr")) === prLineId;
  if (!erpOk && !/^QA TIE /.test(String(l.item_text ?? ""))) throw new Error(`PR line ${prLineId} (PR ${l.pr_no}) is not one this run uploaded — only lines whose item text starts "QA TIE" are used (or pass --erp-pr ${prLineId} with the tester's yes)`);
  fromPr = {
    prUuid: encodeId(Number(l.pr_id)),
    prNo: String(l.pr_no),
    lines: [{ uuid: encodeId(Number(l.id)), productUuid: encodeId(Number(l.product_id)), qualityUuid: encodeId(Number(l.quality_id)), unit: String(l.uom).toUpperCase(),
      qty: Number(l.qty), hubUuid: encodeId(Number(l.buyer_hub_id)), name: String(l.name ?? ""), productCode: String(l.code ?? ""), itemNo: String(l.lno ?? "") }],
  };
}
// The round's columns: a round made from a PR carries the PR columns (pr_number, material_code, item_no) in its
// widget set, and the order line takes its PR number from there — without them DLF's ERP refuses the PO ("1
// line(s) have no requisition", RFX-2464, 24 Nov 2026). The set is copied from DLF's own PR-made round on the
// same template (RFQ-1653, trade 135108, "Discount Based Template" 6696).
const prWidgets = fromPr
  ? ((await procolQuery(`select widgets from trade_requests where id = 135108 and template_id = 6696`, []))[0]?.widgets ?? null)
  : null;
if (fromPr && !prWidgets) throw new Error("could not read the PR columns of DLF's round RFQ-1653 to copy");

const client: any = await openClientContext(COMPANY);
try {
  console.log(`signed in: ${client.companyName} · buyer user ${client.ctx?.buyerUserId}`);
  if (DLF && Number(client.ctx?.buyerUserId) !== 19046) throw new Error("not signed in as the tester's named buyer (Procol Support 19046)");
  // the first Demo vendor is the journey's own bidder; the rest bid after it, in order
  const [first, ...rest] = vendors;
  client.ctx.vendor = { uuid: first.companyUuid, email: first.email, name: first.name };
  client.ctx.catalog.vendorBidCompanyUuid = first.companyUuid;
  delete client.ctx.noQaVendor;
  const plan = journeyPlan(TYPES[type], { bidders: vendors.length });
  if (plan.features.bidders !== vendors.length) throw new Error(`the journey plans ${plan.features.bidders} bidders for ${vendors.length} vendors`);
  const stopAt = state === "invited" ? plan.steps.indexOf("read_back" as any) : plan.steps.lastIndexOf("bid_submit" as any);
  if (stopAt < 0) throw new Error(`the journey has no stop step for ${state}`);
  plan.steps = plan.steps.slice(0, stopAt + 1);
  const r: any = await runEventJourney(client, plan, {
    stageSeconds: Number(arg("minutes") ?? 60) * 60,
    title,
    eventVendors: false,
    extraBidders: rest,
    ...(idleVendors.length ? { alsoInvite: idleVendors.map((v) => v.companyUuid) } : {}),
    ...(prices.length ? { bidPrices: prices } : {}),
    ...(linePrices ? { linePrices, lineItemCount: linePrices[0].length, bidPrices: linePrices.map((l) => l[0]) } : arg("lines") ? { lineItemCount: Number(arg("lines")) } : {}),
    ...(fromPr ? { fromPr } : {}),
    ...(arg("gsts") ? { bidGsts: String(arg("gsts")).split(",").map(Number) } : {}),
    // --hub <buyer_hubs.id>: the delivery location (7 Dec 2026: the "Testing team" covers The Magnolias Club 7236 only,
    // so a team approval rule is considered only for events delivered there)
    ...(arg("template") || arg("hub") ? { choose: { ...(arg("template") ? { pricingTemplateUuid: encodeId(Number(arg("template"))) } : {}), ...(arg("hub") ? { locationUuid: encodeId(Number(arg("hub"))) } : {}) } } : {}),
    quantity: Number(arg("qty") ?? 10),
    // the evaluation time: the round's extra_closing_time, as the create screen sends it (bid end + evaluation)
    stageBody: (body: Record<string, any>, stage?: string) => {
      const c = body.configurations ?? body;
      if (flag("sell")) c.order_type = "sell";
      if (flag("mask")) c.is_vendor_masking_enabled = true;
      if (arg("closing") === "lot") c.auction_closing_mode = "lot_based";
      if (arg("strategy") && stage === "auction") {
        c.auction_config = arg("strategy");
        if (arg("strategy") === "dutch" || arg("strategy") === "knockout") Object.assign(c, strategyFor(arg("strategy") as "dutch" | "knockout", 1000 * Number(arg("qty") ?? 10)));
        if (arg("strategy") === "traffic_light") {
          // by rank: rank 1 green, 2 amber, 3+ red (the keys the console sends — redux/orders/helpers.js, as uiSetup.ts)
          const keys = { auction_config: "traffic_light", traffic_light_config: "rank", traffic_light_ranges: { lower_bound: 1, upper_bound: 2 } };
          Object.assign(c, keys);
          Object.assign(body, keys);
        }
      }
      const bet = Number(c.bid_end_time);
      if (bet) c.extra_closing_time = bet + Number(arg("eval") ?? 10) * 60;
      // vendors may revise a submitted quote (the round's "lock quote after submission" off, as on most DLF rounds —
      // RFQ-1658 and the others; with it on a revision is refused "Revise bid is locked…", 23 Nov 2026)
      c.lock_quote_after_submission = false;
      if (prWidgets && body.widgets) body.widgets = prWidgets;
    },
    journeyBudgetMs: 20 * 60_000,
    onLine: (l: string) => console.log(`  · ${l.slice(0, 200)}`),
  });
  const j = r?.journey;
  const failed = (j?.steps ?? []).find((s: any) => s.verdict !== "worked");
  const made = j?.made ?? {};
  let ref = "";
  if (made.eventGroupUuid) {
    const eg = await procolQuery(`select id, ref_id, title from event_groups where id = $1`, [decodeId(made.eventGroupUuid)]).catch(() => [] as any[]);
    const tr = await procolQuery(
      `select tr.id, tr.ref_id from trade_requests tr where tr.id = $1`,
      [decodeId(made.pricingTradeUuid ?? "") ?? -1],
    ).catch(() => [] as any[]);
    ref = `${eg[0]?.ref_id ?? "?"} (event_group ${eg[0]?.id ?? "?"}) "${eg[0]?.title ?? ""}" · round ${tr[0]?.ref_id ?? "?"} (trade ${tr[0]?.id ?? "?"})`;
  }
  for (const st of j?.steps ?? []) if (/bid_submit|vendor_login|publish|invite/.test(st.kind)) console.log(`  [${st.verdict}] ${st.kind}: ${String(st.actual ?? st.why ?? "").slice(0, 160)}`);
  console.log(failed ? `STOPPED at ${failed.kind}: ${String(failed.actual ?? failed.why ?? "").slice(0, 300)}` : `BUILT ${state}`);
  console.log(`TIE_STATE ${JSON.stringify({ title, ref, eventGroupUuid: made.eventGroupUuid, stageUuid: made.pricingTradeUuid, vendors: vendors.map((v, i) => `${v.name} ${prices[i] ?? "-"}`) })}`);
  process.exitCode = failed ? 1 : 0;
} finally {
  await client.dispose?.().catch(() => {});
}
process.exit(process.exitCode ?? 0);
