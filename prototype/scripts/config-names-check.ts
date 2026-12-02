/**
 * A hand-made check of how a setting's plain name is turned into Procol's own (src/session/configNames.ts).
 * Written by hand from Procol's settings list, not from any session:  npx tsx scripts/config-names-check.ts
 * `key` = the phrase must be named as that setting for sure; `not` = it must NOT be rewritten to any setting.
 */
import { nameConfig, namedConfigs, configsText } from "../src/session/configNames.js";

const CASES: Array<{ say: string; key?: string; lives?: "Company" | "Template"; not?: true; kind?: string }> = [
  { say: "Allow tie bid", key: "is_tie_bid_allowed", lives: "Template" },
  { say: "tie bids allowed", key: "is_tie_bid_allowed", lives: "Template" },
  { say: "is_tie_bid_allowed", key: "is_tie_bid_allowed" },
  { say: "Allow to add price cap", key: "can_add_ceil_price", lives: "Template" },
  { say: "Allow to add floor price", key: "can_add_floor_price", lives: "Template" },
  { say: "Lock Quote After Submission", key: "lock_quote_after_submission", lives: "Template" },
  { say: "closed envelope RFQs", key: "closed_envelope_bidding_for_rfqs", lives: "Template" },
  { say: "Enable closed envelope auctions", key: "closed_envelope_bidding_for_auctions", lives: "Template" },
  { say: "Allow dutch auction", key: "is_allowed_to_create_dutch_auction", lives: "Template" },
  { say: "Allow knockout auction", key: "is_allowed_to_create_knockout_auction", lives: "Template" },
  { say: "Auto Accept Invite", key: "auto_accept_invite", lives: "Company" },
  { say: "Awarded quantity to order", key: "is_awarded_quantity_to_order_enabled", lives: "Company" },
  { say: "Partial awarding enabled", key: "is_partial_awarding_enabled", lives: "Company" },
  { say: "lock_vendors_addition_in_event_creation", key: "lock_vendors_addition_in_event_creation", lives: "Company" },
  { say: "Resend Vendor Invite Enabled", key: "resend_vendor_invite_enabled", lives: "Company" },
  { say: "Skip PO Form", key: "skip_po_form", lives: "Template" },
  // must NOT become a setting
  { say: "price", not: true },
  { say: "approval", not: true },
  { say: "the event is live", not: true },
  { say: "two vendors have bid", not: true },
  { say: "auction", not: true },
  { say: "product:create_record", not: true, kind: "permission" },
  { say: "Purchase buyer role with award rights", not: true, kind: "permission" },
  { say: "A two-level approval workflow for awards", not: true, kind: "workflow" },
  { say: "vendor", not: true },
  { say: "counter offer modification", key: "counter_offer_modification_enabled" },
  { say: "document queries", not: true },
  { say: "PO approval", not: true, kind: "workflow" },
  { say: "product create record", not: true, kind: "permission" },
  { say: "RFQ conversion", not: true },                       // no setting is "RFQ conversion"; the serial-bidding one only shares two words
  { say: "Partial line-item awarding", not: true },           // the setting is "DISALLOW partial line item awarding": On would mean the opposite
  { say: "Create event from purchase requests", not: true },  // the setting DISABLES that button
  { say: "Disallow partial line item awarding", key: "disallow_partial_line_item_awarding" },
  { say: "quantity tolerance", not: true },
  { say: "approval workflow", not: true, kind: "workflow" },          // several settings are about counter offers: none is "the" one
];
let bad = 0;
for (const c of CASES) {
  const n = nameConfig(c.say);
  const got = n.kind === "setting" && n.sure ? n.place : null;
  let ok = c.not ? !got && (!c.kind || n.kind === c.kind) : !!got && got.key === c.key && (!c.lives || got.lives === c.lives);
  if (!ok) { bad++; console.log(`WRONG  "${c.say}" → ${got ? `${got.key} (${got.lives})` : `${n.kind}${n.kind === "setting" ? ` not sure: ${n.place.key}` : ""}`}; could be: ${n.could.map((p) => p.key).join(", ") || "-"}; wanted ${c.not ? `no setting${c.kind ? ` (${c.kind})` : ""}` : c.key}`); }
}
// the cell as a whole
const cell = namedConfigs("Allow tie bid = No (key not provided); Awarded quantity to order: enabled; counter offers; lock_vendors_addition_in_event_creation = Off");
const want = "Event template setting: Allow tie bid = Off (is_tie_bid_allowed)";
if (!cell.text.startsWith(want)) { bad++; console.log(`WRONG cell: ${cell.text}`); }
const fake = namedConfigs("Counter Offers Allowed = Off (counter_offers_allowed); Allow tie bid = On (allow_tie_bid)");
if (/counter_offers_allowed|\(allow_tie_bid\)/.test(fake.text) || !/is_tie_bid_allowed/.test(fake.text)) { bad++; console.log(`WRONG made-up key kept: ${fake.text}`); }
const ideaCell = namedConfigs("Counter offers allowed = On; Surrogate bidding = Off; Extend submission time = On; line 1 Price Cap = 100.00; Best offer = On");
for (const [what, re] of [["counter offers turned", /Counter offers allowed On → Hide Counter Offer RFQ = Off \(hide_counter_offer_rfq\)/], ["surrogate turned", /Surrogate bidding Off → Event template setting: .* = On \(is_buyer_not_allowed_to_add_surrogate_bid\)/], ["extend is a list", /\(increase_auction_time\)/], ["best offer", /= On \(allow_request_for_best_offer_on_auction\)/]] as Array<[string, RegExp]>) if (!re.test(ideaCell.text)) { bad++; console.log(`WRONG ${what}: ${ideaCell.text}`); }
if (ideaCell.onEvent.join("|") !== "line 1 Price Cap = 100.00" || /Price Cap = 100/.test(ideaCell.text)) { bad++; console.log(`WRONG event value: ${JSON.stringify(ideaCell.onEvent)} | ${ideaCell.text}`); }
const twice = namedConfigs("Allow to add price cap = On (can_add_ceil_price) on QA Auction Template");
if ((twice.text.match(/can_add_ceil_price/g) ?? []).length !== 1 || !/= On on QA Auction Template \(can_add_ceil_price\)/.test(twice.text)) { bad++; console.log(`WRONG key said twice: ${twice.text}`); }
if (/key not provided/i.test(cell.text)) { bad++; console.log("WRONG: junk left in the cell"); }
if (namedConfigs("None").text !== "None" || namedConfigs("").text !== "None") { bad++; console.log("WRONG: None not kept"); }
const block = configsText("When Allow tie bid is off on the template, a vendor who types the same price as another vendor is refused. The buyer may also lock quote after submission.");
if (!/is_tie_bid_allowed/.test(block) || !/lock_quote_after_submission/.test(block)) { bad++; console.log(`WRONG block:\n${block}`); }
console.log(`${CASES.length + 11 - bad} of ${CASES.length + 11} right`);
console.log(cell.text);
console.log(block);
process.exit(bad ? 1 : 0);
