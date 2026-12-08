/**
 * In-Principle Approval — server-side checks a screen cannot reach (19 Nov 2026, Amity 55379). Never prints a token.
 *
 *   npx tsx scripts/ipa-probe.ts stale  --eg <uuid> --flow "QA_Platform IPA 2-step"
 *       IPA-SUB-004/005: the request an OLD browser tab sends (Submit on a pop-up opened before the state changed).
 *       Expected: refused with 2029 "In-principle approval is not allowed: <reason>". Nothing is created when refused.
 *   npx tsx scripts/ipa-probe.ts vendor --eg <uuid> --req <approval request uuid> --vendor <qa vendor email>
 *       IPA-PRM-003 / SUP-001: what a vendor's own session gets for the buyer's approval page and the project
 *       (read-only GETs) — no access expected, and no In-Principle / price-recovery fields in the project.
 */
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { openClientContext, PROCOL_TEST } from "../src/executor.js";

const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const company = Number(arg("company") ?? 55379);
const cmd = args[0];

const c: any = await openClientContext(company);
const api = c.ctx.buyerApi;
try {
  if (cmd === "stale") {
    const eg = arg("eg")!;
    const flows = await api.attempt("GET", `/approval_workflow/approval_flows?page=1&initiator_type=company`);
    const rows: any[] = flows.data?.approval_flows ?? flows.data?.data ?? (Array.isArray(flows.data) ? flows.data : []);
    const flow = rows.find((f) => f?.name === (arg("flow") ?? "QA_Platform IPA 2-step"));
    if (!flow) throw new Error(`no workflow ${arg("flow")}`);
    const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);
    const [f] = await query(`select id from approval_flows where name = $1 and company_id = $2 and status = 1 order by id desc limit 1`, [flow.name, company]);
    const before = await query(`select count(*)::int n from approval_requests where resource_type = 'EventGroup' and resource_id = (select id from event_groups where id = $1)`, [Number(arg("egid"))]).catch(() => [{ n: "?" }]);
    const r = await api.attempt("POST", `/event_groups/${eg}/in_principle_approval`, { body: { approval_flow_id: f.id, remarks: "QA stale-tab check (IPA-SUB-004/005) — must be refused" } });
    console.log(`stale submit on ${eg}: HTTP ${r.status} ${r.ok ? "ACCEPTED (a second approval was created!)" : `refused — ${r.errorCode ?? ""} "${r.errorMessage ?? JSON.stringify(r.data).slice(0, 200)}"`}; requests before: ${before[0]?.n}`);
  } else if (cmd === "vendor") {
    const [{ authenticate }, { CONFIG }, { ApiClient }] = await Promise.all([
      import(pathToFileURL(join(PROCOL_TEST, "src", "auth/login.ts")).href),
      import(pathToFileURL(join(PROCOL_TEST, "src", "config.ts")).href),
      import(pathToFileURL(join(PROCOL_TEST, "src", "api/client.ts")).href),
    ]);
    const email = arg("vendor")!;
    if (!/^qa_.*@example\.com$/.test(email)) throw new Error("only a QA test vendor (qa_…@example.com)");
    const login = await authenticate({ ...CONFIG.identities.vendor, email, tenantCompanyId: company });
    const v = await ApiClient.create(login, { baseURL: login.baseURL, appVersion: login.appVersion, identity: "vendor", companyId: company });
    const page = await v.attempt("GET", `/in_principle_approvals/${arg("req")}`);
    console.log(`vendor ${email} → GET the buyer's approval page data: HTTP ${page.status} ${page.ok ? `ALLOWED — keys ${Object.keys(page.data ?? {}).join(", ")}` : `refused — ${page.errorCode ?? ""} "${page.errorMessage ?? ""}"`}`);
    const proj = await v.attempt("GET", `/event_groups/${arg("eg")}`);
    const text = JSON.stringify(proj.data ?? {});
    const leaks = ["in_principle", "price_recovery", "approved_value", "is_locked", "locked_by_stage", "approval_value", "approval_status"].filter((k) => text.includes(k));
    console.log(`vendor ${email} → GET the project: HTTP ${proj.status}; In-Principle words in the reply: ${leaks.length ? leaks.join(", ") : "none"}`);
    await v.dispose?.().catch(() => {});
  } else {
    console.log("usage: ipa-probe.ts stale|vendor …");
  }
} finally {
  await c.dispose().catch(() => {});
}
process.exit(0);
