// A step that ran into Procol's crash page is a Procol failure in the regression suite, never an automation gap (ARG-NRRY8).
//   npx tsx scripts/crash-verdict-unit-tests.ts
import assert from "node:assert/strict";
import { crashWhy } from "../src/checks/sheetRunner.js";

// the exact step detail from the 14 Dec runs
const d = "Procol crashed — it showed its error page “Oops! Something Broke Down…” during purchase_items. Start New Project did not open the Purchase Cart.";
const w = crashWhy(d, 4, "purchase items.")!;
assert.match(w, /^At step 4 \(purchase items\.\) Procol crashed: it showed its own error page/);
assert.match(w, /Start New Project did not open the Purchase Cart\.$/);
assert.doesNotMatch(w, /automation gap/);

// any other failure is not a crash
assert.equal(crashWhy("locator.click: Timeout 10000ms exceeded", 3, "Publish"), null);
assert.equal(crashWhy("no button \"Publish Event\" is on screen within 15s", 5, "Publish"), null);
console.log("crash-verdict: 5/5 ok");
