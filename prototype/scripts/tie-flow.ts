/**
 * The ONE QA approval workflow the tie-ranking run may own on DLF Hospitality (Animesh's yes, 7 Dec 2026):
 * "QA_Platform TIE rank rule" — Bid Selection (close_trade) with Auction Rank (bid_rank) above 1, approver shivlok dubey
 * procol (the dev's test approver, also okayed), initiators = Testing team members.
 *
 *   npx tsx scripts/tie-flow.ts conditions            what a Bid Selection workflow may be conditioned on
 *   npx tsx scripts/tie-flow.ts create [--min 2 --max 99]
 *   npx tsx scripts/tie-flow.ts list                  QA_Platform TIE workflows that exist
 *   npx tsx scripts/tie-flow.ts delete                deletes ONLY workflows named "QA_Platform TIE…"
 */
import "dotenv/config";
import { openClientContext } from "../src/executor.js";
import { encodeId } from "../src/checks/procolIds.js";

const NAME = "QA_Platform TIE rank rule";
const TEAM = 133721; // DLF "Testing team" — Procol Support and Shivlok are its members
const SHIVLOK = 28151;
const args = process.argv.slice(2);
const cmd = args[0] ?? "list";
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const client: any = await openClientContext(43386);
const api = client.ctx.buyerApi;
const call = async (method: string, path: string, body?: unknown) => {
  const r = await api.attempt(method, path, body === undefined ? {} : { body });
  return { status: r?.status, ok: !!r?.ok, data: r?.data, err: `${r?.errorCode ?? ""} ${String(r?.errorMessage ?? "")}`.trim() };
};
const mine = async () => {
  const out: any[] = [];
  for (const type of ["team", "company", "user"]) {
    for (let page = 1; page <= 5; page++) {
      const r = await call("GET", `/approval_workflow/approval_flows?page=${page}&initiator_type=${type}`);
      const rows: any[] = r.data?.approval_flows ?? [];
      out.push(...rows.filter((f) => String(f.name ?? "").startsWith("QA_Platform TIE")));
      if (rows.length < 10) break;
    }
  }
  return [...new Map(out.map((f) => [f.uuid, f])).values()];
};
try {
  if (cmd === "conditions") {
    for (const q of ["", "?approval_type=close_trade"]) {
      const r = await call("GET", `/approval_workflow/approval_flows/conditions${q}`);
      const rows: any[] = Array.isArray(r.data) ? r.data : r.data?.conditions ?? [];
      console.log(`conditions${q}: ${r.status} ${r.err}`);
      for (const c of rows) console.log("  ", JSON.stringify({ key: c.key, name: c.name, type: c.condition_type ?? c.type, approval_types: c.approval_types ?? c.item_type, values: (c.values ?? c.options ?? []).slice?.(0, 4) }));
    }
  } else if (cmd === "create") {
    const existing = await mine();
    if (existing.length) throw new Error(`already exists: ${existing.map((f) => f.name).join(", ")}`);
    const body = {
      approval_flows: [{
        name: NAME, approval_type: "close_trade",
        config: { stop_expiry_in_approval: true },
        initiators: [{ type: "team", role: "member", uuid: encodeId(TEAM), name: "Testing team" }],
        conditions: [{ key: "bid_rank", values: [Number(arg("min") ?? 2), Number(arg("max") ?? 99)] }],
        steps: [{ name: "Step 1", order: 0, expires_in: 86400, config: { no_of_approvals_required: false }, approvers: [{ type: "user", uuid: encodeId(SHIVLOK) }] }],
      }],
    };
    const r = await call("POST", "/approval_workflow/approval_flows/create_approval_flows", body);
    console.log(`create: ${r.status} ${r.err} ${JSON.stringify(r.data).slice(0, 400)}`);
    const u = r.data?.[0]?.uuid;
    if (u) console.log(`read back: ${JSON.stringify((await call("GET", `/approval_workflow/approval_flows/${u}`)).data).slice(0, 900)}`);
  } else if (cmd === "update") {
    // change only the Auction Rank range of the QA rule (values are [min, max) — the upper end is exclusive)
    const [f] = await mine();
    if (!f) throw new Error("no QA_Platform TIE workflow");
    const full = (await call("GET", `/approval_workflow/approval_flows/${f.uuid}`)).data;
    const flow = full?.approval_flow ?? full;
    const cond = (flow.conditions ?? []).find((c: any) => c.key === "bid_rank");
    const body = {
      approval_flows: [{
        uuid: f.uuid, name: NAME, approval_type: "close_trade", config: { stop_expiry_in_approval: true },
        initiators: [{ type: "team", role: "member", uuid: encodeId(TEAM), name: "Testing team" }],
        conditions: [{ key: "bid_rank", uuid: cond?.uuid, values: [Number(arg("min") ?? 1), Number(arg("max") ?? 2)] }],
        steps: (flow.steps ?? []).map((s: any, i: number) => ({ uuid: s.uuid, name: s.name, order: i, expires_in: s.expires_in ?? 86400, config: { no_of_approvals_required: false }, approvers: [{ type: "user", uuid: encodeId(SHIVLOK) }] })),
      }],
    };
    const r = await call("PATCH", "/approval_workflow/approval_flows/update_approval_flows", body);
    console.log(`update: ${r.status} ${r.err} ${JSON.stringify(r.data).slice(0, 300)}`);
  } else if (cmd === "list") {
    for (const f of await mine()) console.log(f.uuid, f.name, f.approval_type, JSON.stringify(f.conditions ?? "").slice(0, 200));
  } else if (cmd === "withdraw") {
    // withdraw the pending requests this QA workflow raised (bid selections on QA TIE events only)
    const { join } = await import("node:path");
    const { pathToFileURL } = await import("node:url");
    const { PROCOL_TEST } = await import("../src/executor.js");
    const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);
    const reqs: any[] = await query(
      `select ar.id from approval_requests ar join approval_flows af on af.id = ar.approval_flow_id
        where af.name like 'QA_Platform TIE%' and af.company_id = 43386 and ar.status = 1`,
      [],
    );
    for (const q of reqs) {
      const w = await call("POST", `/approval_workflow/approval_requests/${encodeId(Number(q.id))}/withdraw_approval`, { remarks: "QA tie test - clean-up", attachments: [] });
      console.log("withdrew request", q.id, w.status, w.err);
    }
  } else if (cmd === "delete") {
    const v = await mine();
    console.log(`will delete ${v.length}: ${v.map((f) => f.name).join(", ")}`);
    for (const f of v) {
      if (!String(f.name).startsWith("QA_Platform TIE")) continue;
      // the action reads params[:ids] (uuids decoded); a DELETE body is not always read, so the query string carries it too
      const q = `uuids[]=${encodeURIComponent(f.uuid)}`;
      const d = await call("DELETE", `/approval_workflow/approval_flows/delete_approval_flows?${q}`, { uuids: [f.uuid] });
      console.log("deleted", f.uuid, d.status, d.err);
    }
  }
} finally {
  await client.dispose?.().catch(() => {});
}
process.exit(0);
