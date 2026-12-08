// POF cases (M3M NOIDA, OUR events only): start an award the way the screen does when PO forms are on —
// POST /proposal → add_response (vendor → line → quantity) → create_po_form — and print what forms each vendor got.
//   npx tsx scripts/poa/_award_pf.ts <eventGroupUuid> '<json {"<vendorCompanyUuid>": {"<lineItemUuid>": qty}}>' [existing proposal uuid]
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [eg, allocJson, existing] = process.argv.slice(2);
const alloc: Record<string, Record<string, number>> = JSON.parse(allocJson);
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
const say = (k: string, r: any) => console.log(k, r.ok ? "OK" : `HTTP ${r.status} ${r.code ?? ""} ${(r.message ?? "").slice(0, 200)}`);
const p = existing ? { ok: true, data: { uuid: existing } } : await api.raw("POST", "/proposal", { body: { event_group_uuid: eg } });
say(existing ? "reuse proposal" : "create proposal", p);
const uuid = (p.data as any)?.uuid;
if (!uuid) process.exit(1);
const responses: Record<string, any> = {};
for (const [v, lines] of Object.entries(alloc)) responses[v] = { action: "add", egli_data: Object.fromEntries(Object.entries(lines).map(([l, q]) => [l, { awarded_quantity: q }])) };
say("add response", await api.raw("POST", `/proposal/${uuid}/add_response?lot_no=`, { body: { responses } }));
say("create PO form", await api.raw("POST", `/proposal/${uuid}/create_po_form`, { body: {} }));
console.log(JSON.stringify({ proposalUuid: uuid }));
await c.dispose(); process.exit(0);
