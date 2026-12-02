/**
 * THE PLAN OF A SHEET, MADE AGAIN — to see what a change to the planner does, without a whole session.
 *
 *   npx tsx scripts/outline-trial.ts <session.json> <prd file> <out.json>
 *
 * Takes a saved session's reading of the feature and asks today's planner for the sheet's plan (one call to the
 * reasoning model), then adds the inputs nobody tried (src/session/variants.ts). Nothing is saved to any session.
 */
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { outlineFor } from "../src/session/moduleWriter.js";
import { addVariants, fieldsOf } from "../src/session/variants.js";
import { configsText } from "../src/session/configNames.js";

const [sessFile, prdFile, outFile] = process.argv.slice(2);
const s = JSON.parse(readFileSync(sessFile, "utf8"));
const prd = readFileSync(prdFile, "utf8");
const docSettings = configsText(prd, s.env?.snapshot?.settings?.key ?? {}, 12);
const place = `Company: ${s.env?.companyName ?? "PROCOL DEMO"} on Procol's UAT (buyer portal cpanel.ag-ri.in, vendor portal vendor-app.ag-ri.in).` + (docSettings ? `\nTHE SETTINGS THE DOCUMENT NAMES (Procol's own name and key; a setting on the event's template is switched on the template, not in the company's settings — plan one scenario with it On and one with it Off where the document says both matter):\n${docSettings}` : "");
const t0 = Date.now();
const o = await outlineFor(s.understanding, prd, (s.outline?.depth ?? "standard") as any, place);
const before = o.modules.reduce((n, m) => n + m.scenarios.length, 0);
const fields = o.modules.flatMap((m) => fieldsOf(m).map((f) => `${f.label} (${f.kind}, ${f.typed})`));
const added = addVariants(o.modules);
writeFileSync(outFile, JSON.stringify({ outline: o, added }, null, 1));
console.log(`${o.modules.length} modules, ${before} scenarios planned in ${Math.round((Date.now() - t0) / 1000)} s; ${added.length} input(s) added`);
console.log("boxes the plan types into:", fields.join("; ") || "none found");
for (const a of added) console.log(`  + ${a.module.slice(0, 30).padEnd(30)} ${a.scenario.title}`);
