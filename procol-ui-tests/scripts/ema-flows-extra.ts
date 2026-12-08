// Extra workflows for the email-approval run: B = Asha only (one step), C = Asha OR Bikram in the same step.
// Named "QA_Platform AW EMA …" so aw-cleanup.ts deletes them. Saved to evidence/email-approvals/flows-extra.json
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { api, errOf, uuidOf, DLF } from "./aw-lib";
const DIR = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals";
const U = JSON.parse(readFileSync(`${DIR}/users.json`, "utf8"));
const F = `${DIR}/flows-extra.json`; const S: any = JSON.parse(existsSync(F) ? readFileSync(F, "utf8") : "{}");
const stamp = new Date().toISOString().slice(5, 16).replace(/[-:T]/g, "");
const flow = (name: string, steps: any[]) => ({ name, approval_type: "close_event_group", config: { stop_expiry_in_approval: true }, initiators: [{ type: "team", role: "member", uuid: uuidOf(DLF.teamAll), name: "All Categories" }], conditions: [], steps });
const step = (n: string, order: number, uuids: string[]) => ({ name: n, order, expires_in: 86400 * 3, config: { no_of_approvals_required: false }, approvers: uuids.map((u) => ({ type: "user", uuid: u })) });
const want: Record<string, any> = {
  B: flow(`QA_Platform AW EMA ${stamp} Asha only`, [step("Step 1 Asha", 0, [U.asha.uuid])]),
  C: flow(`QA_Platform AW EMA ${stamp} Asha or Bikram`, [step("Step 1 Asha or Bikram", 0, [U.asha.uuid, U.bikram.uuid])]),
};
for (const k of Object.keys(want)) {
  if (S[k]?.uuid) { console.log(k, "exists", S[k].uuid); continue; }
  const r = await api("POST", "/approval_workflow/approval_flows/create_approval_flows", { approval_flows: [want[k]] });
  const u = r.json?.[0]?.uuid; console.log(k, r.status, errOf(r), u, want[k].name);
  if (u) { S[k] = { uuid: u, name: want[k].name }; writeFileSync(F, JSON.stringify(S, null, 1)); const g = await api("GET", `/approval_workflow/approval_flows/${u}`); console.log("  steps:", JSON.stringify((g.json?.steps || []).map((s: any) => [s.name, (s.approvers || []).map((a: any) => a.name), s.config]))); }
}
