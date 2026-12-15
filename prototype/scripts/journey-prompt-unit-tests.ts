/** The regression page's prompt box: a typed journey → the "Build your own flow" setup (15 Dec). */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import "../public/journeyPrompt.js";
const g = globalThis as any;
const P = g.spineJourneyPrompt ?? createRequire(import.meta.url)("../public/journeyPrompt.js");
const run = (s: string) => P.parseJourney(s);
const ok = (why: string) => console.log(`ok — ${why}`);

let r = run("Make an event from a PR with 2 line items, vendor 1 bids 100 and vendor 2 bids 90, award L1 and generate the PO");
assert.equal(r.journey, true); assert.equal(r.f.way, "pr"); assert.equal(r.f.lines, 2);
assert.deepEqual(r.f.bids, [{ i: 0, price: "100" }, { i: 1, price: "90" }]); assert.equal(r.f.award, true); assert.equal(r.f.po, true);
ok("the demo sentence: PR, 2 lines, two bids, award, PO");

r = run("From PR 0150000342 with three line items, QA_Platform Vendor 2 quoted 95, award it");
assert.equal(r.f.prNo, "0150000342"); assert.equal(r.f.lines, 3); assert.deepEqual(r.f.bids, [{ i: 1, price: "95" }]); assert.equal(r.f.award, true); assert.equal(r.f.po, false);
ok("a named PR, words for numbers, one bidder, award without PO");

r = run("new event without a PR, 4 items quantity 25, vendor A bids 120, vendor B bids 110, vendor C bids 100, make the PO");
assert.equal(r.f.way, "create"); assert.equal(r.f.lines, 4); assert.equal(r.f.qty, "25");
assert.equal(r.f.bids.length, 2); assert.deepEqual(r.f.invite, [0, 1, 2]); assert.equal(r.f.award, true); assert.equal(r.f.po, true);
assert.ok(r.notes.some((n: string) => /Only 2 vendors can bid/.test(n))); assert.ok(r.notes.some((n: string) => /Awards L1 first/.test(n)));
ok("new event: quantity, a third bidder is invited only, PO pulls the award in, both said");

r = run("two vendors bid 100 and 90 on an RFQ from a purchase requisition and award L1");
assert.deepEqual(r.f.bids, [{ i: 0, price: "100" }, { i: 1, price: "90" }]); assert.equal(r.f.award, true);
assert.ok(r.notes.some((n: string) => /2 line items/.test(n)));
ok("'two vendors bid 100 and 90' and the line count assumed out loud");

r = run("create an RFQ from a PR and award");
assert.equal(r.f.bids.length, 0); assert.equal(r.f.award, false);
assert.ok(r.notes.some((n: string) => /nobody bids/.test(n)));
ok("award with nobody bidding is dropped, and said");

r = run("vendor places bid from this vendor and award, then PO");
assert.equal(r.f.bids.length, 2); assert.equal(r.f.po, true);
ok("a bid with no vendor or price takes the defaults (100 / 90)");

r = run("withdraw an event and check the reason is asked");
assert.equal(r.journey, false);
ok("acting on an existing event is a single check, not a journey");
r = run("filter PRs by department");
assert.equal(r.journey, false);
r = run("create an RFQ from PR 0150000342 and save it");
assert.equal(r.journey, true); assert.equal(r.f.bids.length, 0);
ok("making an event from a PR with no bids is still a journey");
r = run("check that the withdraw button asks for a reason");
assert.equal(r.journey, false);
ok("not a journey: the page searches the suite instead");
console.log("journey-prompt unit tests: all passed");
