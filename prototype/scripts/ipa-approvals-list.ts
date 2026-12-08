/**
 * READ ONLY: the Approvals list the buyer sees (GET /approval_workflow/approval_requests) — for each In-Principle row,
 * the value the "Proposal Value" column shows (pr_misc_data.total_proposal_value). Prints titles and amounts only.
 *
 *   npx tsx scripts/ipa-approvals-list.ts --company 55379 [--query "tab=initiated_by_me"]
 */
import { openClientContext } from "../src/executor.js";

const args = process.argv.slice(2);
const company = Number(args[args.indexOf("--company") + 1] ?? 55379);
const q = args.includes("--query") ? args[args.indexOf("--query") + 1] : "";
const c: any = await openClientContext(company);
try {
  const r = await c.ctx.buyerApi.attempt("GET", `/approval_workflow/approval_requests${q ? `?${q}` : ""}`);
  const a = r.data?.approvals ?? r.data; const rows: any[] = Array.isArray(a) ? a : a?.data ?? a?.approval_requests ?? a?.records ?? [];
  if (r.status >= 400) console.log("answer:", JSON.stringify(r.data?.error ?? r.data).slice(0, 300));
  console.log(`HTTP ${r.status}, ${rows.length} row(s); top-level keys: ${Object.keys(r.data ?? {}).slice(0, 12).join(", ")}`);
  if (rows[0]) console.log(`row keys: ${Object.keys(rows[0]).slice(0, 40).join(", ")}`);
  for (const x of rows) {
    const type = x.approval_key_attribute ?? x.request_type ?? "";
    const misc = x.resource_misc_data ?? x.pr_misc_data ?? {};
    console.log(`  ${String(x.event_title ?? x.event_name ?? "").slice(0, 60)} | ${type} | value=${misc.total_proposal_value ?? "(none)"}`);
  }
} finally {
  await c.close?.().catch(() => {});
}
process.exit(0);
