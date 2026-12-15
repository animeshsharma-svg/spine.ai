/** A hand-made check of what a silent expected result becomes (src/session/silentResult.ts):  npx tsx scripts/silent-result-check.ts */
import { settleExpected, isRecordOnly } from "../src/session/silentResult.js";
const T: Array<{ title: string; expected: string; how: string; has?: RegExp; steps?: string[] }> = [
  { title: "Vendor cannot see another vendor's private price sheet", expected: "Record what happens - the document does not say", how: "from-title", has: /^Vendor cannot see another vendor's private price sheet\./ },
  { title: "Check that Paid remains visible after signing in again", expected: "Record what happens - the document does not say", how: "from-title", has: /^Paid remains visible after signing in again\./ },
  { title: "A GST rate of 7% is entered", expected: "Record what happens - the document does not say whether GST of 7% is allowed", how: "floor", has: /does not say whether GST of 7% is allowed\. Whatever happens, a value must not be saved differently/ },
  { title: "Two permitted buyers open Create PO at the same time", expected: "Record what happens - the document does not say whether the PO form is reserved.", how: "floor", has: /counted twice/ },
  { title: "Search for a vendor name with no match", expected: "Record what happens - the document does not say what the empty search result shows.", how: "floor", has: /error page or a blank screen/ },
  { title: "Handling of a download on a draft event", expected: "Record what happens — the document does not say", how: "floor", has: /file and the screen/ },
  { title: "What happens when the approver rejects without a reason", expected: "Record what happens - the document does not say", how: "floor", has: /left half done/ },
  { title: "An unassigned requester can or cannot open intake reports", expected: "Record what happens - the document does not give report permissions", how: "floor" },
  { title: "The result is recorded when approval and withdrawal happen together", expected: "Record what happens - the document does not say which action wins", how: "floor", has: /must end in one state/ },
  { title: "Record whether an open vendor page updates its deadline after an extension", expected: "Record what happens - the document does not say", how: "floor", has: /left half done/, steps: ["Type 30 in the box", "Click Extend"] },
  // already something a tester can compare: never touched
  { title: "Rejecting an award proposal without a reason is refused", expected: "The rejection is not saved. A message says that a rejection reason is required; the document does not say the exact message wording.", how: "kept" },
  { title: "Start Awarding while bidding is live", expected: "Either the app stops it (\"Some events are currently live, you cannot start awarding!\") or the ranks stay as they are. Ranks must not change.", how: "kept" },
  { title: "Award quantity above the bid", expected: "The app says \"Award quantity cannot exceed the bid quantity\".", how: "kept" },
];
let bad = 0;
for (const t of T) { const r = settleExpected(t); if (r.how !== t.how || (t.has && !t.has.test(r.expected)) || (t.how === "kept" && r.expected !== t.expected)) { bad++; console.log(`WRONG ${t.title}\n   → [${r.how}] ${r.expected}`); } }
if (isRecordOnly("The list shows 3 vendors.")) { bad++; console.log("WRONG: a plain result read as record-only"); }
console.log(`${T.length + 1 - bad} of ${T.length + 1} right`);
process.exit(bad ? 1 : 0);
