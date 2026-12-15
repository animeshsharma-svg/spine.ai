// read-only: dump one of OUR rounds as the edit screen loads it (template_name=trade, order_details) to a file
//   npx tsx scripts/poa/_trdump.ts <round uuid> <out.json>
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { openClientContext } from "../../src/executor.js";
const [uuid, out] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const r = await c.ctx.buyerApi.raw("GET", process.env.TR_PATH ? process.env.TR_PATH.replace("ID", uuid) : `/v1/trade/${uuid}/schema?response_type=template&additional_fields=order_details`);
writeFileSync(out, JSON.stringify(r.data ?? {}, null, 1));
console.log("status", r.status, "→", out);
await c.dispose(); process.exit(0);
