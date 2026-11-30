/**
 * A small hand-made check of what the case writer is told from Procol's code (requiredText in src/session/moduleWriter.ts):
 * for a batch's words, the line that MUST be there and lines that must NOT. Written by hand (not from any session),
 * so tuning the matcher cannot learn the metric's PRDs. Run: npx tsx scripts/required-text-check.ts
 */
import { requiredText } from "../src/session/moduleWriter.js";
const CASES: Array<{ text: string; must?: RegExp[]; mustNot?: RegExp[] }> = [
  { text: "Contracts — create a contract with a negative interest rate; enter interest rate below zero", must: [/interest rate: takes at least 0/] },
  { text: "Units — add a unit whose conversion factor is 0", must: [/Conversion factor must be greater than 0/] },
  { text: "Award by Excel upload — a row of the upload sheet with a negative awarded quantity", must: [/Awarded quantity cannot be negative/] },
  { text: "Counter offer emails — the vendor receives the counter offer email and its subject", must: [/the email "new counter offer/] },
  { text: "Event ownership transfer email to the new owner", must: [/Event assigned to you/] },
  { text: "A buyer from another company cannot submit the award proposal (no rights)", must: [/proposal — submit: the server looks at/] },
  { text: "Award proposal — submit with every quantity filled", mustNot: [/the server looks at/, /the email/] },           // no rights words, no email words
  { text: "Award proposal — submit with every quantity filled", mustNot: [/End date is less than the start date/, /Gross total can't be 0/] },
  { text: "Vendor portal — vendor cannot submit before the RFQ starts", mustNot: [/End date is less than the start date/, /Start time should be less than end time/] },
  { text: "Purchase order status after it is sent to the vendor", mustNot: [/purchase request status/] },
  { text: "Vendor portal — a negative price cap on the price sheet", mustNot: [/Awarded quantity cannot be negative/] },
  { text: "Reports and emails — the award report and the award emails", mustNot: [/Weekly Summary/, /Transaction report/] },
  { text: "Roles — a role name longer than allowed", must: [/enter role name: takes at most 100 characters — try 100 characters \(allowed\) and 101 characters \(refused\)/], mustNot: [/Name is too long \(maximum is 30/] },
  { text: "Surrogate bid without a supplier bid reference or attachment", must: [/Surrogate bid reference is required/] },
  { text: "Publish Event is greyed out on the RFQ before any product line is added", must: [/"Publish Event" is greyed out/] },
];
let bad = 0;
for (const c of CASES) {
  const got = requiredText(c.text, undefined, 8);
  const miss = (c.must ?? []).filter((r) => !r.test(got)), extra = (c.mustNot ?? []).filter((r) => r.test(got));
  if (miss.length || extra.length) { bad++; console.log(`✗ ${c.text}\n   missing: ${miss.map(String).join(", ") || "—"}\n   should not be there: ${extra.map(String).join(", ") || "—"}\n${got.split("\n").map((l) => "     " + l.slice(0, 160)).join("\n")}`); }
}
console.log(`${CASES.length - bad} of ${CASES.length} right`);
process.exit(bad ? 1 : 0);
