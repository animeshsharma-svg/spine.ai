// procol MCP server — the tools the Procol execution agents call (Claude Code, stdio).
// Started by .mcp.json with prototype's tsx:  <prototype>/node_modules/.bin/tsx <this file>
//
// Tools (all guarded — the rules of docs/Execution_Playbook_2026-12-12.md §3 live HERE, not in the prompt):
//   run_start        record the run's baseline ids (only records ABOVE it may be changed) + work folder
//   db_select        read-only SQL on the UAT database (SELECT / WITH only, read-only transaction, row cap)
//   procol_request   one buyer request as the company's live session (writes only on OUR records; approvals,
//                    settings, users, teams, hubs, workflows, templates, PO status are refused here)
//   vendor_request   one request as a QA vendor (qa_…@example.com) of a company; writes only on OUR rounds
//   approve_own      approve the pending steps of ONE record of ours, matched only by item_uuid
//   run_script       run an allow-listed helper script (builders, readers) with its own guards + ours
//   frontend_health  is the buyer console's front end loading at a usable speed?
//   ids              encode / decode Procol ids
//   ledger_append    one line per case attempt (the watcher reads these)
//   ledger_read      read the run ledger (optionally one case)
//   perm_*           permission-module tools (permissions.ts): sign in as any user, keys held, QA role changes with undo, probes
//   helper tools     (helpers.ts) qa_prospect, helper_signin, can_act, mail_search, mail_open, vendor_signup, vendor_form, vendor_form_read,
//                    start_onboarding, vendor_bulk_sheet, screen_snippet — agents/recipes/helpers for agents with no shell
// Nothing prints tokens. stdout is the MCP channel: every console.log is sent to stderr.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { unlinkSync } from "node:fs";

console.log = (...a: unknown[]) => console.error(...a);
console.info = (...a: unknown[]) => console.error(...a);

// paths from where this file lives (19 Dec 2026: they named Animesh's laptop, so the agent engine could not start on any other Mac)
const AGENTS = join(dirname(fileURLToPath(import.meta.url)), "..");
const PROTO = process.env.SPINE_PROTO ?? join(AGENTS, "../prototype");
const UI_MAIN = process.env.SPINE_UI_TESTS ?? join(AGENTS, "../procol-ui-tests");
const EVID = join(PROTO, "data/evidence");
process.chdir(PROTO);
const req = createRequire(join(PROTO, "package.json"));
req("dotenv").config({ path: join(PROTO, ".env") });
req("dotenv").config({ path: join(UI_MAIN, ".env"), override: false });
const pg = req("pg");

const { openClientContext } = await import(join(PROTO, "src/executor.ts"));
const { vendorClient } = await import(join(PROTO, "src/checks/matrixVendors.ts"));
const { encodeProcolId, decodeProcolId } = await import(join(PROTO, "src/checks/biddingMatrix.ts"));

// ---- companies we may change at all (reads are allowed everywhere we can sign in) ----
function approvedCompanies(): Set<number> {
  const s = new Set<number>([198678, 32461]);
  try { for (const a of JSON.parse(readFileSync(join(PROTO, "config/qa-workspaces.json"), "utf8")).approved ?? []) if (!a.readOnly) s.add(Number(a.companyId)); } catch { /* none */ }
  // the agents' own list: companies Animesh approved for test runs in chat (agents/approved-for-runs.json)
  try { for (const a of JSON.parse(readFileSync(join(AGENTS, "approved-for-runs.json"), "utf8")).approved ?? []) s.add(Number(a.companyId)); } catch { /* none */ }
  return s;
}

// ---- database ----
// naive timestamps (OID 1114) are UTC on this database: return them as ISO with a Z instead of parsing as local time (13 Dec: readings were 5:30 h early)
pg.types.setTypeParser(1114, (v: string) => v.replace(" ", "T") + "Z");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 2, options: "-c default_transaction_read_only=on -c statement_timeout=30000" });
async function q(sql: string, params: unknown[] = []): Promise<any[]> { return (await pool.query(sql, params)).rows; }

// ---- sessions (cached per company / vendor company) ----
const buyers = new Map<number, any>();
async function buyer(company: number) { if (!buyers.has(company)) buyers.set(company, await openClientContext(company)); return buyers.get(company).ctx.buyerApi; }
const vendors = new Map<string, any>();
async function vendor(company: number, vendorCompany: number) {
  const key = `${company}:${vendorCompany}`;
  if (!vendors.has(key)) {
    const email = (await q(`select u.email from users u join user_company_mappings m on m.user_id=u.id where m.company_id=$1 and u.email ~* '^qa_.*@example\\.com$' order by u.id limit 1`, [vendorCompany]))[0]?.email;
    if (!email) throw new Error(`company ${vendorCompany} has no QA vendor login (qa_…@example.com)`);
    const v = await vendorClient(company, email);
    if (!v.api) throw new Error(`vendor sign-in failed: ${v.error}`);
    vendors.set(key, v.api);
  }
  return vendors.get(key);
}

// ---- runs, baselines, ledger ----
const runDir = (run: string) => { if (!/^[a-z0-9][a-z0-9_-]{1,60}$/i.test(run)) throw new Error("run name: letters, digits, - and _ only"); const d = join(EVID, run, "work"); mkdirSync(d, { recursive: true }); return d; };
function baseline(run: string): any {
  const f = join(runDir(run), "baseline.json");
  if (!existsSync(f)) throw new Error(`run "${run}" has no baseline — call run_start first`);
  return JSON.parse(readFileSync(f, "utf8"));
}
const log = (run: string, kind: string, entry: object) => appendFileSync(join(runDir(run), `${kind}.jsonl`), JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");
const text = (v: unknown, max = 20000) => { const s = typeof v === "string" ? v : JSON.stringify(v, null, 1); return { content: [{ type: "text" as const, text: s.length > max ? s.slice(0, max) + `\n… (${s.length - max} more chars cut)` : s }] }; };
const fail = (msg: string) => ({ content: [{ type: "text" as const, text: `REFUSED: ${msg}` }], isError: true });

// ---- ownership: a record may be changed only if it is ours (above the run's baseline, same company) ----
const dec = (u: string) => { try { const n = Number(decodeProcolId(decodeURIComponent(u))); return Number.isFinite(n) && n > 0 ? n : null; } catch { return null; } };
async function owned(run: string, company: number, kind: string, id: number): Promise<string | null> {
  const b = baseline(run);
  const above = (max: number) => id > Number(max);
  switch (kind) {
    case "order": { const r = (await q(`select buyer_company_id c from orders where id=$1`, [id]))[0]; return r && Number(r.c) === company && above(b.maxOrder) ? null : `order ${id} is not ours (baseline ${b.maxOrder}, company ${r?.c})`; }
    case "event": { const r = (await q(`select company_id c from event_groups where id=$1`, [id]))[0]; return r && Number(r.c) === company && above(b.maxEventGroup) ? null : `event ${id} is not ours (baseline ${b.maxEventGroup})`; }
    case "trade": { const r = (await q(`select tr.event_group_id eg, eg.company_id c from trade_requests tr join event_groups eg on eg.id=tr.event_group_id where tr.id=$1`, [id]))[0]; return r && Number(r.c) === company && above(b.maxTrade) && Number(r.eg) > Number(b.maxEventGroup) ? null : `round ${id} is not ours (baseline ${b.maxTrade})`; }
    case "proposal": { const r = (await q(`select company_id c from proposals where id=$1`, [id]))[0]; return r && Number(r.c) === company && above(b.maxProposal) ? null : `proposal ${id} is not ours (baseline ${b.maxProposal})`; }
    case "fx": { const r = (await q(`select o.id from orders o where o.buyer_company_id=$1 and o.id > $2 and o.meta_data->'flexi_details'->>'flexi_response_uuid' = $3`, [company, b.maxOrder, encodeProcolId(id)]))[0]; return r || id > Number(b.maxFx ?? Infinity) ? null : `PO page record ${id} does not belong to an order of ours`; }
    case "bid": { const r = (await q(`select bt.trade_request_id t from bid_trades bt where bt.bid_id=$1 limit 1`, [id]))[0]; return r ? owned(run, company, "trade", Number(r.t)) : `bid ${id} not found`; }
  }
  return `unknown record kind ${kind}`;
}
// which ids a path / body names, by kind
function namedRecords(path: string, body: any): Array<[string, number]> {
  const out: Array<[string, number]> = [];
  const p = path.split("?")[0].split("/").filter(Boolean);
  const kindOf: Record<string, string> = { orders: "order", event_groups: "event", trade: "trade", proposal: "proposal", bids: "bid", fx_responses: "fx" };
  for (let i = 0; i < p.length - 1; i++) {
    const k = kindOf[p[i]]; if (!k) continue;
    const id = dec(p[i + 1]); if (id) out.push([k, id]);
  }
  if (p[0] === "flexi_response" && p[2]) { const id = dec(p[2]); if (id) out.push(["fx", id]); }
  const b = body ?? {};
  for (const [key, kind] of [["event_group_uuid", "event"], ["trade_request_uuid", "trade"], ["proposal_uuid", "proposal"]] as const) {
    const v = b[key] ?? b?.configurations?.[key]; const id = typeof v === "string" ? dec(v) : null; if (id) out.push([kind, id]);
  }
  return out;
}
// requests that never go through the generic tool
const NEVER = [
  [/approval_requests\/(resolve_approval|bulk_resolve)/, "approvals go through approve_own (matched by item_uuid only)"],
  [/custom_configuration|company_configurations|\/configurations\b/, "settings change only with Animesh's yes, compared first and restored (ask the lead)"],
  [/^\/?(v1\/)?(users|teams)\b|add_member|remove_member|\/users\//, "users and teams change only with Animesh's yes (lead: qa-users scripts)"],
  [/buyer_hubs/, "delivery locations are company-wide — ask the lead"],
  [/approval_flows|approval_workflow\/(approval_flows|flows)/, "approval workflows change only with Animesh's yes"],
  [/^\/?templates\b/, "templates change only on QA template copies, with the lead's yes"],
  [/update_po_status/, "Update PO Status goes through run_script po-confirm (unique-id guard)"],
  [/delete_pr_items|purchase_requests\/(hold|reject|close)/, "PR line changes only on SVC-DUMMY test PRs, through the lead"],
] as const;

const server = new McpServer({ name: "procol", version: "0.1.0" });
// every tool's handler, so fast_replay can call approve_own & co. the way the agent did (22 Dec 2026)
const HANDLERS = new Map<string, (a: any) => Promise<any>>();
{
  const reg = server.registerTool.bind(server) as any;
  (server as any).registerTool = (name: string, cfg: any, cb: any) => { HANDLERS.set(name, cb); return reg(name, cfg, cb); };
}

server.registerTool("run_start", {
  description: "Start (or resume) a run: records the baseline ids — max event group, order, round, proposal and PO page record id — BEFORE the first write. Only records above it can be changed by the other tools. Call once per run; calling again keeps the first baseline.",
  inputSchema: { run: z.string().describe("short run name, e.g. poa-retest-1212"), company_id: z.number().describe("the company the run tests") },
}, async ({ run, company_id }) => {
  const f = join(runDir(run), "baseline.json");
  if (existsSync(f)) return text({ kept: JSON.parse(readFileSync(f, "utf8")) });
  const m = async (t: string) => Number((await q(`select coalesce(max(id),0) m from ${t}`))[0].m);
  const b = { run, company_id, at: new Date().toISOString(), maxEventGroup: await m("event_groups"), maxOrder: await m("orders"), maxTrade: await m("trade_requests"), maxProposal: await m("proposals"), maxFx: await m("fx_responses") };
  writeFileSync(f, JSON.stringify(b, null, 1));
  return text({ created: b, work_folder: runDir(run) });
});

server.registerTool("db_select", {
  description: "Read-only SQL on the Procol UAT database (SELECT / WITH only; read-only transaction; 30 s timeout). Use $1… params. Returns rows as JSON (max_rows, default 200).",
  inputSchema: { sql: z.string(), params: z.array(z.any()).optional(), max_rows: z.number().optional() },
}, async ({ sql, params, max_rows }) => {
  const s = sql.trim().replace(/;\s*$/, "");
  if (!/^(select|with)\b/i.test(s) || /;/.test(s) || /\b(insert|update|delete|alter|drop|truncate|grant|create|copy)\b/i.test(s.replace(/'[^']*'/g, ""))) return fail("only one SELECT / WITH statement");
  try { const rows = await q(s, params ?? []); return text({ rows: rows.slice(0, max_rows ?? 200), total: rows.length }); } catch (e: any) { return fail(String(e.message)); }
});

server.registerTool("procol_request", {
  description: "One buyer request to the Procol API, exactly as the screen sends it, signed in with the company's named buyer's live session. GET is always allowed. Any other method needs `run` and may only touch records created in this run (above its baseline). Approvals, settings, users/teams, hubs, workflows, templates, PO status and PR line changes are refused here (dedicated tools or the lead). Paths are relative to the API root, e.g. /orders/<uuid>/sourcing_amendment.",
  inputSchema: { company_id: z.number(), method: z.enum(["GET", "POST", "PATCH", "PUT", "DELETE"]), path: z.string(), body: z.any().optional(), run: z.string().optional() },
}, async ({ company_id, method, path, body, run }) => {
  if (method !== "GET") {
    if (!run) return fail("writes need `run` (call run_start first)");
    if (!approvedCompanies().has(company_id)) return fail(`company ${company_id} is not approved for changes (prototype/config/qa-workspaces.json)`);
    for (const [re, why] of NEVER) if ((re as RegExp).test(path)) return fail(String(why));
    const creates = /^\/?(event_groups|trade\/template_input|proposal)\/?(\?|$)/.test(path);
    const named = namedRecords(path, body);
    if (!named.length && !creates) return fail("this write names no record of ours (event / round / order / proposal / PO page) — refused");
    for (const [kind, id] of named) { const why = await owned(run, company_id, kind, id); if (why) return fail(why); }
  }
  try {
    const api = await buyer(company_id);
    const r = await api.raw(method, path, body === undefined ? {} : { body });
    if (method !== "GET" && run) log(run, "calls", { company_id, method, path, status: r.status, code: r.code ?? null });
    return text({ status: r.status, ok: r.ok, code: r.code ?? null, message: r.message ?? null, data: r.data });
  } catch (e: any) { return fail(String(e?.message ?? e).split("\n")[0]); }
});

server.registerTool("vendor_request", {
  description: "One request as a QA vendor (the qa_…@example.com user of vendor_company_id) of company_id — what the vendor app / portal sends (open bid, price lines, submit, read a round). Non-GET needs `run` and must name a round / bid of ours.",
  inputSchema: { company_id: z.number(), vendor_company_id: z.number(), method: z.enum(["GET", "POST", "PATCH", "PUT"]), path: z.string(), body: z.any().optional(), run: z.string().optional() },
}, async ({ company_id, vendor_company_id, method, path, body, run }) => {
  if (method !== "GET") {
    if (!run) return fail("writes need `run`");
    const named = namedRecords(path, body).filter(([k]) => k === "trade" || k === "bid");
    if (!named.length) return fail("a vendor write must name a round (trade_request_uuid / /trade/<uuid>) or a bid of ours");
    for (const [kind, id] of named) { const why = await owned(run, company_id, kind, id); if (why) return fail(why); }
  }
  try {
    const api = await vendor(company_id, vendor_company_id);
    const r = await api.raw(method, path, body === undefined ? {} : { body });
    if (method !== "GET" && run) log(run, "calls", { company_id, vendor_company_id, method, path, status: r.status, code: r.code ?? null });
    return text({ status: r.status, ok: r.ok, code: r.code ?? null, message: r.message ?? null, data: r.data });
  } catch (e: any) { return fail(String(e?.message ?? e).split("\n")[0]); }
});

server.registerTool("approve_own", {
  description: "Approve the pending approval steps of ONE record of ours (an award proposal or a PO page record), matched ONLY by the task's item_uuid. Refuses records not created in this run. `concurrent: true` sends the approval twice at the same moment (race cases).",
  inputSchema: { company_id: z.number(), item_uuid: z.string(), run: z.string(), max_steps: z.number().optional(), concurrent: z.boolean().optional(), remark: z.string().optional() },
}, async ({ company_id, item_uuid, run, max_steps, concurrent, remark }) => {
  const id = dec(item_uuid); if (!id) return fail("item_uuid does not decode");
  const asProposal = await owned(run, company_id, "proposal", id);
  const asFx = asProposal ? await owned(run, company_id, "fx", id) : null;
  if (asProposal && asFx) return fail(`${item_uuid} is neither a proposal nor a PO page record of ours`);
  const api = await buyer(company_id); const done: string[] = [];
  for (let i = 0; i < (max_steps ?? 3); i++) {
    const pend = await api.raw("GET", "/approval_workflow/approval_requests/get_pending_approvals");
    const t = ((pend.data as any)?.pending_tasks ?? []).find((x: any) => x.item_uuid === item_uuid);
    if (!t) { done.push(`step ${i + 1}: nothing pending`); break; }
    const body = { approver_uuid: t.uuid, resolution: "accepted", remarks: remark ?? `${run}: approved (test data)`, attachments: [] };
    const send = () => api.raw("POST", "/approval_workflow/approval_requests/resolve_approval", { body });
    const rs = concurrent && i === 0 ? await Promise.all([send(), send()]) : [await send()];
    done.push(`step ${i + 1} (${t.title ?? t.item_type}): ${rs.map((r: any) => `${r.status} ${r.code ?? ""} ${r.message ?? ""}`.trim()).join(" | ")}`);
    log(run, "calls", { company_id, approve: item_uuid, step: i + 1, statuses: rs.map((r: any) => r.status) });
    await new Promise((s) => setTimeout(s, 6000));
  }
  return text(done.join("\n"));
});

// helper scripts the agent may run — name → [cwd, file, kind of the first argument that names a record (checked)]
const SCRIPTS: Record<string, [string, string, ([string, number] | null)?]> = {
  "build-state": [PROTO, "scripts/poa/build-state.ts"], "prbuild": [PROTO, "scripts/poa/_prbuild.ts"], "cur": [PROTO, "scripts/poa/_cur.ts"],
  "boq": [PROTO, "scripts/poa/_boq.ts"], "ko": [PROTO, "scripts/poa/_ko.ts"],
  "vbid": [PROTO, "scripts/poa/_vbid.ts", ["trade", 0]], "vbidc": [PROTO, "scripts/poa/_vbidc.ts", ["trade", 0]],
  "extend": [PROTO, "scripts/poa/_extend.ts", ["trade", 0]], "award": [PROTO, "scripts/poa/award.ts", ["event-uuid", 0]],
  "award-po": [PROTO, "scripts/poa/_award-po.ts", ["event", 0]], "po-confirm": [PROTO, "scripts/poa/po-confirm.ts", ["order", 1]],
  "publish": [PROTO, "scripts/poa/_publish.ts", ["event", 0]], "reopen": [PROTO, "scripts/poa/_reopen.ts"],
  "amend": [PROTO, "scripts/poa/amend-api.ts", ["order", 1]], "amend2": [PROTO, "scripts/poa/_amend2.ts", ["order", 0]],
  "chk": [PROTO, "scripts/poa/_chk.ts"], "savedraft": [PROTO, "scripts/poa/_savedraft.ts", ["trade", 0]],
  "withdraw": [PROTO, "scripts/poa/_withdraw.ts", ["event", 0]], "clone": [PROTO, "scripts/poa/_clone.ts", ["event", 0]],
  "prq": [PROTO, "scripts/poa/_prq.ts"], "pr-search": [PROTO, "scripts/poa/_pr-search.ts"], "fxstate": [PROTO, "scripts/poa/_fxstate.ts"],
  "trdump": [PROTO, "scripts/poa/_trdump.ts"], "mqcs": [PROTO, "scripts/poa/_mqcs.ts"], "logs": [PROTO, "scripts/poa/_logs.ts"],
  "vtot": [PROTO, "scripts/poa/_vtot.ts"], "vview": [PROTO, "scripts/poa/_vview.ts"], "round": [PROTO, "scripts/poa/_round.ts"],
  "po-title": [PROTO, "scripts/poa/_po-title.ts"], "poa-do": [UI_MAIN, "scripts/poa/poa-do.ts"], "bug-shot": [UI_MAIN, "scripts/bug-shot.ts"],
  "browser-session": [UI_MAIN, "scripts/poa/browser-session.ts"],
};
const ENV_OK = ["ALL_LINES", "CUR", "ROWS", "ROW_INDEX", "SHORT", "SPINE_JOURNEY_FORCE", "QTY_OVERRIDE", "SET_QTY", "POA_GOTO_MS", "APPROVE_ONLY", "NO_CONFIRM", "TR_PATH", "POA_COMPANY", "POA_CONSOLE"];

server.registerTool("run_script", {
  description: `Run an allow-listed helper script (its usage is in the playbook §6). Names: ${Object.keys(SCRIPTS).join(", ")}. Scripts that change a record are checked against the run's baseline first. Returns exit code + the end of the output.`,
  inputSchema: { name: z.string(), args: z.array(z.string()).optional(), env: z.record(z.string(), z.string()).optional(), run: z.string(), timeout_s: z.number().optional() },
}, async ({ name, args, env, run, timeout_s }) => {
  const s = SCRIPTS[name]; if (!s) return fail(`unknown script ${name}`);
  const a = args ?? [];
  const company = Number(baseline(run).company_id);
  if (s[2]) {
    const [kind, idx] = s[2]; let v = a[idx]; let k = kind;
    if (kind === "event-uuid") { k = "event"; v = String(dec(v ?? "") ?? ""); }
    const id = Number(v); if (!id) return fail(`argument ${idx} must name the record (${k})`);
    const why = await owned(run, company, k, id); if (why) return fail(why);
  }
  for (const k of Object.keys(env ?? {})) if (!ENV_OK.includes(k)) return fail(`env ${k} not allowed`);
  const tsx = join(s[0], "node_modules/.bin/tsx");
  const child = spawn(existsSync(tsx) ? tsx : "npx", existsSync(tsx) ? [s[1], ...a] : ["tsx", s[1], ...a], { cwd: s[0], env: { ...process.env, ...(env ?? {}) } });
  let out = ""; child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
  const code: number = await new Promise((res) => { const t = setTimeout(() => { child.kill("SIGTERM"); res(-1); }, Math.min(timeout_s ?? 600, 1800) * 1000); child.on("close", (c) => { clearTimeout(t); res(c ?? 0); }); });
  log(run, "scripts", { name, args: a, code });
  return text(`exit ${code}${code === -1 ? " (timed out)" : ""}\n${out.slice(-8000)}`);
});


// ---- browser sign-in without typing anything: reuse live sessions, write them into the shared storage-state file ----
const AUTH_FILE = join(UI_MAIN, ".auth/browser-session.json");
const STAFF_SESSION_FILE = join(UI_MAIN, ".auth/staff-session.json");
function mergeOrigin(origin: string, localStorage: Array<{ name: string; value: string }>) {
  let state: any = { cookies: [], origins: [] };
  try { state = JSON.parse(readFileSync(AUTH_FILE, "utf8")); } catch { /* fresh */ }
  state.origins = (state.origins ?? []).filter((o: any) => o.origin !== origin);
  state.origins.push({ origin, localStorage });
  mkdirSync(dirname(AUTH_FILE), { recursive: true });
  writeFileSync(AUTH_FILE, JSON.stringify(state), { mode: 0o600 });
}
function spawnScript(cwd: string, file: string, args: string[], timeoutMs = 120000): Promise<{ code: number; out: string }> {
  const tsx = join(cwd, "node_modules/.bin/tsx");
  const child = spawn(existsSync(tsx) ? tsx : "npx", existsSync(tsx) ? [file, ...args] : ["tsx", file, ...args], { cwd, env: process.env });
  let out = ""; child.stdout.on("data", (d) => (out += d)); child.stderr.on("data", (d) => (out += d));
  return new Promise((res) => { const t = setTimeout(() => { child.kill("SIGTERM"); res({ code: -1, out }); }, timeoutMs); child.on("close", (c) => { clearTimeout(t); res({ code: c ?? 0, out }); }); });
}
/** the company's own buyer site, when it is tested somewhere other than cpanel (procol-ui-tests/.plans/company-sites.json) */
function companySite(company: number): string | null {
  try { const u = JSON.parse(readFileSync(join(UI_MAIN, ".plans/company-sites.json"), "utf8"))?.[String(company)]?.appUrl; return u ? new URL(String(u)).origin : null; } catch { return null; }
}
/** the backend the company's vendor portal must use (company-sites.json "vendorApi"), when it is not the default */
function companyVendorApi(company: number): string | null {
  try { const u = JSON.parse(readFileSync(join(UI_MAIN, ".plans/company-sites.json"), "utf8"))?.[String(company)]?.vendorApi; return u ? String(u) : null; } catch { return null; }
}
server.registerTool("browser_signin", {
  description: "Sign the browser in WITHOUT typing anything: reuses a live session (buyer = the named user's console session from the DB, as browser-session.ts; vendor = a QA vendor's own sign-in, as _vsession.ts; staff = the newest live Procol-employee console session, which Animesh signs into https://console.ag-ri.in with himself) and writes it into the shared storage-state file for that app's origin (https://cpanel.ag-ri.in, https://quotes.ag-ri.in or https://console.ag-ri.in; one file holds all). Then load it into the running browser with browser_set_storage_state(filename = the returned file) — the browser servers run with --caps storage. Approved companies and named buyer users only; QA vendors (qa_…@example.com), or a real vendor listed for the company in agents/approved-vendors.json (pass vendor_company); nothing secret is printed. Vendor sign-ins also keep a small session file for run_script poa-do --vendor; staff keeps one for config_switch (the hidden-config route).",
  inputSchema: { app: z.enum(["buyer", "vendor", "staff"]), company: z.number(), user: z.number().optional(), vendor_company: z.number().optional(), qa_vendor_email: z.string().optional() },
}, async ({ app, company, user, vendor_company, qa_vendor_email }) => {
  if (!approvedCompanies().has(company)) return fail(`company ${company} is not approved for runs (agents/approved-for-runs.json / qa-workspaces.json)`);
  if (app === "staff") {
    const clientUuid = encodeProcolId(company);
    const tmp = join(UI_MAIN, `.auth/tmp-staff-${company}.json`);
    const r = await spawnScript(UI_MAIN, "scripts/poa/_ssession.ts", [String(company), clientUuid, tmp, STAFF_SESSION_FILE]);
    if (r.code !== 0 || !existsSync(tmp)) {
      const last = r.out.trim().split("\n").pop() ?? "";
      return fail(`no staff session: ${last} — Animesh signs into https://console.ag-ri.in himself (never typed by an agent); then call this again`);
    }
    const st = JSON.parse(readFileSync(tmp, "utf8")); unlinkSync(tmp);
    for (const o of st.origins ?? []) mergeOrigin(o.origin, o.localStorage);
    const who = r.out.match(/staff session written for ([^(]+)/)?.[1]?.trim() ?? "staff";
    const notEmp = /Procol employee: NO/.test(r.out);
    return text(`staff session added for ${who} (origin https://console.ag-ri.in, viewing company ${company})${notEmp ? " — WARNING: this account is NOT a Procol employee; it cannot change hidden configs" : ""}\nfile: ${AUTH_FILE}\nstaff session: ${STAFF_SESSION_FILE}\nnext: browser_set_storage_state({ filename: "${AUTH_FILE}" }); switch hidden configs with config_switch.`);
  }
  if (app === "buyer") {
    if (!user) return fail("buyer sign-in needs `user` (the buyer user id, e.g. M3M 20454)");
    const tmp = join(UI_MAIN, `.auth/tmp-buyer-${company}-${user}.json`);
    const r = await spawnScript(UI_MAIN, "scripts/poa/browser-session.ts", [String(company), String(user), tmp]);
    if (r.code !== 0 || !existsSync(tmp)) return fail(`no usable session: ${r.out.trim().split("\n").pop() ?? ""} — the user must sign in to the console once on any device (never typed by an agent)`);
    const st = JSON.parse(readFileSync(tmp, "utf8")); unlinkSync(tmp);
    for (const o of st.origins ?? []) mergeOrigin(o.origin, o.localStorage);
    // a company tested on its own site for a while (KFIN on a preview frontend, procol-ui-tests/.plans/company-sites.json):
    // the same sign-in goes onto that origin too, so the agent opens the company's real site already signed in
    const site = companySite(company);
    if (site) { const cp = (st.origins ?? []).find((o: any) => /cpanel\.ag-ri\.in/.test(o.origin)) ?? (st.origins ?? [])[0]; if (cp) mergeOrigin(site, cp.localStorage); }
    const who = r.out.match(/browser session written for ([^→]+)/)?.[1]?.trim() ?? "buyer";
    return text(`buyer session added for ${who} (origin https://cpanel.ag-ri.in${site ? ` and ${site} — this company's app is THERE, open that site, not cpanel` : ""})\nfile: ${AUTH_FILE}\nnext: browser_set_storage_state({ filename: "${AUTH_FILE}" }) in the browser server, then navigate.`);
  }
  let email = qa_vendor_email ?? "";
  if (!email && vendor_company) email = (await q(`select u.email from users u join user_company_mappings m on m.user_id=u.id where m.company_id=$1 and u.email ~* '^qa_.*@example\\.com$' order by u.id limit 1`, [vendor_company]))[0]?.email ?? "";
  // a real vendor: only one agents/approved-vendors.json lists for this buyer (19 Dec 2026, Aanya: real vendors every run)
  const real = (() => { try { return (JSON.parse(readFileSync(join(AGENTS, "approved-vendors.json"), "utf8")).approved ?? []).filter((a: any) => Number(a.buyer) === company); } catch { return []; } })();
  if (!email && vendor_company) email = real.find((a: any) => Number(a.vendorCompany) === vendor_company)?.email ?? "";
  const isReal = real.some((a: any) => String(a.email).toLowerCase() === email.toLowerCase());
  if (!/^qa_[a-z0-9_.-]+@example\.com$/i.test(email) && !isReal) return fail(`vendor sign-in needs a QA vendor (qa_…@example.com) or a real vendor listed for company ${company} in agents/approved-vendors.json${real.length ? ` (listed: ${real.map((a: any) => `${a.vendorName} ${a.vendorCompany}`).join(", ")})` : ""} (got "${email || "none"}")`);
  const vfile = join(UI_MAIN, `.auth/vendor-${email.replace(/[^a-z0-9]+/gi, "_")}.json`);
  const r = await spawnScript(PROTO, "scripts/poa/_vsession.ts", [email, vfile, String(company)]);
  if (r.code !== 0 || !existsSync(vfile)) return fail(`vendor sign-in failed: ${r.out.trim().split("\n").pop() ?? ""}`);
  const vs = JSON.parse(readFileSync(vfile, "utf8"));
  // the portal's own app reads its token from procol_web_token as a JSON string (a missing one falls back to a bootstrap
  // token → 401); its shared library chunk reads procol_access_token as a plain string first. Set both.
  mergeOrigin("https://quotes.ag-ri.in", [
    { name: "procol_web_token", value: JSON.stringify(String(vs.session)) },
    { name: "procol_access_token", value: String(vs.session) },
    { name: "procol_web_user_profile", value: JSON.stringify(vs.user ?? {}) },
    { name: "procol_login_validity", value: JSON.stringify(Math.floor(Date.now() / 1000)) },
    // the backend this company's vendor side talks to (KFIN Document Match: SEC), as VendorPortalPage.goto sets it —
    // without it the portal's client screens call api.procol.in and the browser blocks them (19 Dec 2026, DM_003)
    ...(companyVendorApi(company) ? [{ name: "procol_current_selected_api", value: companyVendorApi(company)! }] : []),
  ]);
  const who = vs.user ? `${vs.user.first_name ?? vs.user.name ?? "?"} of ${vs.user.company?.name ?? "?"}` : email;
  return text(`vendor session added for ${who} (origin https://quotes.ag-ri.in)\nfile: ${AUTH_FILE}\nnext: browser_set_storage_state({ filename: "${AUTH_FILE}" }) then navigate to https://quotes.ag-ri.in — or run_script poa-do with args [..., "--vendor", "${vfile}"].`);
});

// ---- hidden company settings: the staff (Procol-employee) route, approved per company+key, always restored ----
// A hidden (in_visible) config can only be changed by a Procol-employee session (backend config_key_exists); a company
// super-admin is refused 1103. The staff session (browser_signin app:"staff") is used to POST update_or_create with the
// client company's uuid, so Current.workspace = that company. Every switch is recorded and restored. DB stays read-only
// (the write goes through the app's own endpoint). Nothing secret printed.
const SETTINGS_APPROVALS = join(AGENTS, "approved-for-settings.json");
function settingsApproval(company: number, key: string): { ok: boolean; why: string; restoreTo?: unknown; switchTo?: unknown } {
  let j: any = {};
  try { j = JSON.parse(readFileSync(SETTINGS_APPROVALS, "utf8")); } catch { return { ok: false, why: "no agents/approved-for-settings.json" }; }
  const c = (j.companies ?? []).find((x: any) => Number(x.companyId) === company);
  if (!c) return { ok: false, why: `company ${company} is not approved for settings changes (agents/approved-for-settings.json)` };
  const k = c.keys?.[key];
  if (!k) return { ok: false, why: `setting ${key} is not approved for company ${company} — Animesh must add it to approved-for-settings.json with its switch/restore values` };
  return { ok: true, why: "", restoreTo: k.restoreTo, switchTo: k.switchTo };
}
async function settingValue(company: number, key: string): Promise<{ value: unknown; source: string; visibility: number | null }> {
  const r = await q(`WITH c AS (SELECT modifications->'value' AS v FROM custom_configurations WHERE company_id=$1 AND item_type='Company' AND item_id=$1 AND config_key=$2 AND status=1 ORDER BY id DESC LIMIT 1),
      m AS (SELECT defaults->'value' AS v, visibility FROM master_configurations WHERE item_type=1 AND status=1 AND config_key=$2 AND (company_id=$1 OR company_id IS NULL) ORDER BY company_id NULLS LAST, id DESC LIMIT 1)
    SELECT CASE WHEN EXISTS(SELECT 1 FROM c) THEN (SELECT v FROM c) ELSE (SELECT v FROM m) END AS value,
           CASE WHEN EXISTS(SELECT 1 FROM c) THEN 'company override' WHEN EXISTS(SELECT 1 FROM m) THEN 'default' ELSE 'not configured' END AS source,
           (SELECT visibility FROM m) AS visibility`, [company, key]);
  return { value: r[0]?.value ?? null, source: r[0]?.source ?? "not configured", visibility: r[0]?.visibility ?? null };
}
const sameVal = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
function staffSession(): { token: string; appVersion: string; api: string; at?: number } | null {
  try { return JSON.parse(readFileSync(STAFF_SESSION_FILE, "utf8")); } catch { return null; }
}
async function postConfig(company: number, key: string, value: unknown): Promise<{ ok: boolean; status: number; detail: string }> {
  const ss = staffSession();
  if (!ss) return { ok: false, status: 0, detail: "no staff session — Animesh must sign into https://console.ag-ri.in (browser_signin app:staff)" };
  const device = Buffer.from(JSON.stringify({ "device-type": "web-console", uuid: Math.random().toString(36).slice(2, 12) })).toString("base64");
  const url = `${String(ss.api).replace(/\/$/, "")}/custom_configuration/update_or_create?client_company_uuid=${encodeProcolId(company)}`;
  let res: any;
  try { res = await fetch(url, { method: "POST", headers: { "access-token": ss.token, "app-version": String(ss.appVersion ?? ""), "lightspeed-token": device, "content-type": "application/json" }, body: JSON.stringify({ config_key: key, item_type: "Company", modifications: { value } }), signal: AbortSignal.timeout(30000) }); }
  catch (e) { return { ok: false, status: 0, detail: (e as Error).message.slice(0, 160) }; }
  const body: any = await res.json().catch(() => ({}));
  const saved = body?.config_key === key && sameVal(body?.modifications?.value, value);
  if (res.status === 401 || res.status === 403) return { ok: false, status: res.status, detail: "staff session expired — ask Animesh to sign into https://console.ag-ri.in again" };
  const errCode = body?.error?.code ?? body?.code;
  return { ok: res.ok && saved, status: res.status, detail: saved ? "saved" : `code ${errCode ?? "?"} ${String(body?.error?.message ?? body?.message ?? "").slice(0, 120)}` };
}
const pendingFile = (run: string) => join(runDir(run), "setting-pending.json");
const readPending = (run: string): any[] => { try { return JSON.parse(readFileSync(pendingFile(run), "utf8")); } catch { return []; } };
const writePending = (run: string, p: any[]) => writeFileSync(pendingFile(run), JSON.stringify(p, null, 1));
async function settled(company: number, key: string, value: unknown): Promise<boolean> {
  for (const until = Date.now() + 30000; Date.now() < until;) { if (sameVal((await settingValue(company, key)).value, value)) return true; await new Promise((r) => setTimeout(r, 2000)); }
  return false;
}

server.registerTool("config_read", {
  description: "Read a company's setting: value now, where it comes from (company override / default), whether it is hidden (staff-only) or visible (company super-admin), whether it is approved to switch, and whether a staff session is loaded. Read-only.",
  inputSchema: { company: z.number(), key: z.string() },
}, async ({ company, key }) => {
  const cur = await settingValue(company, key);
  const ap = settingsApproval(company, key);
  const ss = staffSession();
  return text({ company, key, value: cur.value, source: cur.source, hidden: cur.visibility === 0, route: cur.visibility === 0 ? "Procol-employee staff console only" : "company super-admin (Manage configurations)", approved_to_switch: ap.ok, approved: ap.ok ? { switchTo: ap.switchTo, restoreTo: ap.restoreTo } : ap.why, staff_session_loaded: !!ss });
});

server.registerTool("config_switch", {
  description: "Switch ONE approved company setting through the staff route, for the run (recorded, restored by config_restore at the end). value defaults to the approved switch value. Refuses any company+key not in agents/approved-for-settings.json, and refuses with a clear line if no staff session is loaded. Reads the value back from the DB to confirm. Use for hidden configs (is_add_new_stage_allowed, custom_po_enabled, po_amendment_sourcing_enabled).",
  inputSchema: { run: z.string(), company: z.number(), key: z.string(), value: z.any().optional(), reason: z.string().optional(), cases: z.array(z.string()).optional() },
}, async ({ run, company, key, value, reason, cases }) => {
  const ap = settingsApproval(company, key);
  if (!ap.ok) return fail(ap.why);
  const want = value === undefined ? ap.switchTo : value;
  if (want === undefined) return fail(`no value given and no approved switch value for ${key}`);
  const cur = await settingValue(company, key);
  if (sameVal(cur.value, want)) return text(`${key} is already ${JSON.stringify(want)} for company ${company} (${cur.source}) — no switch needed`);
  if (!staffSession()) return fail(`no staff session — Animesh must sign into https://console.ag-ri.in (browser_signin app:staff), then retry`);
  // record the restore (the ACTUAL current value) before changing anything
  const restoreTo = cur.value;
  writePending(run, [...readPending(run).filter((p) => !(p.company === company && p.key === key)), { company, key, restoreTo, cases: cases ?? [], at: new Date().toISOString() }]);
  const r = await postConfig(company, key, want);
  log(run, "settings", { company, key, from: cur.value, to: want, reason, cases, status: r.status, ok: r.ok, detail: r.detail });
  if (!r.ok) { writePending(run, readPending(run).filter((p) => !(p.company === company && p.key === key))); return fail(`could not switch ${key}: ${r.detail}`); }
  const inDb = await settled(company, key, want);
  return text(`switched ${key}: ${JSON.stringify(cur.value)} → ${JSON.stringify(want)} for company ${company} (staff route)${inDb ? ", confirmed in the DB" : " — the app saved it; the DB copy had not caught up after 30 s"}. Restore value kept: ${JSON.stringify(restoreTo)}. Call config_restore when the case(s) are done.`);
});

server.registerTool("config_restore", {
  description: "Put approved settings back to the value they had before config_switch. With key, restores that one; without, restores every pending setting of the run (call at run end). Reads back from the DB.",
  inputSchema: { run: z.string(), company: z.number().optional(), key: z.string().optional() },
}, async ({ run, company, key }) => {
  const pend = readPending(run);
  const todo = pend.filter((p) => (company ? p.company === company : true) && (key ? p.key === key : true));
  if (!todo.length) return text("nothing to restore");
  const done: string[] = []; const left: any[] = [];
  for (const p of pend) {
    if (!todo.includes(p)) { left.push(p); continue; }
    const r = await postConfig(p.company, p.key, p.restoreTo);
    log(run, "settings", { company: p.company, key: p.key, to: p.restoreTo, restore: true, status: r.status, ok: r.ok, detail: r.detail });
    if (r.ok && await settled(p.company, p.key, p.restoreTo)) done.push(`${p.key} → ${JSON.stringify(p.restoreTo)}`);
    else { left.push(p); done.push(`${p.key} FAILED to restore (${r.detail}) — still pending`); }
  }
  writePending(run, left);
  return text(`restored: ${done.join("; ")}`);
});

server.registerTool("frontend_health", {
  description: "Is the buyer console (cpanel) usable right now? Times its page and main script bundle. Slow (< ~50 KB/s or > 20 s) means: work through the screens' own requests and mark screen-only checks 'Not Run — front end not loading'.",
  inputSchema: { app_url: z.string().optional() },
}, async ({ app_url }) => {
  const base = (app_url ?? "https://cpanel.ag-ri.in").replace(/\/$/, "");
  const t0 = Date.now(); const html = await fetch(base + "/", { signal: AbortSignal.timeout(30000) }).then((r) => r.text()).catch(() => "");
  const tHtml = Date.now() - t0; const js = html.match(/\/assets\/index-[^"]+\.js/)?.[0];
  if (!js) return text({ html_ms: tHtml, verdict: "page not reachable" });
  const t1 = Date.now(); let bytes = 0;
  try { const r = await fetch(base + js, { signal: AbortSignal.timeout(45000) }); bytes = (await r.arrayBuffer()).byteLength; } catch { /* slow */ }
  const ms = Date.now() - t1; const kbps = Math.round(bytes / 1024 / (ms / 1000));
  return text({ html_ms: tHtml, bundle: js, bundle_kb: Math.round(bytes / 1024), bundle_ms: ms, kb_per_s: kbps, verdict: ms < 20000 && kbps > 50 ? "usable" : "too slow — use requests" });
});

// THE PLAN, SHOWN TO THE TESTER (21 Dec 2026): spine shows these steps beside the case on the run screen, where the
// tester can correct them; the browser tools are locked until this is called (a hook in claudeCase.ts checks the file
// SPINE_PLAN_FLAG names). A plan written only as text could end up in the model's hidden thinking — a tool call cannot.
server.registerTool("show_plan", {
  description: "Show the tester your plan for this case. Call it ONCE before your first browser step (the browser tools stay locked until you do), and again if the plan changes. One string per thing you will do on screen, in order, naming the portal, the screen and the record — e.g. 'Buyer portal: open Purchase Order 6600000681', 'Vendor portal: open Purchase Orders and acknowledge 6600000681'.",
  inputSchema: { steps: z.array(z.string()).min(1).max(30) },
}, async ({ steps }) => {
  const f = process.env.SPINE_PLAN_FLAG;
  if (f) { try { writeFileSync(f, JSON.stringify(steps)); } catch { /* the hook keeps the browser locked; say so */ return text("Could not record the plan — try once more."); } }
  return text(`Plan shown to the tester (${steps.length} steps). The browser is unlocked — go ahead.`);
});

server.registerTool("ids", {
  description: "Encode numeric ids to the app's uuids, or decode uuids to ids.",
  inputSchema: { encode: z.array(z.number()).optional(), decode: z.array(z.string()).optional() },
}, async ({ encode, decode }) => text({ encoded: Object.fromEntries((encode ?? []).map((n) => [n, encodeProcolId(n)])), decoded: Object.fromEntries((decode ?? []).map((u) => [u, dec(u)])) }));

server.registerTool("ledger_append", {
  description: "Record ONE attempt at ONE case (every case, every attempt — the watcher reads this). status: Pass | Fail | Observation | Couldn't Tell | Blocked | Not Run | Error. cause (when not Pass): A start state, B missing step/tool, C second person, D screen read, E setting/workflow, F environment (front end, sign-in, network), G tool bug, H judge doubt.",
  inputSchema: {
    run: z.string(), case_id: z.string(), agent: z.string().optional(), chain: z.string().optional(), status: z.string(),
    actual: z.string().optional(), rfx_po: z.string().optional(), remarks: z.string().optional(), cause: z.string().optional(),
    evidence: z.array(z.string()).optional(), tool_errors: z.array(z.string()).optional(), minutes: z.number().optional(), sheet_written: z.boolean().optional(),
    // 13 Dec: the step trace (one entry per numbered step, as written), who ran it, and what spine lacked
    steps: z.array(z.object({ n: z.number(), step: z.string(), did: z.string().optional(), how: z.enum(["spine", "screen", "request"]).optional(), saw: z.string().optional(), ok: z.boolean(), evidence: z.string().optional() })).optional(),
    ran_by: z.enum(["spine", "agent", "both"]).optional(), gap: z.string().optional(),
  },
}, async (e) => { log(e.run, "ledger", e); return text(`recorded ${e.case_id} ${e.status}${e.steps ? ` (${e.steps.filter((s) => s.ok).length}/${e.steps.length} steps ok)` : ""}`); });

server.registerTool("ledger_read", {
  description: "Read the run ledger (all attempts, or one case) plus the counts per status and per cause.",
  inputSchema: { run: z.string(), case_id: z.string().optional(), last: z.number().optional() },
}, async ({ run, case_id, last }) => {
  const f = join(runDir(run), "ledger.jsonl");
  const all = existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
  const rows = case_id ? all.filter((x: any) => x.case_id === case_id) : all;
  const latest = new Map<string, any>(); for (const x of all) latest.set(x.case_id, x);
  const count = (k: string) => [...latest.values()].reduce((m: any, x: any) => ((m[x[k] ?? "-"] = (m[x[k] ?? "-"] ?? 0) + 1), m), {});
  return text({ cases: latest.size, by_status: count("status"), by_cause: count("cause"), entries: rows.slice(-(last ?? 200)) });
});

// ── recorded common steps (prototype/src/claude/recordings.ts, 22 Dec 2026) ──
server.registerTool("block_mark", {
  description: "Mark where one of the client's common-step blocks (S-PO, S-IR …) starts and ends, so spine records it and the next run replays it in seconds without you. Call phase 'start' right before the block's first action and phase 'end' right after its last one, with ok: true only when the whole block worked.",
  inputSchema: { block: z.string(), phase: z.enum(["start", "end"]), ok: z.boolean().optional() },
}, async ({ block, phase, ok }) => {
  if (phase === "end") return text(`${block.toUpperCase()} ended (${ok ? "ok — it is recorded for next time" : "not ok — not recorded"}).`);
  const m = Number((await q(`select max(id) m from fx_responses`))[0]?.m ?? 0);
  return text(`${block.toUpperCase()} started — mark ${m}.`);
});

server.registerTool("fast_replay", {
  description: "Do one of the client's common-step blocks (S-PO, S-IR …) by replaying its recording on this run's browser — no AI between the steps, seconds instead of minutes. Call it inside block_mark start / end. It answers JSON: ok true = the block is done (check its end state once); ok false = it stopped at a step — carry on by hand from there. `company`: the run's company.",
  inputSchema: { block: z.string(), company: z.number() },
}, async ({ block, company }) => {
  const endpoint = process.env.SPINE_CDP;
  if (!endpoint) return text({ ok: false, error: "no browser endpoint for this run", next: `Do ${block} by hand.` });
  const { replayBlock } = await import(join(PROTO, "src/claude/recordings.ts"));
  const r = await replayBlock(company, block, {
    q, enc: (n: number) => encodeProcolId(n), dec, endpoint,
    holdFile: process.env.SPINE_PLAN_FLAG ? `${process.env.SPINE_PLAN_FLAG}.hold` : undefined,
    callTool: async (name: string, input: Record<string, unknown>) => {
      const h = HANDLERS.get(name);
      if (!h) return { text: `no tool ${name}`, isError: true };
      // the replayed call belongs to THIS run (its baseline decides what is ours), not the recording's
      const out = await h(process.env.SPINE_RUN && "run" in input ? { ...input, run: process.env.SPINE_RUN } : input);
      return { text: (out?.content ?? []).map((c: any) => c.text ?? "").join("\n"), isError: !!out?.isError };
    },
  });
  return text(r);
});

// ---- permission module (role-based action keys): perm_start / perm_signin / perm_whois / perm_roles / perm_change /
// perm_restore / perm_call / perm_probe / perm_screen — see permissions.ts and agents/permissions/{probes,keymap}.json ----
{
  const { pathToFileURL } = await import("node:url");
  const { CONST } = await import(pathToFileURL(process.env.SPINE_PROCOL_TEST_CONFIG ?? join(AGENTS, "../procol test/src/config.ts")).href); // this checkout's, not one laptop's
  const { registerPermissionTools } = await import("./permissions.ts");
  registerPermissionTools(server, {
    text, fail, runDir, log, encode: (n: number) => encodeProcolId(n), decode: dec, namedRecords, never: NEVER as any, mergeOrigin,
    authFile: AUTH_FILE, pg, authDir: join(UI_MAIN, ".auth"), appKey: CONST.consoleKey, appSecret: CONST.consoleSecret, appVersion: CONST.consoleAppVersion,
    vendorKey: CONST.agribidKey, vendorSecret: CONST.agribidSecret, vendorVersion: CONST.agribidAppVersion,
  });
}

// ---- helper-script tools (helpers.ts, 22 Dec): sign-in with no SMS, can_act, test mailbox, QA vendor sign-up + onboarding
// form, start onboarding, bulk-upload sheet, screen snippets — the helpers of agents/recipes/helpers for agents with no shell ----
{
  const { registerHelperTools } = await import("./helpers.ts");
  registerHelperTools(server, { text, fail, runDir, log, approved: approvedCompanies, proto: PROTO, buyer, q });
}

await server.connect(new StdioServerTransport());
console.error("procol MCP server ready");
