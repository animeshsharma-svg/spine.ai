/**
 * Stage-based tie ranking (#18139) — withdraw a submitted proposal on a QA TIE project, as the proposal page's
 * ⋮ → Withdraw Proposal does (POST /approval_workflow/approval_requests/:uuid/withdraw_approval). Refuses anything
 * that is not a "QA TIE" project. Also used at clean-up.
 *
 *   npx tsx scripts/tie-withdraw.ts --proposal <proposals.id> [--company 43386]
 */
import "dotenv/config";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { openClientContext, PROCOL_TEST } from "../src/executor.js";
import { encodeId } from "../src/checks/procolIds.js";
const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);

const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const proposalId = Number(arg("proposal"));
const company = Number(arg("company") ?? 43386);
const [p] = await query(
  `select p.id, p.status, eg.title from proposals p join event_groups eg on eg.id = p.item_id and p.item_type = 'EventGroup'
    where p.id = $1 and eg.company_id = $2`,
  [proposalId, company],
);
if (!p || !/^QA TIE /.test(String(p.title))) throw new Error(`proposal ${proposalId} is not on a QA TIE project of ${company}`);
const [ar] = await query(`select id, status from approval_requests where resource_type = 'Proposal' and resource_id = $1 order by id desc limit 1`, [proposalId]);
if (!ar) throw new Error(`proposal ${proposalId} (status ${p.status}) has no approval request — nothing to withdraw`);
const client: any = await openClientContext(company);
try {
  const r = await client.ctx.buyerApi.attempt("POST", `/approval_workflow/approval_requests/${encodeId(Number(ar.id))}/withdraw_approval`, {
    body: { remarks: "QA tie test - withdraw", attachments: [] },
  });
  console.log(`withdraw proposal ${proposalId} (${p.title}): ${r?.status} ${r?.ok ? "" : `${r?.errorCode ?? ""} ${String(r?.errorMessage ?? "").slice(0, 160)}`}`);
} finally {
  await client.dispose?.().catch(() => {});
}
process.exit(0);
