// read-only: dump one of OUR PO page records (and its datasource's header list) to a file for inspection
//   npx tsx scripts/poa/_fxdump.ts <fx response uuid> <out.json>
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { openClientContext } from "../../src/executor.js";
const [uuid, out] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const r = await c.ctx.buyerApi.raw("GET", `/fx_responses/${uuid}`);
writeFileSync(out, JSON.stringify(r.data ?? {}, null, 1));
console.log("status", r.status, "→", out);
await c.dispose(); process.exit(0);
