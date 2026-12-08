// One buyer API call on M3M NOIDA as the screen would send it (PO amendment testing). Prints status/code/message and
// the first part of the answer, plus where a search word appears. Only for OUR events/POs (the caller checks).
//   npx tsx scripts/poa/_api.ts <METHOD> <path> ['<json body>'] [--find word]
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const a = process.argv.slice(2);
const fi = a.indexOf("--find"); const find = fi >= 0 ? a.splice(fi, 2)[1] : undefined;
const [method, path, body] = a;
const c: any = await openClientContext(43569);
const r = await c.ctx.buyerApi.raw(method.toUpperCase(), path, body ? { body: JSON.parse(body) } : {});
const text = JSON.stringify(r.data ?? "");
console.log(JSON.stringify({ method, path, status: r.status, ok: r.ok, code: r.code, message: r.message }));
if (find) { const re = new RegExp(`"[^"]*${find}[^"]*":[^,}]{0,80}`, "gi"); console.log("found:", (text.match(re) ?? []).slice(0, 15).join(" | ")); }
else console.log(text.slice(0, 700));
await c.dispose(); process.exit(0);
