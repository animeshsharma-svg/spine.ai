// PO amendment testing on M3M NOIDA (43569): build a start state with spine's own builder (QA vendors only).
//   npx tsx scripts/poa/build-state.ts <state> "<title>" '<shape json>'
// e.g. closed_two_bids "QA POA-TI SET-003 goods" '{"lines":3,"quantity":100,"linePrices":[[10,20,30],[12,22,32]]}'
import "dotenv/config";
process.env.SPINE_QA_VENDORS_ONLY = "1";
import { writeFileSync, mkdirSync } from "node:fs";
import { buildUiState } from "../../src/ui/uiSetup.js";
const [state, title, shapeJson] = process.argv.slice(2);
const shape = shapeJson ? JSON.parse(shapeJson) : {};
// SHORT=1: a 10-minute window for an open state (the builder sizes it from a dynamic-extension trigger; on an RFQ nothing else changes)
const strategy: any = process.env.SHORT ? { dynamic: { on: "price", triggerMinutes: 4, extendByMinutes: 1, topBids: 1 } } : undefined;
const r: any = await buildUiState(43569, state as any, { shape: { ...shape, title }, title, strategy, onLine: (l) => console.log("  ", l) });
const out = { at: new Date().toISOString(), state, title, shape, ok: r.ok, why: r.why, context: r.context };
mkdirSync("data/evidence/poa-ti/built", { recursive: true });
const file = `data/evidence/poa-ti/built/${title.replace(/[^A-Za-z0-9-]+/g, "_")}.json`;
writeFileSync(file, JSON.stringify(out, null, 1));
console.log(r.ok ? "BUILT" : "FAILED", r.why ?? "", "→", file);
console.log(JSON.stringify({ eg: r.context?.eventGroupUuid, stage: r.context?.stageUuid, title: r.context?.title, vendor: r.context?.vendorName, other: r.context?.otherVendorName, made: r.context?.made }, null, 1).slice(0, 2000));
process.exit(0);
