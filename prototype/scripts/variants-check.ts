/** A hand-made check of the inputs added to a plan (src/session/variants.ts):  npx tsx scripts/variants-check.ts [cases.json …] */
import { readFileSync } from "node:fs";
import { addVariants, fieldsOf, missingFor } from "../src/session/variants.js";
const S = (title: string, type = "Positive") => ({ tag: "x", title, type, priority: "High" });
let bad = 0; const want = (ok: boolean, what: string) => { if (!ok) { bad++; console.log("WRONG " + what); } };
// 1. a number field two scenarios type into: zero is there, negative and over are not
const m1 = { name: "3. Award", scenarios: [S('Type 5 in "Award Quantity" and save'), S('"Award Quantity" is typed as 0', "Edge"), S("Open the award page")] };
const f1 = fieldsOf(m1);
want(f1.length === 1 && f1[0].label === "Award Quantity" && f1[0].kind === "number", "field found: " + JSON.stringify(f1));
const miss = missingFor(f1[0]).map((v) => v.key);
want(!miss.includes("zero") && !miss.includes("over") && miss[0] === "negative" && miss[1] === "default", "missing in order: " + miss.join(","));
const a1 = addVariants([m1]);
want(a1.length === 3 && m1.scenarios.length === 6 && /negative number/.test(a1[0].scenario.title), "three added: " + a1.map((x) => x.scenario.title).join(" | "));
// the team's real way of titling: the value word in front of the label, and a label a bid is only held against
const m5 = { name: "4. Counter", scenarios: [S("Zero Counter Quantity is refused", "Negative"), S("Negative Counter Quantity is refused", "Negative"), S("Counter Quantity above the requested quantity is refused", "Negative"), S("Text in Counter Quantity is refused", "Negative"), S("Counter Quantity of 9 is allowed", "Edge")] };
const f5 = fieldsOf(m5);
want(f5.length === 1 && f5[0].label === "Counter Quantity" && missingFor(f5[0]).map((v) => v.key).join(",") === "default,decimal,empty,large", "value word in front: " + JSON.stringify(f5.map((f) => [f.label, missingFor(f).map((v) => v.key)])));
want(fieldsOf({ name: "4. Vendor", scenarios: [S("A line 1 bid above the Price Cap is refused"), S("A bid equal to the line 1 Price Cap is accepted"), S("A first bid below the Price Cap is accepted")] }).length === 0, "a label only held against is not a field");
// 2. a label only one scenario types into is not a field of the module; the set-up module is never touched
want(addVariants([{ name: "2. Bids", scenarios: [S('Type 100 in "Unit Price"'), S("Vendor opens the event")] }]).length === 0, "one scenario is not enough");
want(addVariants([{ name: "0. Set-up", scenarios: [S('Type 100 in "Unit Price"'), S('Type 200 in "Unit Price"')] }]).length === 0, "set-up left alone");
// 3. a percentage and a search box get their own lists; a company or event name is not a search field
const m3 = { name: "4. Split", scenarios: [S('Enter 60 in "Share Percentage" for Vendor 1'), S('Enter 40 in "Share Percentage" for Vendor 2')] };
want(addVariants([m3])[0]?.scenario.title === '"Share Percentage" is typed as 101 %', "percent first: " + m3.scenarios.slice(2).map((s) => s.title).join(" | "));
const m4 = { name: "1. List", scenarios: [S('Search for "Vendor Name" Acme'), S('Search for "Vendor Name" that does not exist'), S("Open the list")] };
const a4 = addVariants([m4]);
want(a4.every((x) => x.field === "Vendor Name") && /different capital letters/.test(a4[0]?.scenario.title ?? ""), "search variants: " + a4.map((x) => `${x.field}: ${x.scenario.title}`).join(" | "));
// 4. the cap for a sheet holds
const many = Array.from({ length: 12 }, (_, i) => ({ name: `${i + 1}. M`, scenarios: [S(`Type 5 in "Item ${"ABCDEFGHIJKL"[i]} Quantity"`), S(`Type 6 in "Item ${"ABCDEFGHIJKL"[i]} Quantity"`)] }));
want(addVariants(many).length === 14, "cap of 14");
// the planner's own way of titling since 2 Dec: the tag names the kind of input
const m6 = { name: "3. Send", scenarios: [{ tag: "Fractional quantity", title: '"Counter Quantity" is typed as 1.5', type: "Negative", priority: "High" }, { tag: "Nonnumber quantity", title: '"Counter Quantity" is typed as abc', type: "Negative", priority: "High" }, { tag: "Zero quantity", title: '"Counter Quantity" is typed as 0', type: "Negative", priority: "High" }] };
const miss6 = missingFor(fieldsOf(m6)[0]).map((v) => v.key);
want(!miss6.includes("decimal") && !miss6.includes("letters") && !miss6.includes("zero") && miss6.includes("negative"), "tag and value read: " + miss6.join(","));
console.log(`${12 - bad} of 12 right`);
// what it would add to saved sheets (cases.json files written by style_profile rows)
for (const f of process.argv.slice(2)) {
  const rows: Array<{ module: string; scenario: string; title: string; type: string; priority: string }> = JSON.parse(readFileSync(f, "utf8"));
  const mods: Array<{ name: string; scenarios: any[] }> = [];
  for (const r of rows) { if (!mods.length || mods[mods.length - 1].name !== r.module) mods.push({ name: r.module, scenarios: [] }); mods[mods.length - 1].scenarios.push({ tag: r.scenario, title: r.title, type: r.type, priority: r.priority }); }
  const a = addVariants(mods);
  console.log(`\n${f.split("/").pop()}: ${rows.length} cases, ${a.length} added`);
  for (const x of a) console.log(`   ${x.module.slice(0, 34).padEnd(34)} ${x.scenario.title}`);
}
process.exit(bad ? 1 : 0);
