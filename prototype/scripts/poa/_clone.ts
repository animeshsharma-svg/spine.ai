// Copy event (the event's own create_clone request) on OUR event; prints the copy's id.
//   npx tsx scripts/poa/_clone.ts <event group id>
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId as enc } from "../../src/checks/biddingMatrix.js";
const eg = Number(process.argv[2]);
if (!(eg > 102296)) { console.log("REFUSED: not ours"); process.exit(1); }
const c: any = await openClientContext(43569);
const r = await c.ctx.buyerApi.raw("POST", `/event_groups/${enc(eg)}/create_clone`, { body: {} });
console.log(JSON.stringify({ status: r.status, code: r.code, message: r.message, data: r.data }).slice(0, 500));
await c.dispose(); process.exit(0);
