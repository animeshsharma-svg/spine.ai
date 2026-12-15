// read-only: requested / in progress / closed / status of PR lines (SVC-DUMMY test PRs), for the PR quantity cases
//   npx tsx scripts/poa/_prq.ts <pr item id>[,…] [label]
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
const [ids, label] = process.argv.slice(2);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const st: Record<number, string> = { 0: "Inactive", 1: "Open", 2: "Completed", 3: "In progress", 4: "On hold", 5: "Rejected", 6: "Deleted" };
const rows = (await db.query(`select i.id, i.status, i.quantity_requested req, i.quantity_in_progress prog, i.quantity_closed clo, left(coalesce(i.data->>'shortText',''),28) txt from purchase_request_items i where i.id = any($1::int[]) order by i.id`, [ids.split(",").map(Number)])).rows;
console.log(`${label ?? "PR lines"}: ` + rows.map((r: any) => `${r.id} ${r.txt} req ${r.req} / in progress ${r.prog} / closed ${r.clo} (${st[r.status] ?? r.status})`).join(" | "));
await db.end(); process.exit(0);
