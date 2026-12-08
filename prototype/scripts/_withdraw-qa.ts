// Withdraw ONE event this session built (title must start "QA TIE" or "QA IPA"): npx tsx scripts/_withdraw-qa.ts <company id> <event_groups.id>
import "dotenv/config";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openClientContext, PROCOL_TEST } from "../src/executor.js";
import { encodeId } from "../src/checks/procolIds.js";
const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);
const [cid, egid] = process.argv.slice(2).map(Number);
const [eg] = await query(`select id, ref_id, title, status from event_groups where id = $1 and company_id = $2`, [egid, cid]);
if (!eg || !/^QA (TIE|IPA) /.test(String(eg.title))) throw new Error(`event ${egid} is not a QA TIE / QA IPA event of ${cid}`);
const c: any = await openClientContext(cid);
try {
  const r = await c.ctx.buyerApi.attempt("PATCH", `/event_groups/${encodeId(egid)}`, { body: { status: "withdrawn", withdraw_remark: { remarks: "QA feature pack — withdrawn at clean-up", attachments: [] } } });
  console.log(`${eg.ref_id} "${eg.title}": ${r?.status} ${r?.ok ? r?.data?.status : `${r?.errorCode ?? ""} ${String(r?.errorMessage ?? "").slice(0, 160)}`}`);
} finally { await c.dispose?.().catch(() => {}); }
process.exit(0);
