import { api, errOf } from "./aw-lib";
const [approver, resolution, remark] = process.argv.slice(2);
const r = await api("POST", "/approval_workflow/approval_requests/resolve_approval", { approver_uuid: approver, resolution, remarks: remark, attachments: [] });
console.log(resolution, r.status, errOf(r), String(r.text).slice(0, 160));
