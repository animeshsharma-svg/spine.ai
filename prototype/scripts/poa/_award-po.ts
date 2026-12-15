// PO amendment retest (M3M NOIDA, 10 Dec 2026): finish OUR event into a PO through the buyer API, because the screen
// pages were timing out on UAT. award (proposal → add_response → submit) → approve the award → wait for the PO's order
// → [Update PO Status] → Submit PO on the PO page record → approve the PO workflow. Prints READY <order> <PO number>.
//   npx tsx scripts/poa/_award-po.ts <event group id> <vendor company id> <qty per line> [--lines 0,1] [--no-confirm] [--no-submit]
// Only events made in this run (above the 10 Dec baseline 103919) and QA vendors.
import "dotenv/config";
import { config as loadEnv } from "dotenv";
import pg from "pg";
import { execFileSync } from "node:child_process";
loadEnv({ path: "/Users/animesh/Desktop/procol/procol-ui-tests/.env", override: false });
import { openClientContext } from "../../src/executor.js";
import { encodeProcolId as enc } from "../../src/checks/biddingMatrix.js";
const argv = process.argv.slice(2);
const flag = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv.splice(i, 2)[1] : undefined; };
const linesArg = flag("--lines"); const noConfirm = argv.includes("--no-confirm"); const noSubmit = argv.includes("--no-submit");
const [egArg, vcArg, qtyArg] = argv.filter((a) => !a.startsWith("--"));
const eg = Number(egArg), vc = Number(vcArg), qty = Number(qtyArg);
const say = (...a: any[]) => console.log(`[${new Date().toTimeString().slice(0, 8)}]`, ...a);
if (!(eg > 103919)) { say("REFUSED: event not from this run"); process.exit(1); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, options: "-c default_transaction_read_only=on" });
await db.connect();
const ev = (await db.query(`select id, ref_id, company_id from event_groups where id=$1`, [eg])).rows[0];
if (!ev || Number(ev.company_id) !== 43569) { say("REFUSED: not an M3M event"); process.exit(1); }
const qa = (await db.query(`select count(*)::int n from companies where id=$1 and name ilike 'QA_Platform%'`, [vc])).rows[0].n;
if (!qa) { say("REFUSED: not a QA vendor"); process.exit(1); }
let lines = (await db.query(`select id from event_group_line_items where event_group_id=$1 and status=1 order by serial_number, id`, [eg])).rows.map((r: any) => Number(r.id));
if (linesArg) lines = linesArg.split(",").map((i) => lines[Number(i)]);
const c: any = await openClientContext(43569);
const api = c.ctx.buyerApi;
const ok = (r: any) => (r.ok ? "OK" : `HTTP ${r.status} ${r.code ?? ""} ${(r.message ?? "").slice(0, 200)}`);
const p = await api.raw("POST", "/proposal", { body: { event_group_uuid: enc(eg) } });
const prop = (p.data as any)?.uuid; say(`${ev.ref_id}: proposal`, ok(p), prop ?? "");
if (!prop) process.exit(1);
const ar = await api.raw("POST", `/proposal/${prop}/add_response`, { body: { responses: { [enc(vc)]: { action: "add", egli_data: Object.fromEntries(lines.map((l) => [enc(l), { awarded_quantity: qty }])) } } } });
say(`award ${lines.length} line(s) × ${qty} to company ${vc}:`, ok(ar));
const fl = await api.raw("GET", `/proposal/${prop}/approval_workflows`);
const flows: any[] = Array.isArray(fl.data) ? (fl.data as any[]) : ((fl.data as any)?.approval_workflows ?? []);
const remarks = { root: { children: [{ children: [{ detail: 0, format: 0, mode: "normal", style: "", text: "QA POA-TI retest set-up award (test data)", type: "text", version: 1 }], direction: "ltr", format: "", indent: 0, type: "paragraph", version: 1, textFormat: 0, textStyle: "" }], direction: "ltr", format: "", indent: 0, type: "root", version: 1 } };
const sub = await api.raw("POST", `/proposal/${prop}/submit`, { body: { approval_flow_uuid: flows[0]?.uuid, attachments: [], remarks, step_uuid_vs_user_uuid: {} } });
say("submit proposal:", ok(sub), `(flow ${flows[0]?.name ?? "none"})`);
// approvals are matched ONLY by the resource's own uuid (task.item_uuid) — never by text (10 Dec 2026 incident)
const approveFor = async (needle: string, max = 4) => {
  for (let i = 0; i < max; i++) {
    const pend = await api.raw("GET", `/approval_workflow/approval_requests/get_pending_approvals`);
    const list: any[] = (pend.data as any)?.pending_tasks ?? [];
    const t = list.find((x) => x.item_uuid === needle);
    if (!t) return i;
    const r = await api.raw("POST", "/approval_workflow/approval_requests/resolve_approval", { body: { approver_uuid: t.uuid, resolution: "accepted", remarks: "QA POA-TI retest: approved (test data)", attachments: [] } });
    say(`  approve ${t.title ?? "step"}:`, ok(r));
    await new Promise((s) => setTimeout(s, 5000));
  }
  return max;
};
await new Promise((s) => setTimeout(s, 4000));
say("award approvals done:", await approveFor(String(prop)));
let order: any;
for (let i = 0; i < 24 && !order; i++) {
  order = (await db.query(`select o.id, o.invoice_no, o.purchase_order_status, o.status from orders o join trade_requests tr on tr.id=o.trade_request_id where tr.event_group_id=$1 and o.seller_company_id=$2 order by o.id desc limit 1`, [eg, vc])).rows[0];
  if (!order) await new Promise((s) => setTimeout(s, 10000));
}
if (!order) { say("FAILED: no order after the award"); process.exit(1); }
say(`order ${order.id} (sourcing order ${order.invoice_no}), PO status ${order.purchase_order_status}`);
const run = (args: string[]) => execFileSync("npx", ["tsx", ...args], { cwd: "/Users/animesh/Desktop/procol-rca-wt/prototype", encoding: "utf8" }).trim().split("\n").slice(-1)[0];
if (noConfirm) { say(`AWARDED ${order.id} ${ev.ref_id} (not confirmed)`); process.exit(0); }
say(run(["scripts/poa/po-confirm.ts", "43569", String(order.id)]));
const o = await api.raw("GET", `/orders/${enc(Number(order.id))}`);
const fr = ((o.data as any)?.meta_data ?? (o.data as any)?.order?.meta_data ?? {})?.flexi_details?.flexi_response_uuid;
const po = fr ? JSON.stringify((await api.raw("GET", `/fx_responses/${fr}`)).data ?? {}).match(/"title":"(PO\/\d{4}\/\d+)"/)?.[1] : undefined;
say(`PO page record ${fr ?? "?"} = ${po ?? "?"}`);
if (!noSubmit && fr) {
  const s = await api.raw("PATCH", `/fx_responses/${fr}`, { body: { datasource_uuid: "ZFpEWk4=", responses: [{ field_uuid: "ZFFkRFpk", value: 2 }] } });
  say("Submit PO:", ok(s));
  await new Promise((s2) => setTimeout(s2, 5000));
  if (fr) say("PO approvals done:", await approveFor(String(fr), 3));
}
say(`READY ${order.id} ${po ?? "?"} ${ev.ref_id}`);
await db.end(); await c.dispose(); process.exit(0);
