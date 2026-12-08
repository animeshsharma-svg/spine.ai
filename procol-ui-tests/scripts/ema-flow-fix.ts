// Puts Asha (step 1) and Bikram (step 2) back on the QA workflow if anyone re-saved it. Exit 0 = workflow is correct.
//   npx tsx scripts/ema-flow-fix.ts [--check]
import { readFileSync } from "node:fs";
import { api, errOf } from "./aw-lib";
const DIR = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals";
const U = JSON.parse(readFileSync(`${DIR}/users.json`, "utf8"));
const F = JSON.parse(readFileSync(`${DIR}/flow.json`, "utf8"));
const want = [U.asha.uuid, U.bikram.uuid];
const read = async () => (await api("GET", `/approval_workflow/approval_flows/${F.uuid}`)).json;
const ok = (d: any) => (d?.steps || []).length === 2 && d.steps.every((s: any, i: number) => s.approvers?.length === 1 && s.approvers[0].uuid === want[i]);
let d = await read();
if (ok(d)) { console.log("workflow OK: step 1 Asha, step 2 Bikram"); process.exit(0); }
console.log("workflow CHANGED:", JSON.stringify(d.steps.map((s: any) => [s.name, s.approvers.map((a: any) => a.name)])));
if (process.argv.includes("--check")) process.exit(2);
const upd = await api("PATCH", "/approval_workflow/approval_flows/update_approval_flows", { approval_flows: [{ uuid: F.uuid, name: d.name, approval_type: "close_event_group", config: d.config,
  initiators: d.initiators.map((i: any) => ({ type: i.type, role: i.role, uuid: i.uuid, name: i.name })), conditions: [],
  steps: d.steps.sort((a: any, b: any) => a.order - b.order).map((st: any, i: number) => ({ uuid: st.uuid, name: st.name, order: st.order, expires_in: st.expires_in, config: st.config, approvers: [{ type: "user", uuid: want[i] }] })) }] });
console.log("update", upd.status, errOf(upd));
d = await read();
console.log(ok(d) ? "restored: step 1 Asha, step 2 Bikram" : "STILL WRONG: " + JSON.stringify(d.steps.map((s: any) => s.approvers.map((a: any) => a.name))));
process.exit(ok(d) ? 0 : 1);
