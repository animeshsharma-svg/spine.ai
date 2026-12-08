// RUP-001 (M3M NOIDA, OUR rounds only): a QA vendor uploads its bid Excel the way the vendor app does
// (POST /v1/trade/<round>/upload_bid_excel {excel_data: data-URL base64, excel_type: "bid", uuid}) — once per file given —
// and prints what the app gets back for each upload (lines, their prices). The quote itself is sent separately.
//   npx tsx scripts/poa/_vupload.ts <round id> <vendor company id> <file.xlsx> [<file2.xlsx> …]
import "dotenv/config";
import pg from "pg";
import { readFileSync } from "node:fs";
import { config as loadEnv } from "dotenv";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import "../../src/executor.js";
import { vendorClient } from "../../src/checks/matrixVendors.js";
import { encodeProcolId } from "../../src/checks/biddingMatrix.js";
const [roundArg, vcArg, ...files] = process.argv.slice(2);
const round = Number(roundArg), vc = Number(vcArg);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const tr = (await db.query(`select id, company_id, event_group_id from trade_requests where id=$1`, [round])).rows[0];
if (!tr || Number(tr.company_id) !== 43569 || !(Number(tr.event_group_id) > 102296)) { console.log("refused: not our round"); process.exit(1); }
const email = (await db.query(`select u.email from users u join user_company_mappings m on m.user_id=u.id where m.company_id=$1 and u.email ~* '^qa_.*@example\\.com$' order by u.id limit 1`, [vc])).rows[0]?.email;
if (!email) { console.log("refused: no QA vendor login"); process.exit(1); }
const v = await vendorClient(43569, email);
if (!v.api) { console.log("vendor sign-in failed:", v.error); process.exit(1); }
const uuid = encodeProcolId(round);
let i = 0;
for (const f of files) {
  i++;
  const dataUrl = "data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64," + readFileSync(f).toString("base64");
  const r = await v.api.raw("POST", `/v1/trade/${uuid}/upload_bid_excel`, { body: { excel_data: dataUrl, excel_type: "bid", uuid, company_uuid: encodeProcolId(vc) } });
  const d: any = r.data ?? {};
  const rows: any[] = d.inline_components ?? [];
  console.log(`upload #${i} (${f.split("/").pop()}) →`, r.status, r.code ?? "", r.message ?? "", "| lines read:", rows.length);
  for (const x of rows) console.log("   ", JSON.stringify({ sn: x.serial_number?.value ?? x.serial_number, product: x.product?.name ?? x.product?.value ?? x.product, price: x.price?.value ?? x.price, qty: x.participant_quantity?.value ?? x.participant_quantity }).slice(0, 220));
}
await db.end(); process.exit(0);
