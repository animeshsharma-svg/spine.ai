/**
 * RAG EVAL — does the product-knowledge search find the piece that answers a tester's question?
 *     npx tsx scripts/rag-eval.ts            (the search as it is)
 *     SPINE_RAG_PLAIN=1 npx tsx scripts/rag-eval.ts   (words only, as before 30 Nov 2026 — to compare)
 *     SPINE_RAG_MEANING=0 npx tsx scripts/rag-eval.ts (without the meaning vectors)
 * Each row: a question in a tester's words, and the words a piece must hold to answer it. hit@k = an answering piece
 * is among the first k. No model is used; the same numbers every run.
 */
import "dotenv/config";
import { productSearch, warmKnowledge, type Shelf } from "../src/rag/productRag.js";
// the team's taps and what testers answered in sessions are not part of this score: it measures the index and the search
process.env.SPINE_FACTS_FILE = "/nonexistent/none.json";
process.env.SPINE_ANSWERS_FILE = "/nonexistent/none.json";

const Q: Array<[string, RegExp[]]> = [
  ["can a supplier change the quote while a negotiation is waiting", [/counter.?offer/i, /revis|pending|waiting/i]],
  ["what does the screen say when a price is above the ceiling", [/price cap|ceil/i, /should be less|must be less|Net Price/i]],
  ["how many rounds can one project have", [/stage|round/i, /max(imum)? ?(of )?(2|two)|two stages|2 stages|— 2\./i]],
  ["do I need a template before adding line items", [/template/i, /line item|Items/i, /inert|until|before|first/i]],
  ["which events can be recreated", [/Recreate/i, /RFQ|auction/i]],
  ["how is savings worked out", [/saving/i, /reference|ref[ −-]/i]],
  ["what rank do two vendors with the same price get", [/\bties?\b|tied/i, /rank/i]],
  ["approver rejects the in-principle approval, what happens next", [/in.principle/i, /reject/i]],
  ["how does serial bidding move from RFQ to auction", [/serial/i, /auction/i]],
  ["PO amendment: the same vendor wins, what happens to the old PO", [/amend/i, /same vendor|original PO|amends the/i]],
  ["steps of onboarding a new supplier", [/onboard/i, /form|prospect|approval/i]],
  ["when is a vendor asked to confirm details again", [/re.?validation/i]],
  ["which company name shows in the supplier mail for a plant", [/entity/i, /email|mail/i]],
  ["can the buyer bid on behalf of a vendor after bidding ended", [/surrogate|Add Bid/i, /expir|after|ended|post/i]],
  ["can a bid be rejected while bidding is open", [/reject/i, /during bidding|Disabled during|bidding time/i]],
  ["how far ahead can an event start", [/3 months|three months/i]],
  ["ready made durations in the schedule", [/30 ?m/i, /24 ?h|1 ?h/i]],
  ["what does mandatory terms mean for the vendor", [/tnc|terms/i, /mandatory/i]],
  ["when can an RFQ be converted to an auction", [/Convert to Auction/i]],
  ["dutch auction rules", [/dutch/i, /end.?price|tick|closing/i]],
  ["knockout auction time between rounds", [/knockout/i, /time.?difference|price.?difference|round/i]],
  ["forward auction for selling", [/forward/i, /sell|higher/i]],
  ["hiding vendor names from the buyer", [/mask/i]],
  ["who can assign a purchase request to a buyer", [/assign/i, /PR|purchase req/i]],
  ["closing a PR before everything is bought", [/short.?clos/i]],
  ["material and service lines in one event", [/service/i, /material/i]],
  ["approval workflow picked by unit and amount", [/workflow/i, /condition/i]],
  ["approver must type a remark", [/remark/i, /approv/i]],
  ["approve from the email without logging in", [/email/i, /approv/i]],
  ["custom fields on the PO form change who approves", [/custom field|routing/i, /PO/i]],
  ["maximum length for a text column in a template", [/max.?length|maximum length|max length/i]],
  ["bulk upload of vendors with a wrong row", [/bulk/i, /vendor/i, /row|upload/i]],
  ["is a tie bid allowed", [/tie/i, /allow/i]],
  ["columns of the master QCS report", [/Gross Amount|Basic Rate|P&F/i]],
  ["who creates the shipment notice", [/ASN/i, /vendor/i]],
  ["received quantity more than the PO quantity", [/GRN/i, /over.?receipt|tolerance|excess|more than/i]],
  ["invoice matched against PO and goods receipt", [/invoice/i, /3.way|three.way/i]],
  ["budget check when a requisition is raised", [/budget/i, /PR|requisition|intake/i]],
  ["reminder before a contract ends", [/contract/i, /expir|renew/i]],
  ["how does an intake request become a PR", [/intake/i, /PR|requisition/i]],
  ["blocking a supplier", [/block/i, /vendor/i]],
  ["withdraw an event after the proposal was sent", [/withdraw/i, /proposal|841/i]],
  ["automatic title of an event", [/title/i, /auto/i, /location/i]],
  ["negotiation on a bid the buyer entered", [/counter/i, /surrogate/i]],
  ["BOQ line items come by upload", [/BOQ/i, /upload/i]],
  ["publish refused because vendor assessment is empty", [/Vendor Assessment|vendor specific sections/i]],
  ["who scores vendors in the technical round", [/evaluat/i, /scor/i]],
  ["credit note and debit note", [/credit/i, /debit/i]],
  ["raising a dispute on an invoice", [/dispute/i, /invoice/i]],
  ["part of a delivery fails quality check", [/quality|QC/i, /partial|reject/i]],
  ["purchase order pushed to SAP", [/SAP/i, /PO|purchase order/i]],
  ["roles of buyer users", [/super.?admin/i, /member/i]],
  ["give vendors more time to submit", [/extend/i, /submission|time/i]],
  ["amending a published event makes a new version", [/amend/i, /version/i]],
  ["split one line between two vendors in the award", [/award/i, /split/i]],
  ["award less than the event quantity", [/partial/i, /award/i]],
  ["in-principle approval and the award quantity in the second RFQ", [/in.principle/i, /quantity/i]],
  ["date rules on the PO form", [/date/i, /not.?before|not.?after|date rules|max.?range/i]],
  ["must a new auction bid be lower than the last one", [/bid/i, /lower|decreas|direction/i, /auction|price/i]],
  ["vendor takes back the bid", [/revoke/i]],
  ["one counter offer to many vendors", [/bulk counter/i]],
  ["schedule is not saved until a button is pressed", [/Save Schedule/i]],
  ["technical round must end before the price round", [/RFP duration exceeds|RFQ end/i]],
  ["which vendors are suggested for a product", [/suggest|recommend/i, /vendor/i, /product/i]],
  // said in other words on purpose: none of the product's own words
  ["is the seller told when the tender is cancelled", [/withdraw/i, /vendor/i, /told|notif|email|mail/i]],
  ["keep supplier names secret from the purchaser", [/mask/i]],
  ["purchaser types a quotation for a supplier", [/surrogate|Add Bid/i]],
  ["position of two bidders with equal prices", [/\bties?\b|tied/i, /rank/i]],
  ["sign-off before the winner is final", [/approv/i, /award/i]],
  ["supplier takes the quotation back", [/revoke/i]],
  // settings, what a company makes mandatory, and the budget check (knowledge/settings, knowledge/product/budget-check-on-intake.md — 30 Nov)
  ["can the buyer stop vendors being added while creating an event", [/lock vendors? addition/i, /event creation|being created/i]],
  ["does a vendor have to pay before it can bid", [/bid fee/i, /pay|paid/i]],
  ["is a remark needed when the buyer bids for a vendor", [/surrogate|on (a vendor's )?behalf/i, /remark|reference|attachment/i]],
  ["must every new product have an article code", [/article code/i, /mandatory|requires|required/i]],
  ["is the vendor's ERP code required when adding a vendor", [/vendor.?code|ERP code/i, /mandatory|requires|required/i]],
  ["how does Procol decide a request is over budget", [/over budget|under budget/i, /balance|allocat/i]],
  ["which intake fields does the budget check read", [/department/i, /category/i, /total.?cost/i]],
  ["is a note to the director needed before an award is approved", [/note to director|\bntd\b/i]],
  ["can awarding only part of a line be switched off", [/partial/i, /award/i]],
  ["are remarks mandatory when approving", [/remark/i, /approv/i, /mandatory|required|requires/i]],
  // what a setting changes, read from the code (scripts/settings_effects.py — 30 Nov)
  ["what message does a vendor get when bidding the same price as another vendor", [/tie bid/i, /already exists|different price/i]],
  ["what stops a bid that is above the budget", [/budget tolerance/i, /exceeds/i]],
  ["what happens when awarding more than the requested quantity", [/over awarding|requested quantity/i, /cannot select|refuses/i]],
  ["can a PO be made for a vendor with no vendor code", [/vendor code/i, /unable to create order|without vendor code/i]],
  ["what does the vendor see when a bid fee must be paid first", [/bid fee/i, /action required|registration fee/i]],
  ["how far above the PR reference price can a bid go", [/tolerance/i, /reference price/i]],
  ["where does Procol check the budget", [/budget/i, /intake/i, /WBS|tolerance/i]],
  ["what happens when the award is more than the WBS budget", [/WBS/i, /exceeds available budget|budget validation/i]],
  // what the code makes a person fill in (scripts/required_checks.py — 30 Nov)
  ["what does event creation say when payment terms are left empty", [/payment terms/i, /mandatory|required/i]],
  ["which fields must be filled to add a vendor", [/vendor/i, /POC name|Business Location|Tax ID/i, /required/i]],
  ["is a remark needed to reject a participant", [/reject/i, /participant|vendor/i, /remark/i]],
  ["what must be filled on an intake request", [/intake/i, /title/i, /required/i]],
  // what the server does where a setting's own check decides (BLOCK_ACTS — 30 Nov)
  ["which setting hides the variant column from vendors", [/variant/i, /hides it|hidden/i]],
  ["can a vendor quote more than the asked quantity", [/over.?quantity|more than the allowed quantity|greater than the mentioned quantity/i]],
  ["can a bid of an unverified vendor be selected", [/unverified/i, /select bid|bid selection/i]],
  // what a screen greys out and while what (scripts/greyed_out.py — 30 Nov)
  ["why is Publish Event greyed out", [/Publish Event/i, /greyed out/i, /product added|template/i]],
  ["when can the buyer use RFQ quotes as initial bids", [/RFQ quotes as initial bids/i, /greyed out|bid count/i]],
  // how templates are changed and their History (knowledge/product/25-templates.md — 4 Dec)
  ["is sharing saved before update", [/share/i, /update/i, /saved|saves|loses|lost/i]],
  ["which column types can a template have", [/Creator Attachments/i, /Participant Attachment/i, /Percentage/i, /Formula/i]],
  ["who can restore a template", [/restore/i, /super admin/i, /Procol staff/i]],
  ["where are template settings changed", [/Template configurations/i, /Allow tie bid|Lock quote/i]],
  ["what does precision show in history", [/precision/i, /1\.00/]],
  ["how do I add a formula column", [/Formula/i, /\{Price\}|braces/i, /Update/i]],
  ["can a default column get a key attribute", [/default/i, /Key Attribute/i, /no Key Attribute|limited/i]],
  ["what is not brought back by a template restore", [/Not restored/i, /template settings/i]],
  ["what error shows for a wrong regex in a text column", [/Invalid regex pattern/i, /Please enter correct details|Update/i]],
  ["where are vendor onboarding forms built", [/Template Studio/i, /Vendor Onboarding/i]],
];

const shelves: Shelf[] = ["house", "product", "chat", "answer"]; // the bug-hunt shelf is not counted: the metric runs without it
let h1 = 0, h3 = 0, h5 = 0, mrr = 0;
const miss: string[] = [];
for (const [q, must] of Q) {
  await warmKnowledge(q); // meaning, when the vectors are built (SPINE_RAG_MEANING=0 switches it off)
  const hits = productSearch(q, { k: 5, shelves });
  const at = hits.findIndex((h) => must.every((re) => re.test(`${h.title} ${h.text}`)));
  if (at === 0) h1++;
  if (at >= 0 && at < 3) h3++;
  if (at >= 0) { h5++; mrr += 1 / (at + 1); } else miss.push(q);
}
const pct = (n: number) => `${Math.round((n / Q.length) * 100)}%`;
console.log(`${process.env.SPINE_RAG_PLAIN === "1" ? "words only" : "full search"}: ${Q.length} questions — first hit answers ${h1} (${pct(h1)}), in the first 3 ${h3} (${pct(h3)}), in the first 5 ${h5} (${pct(h5)}), MRR ${(mrr / Q.length).toFixed(2)}`);
if (process.argv.includes("--miss")) for (const m of miss) console.log("  not found:", m);
