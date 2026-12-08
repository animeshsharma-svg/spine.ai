// What the requester (DLF test user) sees in Procol after email actions: approval history of RFX-2163 and RFX-2166, and the bell.
import { api, errOf } from "./aw-lib";
for (const [label, req] of [["RFX-2163 (approved by email, 2 steps)", "ZHBjWmdE"], ["RFX-2166 (consulted + answered by email)", "ZE5YWmdE"]] as const) {
  const r = await api("GET", `/approval_workflow/approval_requests/${req}/approval_steps_details`);
  const steps = (r.json?.approval_steps || r.json || []);
  console.log(label, r.status, errOf(r), JSON.stringify((Array.isArray(steps) ? steps : []).map((s: any) => ({ step: s.name, type: s.step_type || s.meta_data?.step_type, approvers: (s.approvers || []).map((a: any) => `${a.name}:${a.status}:${(a.remarks || a.approval_remarks?.remarks || a.comment || "").toString().slice(0, 60)}`) }))).slice(0, 900));
}
const n = await api("GET", "/notification/menu_items?page=1");
const items = n.json?.notifications || n.json?.data || n.json?.menu_items || n.json || [];
console.log("bell", n.status, errOf(n), JSON.stringify((Array.isArray(items) ? items : []).slice(0, 12).map((x: any) => `${x.created_at || x.time || ""} ${(x.title || x.message || x.body || JSON.stringify(x)).toString().slice(0, 110)}`)).slice(0, 1800));
