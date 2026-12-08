// Workflow D for regression: one step, approver = the DLF test user (whose session the run holds), so in-app approve/reject can be exercised.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { api, errOf, uuidOf, DLF } from "./aw-lib";
const F = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals/flows-extra.json";
const S: any = JSON.parse(existsSync(F) ? readFileSync(F, "utf8") : "{}");
if (S.D?.uuid) { console.log("D exists", S.D.uuid); process.exit(0); }
const name = `QA_Platform AW EMA ${new Date().toISOString().slice(5, 16).replace(/[-:T]/g, "")} test user only`;
const r = await api("POST", "/approval_workflow/approval_flows/create_approval_flows", { approval_flows: [{ name, approval_type: "close_event_group", config: { stop_expiry_in_approval: true }, initiators: [{ type: "team", role: "member", uuid: uuidOf(DLF.teamAll), name: "All Categories" }], conditions: [], steps: [{ name: "Step 1 test user", order: 0, expires_in: 86400 * 3, config: { no_of_approvals_required: false }, approvers: [{ type: "user", uuid: uuidOf(DLF.testUserId) }] }] }] });
console.log(r.status, errOf(r), r.json?.[0]?.uuid, name);
if (r.json?.[0]?.uuid) { S.D = { uuid: r.json[0].uuid, name }; writeFileSync(F, JSON.stringify(S, null, 1)); }
