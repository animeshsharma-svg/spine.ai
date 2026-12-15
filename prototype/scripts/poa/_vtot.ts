// TOT-001..004 (read-only): does a vendor's own view of an amendment round / its own bid carry carried_total or
// contract_total? And what does the buyer get? Searches the JSON answers for the keys.
//   npx tsx scripts/poa/_vtot.ts <round id> <vendor company id>,… 
import "dotenv/config";
import pg from "pg";
import { config as loadEnv } from "dotenv";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
import { vendorClient } from "../../src/checks/matrixVendors.js";
import { encodeProcolId as enc } from "../../src/checks/biddingMatrix.js";
const [roundArg, vendorsArg] = process.argv.slice(2);
const round = Number(roundArg);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const find = (o: any, keys: string[]) => { const hits: string[] = []; const walk = (x: any, p: string) => { if (Array.isArray(x)) x.forEach((y, i) => walk(y, `${p}[${i}]`)); else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { if (keys.includes(k)) hits.push(`${p}.${k}=${JSON.stringify(v)}`); walk(v, `${p}.${k}`); } }; walk(o, ""); return hits; };
const KEYS = ["carried_total", "contract_total"];
for (const vc of vendorsArg.split(",").map(Number)) {
  const email = (await db.query(`select u.email from users u join user_company_mappings m on m.user_id=u.id where m.company_id=$1 and u.email ~* '^qa_.*@example\\.com$' order by u.id limit 1`, [vc])).rows[0]?.email;
  const v: any = await vendorClient(43569, email);
  const t = await v.api.raw("GET", `/trade/${enc(round)}`);
  const bids = (await db.query(`select b.id from bids b join bid_trades bt on bt.bid_id=b.id where bt.trade_request_id=$1 and b.company_id=$2 order by b.id desc limit 1`, [round, vc])).rows;
  const b = bids[0] ? await v.api.raw("GET", `/bids/${enc(Number(bids[0].id))}`) : null;
  console.log(`vendor ${vc}: round read ${t.status} (${JSON.stringify(t.data ?? {}).length} chars) totals → ${find(t.data, KEYS).slice(0, 4).join(" | ") || "none"}; own bid ${bids[0]?.id ?? "-"} read ${b?.status ?? "-"} totals → ${b ? find(b.data, KEYS).slice(0, 4).join(" | ") || "none" : "-"}`);
  if (bids[0]) { const od = (await db.query(`select other_details::text o from bids where id=$1`, [bids[0].id])).rows[0]?.o ?? ""; console.log(`   stored on bid ${bids[0].id}: ${(od.match(/"(carried_total|contract_total)": *[0-9.]+/g) ?? []).join(", ") || "none"}`); }
}
const c: any = await openClientContext(43569);
const eg = (await db.query(`select event_group_id from trade_requests where id=$1`, [round])).rows[0].event_group_id;
const s = await c.ctx.buyerApi.raw("GET", `/sheets/details?view_type=summary_view&layer_uuid=${enc(Number(vendorsArg.split(",")[0]))}&event_group_uuid=${enc(Number(eg))}&show_selected_products=false`);
const g = JSON.stringify(s.data ?? {});
console.log(`buyer Master QCS (vendor ${vendorsArg.split(",")[0]}): ${(g.match(/"(carried[a-z_]*|contract[a-z_]*)":\{?[^,}]{0,60}/gi) ?? []).slice(0, 6).join(" | ") || "no carried/contract keys"}`);
await db.end(); await c.dispose(); process.exit(0);
