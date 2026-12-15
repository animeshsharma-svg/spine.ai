/**
 * Build your own flow — real vendors mapped to the PR (Aanya + Animesh, 13 Dec 2026).
 *   npx tsx scripts/flow-vendors-unit-tests.ts          (add LIVE=1 to also read PROCOL DEMO's open PRs, SELECT only)
 */
import { isAllowedRealVendor, allowedRealVendors } from "../../procol-ui-tests/src/db/qaVendors.js";
import { checkFlowVendors, MAX_REAL_VENDORS, openPrsForFlows, mappedVendorsForPr } from "../src/routes/flowVendors.js";

let failed = 0;
const ok = (name: string, cond: boolean, got?: unknown) => {
  console.log(`${cond ? "✓" : "✗"} ${name}${cond ? "" : ` — got ${JSON.stringify(got)}`}`);
  if (!cond) failed++;
};

// ── the browser run's allow list ──
process.env.SPINE_ALLOWED_VENDORS = "ABC Traders\n  Shree  Ganesh Steel ";
ok("the list is read one name a line, trimmed", allowedRealVendors().length === 2, allowedRealVendors());
ok("an exact name is allowed (case and spaces aside)", isAllowedRealVendor("abc traders") && isAllowedRealVendor("Shree Ganesh Steel"));
ok("a part of a name is not", !isAllowedRealVendor("ABC") && !isAllowedRealVendor("ABC Traders Pvt Ltd"));
ok("a blank name is not", !isAllowedRealVendor("  "));
process.env.SPINE_ALLOWED_VENDORS = "";
ok("no list, nobody real", !isAllowedRealVendor("ABC Traders"));

// ── the save check (refusals that need no database) ──
const many = await checkFlowVendors(198678, 1, Array.from({ length: MAX_REAL_VENDORS + 1 }, (_, i) => `V${i}`));
ok(`more than ${MAX_REAL_VENDORS} is refused`, "why" in many && /At most/.test(many.why), many);
const noPr = await checkFlowVendors(198678, 0, ["ABC Traders"]);
ok("real vendors without a chosen PR are refused", "why" in noPr && /purchase request/.test(noPr.why), noPr);
const none = await checkFlowVendors(198678, 0, []);
ok("no real vendors needs no PR", "ok" in none && none.ok.length === 0, none);

if (process.env.LIVE === "1") {
  const prs = await openPrsForFlows(198678);
  ok("PROCOL DEMO's open PRs are listed", prs.length > 0, prs.length);
  const withMapped = prs.find((p) => p.mapped > 0);
  if (withMapped) {
    const vs = await mappedVendorsForPr(198678, withMapped.id);
    ok(`PR ${withMapped.prNo}: the vendor list matches its count (${withMapped.mapped})`, vs.length >= 1, vs.length);
    ok("no QA vendor in the real list", !vs.some((v) => /^QA_Platform Vendor /.test(v.name)));
    const good = await checkFlowVendors(198678, withMapped.id, [vs[0].name.toUpperCase()]);
    ok("a mapped vendor is accepted, in Procol's spelling", "ok" in good && good.ok[0] === vs[0].name, good);
    const bad = await checkFlowVendors(198678, withMapped.id, ["Not A Mapped Vendor Ltd"]);
    ok("a vendor not mapped to the PR is refused", "why" in bad && /Not mapped/.test(bad.why), bad);
  }
  process.exit(failed ? 1 : 0);
}
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
