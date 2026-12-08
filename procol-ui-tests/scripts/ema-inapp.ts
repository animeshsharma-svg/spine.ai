// In-app approve / reject as the DLF test user via the same endpoint the Approvals page uses (resolve_approval).
//   npx tsx scripts/ema-inapp.ts <request uuid> accepted|not_accepted "<remark>"
import { api, errOf, uuidOf, DLF } from "./aw-lib";
const [req, resolution, remark] = process.argv.slice(2);
const d = (await api("GET", `/approval_workflow/approval_requests/${req}/approval_steps_details`)).json;
const steps = d?.approval_steps || d?.steps || d || [];
let approverUuid: string | undefined;
for (const s of (Array.isArray(steps) ? steps : [])) for (const a of (s.approvers || [])) if (a.status === "pending" && (a.user_uuid === uuidOf(DLF.testUserId) || a.uuid)) approverUuid ||= a.uuid;
console.log("approver", approverUuid, JSON.stringify(steps).slice(0, 300));
const r = await api("POST", "/approval_workflow/approval_requests/resolve_approval", { approver_uuid: approverUuid, resolution, remarks: remark, attachments: [] });
console.log(resolution, r.status, errOf(r), String(r.text).slice(0, 160));
