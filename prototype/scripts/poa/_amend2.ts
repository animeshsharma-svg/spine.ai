// CHK-014 / B03 retest (M3M NOIDA, OUR PO only): send the same Amend request twice at the same instant from one process
// (Promise.all), as a double click or two buyers would, and print both answers.
//   npx tsx scripts/poa/_amend2.ts <orderId> '<json body>'
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const [idArg, bodyJson] = process.argv.slice(2);
const id = Number(idArg);
if (!(id > 24703)) { console.log(`refusing: order ${id} is not from this run (10 Dec baseline 24703)`); process.exit(1); }
const c: any = await openClientContext(43569);
const path = `/orders/${encodeProcolId(id)}/sourcing_amendment`;
const body = JSON.parse(bodyJson);
const t0 = Date.now();
const send = async (k: string) => { const r = await c.ctx.buyerApi.raw("POST", path, { body }); return { k, ms: Date.now() - t0, status: r.status, code: r.code, message: r.message, draft: (r.data as any)?.uuid ?? (r.data as any)?.new_item_data?.uuid ?? null }; };
const out = await Promise.all([send("first"), send("second")]);
console.log(JSON.stringify(out, null, 1));
await c.dispose(); process.exit(0);
