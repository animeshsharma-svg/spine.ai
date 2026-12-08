/**
 * Stage-based tie ranking (#18139) row 16 — the approver's pending tasks (the list the mobile app shows), read as the
 * approver "shivlok dubey procol" (user 28151, the dev's test approver, okayed 7 Dec 2026) with his newest console
 * session from the database. Prints only each Bid task's event, vendor and rank. Never prints a token. Read-only.
 *
 *   npx tsx scripts/tie-pending.ts [--raw]
 */
import "dotenv/config";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PROCOL_TEST } from "../src/executor.js";
const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);
const { clientFromSession } = await import(pathToFileURL(join(PROCOL_TEST, "src", "auth/sessionAuth.ts")).href);

const APPROVER = 28151;
const [s] = await query(
  `select s.access_token, s.app_version from sessions s join users u on u.id = s.user_id
    where u.id = $1 and s.status = 1 and s.access_token is not null and s.app_version like '9.4%' and u.status = 1
    order by s.created_at desc limit 1`,
  [APPROVER],
);
if (!s) throw new Error("no console session for the approver — open the approvals screen as him once (act_as approver)");
const api: any = await clientFromSession({ sessionAccessToken: s.access_token } as any, { app: "console" });
const r = await api.attempt("GET", "/approval_workflow/approval_requests/get_pending_approvals", {});
console.log(`pending tasks: ${r?.status}`);
const tasks: any[] = r?.data?.pending_tasks ?? r?.data?.data?.pending_tasks ?? [];
for (const t of tasks) {
  const d = t.data ?? t;
  const tr = d.trade_request ?? {};
  if (args().includes("--raw")) console.log(JSON.stringify(t).slice(0, 1500));
  console.log(`  ${t.item_type ?? t.resource_type ?? "?"} · ${tr.ref_id ?? tr.title ?? t.event_name ?? ""} · vendor ${d.company_name ?? d.vendor_name ?? d.seller_company_name ?? "?"} · rank ${JSON.stringify(d.rank)} · price ${d.price ?? ""}`);
}
function args() {
  return process.argv.slice(2);
}
await api.dispose?.().catch(() => {});
process.exit(0);
