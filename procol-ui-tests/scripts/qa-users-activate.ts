/**
 * Activate QA users that a company's USER-CREATION approval workflow left pending.
 *
 * Why this exists (8 Dec 2026, PROCOL DEMO 198678): a company with an active "create_user" approval
 * workflow creates every new user as approval_pending with its company mapping in_active — the user
 * exists, cannot sign in, and the Users screen's "Recover" has no backend route (404). There is no
 * activate endpoint either. The product's own way, and the only way, is:
 *   1. GET  /users/<user uuid>/approval_workflows                  → the applicable user-creation workflows
 *   2. POST /users/<user uuid>/submit_for_approval {approval_flow_uuid, remarks, attachments}
 *   3. the approver resolves it: POST /approval_workflow/approval_requests/resolve_approval
 *      {approver_uuid, resolution: "accepted", remarks, attachments} → the mapping turns active
 *   4. a super admin adds the user to the team: POST /teams/add_member_dashboard {team_uuid, users: [{uuid, role}]}
 * These are the dashboard's own calls (src/redux/users/actions.js, pendingTasks/api.js, actions/index.js),
 * so they take the app's uuids, not ids. The deployed backend wants uuids on :id even where the
 * repo copy (1 Sep) still reads ids.
 *
 * The session is the named super admin's LIVE console session read from the DB (resolveCompanyLogin):
 * no login form, no code typed. Nothing secret is printed.
 *
 *   npx tsx scripts/qa-users-activate.ts status  --company 198678 --as 97902 --users 28397,28398,28399,28400
 *   npx tsx scripts/qa-users-activate.ts submit  ... --flow 4091 --go
 *   npx tsx scripts/qa-users-activate.ts approve ... --go          (when the signed-in user IS an approver)
 *   npx tsx scripts/qa-users-activate.ts force   ... --go          (super admin force-resolves every step — needs the company
 *                                                                   setting allowed_user_roles_to_force_resolve_approval_requests)
 *   npx tsx scripts/qa-users-activate.ts team    ... --team 140517 --role member --go
 * Without --go every write phase only prints what it would send.
 */
import { resolveCompanyLogin, closeDb } from "../src/db/multiClient.js";
import { CONFIG } from "../src/config.js";

const argv = process.argv.slice(2);
const cmd = argv[0] ?? "status";
const opt = (k: string, d?: string) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const GO = argv.includes("--go");
const company = Number(opt("company", "198678"));
const asUser = Number(opt("as", "97902"));
const users = String(opt("users", "28397,28398,28399,28400")).split(",").map((s) => Number(s.trim())).filter(Boolean);
const flowId = Number(opt("flow", "0"));
const teamId = Number(opt("team", "0"));
const role = opt("role", "member")!;

// the app's uuid (EncryptDecrypt.encode_data) — same as scripts/aw-lib.ts, inlined so this script needs no DLF file
const SP = "gZckDpNXdQ";
export function uuidOf(id: number): string { const s = String(id * 3 + 1022).split(""); const rot = [...s.slice(3), ...s.slice(0, 3)]; return Buffer.from(rot.map((c) => SP[Number(c)]).join("")).toString("base64"); }
export function idOf(uuid: string): number { const raw = Buffer.from(uuid, "base64").toString(); const d = raw.split("").map((c) => String(SP.indexOf(c))); return (Number([...d.slice(-3), ...d.slice(0, -3)].join("")) - 1022) / 3; }

type Res = { status: number; json: any; text: string };
async function main() {
  const login = await resolveCompanyLogin(company, asUser);
  if (!login || login.userId !== asUser) throw new Error(`user ${asUser} has no live console session on company ${company} — ask the tester to sign in once`);
  const base = CONFIG.apiUrl.replace(/\/$/, "");
  const device = Buffer.from(JSON.stringify({ "device-type": "web-console", uuid: Math.random().toString(36).slice(2, 12) })).toString("base64");
  const headers: Record<string, string> = { "access-token": login.accessToken, "lightspeed-token": device, "app-version": String(login.appVersion ?? ""), "Content-Type": "application/json" };
  const api = async (method: string, path: string, body?: unknown): Promise<Res> => {
    const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
    const text = await r.text(); let json: any = text; try { json = JSON.parse(text); } catch { /* text */ }
    return { status: r.status, json, text };
  };
  const err = (r: Res) => (r.json?.error ? `${r.json.error.code ?? ""} ${r.json.error.message ?? ""}`.trim() : r.status === 200 ? "ok" : `HTTP ${r.status} ${r.text.slice(0, 160)}`);

  const cfg = await api("GET", "/v1/dashboard_configuration");
  const me = cfg.json?.config?.user ?? cfg.json?.user;
  const ws = me?.company?.uuid ? idOf(me.company.uuid) : null;
  console.log(`signed in as ${me?.first_name ?? "?"} ${me?.last_name ?? ""} (role ${me?.role}), workspace ${ws} ${me?.company?.name ?? ""}`);
  if (ws !== company) throw new Error(`the session's workspace is ${ws}, not ${company} — stop`);

  const pending = async () => { const p = await api("GET", "/approval_workflow/approval_requests/get_pending_approvals"); return (p.json?.pending_tasks ?? []) as any[]; };
  const userTasks = (tasks: any[]) => tasks.filter((t) => t.item_type === "User" && users.includes(idOf(String(t.item_uuid ?? ""))));

  if (cmd === "status") {
    for (const id of users) {
      const u = uuidOf(id);
      const w = await api("GET", `/users/${u}/approval_workflows`);
      const flows = Array.isArray(w.json) ? w.json.map((f: any) => `${idOf(f.uuid)}:${f.name ?? "(no name)"}:${f.status}`).join(" | ") : err(w);
      const a = await api("GET", `/users/${u}/get_approvals`);
      console.log(`user ${id}: workflows → ${flows}; approval requests → ${Array.isArray(a.json) ? a.json.length : err(a)} ${JSON.stringify(a.json).slice(0, 160)}`);
    }
    const mine = userTasks(await pending());
    console.log(`pending on me for these users: ${mine.length}`, mine.map((t) => `${t.id}:${t.title}`).join(" | "));
    return;
  }

  if (cmd === "submit") {
    if (!flowId) throw new Error("--flow <approval flow id> needed (see status)");
    for (const id of users) {
      const u = uuidOf(id);
      const have = await api("GET", `/users/${u}/get_approvals`);
      if (Array.isArray(have.json) && have.json.length) { console.log(`user ${id}: already has ${have.json.length} approval request(s) — skip`); continue; }
      const body = { approval_flow_uuid: uuidOf(flowId), remarks: "QA set-up: spine QA user for sheet cases that need a second person", attachments: [] };
      if (!GO) { console.log(`would POST /users/${u}/submit_for_approval`, JSON.stringify(body)); continue; }
      const r = await api("POST", `/users/${u}/submit_for_approval`, body);
      const q = r.json?.approval_request;
      console.log(`user ${id}: submit → ${r.status} ${q ? `request ${q.id} ${q.status} step ${q.current_step}/${q.total_steps}` : err(r) + " " + JSON.stringify(r.json).slice(0, 200)}`);
    }
    return;
  }

  if (cmd === "approve") {
    const mine = userTasks(await pending());
    console.log(`pending user approvals on me for these users: ${mine.length}`);
    for (const t of mine) {
      const line = `${t.id} "${t.title}" (user ${idOf(t.item_uuid)}) requested by ${t.requested_by_user?.name ?? "?"}`;
      const approverUuid = t.uuid ?? (typeof t.id === "number" ? uuidOf(t.id) : t.id);
      if (!GO) { console.log(`would POST /approval_workflow/approval_requests/resolve_approval {approver_uuid: ${approverUuid}, resolution: "accepted"} for ${line}`); continue; }
      const r = await api("POST", "/approval_workflow/approval_requests/resolve_approval", { approver_uuid: approverUuid, resolution: "accepted", remarks: "QA set-up", attachments: [] });
      console.log(`${line} → ${r.status} ${err(r)}`);
    }
    return;
  }


  if (cmd === "force") {
    // The signed-in super admin resolves each step's first pending approver in turn (force-resolve), until the request completes.
    for (const id of users) {
      const u = uuidOf(id);
      for (let round = 0; round < 8; round++) {
        const a = await api("GET", `/users/${u}/get_approvals`);
        const req = (Array.isArray(a.json) ? a.json : []).find((x: any) => x.status === "pending") ?? (Array.isArray(a.json) ? a.json[0] : null);
        if (!req) { console.log(`user ${id}: no approval request`); break; }
        if (req.status !== "pending") { console.log(`user ${id}: request ${req.uuid} is ${req.status}`); break; }
        const step = (req.approval_steps ?? []).find((s: any) => s.status === "pending");
        const appr = step?.approvers?.find((x: any) => x.status === "pending");
        if (!appr) { console.log(`user ${id}: request pending but no pending approver found — ${JSON.stringify(req.approval_steps).slice(0, 200)}`); break; }
        const who = (appr.requested_from ?? []).join("/") || "?";
        if (!GO) { console.log(`would force-resolve user ${id} step ${(req.approval_steps ?? []).indexOf(step) + 1} approver ${appr.uuid} (${who})`); break; }
        const r = await api("POST", "/approval_workflow/approval_requests/resolve_approval", { approver_uuid: appr.uuid, resolution: "accepted", remarks: "QA set-up (force-resolved by the QA super admin)", attachments: [] });
        console.log(`user ${id}: step ${(req.approval_steps ?? []).indexOf(step) + 1} approver ${who} → ${r.status} ${err(r)}`);
        if (r.status !== 200) break;
      }
    }
    return;
  }

  if (cmd === "team") {
    if (!teamId) throw new Error("--team <id> needed");
    const body = { team_uuid: uuidOf(teamId), users: users.map((id) => ({ uuid: uuidOf(id), role })) };
    if (!GO) { console.log("would POST /teams/add_member_dashboard", JSON.stringify(body)); return; }
    const r = await api("POST", "/teams/add_member_dashboard", body);
    console.log(`add to team ${teamId} → ${r.status} ${err(r)} ${JSON.stringify(r.json).slice(0, 200)}`);
    return;
  }
  throw new Error(`unknown command ${cmd}`);
}

if (process.argv[1] && /qa-users-activate\.ts$/.test(process.argv[1])) main().catch((e) => { console.error(String(e?.message ?? e)); process.exitCode = 1; }).finally(() => closeDb().catch(() => {}));
