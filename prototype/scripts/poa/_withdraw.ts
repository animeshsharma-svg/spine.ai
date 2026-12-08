// Withdraw one of OUR M3M events (event group id) the way the screen does, then read its status back.
//   npx tsx scripts/poa/_withdraw.ts <event_group_id> "<remark>"
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const [eg, remark] = process.argv.slice(2);
if (Number(eg) <= 102296) { console.log("REFUSED: not ours"); process.exit(1); }
const c: any = await openClientContext(43569);
const u = encodeProcolId(Number(eg));
const r = await c.ctx.buyerApi.raw("PATCH", `/event_groups/${u}`, { body: { status: "withdrawn", withdraw_remark: { remarks: remark ?? "QA test event withdrawn after testing", attachments: [] } } });
console.log(JSON.stringify({ status: r.status, ok: r.ok, code: r.code, message: r.message }));
await c.dispose(); process.exit(0);
