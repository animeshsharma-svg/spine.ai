// The two-step Bid Proposal workflow for the email-approval run: step 1 = Asha, step 2 = Bikram, no conditions,
// initiators = members of team All Categories (the test user). Named "QA_Platform AW EMA …" so aw-cleanup.ts deletes it.
//   npx tsx scripts/ema-flow.ts [--delete]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { api, errOf, uuidOf, DLF } from "./aw-lib";
const DIR = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals";
const U = JSON.parse(readFileSync(`${DIR}/users.json`, "utf8"));
const F = `${DIR}/flow.json`; const S: any = JSON.parse(existsSync(F) ? readFileSync(F, "utf8") : "{}");
if (process.argv.includes("--delete") && S.uuid) { const d = await api("DELETE", "/approval_workflow/approval_flows/delete_approval_flows", { uuids: [S.uuid] }); console.log("deleted", d.status, errOf(d)); writeFileSync(F, "{}"); process.exit(0); }
if (S.uuid) { const g = await api("GET", `/approval_workflow/approval_flows/${S.uuid}`); console.log("exists", g.status, S.uuid, S.name, JSON.stringify((g.json?.steps || []).map((s: any) => [s.name, (s.approvers || []).map((a: any) => a.name)]))); process.exit(0); }
const name = `QA_Platform AW EMA ${new Date().toISOString().slice(5, 16).replace(/[-:T]/g, "")} Asha then Bikram`;
const step = (n: string, order: number, uuid: string) => ({ name: n, order, expires_in: 86400 * 3, config: { no_of_approvals_required: false }, approvers: [{ type: "user", uuid }] });
const flow = { name, approval_type: "close_event_group", config: { stop_expiry_in_approval: true }, initiators: [{ type: "team", role: "member", uuid: uuidOf(DLF.teamAll), name: "All Categories" }], conditions: [], steps: [step("Step 1 Asha", 0, U.asha.uuid), step("Step 2 Bikram", 1, U.bikram.uuid)] };
const r = await api("POST", "/approval_workflow/approval_flows/create_approval_flows", { approval_flows: [flow] });
const u = r.json?.[0]?.uuid; console.log("create", r.status, errOf(r), u, name, JSON.stringify(r.json).slice(0, 300));
if (u) { writeFileSync(F, JSON.stringify({ uuid: u, name, createdAt: new Date().toISOString() }, null, 1)); const g = await api("GET", `/approval_workflow/approval_flows/${u}`); console.log("steps:", JSON.stringify((g.json?.steps || []).map((s: any) => [s.name, s.order, (s.approvers || []).map((a: any) => a.name || a.uuid)]))); }
