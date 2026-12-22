// Permission-module tools for the procol MCP server (role-based "action keys", e.g. Jindal V2 — role_based_permission_module
// on, permission_v1 off). These are the calls Claude made by hand in the 10 Dec 2026 Jindal run (306 cases), made safe for
// the agents:
//   perm_start   baseline ids + a snapshot of every role (keys + holders) — before any change
//   perm_signin  sign in as ANY user of the company with the company's UAT code (no generate_otp → no SMS to real phones)
//   perm_whois   who holds which keys: direct roles + team roles, flags (company super admin, Procol staff, vendor)
//   perm_roles   roles with their keys and holders; diff against the run's snapshot
//   perm_change  create a QA role, grant / revoke a key, give / take a role (QA role, QA users, QA teams only unless approved)
//   perm_restore undo every perm_change of the run (last first), then diff against the snapshot
//   perm_call    one request AS a given user, with a verdict (refused / cannot see / allowed / stopped at input / signed out)
//   perm_probe   the ready probe of one action key (agents/permissions/probes.json) as a given user, cross-checked with the keys
//                the user really holds — tells a key refusal from a visibility / owner / business-rule refusal
//   perm_screen  put that user's session into the shared browser storage-state file for the company's screen origin
// Secrets (UAT code, DB link, super admin phone) come only from ~/.procol/perm-companies.json (mode 600, outside every repo).
// Nothing secret is ever returned. The company DB is read-only.
import { z } from "zod";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Helpers = {
  text: (v: unknown, max?: number) => any; fail: (m: string) => any; runDir: (run: string) => string;
  log: (run: string, kind: string, entry: object) => void; encode: (n: number) => string; decode: (u: string) => number | null;
  namedRecords: (path: string, body: any) => Array<[string, number]>; never: ReadonlyArray<readonly [RegExp, string]>;
  mergeOrigin: (origin: string, ls: Array<{ name: string; value: string }>) => void; authFile: string; pg: any; authDir: string;
  appKey: string; appSecret: string; appVersion: string; vendorKey?: string; vendorSecret?: string; vendorVersion?: string;
};

const CFG_FILE = join(homedir(), ".procol/perm-companies.json");
const AGENTS_DIR = join(dirname(fileURLToPath(import.meta.url)), ".."); // this checkout's agents/, not one laptop's
const PROBES_FILE = join(AGENTS_DIR, "permissions/probes.json");
const ROLE_APPROVALS = join(AGENTS_DIR, "approved-for-roles.json");
const QA_EMAIL = /^qa_[a-z0-9_.-]+@example\.(com|org|net)$/i;
const SECRETISH = /token|secret|otp|password|api_key|apikey|auth_key|session|phone/i;

export function registerPermissionTools(server: any, h: Helpers) {
  const cfgAll = (): Record<string, any> => { try { return JSON.parse(readFileSync(CFG_FILE, "utf8")); } catch { return {}; } };
  const cfg = (company: number) => { const c = cfgAll()[String(company)]; if (!c?.api) throw new Error(`company ${company} is not set up for permission runs (~/.procol/perm-companies.json)`); return c; };
  const pools = new Map<number, any>();
  async function q(company: number, sql: string, params: unknown[] = []): Promise<any[]> {
    if (!pools.has(company)) {
      const c = cfg(company);
      const mk = (ssl: any) => new h.pg.Pool({ connectionString: c.dbUrl, ssl, max: 2, options: "-c default_transaction_read_only=on -c statement_timeout=30000" });
      let p = mk({ rejectUnauthorized: false });
      try { await p.query("select 1"); } catch (e: any) { if (/does not support SSL/i.test(String(e?.message))) { await p.end().catch(() => {}); p = mk(false); } else throw e; }
      pools.set(company, p);
    }
    return (await pools.get(company).query(sql, params)).rows;
  }
  const redact = (v: any, d = 0): any => {
    if (d > 30 || v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.slice(0, 50).map((x) => redact(x, d + 1));
    const o: any = {}; for (const [k, x] of Object.entries(v)) o[k] = SECRETISH.test(k) && typeof x === "string" && x.length > 5 ? "<hidden>" : redact(x, d + 1); return o;
  };
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
  const device = () => b64(JSON.stringify({ "device-type": "web-console", uuid: Math.random().toString(36).slice(2, 12) }));
  async function http(company: number, token: string, method: string, path: string, body?: unknown, version?: string) {
    const url = String(cfg(company).api).replace(/\/$/, "") + (path.startsWith("/") ? path : "/" + path);
    const r = await fetch(url, { method, headers: { "access-token": token, "lightspeed-token": device(), "app-version": version ?? h.appVersion, "content-type": "application/json" }, body: method === "GET" || body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60000) });
    const t = await r.text(); let j: any; try { j = JSON.parse(t); } catch { j = t.slice(0, 300); }
    const code = j?.error?.code ?? j?.code ?? null; const message = j?.error?.message ?? j?.message ?? (typeof j === "string" ? j.slice(0, 160) : null);
    return { status: r.status, ok: r.ok, code: code === null ? null : Number(code), message, data: j };
  }

  // ---------- sessions ----------
  const sessFile = (company: number, who: string | number) => join(h.authDir, `perm-${company}-${who}.json`);
  async function phoneOf(company: number, user: number) {
    const r = (await q(company, `select u.id, u.first_name, u.last_name, u.email, u.phone, m.status from users u left join user_company_mappings m on m.user_id=u.id and m.company_id=$2 where u.id=$1`, [user, company]))[0];
    if (!r) throw new Error(`user ${user} not found`);
    if (Number(r.status) !== 1) throw new Error(`user ${user} has no active mapping to company ${company}`);
    const digits = String(r.phone ?? "").replace(/\D/g, "");
    if (digits.length < 10) throw new Error(`user ${user} has no usable phone`);
    return { phone: digits.slice(-10), email: String(r.email ?? ""), name: [r.first_name, r.last_name].filter(Boolean).join(" ") };
  }
  type Who = "superadmin" | number | string;
  async function signIn(company: number, who: Who): Promise<{ token: string; userId: number; name: string; user: any; cached: boolean; version?: string }> {
    const f = sessFile(company, String(who).replace(/[^a-z0-9_.-]+/gi, "_"));
    if (existsSync(f)) { const s = JSON.parse(readFileSync(f, "utf8")); return { ...s, cached: true }; }
    const c = cfg(company);
    if (typeof who === "string" && who.startsWith("vendor:")) {
      // a vendor signs in by email on the vendor app (vendors are never checked by keys — used to bid on OUR rounds)
      const email = who.slice(7);
      if (!QA_EMAIL.test(email)) throw new Error(`vendor sign-in only for QA vendors (qa_…@example.com), got ${email}`);
      if (!h.vendorKey) throw new Error("vendor app key not configured");
      const vb = b64(`${h.vendorKey}:${h.vendorSecret}`);
      const did = Array.from({ length: 32 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
      const vbody: any = { email, otp: c.uatCode, push_token: null, device_id: did, device_info: { browser: "Chrome", os: "OS X 10.15.7 64-bit", browser_version: "149.0.0.0", resolution: "1440x900" } };
      let vv = await http(company, vb, "POST", "/v1/verify_otp", vbody, h.vendorVersion);
      if (vv.status === 422 && vv.code === 705) vv = await http(company, vb, "POST", "/v1/verify_otp", { ...vbody, terms_and_policy_accepted: true }, h.vendorVersion);
      if (!vv.ok || !vv.data?.access_token) throw new Error(`vendor sign-in refused: ${vv.status} code ${vv.code ?? "-"}`);
      const vu = vv.data?.user ?? {};
      const vs = { token: b64(`${h.vendorKey}:${h.vendorSecret}:${vv.data.access_token}`), userId: Number(vu.id ?? 0), name: `${[vu.first_name, vu.last_name].filter(Boolean).join(" ") || email} (vendor)`, user: { id: vu.id, first_name: vu.first_name, company: vu.company?.name }, version: h.vendorVersion, at: new Date().toISOString() };
      mkdirSync(h.authDir, { recursive: true }); writeFileSync(f, JSON.stringify(vs), { mode: 0o600 });
      return { ...vs, cached: false };
    }
    if (who !== "superadmin" && !Number.isFinite(Number(who))) throw new Error(`as: a user id, "superadmin" or "vendor:<qa email>" (got ${who})`);
    who = who === "superadmin" ? who : Number(who);
    const target = who === "superadmin" ? { phone: String(c.superAdminPhone).replace(/\D/g, "").slice(-10), email: "", name: "company super admin" } : await phoneOf(company, who);
    const boot = b64(`${h.appKey}:${h.appSecret}`);
    const deviceId = Array.from({ length: 32 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");
    const body: any = { phone: target.phone, phone_prefix: "+91", otp: c.uatCode, push_token: null, device_id: deviceId, device_info: { browser: "Chrome", os: "OS X 10.15.7 64-bit", browser_version: "149.0.0.0", resolution: "1440x900" } };
    // UAT accepts the company's code with NO generate_otp call — the user's real phone gets no SMS. Never call generate_otp.
    let v = await http(company, boot, "POST", "/v1/verify_otp", body);
    if (v.status === 422 && v.code === 705) {
      if (!QA_EMAIL.test(target.email)) throw new Error(`Terms of Use not accepted by ${target.name} (705) — only a QA user's acceptance may be recorded; ask the tester (or use the QA user holding the same role)`);
      v = await http(company, boot, "POST", "/v1/verify_otp", { ...body, terms_and_policy_accepted: true });
    }
    if (!v.ok || !v.data?.access_token) throw new Error(`sign-in refused: ${v.status} code ${v.code ?? "-"} ${String(v.message ?? "").slice(0, 120)}`);
    const token = b64(`${h.appKey}:${h.appSecret}:${v.data.access_token}`);
    const me = await http(company, token, "GET", "/v1/dashboard_configuration");
    const u = me.data?.config?.user ?? me.data?.user ?? v.data?.user ?? {};
    const userId = Number(u.id ?? h.decode(String(u.uuid ?? "")) ?? 0);
    const s = { token, userId, name: [u.first_name, u.last_name].filter(Boolean).join(" ") || u.name || target.name, user: u, at: new Date().toISOString() };
    mkdirSync(h.authDir, { recursive: true });
    writeFileSync(f, JSON.stringify(s), { mode: 0o600 });
    if (who === "superadmin" && userId) writeFileSync(sessFile(company, userId), JSON.stringify(s), { mode: 0o600 });
    return { ...s, cached: false };
  }
  async function asUser(company: number, who: Who, method: string, path: string, body?: unknown) {
    let s = await signIn(company, who);
    let r = await http(company, s.token, method, path, body, s.version);
    if (r.status === 401 && s.cached) { try { unlinkSync(sessFile(company, String(who).replace(/[^a-z0-9_.-]+/gi, "_"))); } catch { /* gone */ } s = await signIn(company, who); r = await http(company, s.token, method, path, body, s.version); }
    return { ...r, as: s.name, userId: s.userId };
  }

  // ---------- what a user holds (DB, mirrors SourcingPermissions::Resolver / Authorizer / SpecialUsers) ----------
  async function whois(company: number, user: number) {
    const u = (await q(company, `select u.id, u.first_name, u.last_name, u.email, u.role, u.company_id, (select status from user_company_mappings where user_id=u.id and company_id=$2 order by id desc limit 1) map from users u where u.id=$1`, [user, company]))[0];
    if (!u) return null;
    const direct = await q(company, `select r.id, r.name from role_assignments ra join roles r on r.id=ra.role_id where ra.assignable_type='User' and ra.assignable_id=$1 and ra.status=1 and r.status=1 and r.company_id=$2 order by r.name`, [user, company]);
    const viaTeam = await q(company, `select r.id, r.name, t.id team_id, t.name team from team_members tm join teams t on t.id=tm.team_id and t.company_id=$2 and t.status=1 join role_assignments ra on ra.assignable_type='Team' and ra.assignable_id=t.id and ra.status=1 join roles r on r.id=ra.role_id and r.status=1 and r.company_id=$2 where tm.user_id=$1 and tm.status=1 order by r.name`, [user, company]);
    const teams = await q(company, `select t.id, t.name, t.team_type from team_members tm join teams t on t.id=tm.team_id and t.company_id=$2 and t.status=1 where tm.user_id=$1 and tm.status=1`, [user, company]);
    const roleIds = [...new Set([...direct, ...viaTeam].map((r: any) => Number(r.id)))];
    const keys = roleIds.length ? (await q(company, `select distinct p.name from role_permissions rp join permissions p on p.id=rp.permission_id and p.status=1 join procol_modules pm on pm.id=p.module_id and pm.name like 'sourcing_actions_%' where rp.status=1 and rp.role_id = any($1::int[]) order by 1`, [roleIds])).map((r: any) => r.name) : [];
    const cats = (await q(company, `select distinct c.category::text c from user_company_mappings m join companies c on c.id=m.company_id where m.user_id=$1 and m.status=1`, [user])).map((r: any) => r.c);
    const employee = Number(u.company_id) === 500;
    const superAdmin = !employee && (u.role === 3 || u.role === "super_admin" || u.role === "3") && Number(u.map) === 1;
    const bypass = employee ? "Procol staff — the code at c378dac STILL lets staff through (Authorizer), the guide says they are blocked: check and report" : superAdmin ? "company super admin — skips every key check" : null;
    return { user: { id: u.id, name: [u.first_name, u.last_name].filter(Boolean).join(" "), email: String(u.email ?? "").replace(/^(.{3}).*(@.*)$/, "$1…$2"), global_role: u.role, mapped: Number(u.map) === 1 }, company_super_admin: superAdmin, procol_staff: employee, company_categories: cats, bypass, roles_direct: direct.map((r: any) => r.name), roles_via_team: viaTeam.map((r: any) => `${r.name} (team ${r.team})`), teams: teams.map((t: any) => t.name), keys };
  }
  async function roles(company: number) {
    const rs = await q(company, `select r.id, r.name, r.status from roles r where r.company_id=$1 order by r.name`, [company]);
    const ks = await q(company, `select rp.role_id, case when pm.name like 'sourcing_actions_%' then p.name else 'grant:' || pm.name || ':' || p.operation::text end as name from role_permissions rp join permissions p on p.id=rp.permission_id and p.status=1 join procol_modules pm on pm.id=p.module_id where rp.status=1 and rp.role_id = any($1::int[])`, [rs.map((r: any) => Number(r.id))]);
    const hs = await q(company, `select ra.role_id, ra.assignable_type t, ra.assignable_id i from role_assignments ra where ra.status=1 and ra.role_id = any($1::int[])`, [rs.map((r: any) => Number(r.id))]);
    return rs.map((r: any) => ({ id: Number(r.id), name: r.name, active: Number(r.status) === 1, keys: ks.filter((k: any) => Number(k.role_id) === Number(r.id)).map((k: any) => k.name).sort(), holders: hs.filter((x: any) => Number(x.role_id) === Number(r.id)).map((x: any) => `${x.t === "Team" ? "team" : "user"}:${x.i}`).sort() }));
  }
  const snapFile = (run: string, company: number) => join(h.runDir(run), `roles-baseline-${company}.json`);
  const pendFile = (run: string, company: number) => join(h.runDir(run), `roles-pending-${company}.json`);
  const readJ = (f: string, d: any) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } };
  function diff(before: any[], now: any[]) {
    // snapshots taken before 18 Dec labelled old grants "p2p:" — same thing as "grant:" now
    const out: string[] = []; const B = new Map(before.map((r) => [r.id, { ...r, keys: (r.keys ?? []).map((k: string) => k.replace(/^p2p:/, "grant:")) }]));
    for (const r of now) {
      const b = B.get(r.id); if (!b) { out.push(`NEW role ${r.name} (${r.id})`); continue; }
      if (b.active !== r.active) out.push(`${r.name}: ${b.active ? "active → deleted" : "deleted → active"}`);
      const add = r.keys.filter((k: string) => !b.keys.includes(k)), del = b.keys.filter((k: string) => !r.keys.includes(k));
      const hadd = r.holders.filter((k: string) => !b.holders.includes(k)), hdel = b.holders.filter((k: string) => !r.holders.includes(k));
      if (add.length || del.length || hadd.length || hdel.length) out.push(`${r.name}: ${[add.length && `+keys ${add.join(",")}`, del.length && `-keys ${del.join(",")}`, hadd.length && `+holders ${hadd.join(",")}`, hdel.length && `-holders ${hdel.join(",")}`].filter(Boolean).join(" · ")}`);
    }
    return out;
  }
  async function owned(run: string, company: number, kind: string, id: number): Promise<string | null> {
    const b = readJ(join(h.runDir(run), `perm-baseline-${company}.json`), null);
    if (!b) return `run "${run}" has no permission baseline — call perm_start first`;
    const one = async (sql: string) => (await q(company, sql, [id]))[0];
    switch (kind) {
      case "event": { const r = await one(`select company_id c from event_groups where id=$1`); return r && Number(r.c) === company && id > b.maxEventGroup ? null : `event ${id} is not ours (baseline ${b.maxEventGroup})`; }
      case "trade": { const r = await one(`select eg.id eg, eg.company_id c from trade_requests tr join event_groups eg on eg.id=tr.event_group_id where tr.id=$1`); return r && Number(r.c) === company && id > b.maxTrade && Number(r.eg) > b.maxEventGroup ? null : `round ${id} is not ours (baseline ${b.maxTrade})`; }
      case "order": { const r = await one(`select buyer_company_id c from orders where id=$1`); return r && Number(r.c) === company && id > b.maxOrder ? null : `order ${id} is not ours (baseline ${b.maxOrder})`; }
      case "proposal": { const r = await one(`select company_id c from proposals where id=$1`); return r && Number(r.c) === company && id > b.maxProposal ? null : `proposal ${id} is not ours (baseline ${b.maxProposal})`; }
      case "bid": { const r = await one(`select bt.trade_request_id t from bid_trades bt where bt.bid_id=$1 limit 1`); return r ? owned(run, company, "trade", Number(r.t)) : `bid ${id} not found`; }
      case "fx": return `PO page record ${id}: not handled by the permission tools — use procol_request`;
    }
    return `unknown record kind ${kind}`;
  }
  const REFUSED = new Set([101, 455, 10, 165]);
  function classify(status: number, code: number | null) {
    if (status === 401) return "signed out";
    if (code === 536) return "cannot see";
    if ((code !== null && REFUSED.has(code)) || status === 403) return "refused";
    if (status >= 200 && status < 300) return "allowed";
    if (status === 404) return "not found — check the ids (the key may not have been reached)";
    return "allowed — stopped at input";
  }
  async function readSql(company: number, sql?: string) {
    if (!sql) return undefined; const s = sql.trim().replace(/;\s*$/, "");
    if (!/^(select|with)\b/i.test(s) || /;/.test(s)) throw new Error("before/after SQL: one SELECT / WITH only");
    return (await q(company, s)).slice(0, 50);
  }

  // ---------- tools ----------
  server.registerTool("perm_start", {
    description: "Start a permission run on a role-based-permission company: records the baseline ids (events, rounds, orders, proposals — only records ABOVE them may be written by perm_call / perm_probe) and a snapshot of EVERY role's keys and holders (perm_restore / perm_roles diff compare with it). Call once per run before any change; calling again keeps the first snapshot. Also reads the two settings that decide the model.",
    inputSchema: { run: z.string(), company: z.number() },
  }, async ({ run, company }: any) => {
    try {
      const bf = join(h.runDir(run), `perm-baseline-${company}.json`);
      const settings = await q(company, `select config_key, modifications->'value' v from custom_configurations where company_id=$1 and item_type='Company' and status=1 and config_key in ('role_based_permission_module','permission_v1','restrict_event_visibility_to_owner','restrict_pr_list_to_assignee') order by id`, [company]);
      if (!existsSync(bf)) {
        const m = async (t: string) => Number((await q(company, `select coalesce(max(id),0) m from ${t}`))[0].m);
        writeFileSync(bf, JSON.stringify({ run, company, at: new Date().toISOString(), maxEventGroup: await m("event_groups"), maxTrade: await m("trade_requests"), maxOrder: await m("orders"), maxProposal: await m("proposals") }, null, 1));
      }
      if (!existsSync(snapFile(run, company))) writeFileSync(snapFile(run, company), JSON.stringify(await roles(company), null, 1));
      const snap = readJ(snapFile(run, company), []);
      return h.text({ baseline: readJ(bf, {}), roles_in_snapshot: snap.length, settings: Object.fromEntries(settings.map((s: any) => [s.config_key, s.v])), note: "role_based_permission_module true + permission_v1 not true ⇒ action keys decide (V2). Snapshot + pending undo live in the run folder." });
    } catch (e: any) { return h.fail(String(e?.message ?? e)); }
  });

  server.registerTool("perm_signin", {
    description: "Sign in as ANY user of the company (user id, or 'superadmin') with the company's UAT code — NO generate_otp call, so the real person's phone gets no SMS; nothing typed, nothing secret returned. Session cached per user (refreshed on a 401). A user who has not accepted the Terms of Use (705) is refused unless they are a QA user (qa_…@example.com) — then ask the tester or use the QA user holding the same role. Returns who it is + what they hold (perm_whois).",
    inputSchema: { company: z.number(), user: z.union([z.number(), z.string()]).describe("user id, \"superadmin\", or \"vendor:<qa_…@example.com>\"") },
  }, async ({ company, user }: any) => {
    try { const s = await signIn(company, user); return h.text({ signed_in: s.name, user_id: s.userId, from_cache: s.cached, holds: s.userId ? await whois(company, s.userId) : null }); }
    catch (e: any) { return h.fail(String(e?.message ?? e)); }
  });

  server.registerTool("perm_whois", {
    description: "What a user holds in the company (read from the DB the way the server decides): direct roles, roles through teams, the union of action keys, and the bypasses — company super admin (skips keys), Procol staff (guide: blocked; code at c378dac: still passes — report what you see), vendor (never checked). Use before every allowed/blocked case to know what the answer SHOULD be.",
    inputSchema: { company: z.number(), user: z.number() },
  }, async ({ company, user }: any) => { try { return h.text(await whois(company, user) ?? `user ${user} not found`); } catch (e: any) { return h.fail(String(e?.message ?? e)); } });

  server.registerTool("perm_roles", {
    description: "The company's roles with their action keys (and P2P grants) and holders (user:<id> / team:<id>). role = one role by id or name. diff_run = compare with that run's snapshot (what changed since perm_start — ours AND anyone else's: the dev team also edits Jindal's roles).",
    inputSchema: { company: z.number(), role: z.union([z.number(), z.string()]).optional(), diff_run: z.string().optional() },
  }, async ({ company, role, diff_run }: any) => {
    try {
      const all = await roles(company);
      if (diff_run) return h.text({ changes_since_snapshot: diff(readJ(snapFile(diff_run, company), []), all), our_pending_undo: readJ(pendFile(diff_run, company), []).length });
      const pick = role === undefined ? all : all.filter((r: any) => r.id === Number(role) || r.name === role);
      return h.text(role === undefined ? pick.map((r: any) => ({ id: r.id, name: r.name, active: r.active, keys: r.keys.length, holders: r.holders.length })) : pick);
    } catch (e: any) { return h.fail(String(e?.message ?? e)); }
  });

  server.registerTool("perm_change", {
    description: "Change roles as the company super admin, recorded with its undo (perm_restore puts it back). op: create_role (name must start with the QA prefix qa_, snake_case) · grant / revoke (key on a role) · assign_user / remove_user · assign_team / remove_team (a role given through a team) · join_team / leave_team (QA user in/out of a QA team: visibility + team roles; team = team id, user = user id). Allowed without asking ONLY on the QA role(s) (qa_…), the QA users and QA teams of ~/.procol/perm-companies.json. Anything on a real role (e.g. granting workspace.access to role_buyer) needs Animesh's yes written into agents/approved-for-roles.json first. Reads the result back from the DB.",
    inputSchema: { run: z.string(), company: z.number(), op: z.enum(["create_role", "grant", "revoke", "assign_user", "remove_user", "assign_team", "remove_team", "join_team", "leave_team"]), role: z.union([z.number(), z.string()]).optional(), key: z.string().optional(), user: z.number().optional(), team: z.number().optional(), reason: z.string(), cases: z.array(z.string()).optional() },
  }, async ({ run, company, op, role, key, user, team, reason, cases }: any) => {
    try {
      if (!existsSync(snapFile(run, company))) return h.fail("call perm_start first (snapshot before any change)");
      const c = cfg(company); const prefix = String(c.qaRolePrefix ?? "qa_");
      const approvals = readJ(ROLE_APPROVALS, {}); const ap = (approvals.companies ?? []).find((x: any) => Number(x.companyId) === company) ?? {};
      const all = await roles(company);
      let r = all.find((x: any) => x.id === Number(role) || x.name === role);
      const pend = readJ(pendFile(run, company), []);
      const push = (undo: any) => { pend.push({ ...undo, at: new Date().toISOString(), reason, cases: cases ?? [] }); writeFileSync(pendFile(run, company), JSON.stringify(pend, null, 1)); };
      if (op === "create_role") {
        if (role === undefined) return h.fail("create_role needs `role` (the new name)");
        const name = String(role);
        if (!name.startsWith(prefix) || !/^[a-z0-9_]+$/.test(name)) return h.fail(`a new role must be snake_case and start with ${prefix} (got "${name}")`);
        if (r) return h.text(`role ${name} already exists (id ${r.id})`);
        const res = await asUser(company, "superadmin", "POST", "/roles", { name, description: `QA permission run ${run}` });
        if (!res.ok) return h.fail(`create refused: ${res.status} ${res.code ?? ""} ${res.message ?? ""}`);
        r = (await roles(company)).find((x: any) => x.name === name);
        if (r) push({ op: "delete_role", role: r.id, name });
        h.log(run, "perm", { company, op, role: name, status: res.status });
        return h.text(`created role ${name} (id ${r?.id}) — no keys yet`);
      }
      if (op === "join_team" || op === "leave_team") {
        // team MEMBERSHIP (visibility + roles through a team). QA user + QA team only. Never PATCH /teams/:id — on 10 Dec a
        // name-only PATCH wiped the team's categories and hub, and the QA user lost sight of every QA event (536).
        const tm = Number(team ?? role), uid = Number(user);
        if (!tm || !uid) return h.fail(`${op} needs team (id) and user (id)`);
        const em = String((await q(company, `select email from users where id=$1`, [uid]))[0]?.email ?? "");
        const tn = String((await q(company, `select name from teams where id=$1 and company_id=$2`, [tm, company]))[0]?.name ?? "");
        if (!((c.qaUsers ?? []).includes(uid) || QA_EMAIL.test(em))) return h.fail(`user ${uid} is not a QA user`);
        if (!((c.qaTeams ?? []).includes(tm) || /^QA /i.test(tn))) return h.fail(`team ${tm} ("${tn}") is not a QA team`);
        const mem = (await q(company, `select id, status from team_members where team_id=$1 and user_id=$2 order by id desc limit 1`, [tm, uid]))[0];
        const isIn = Number(mem?.status) === 1;
        if ((op === "join_team") === isIn) return h.text(`user ${uid} is ${isIn ? "already" : "not"} in team ${tn}`);
        const res = op === "join_team"
          ? await asUser(company, "superadmin", "POST", "/teams/add_member_dashboard", { team_uuid: h.encode(tm), users: [{ uuid: h.encode(uid), role: "member" }] })
          : await asUser(company, "superadmin", "POST", "/teams/remove_member", { member_id: Number(mem.id) });
        h.log(run, "perm", { company, op, team: tm, user: uid, status: res.status, code: res.code });
        if (!res.ok) return h.fail(`${op} refused: ${res.status} ${res.code ?? ""} ${res.message ?? ""}`);
        push({ op: op === "join_team" ? "leave_team" : "join_team", team: tm, user: uid, name: tn });
        const now = (await q(company, `select status from team_members where team_id=$1 and user_id=$2 order by id desc limit 1`, [tm, uid]))[0];
        return h.text(`${op} ${tn}: ${res.status} — DB now ${Number(now?.status) === 1 ? "IN" : "NOT in"} the team (visibility and team roles change on the next request)`);
      }
      if (!r) return h.fail(`role ${role} not found`);
      const qaRole = r.name.startsWith(prefix);
      const okReal = (what: string) => (ap.allow ?? []).some((a: any) => a.role === r.name && a.op === op && (a.key ? a.key === key : true) && (a.what ? a.what === what : true));
      const ru = h.encode(r.id);
      if (op === "grant" || op === "revoke") {
        if (!key) return h.fail("grant / revoke need `key` (e.g. event.create)");
        if (!qaRole && !okReal(key)) return h.fail(`${r.name} is a real role — ${op} ${key} needs Animesh's yes in agents/approved-for-roles.json ({companies:[{companyId:${company},allow:[{role:"${r.name}",op:"${op}",key:"${key}"}]}]}). Use the QA role for one-key-at-a-time cases.`);
        const has = r.keys.includes(key);
        if ((op === "grant") === has) return h.text(`${r.name} ${has ? "already has" : "does not have"} ${key} — nothing to do`);
        const perm = (await q(company, `select p.id from permissions p join procol_modules pm on pm.id=p.module_id where p.name=$1 and p.status=1 order by (pm.name like 'sourcing_actions_%') desc limit 1`, [key]))[0];
        if (!perm) return h.fail(`no permission named ${key}`);
        const res = await asUser(company, "superadmin", "PATCH", `/roles/${encodeURIComponent(ru)}/toggle_permission`, { permission_id: Number(perm.id), status: op === "grant" ? "active" : "in_active" });
        h.log(run, "perm", { company, op, role: r.name, key, status: res.status, code: res.code });
        if (!res.ok) return h.text({ refused: true, status: res.status, code: res.code, message: res.message, note: res.code === 15 ? "422/15 = this key's module is not enabled for the company (plan §2: expected for a foreign key)" : undefined });
        push({ op: op === "grant" ? "revoke" : "grant", role: r.id, name: r.name, key });
        const now = (await roles(company)).find((x: any) => x.id === r!.id);
        return h.text(`${op} ${key} on ${r.name}: ${res.status} — DB now ${now?.keys.includes(key) ? "HAS" : "does NOT have"} it (${now?.keys.length} keys)`);
      }
      const isUser = op === "assign_user" || op === "remove_user";
      const target = isUser ? user : team; if (!target) return h.fail(`${op} needs \`${isUser ? "user" : "team"}\``);
      if (isUser) {
        const em = String((await q(company, `select email from users where id=$1`, [target]))[0]?.email ?? "");
        const qaUser = (c.qaUsers ?? []).includes(target) || QA_EMAIL.test(em);
        if (!qaUser && !okReal(`user:${target}`)) return h.fail(`user ${target} is a real person — giving or taking their roles needs Animesh's yes in agents/approved-for-roles.json (what:"user:${target}")`);
      } else {
        const tn = String((await q(company, `select name from teams where id=$1 and company_id=$2`, [target, company]))[0]?.name ?? "");
        const qaTeam = (c.qaTeams ?? []).includes(target) || /^QA /i.test(tn);
        if (!qaTeam && !okReal(`team:${target}`)) return h.fail(`team ${target} ("${tn}") is not a QA team — needs Animesh's yes`);
      }
      const holder = `${isUser ? "user" : "team"}:${target}`; const has = r.holders.includes(holder);
      const adding = op.startsWith("assign");
      if (adding === has) return h.text(`${holder} ${has ? "already holds" : "does not hold"} ${r.name} — nothing to do`);
      const res = adding
        ? await asUser(company, "superadmin", "POST", `/roles/${encodeURIComponent(ru)}/assign_role`, isUser ? { user_ids: [target] } : { team_ids: [target] })
        : await asUser(company, "superadmin", "DELETE", `/roles/${encodeURIComponent(ru)}/remove_assignment?${isUser ? "user_uuid" : "team_uuid"}=${encodeURIComponent(h.encode(target))}`);
      h.log(run, "perm", { company, op, role: r.name, holder, status: res.status, code: res.code });
      if (!res.ok) return h.fail(`${op} refused: ${res.status} ${res.code ?? ""} ${res.message ?? ""}`);
      push({ op: adding ? (isUser ? "remove_user" : "remove_team") : (isUser ? "assign_user" : "assign_team"), role: r.id, name: r.name, [isUser ? "user" : "team"]: target });
      const now = (await roles(company)).find((x: any) => x.id === r!.id);
      return h.text(`${op} ${holder} on ${r.name}: ${res.status} — DB now ${now?.holders.includes(holder) ? "holds" : "does not hold"}. The change works on the very next request (no sign-out needed).`);
    } catch (e: any) { return h.fail(String(e?.message ?? e)); }
  });

  server.registerTool("perm_restore", {
    description: "Undo every perm_change of the run (last first) as the super admin, then compare all roles with the perm_start snapshot. Call at the end of the run AND before handing over. Differences left that are not ours (someone else edited a role) are listed, never 'fixed'.",
    inputSchema: { run: z.string(), company: z.number() },
  }, async ({ run, company }: any) => {
    try {
      const pend = readJ(pendFile(run, company), []); const left: any[] = []; const done: string[] = [];
      for (const u of [...pend].reverse()) {
        const ru = u.role ? encodeURIComponent(h.encode(u.role)) : ""; let res: any;
        if (u.op === "grant" || u.op === "revoke") {
          const perm = (await q(company, `select p.id from permissions p join procol_modules pm on pm.id=p.module_id where p.name=$1 and p.status=1 order by (pm.name like 'sourcing_actions_%') desc limit 1`, [u.key]))[0];
          res = await asUser(company, "superadmin", "PATCH", `/roles/${ru}/toggle_permission`, { permission_id: Number(perm?.id), status: u.op === "grant" ? "active" : "in_active" });
        } else if (u.op === "remove_user" || u.op === "remove_team") res = await asUser(company, "superadmin", "DELETE", `/roles/${ru}/remove_assignment?${u.user ? "user_uuid" : "team_uuid"}=${encodeURIComponent(h.encode(u.user ?? u.team))}`);
        else if (u.op === "assign_user" || u.op === "assign_team") res = await asUser(company, "superadmin", "POST", `/roles/${ru}/assign_role`, u.user ? { user_ids: [u.user] } : { team_ids: [u.team] });
        else if (u.op === "delete_role") res = await asUser(company, "superadmin", "DELETE", `/roles/${ru}`);
        else if (u.op === "join_team") res = await asUser(company, "superadmin", "POST", "/teams/add_member_dashboard", { team_uuid: h.encode(u.team), users: [{ uuid: h.encode(u.user), role: "member" }] });
        else if (u.op === "leave_team") { const mem = (await q(company, `select id from team_members where team_id=$1 and user_id=$2 and status=1 order by id desc limit 1`, [u.team, u.user]))[0]; res = mem ? await asUser(company, "superadmin", "POST", "/teams/remove_member", { member_id: Number(mem.id) }) : { ok: true }; }
        (res?.ok ? done : left).push(res?.ok ? `${u.op} ${u.key ?? u.user ?? u.team ?? ""} on ${u.name}` : u);
        h.log(run, "perm", { company, restore: u, status: res?.status, code: res?.code });
      }
      writeFileSync(pendFile(run, company), JSON.stringify(left, null, 1));
      const d = diff(readJ(snapFile(run, company), []), await roles(company));
      return h.text({ undone: done, failed: left, differences_from_snapshot: d, note: d.length ? "Differences left: ours if a QA role/user, otherwise someone else's change — report, never undo other people's work." : "Roles are exactly as at perm_start." });
    } catch (e: any) { return h.fail(String(e?.message ?? e)); }
  });

  async function callChecked(run: string | undefined, company: number, as: any, method: string, path: string, body: any, probe: boolean) {
    if (method !== "GET") {
      if (!run) return { refused: "writes need `run` (perm_start first)" };
      let named = h.namedRecords(path, body);
      // cloning READS the source event and creates a new one: the source may be an earlier QA event ("QA …" title) of this company
      if (/\/event_groups\/[^/]+\/create_clone/.test(path) && named.length === 1 && named[0][0] === "event") {
        const src = (await q(company, `select title, company_id from event_groups where id=$1`, [named[0][1]]))[0];
        if (src && Number(src.company_id) === company && /^QA /i.test(String(src.title ?? ""))) named = [];
        else return { refused: `clone source ${named[0][1]} is not a QA event of this company (title must start "QA ")` };
        if (!/^QA /i.test(String(body?.title ?? ""))) return { refused: "a clone's title must start with \"QA \"" };
        return null;
      }
      for (const [kind, id] of named) { const why = await owned(run, company, kind, id); if (why) return { refused: why }; }
      if (!probe) {
        for (const [re, why] of h.never) if (re.test(path)) return { refused: `${why} — to check only the permission, send it as a probe (probe:true) with a body that cannot save` };
        if (/^\/?roles\b/.test(path)) return { refused: "role changes go through perm_change (records the undo)" };
        if (!named.length && !/^\/?(event_groups|bids\/template_input|proposal)\/?(\?|$)/.test(path)) return { refused: "this write names no record of ours" };
      } else if (!named.length) {
        const P = readJ(PROBES_FILE, { probes: {} }).probes as Record<string, any[]>;
        const tpl = Object.values(P).flat().some((x: any) => x.m === method && x.safe && new RegExp("^" + String(x.p).split("?")[0].replace(/\{[A-Z]+\}/g, "[^/]+").replace(/[.]/g, "\\.") + "$").test(path.split("?")[0]));
        if (!tpl) return { refused: "a probe that names no record of ours must be one of the SAFE probes in agents/permissions/probes.json (or name a record created in this run)" };
      }
    }
    return null;
  }
  server.registerTool("perm_call", {
    description: "One request AS a given user (user id or 'superadmin'), with a verdict: refused (101 / 455 / 10 / 165 / 403) · cannot see (536) · allowed · allowed — stopped at input (passed the key check, failed later) · signed out (401) · not found. key = the action key this call needs: the tool then says whether the user holds it, so a 101 from visibility / owner-only / business rules is NOT read as a key refusal. Writes need `run` and may only name records created in this run. probe:true skips the 'protected path' list (approval flows, templates, settings…) so a BLOCKED action can be tried — only with a body that cannot save, or a safe probe from probes.json. before_sql / after_sql (one SELECT each, company DB) prove 'no data changed'.",
    inputSchema: { company: z.number(), as: z.union([z.number(), z.string()]).describe("user id, \"superadmin\", or \"vendor:<qa_…@example.com>\""), method: z.enum(["GET", "POST", "PATCH", "PUT", "DELETE"]), path: z.string(), body: z.any().optional(), run: z.string().optional(), key: z.string().optional(), probe: z.boolean().optional(), before_sql: z.string().optional(), after_sql: z.string().optional(), case_id: z.string().optional() },
  }, async ({ company, as, method, path, body, run, key, probe, before_sql, after_sql, case_id }: any) => {
    try {
      const blocked = await callChecked(run, company, as, method, path, body, !!probe); if (blocked) return h.fail(blocked.refused);
      const before = await readSql(company, before_sql);
      const r = await asUser(company, as, method, path, body);
      const after = await readSql(company, after_sql ?? before_sql);
      const verdict = classify(r.status, r.code);
      let holds: boolean | null = null, why: string | undefined;
      if (key && r.userId) { const w = await whois(company, r.userId); holds = !!w && (w.keys.includes(key) || !!w.bypass); if (verdict === "refused" && holds) why = "the user HOLDS this key (or bypasses) — the refusal comes from another rule (owner-only visibility, plant/team scope, ownership, status) — not a key refusal"; if (verdict.startsWith("allowed") && !holds) why = "ALLOWED WITHOUT THE KEY — possible bug (check the user is not super admin / staff / vendor)"; }
      if (run && method !== "GET") h.log(run, "perm", { case_id, company, as, method, path, status: r.status, code: r.code, verdict, key, holds });
      return h.text({ as: r.as, status: r.status, code: r.code, message: r.message, verdict, key, user_holds_key: holds, explain: why, data_changed: before === undefined ? undefined : JSON.stringify(before) !== JSON.stringify(after), before, after, data: redact(r.data) }, 12000);
    } catch (e: any) { return h.fail(String(e?.message ?? e)); }
  });

  server.registerTool("perm_probe", {
    description: "Try ONE action key as ONE user with its ready probe(s) from agents/permissions/probes.json (the real request of that action, with a body that stops at input checks). ids fills the placeholders: E (event uuid), T (round uuid), V (vendor company uuid), PO (order uuid), PRI (PR line item id), P (proposal id) — use records created in this run. Returns per probe: status, code, verdict, and whether the user holds the key (so you can say 'blocked by the key' vs 'blocked by another rule'). Probes marked safe:false really act if allowed (end a round, close bidding, edit our PO) — only on a disposable record of ours. Keys with no probe: find the call from the screen's own requests and use perm_call.",
    inputSchema: { run: z.string(), company: z.number(), as: z.union([z.number(), z.string()]).describe("user id, \"superadmin\", or \"vendor:<qa_…@example.com>\""), key: z.string(), ids: z.record(z.string(), z.union([z.string(), z.number()])).optional(), only: z.number().optional(), case_id: z.string().optional() },
  }, async ({ run, company, as, key, ids, only, case_id }: any) => {
    try {
      const all = readJ(PROBES_FILE, { probes: {} }).probes as Record<string, any[]>;
      const list = all[key]; if (!list) return h.fail(`no ready probe for ${key} — probes exist for: ${Object.keys(all).join(", ")}. Find the request on the screen (browser_network_requests) or in agents/permissions/keymap.json, then perm_call.`);
      const fill = (v: any): any => typeof v === "string" ? v.replace(/\{([A-Z]+)\}/g, (_m, k) => String(ids?.[k] ?? `{${k}}`)) : Array.isArray(v) ? v.map(fill) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([a, b]) => [a, fill(b)])) : v;
      const w0 = await signIn(company, as); const w = w0.userId ? await whois(company, w0.userId) : null;
      const holds = !!w && (w.keys.includes(key) || !!w.bypass);
      const out: any[] = [];
      for (const [i, p] of list.entries()) {
        if (only !== undefined && only !== i) continue;
        const path = fill(p.p), body = fill(p.b);
        if (/\{[A-Z]+\}/.test(path + JSON.stringify(body ?? ""))) { out.push({ probe: p.what, skipped: "missing ids for " + (path + JSON.stringify(body ?? "")).match(/\{[A-Z]+\}/g)!.join(",") }); continue; }
        const blocked = await callChecked(run, company, as, p.m, path, body, true); if (blocked) { out.push({ probe: p.what, refused_by_tool: blocked.refused }); continue; }
        const r = await asUser(company, as, p.m, path, body);
        const verdict = classify(r.status, r.code);
        out.push({ probe: p.what, method: p.m, path, status: r.status, code: r.code, message: String(r.message ?? "").slice(0, 140), verdict, safe: p.safe !== false,
          reading: verdict === "refused" ? (holds ? "refused although the user holds the key → another rule (visibility / owner / scope / status)" : "blocked by the key ✓ if the role should not have it") : verdict.startsWith("allowed") ? (holds ? "passed the key check ✓" : "PASSED WITHOUT THE KEY → possible bug") : "" });
        h.log(run, "perm", { case_id, company, as, key, probe: p.what, status: r.status, code: r.code, verdict, holds });
      }
      return h.text({ as: w0.name, key, user_holds_key: holds, bypass: w?.bypass ?? null, results: out });
    } catch (e: any) { return h.fail(String(e?.message ?? e)); }
  });

  server.registerTool("perm_screen", {
    description: "Sign the BROWSER in as a given user on the company's screen (e.g. the Jindal preview build) without typing anything: writes that user's session (from perm_signin) into the shared storage-state file for the screen's origin, including procol_current_selected_api (the preview build otherwise talks to its default server). Then browser_set_storage_state({filename}) and navigate to the screen. One user per origin at a time — call again to switch user.",
    inputSchema: { company: z.number(), as: z.union([z.number(), z.string()]).describe("user id, \"superadmin\", or \"vendor:<qa_…@example.com>\"") },
  }, async ({ company, as }: any) => {
    try {
      const c = cfg(company); if (!c.screen) return h.fail("no screen URL for this company");
      const s = await signIn(company, as);
      const origin = new URL(c.screen).origin;
      h.mergeOrigin(origin, [
        { name: "procol_access_token", value: JSON.stringify(s.token) },
        { name: "procol_user_profile", value: JSON.stringify(s.user ?? {}) },
        { name: "procol_login_validity", value: JSON.stringify(Math.floor(Date.now() / 1000)) },
        { name: "procol_app_version", value: JSON.stringify(h.appVersion) },
        { name: "procol_current_selected_api", value: String(c.api) },
        { name: "procol_cookie_notice", value: "true" },
      ]);
      return h.text(`screen session for ${s.name} written for ${origin}\nfile: ${h.authFile}\nnext: browser_set_storage_state({ filename: "${h.authFile}" }) then navigate to ${c.screen}/home. Mobile-only / app-only calls with this web session answer 401 and sign it out — call perm_screen again after one.`);
    } catch (e: any) { return h.fail(String(e?.message ?? e)); }
  });
}
