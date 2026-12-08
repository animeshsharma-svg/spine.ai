// CUR-001..003 (M3M NOIDA, OUR rounds only): what a QA vendor's app receives for a round — the currency part
// (currency_configuration + currency_preferences, where "default" is the amendment's fixed currency for this vendor).
//   npx tsx scripts/poa/_vview.ts <round id> <vendor company id>
import "dotenv/config";
import pg from "pg";
import { config as loadEnv } from "dotenv";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import "../../src/executor.js";
import { vendorClient } from "../../src/checks/matrixVendors.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const [roundArg, vcArg] = process.argv.slice(2);
const round = Number(roundArg), vc = Number(vcArg);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const tr = (await db.query(`select id, company_id, event_group_id from trade_requests where id=$1`, [round])).rows[0];
if (!tr || Number(tr.company_id) !== 43569 || !(Number(tr.event_group_id) > 102296)) { console.log("refused: not our round"); process.exit(1); }
const email = (await db.query(`select u.email from users u join user_company_mappings m on m.user_id=u.id where m.company_id=$1 and u.email ~* '^qa_.*@example\\.com$' order by u.id limit 1`, [vc])).rows[0]?.email;
if (!email) { console.log("refused: no QA vendor login for that company"); process.exit(1); }
const companies = (await db.query(`select m.company_id, c.name from user_company_mappings m join companies c on c.id=m.company_id join users u on u.id=m.user_id where u.email=$1 order by 1`, [email])).rows;
console.log("vendor user's companies:", companies.map((c: any) => `${c.company_id} ${c.name} (${encodeProcolId(Number(c.company_id))})`).join(" | "));
const v = await vendorClient(43569, email);
if (!v.api) { console.log("vendor sign-in failed:", v.error); process.exit(1); }
const td = await v.api.raw("GET", `/trade/${encodeProcolId(round)}?response_type=template&additional_fields=order_details`);
const d: any = td.data ?? {};
const find = (o: any, k: string, depth = 0): any => { if (!o || typeof o !== "object" || depth > 4) return undefined; if (k in o) return o[k]; for (const x of Object.values(o)) { const r = find(x, k, depth + 1); if (r !== undefined) return r; } return undefined; };
const cc = find(d, "currency_configuration");
console.log("vendor reads the round:", td.status, td.ok ? "" : td.message);
console.log("currency_configuration:", JSON.stringify(cc ? { base: cc.base_currency?.code, allowed: Object.keys(cc.allowed_currencies ?? {}), mode: cc.currency_mode } : null));
console.log("currency_preferences:", JSON.stringify(find(d, "currency_preferences") ?? null));
await db.end(); process.exit(0);
