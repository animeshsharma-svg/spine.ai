// Creates the people for the email-approval run on DLF UAT (all mail lands in the tester's own inbox:
// Asha = the tester's address, Bikram and Chetan = plus-aliases of it). Saves uuids to evidence/email-approvals/users.json.
//   npx tsx scripts/ema-users.ts [--phone-base 9090909070]
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { api, errOf, idOf } from "./aw-lib";
const OUT = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals/users.json";
const U: any = JSON.parse(existsSync(OUT) ? readFileSync(OUT, "utf8") : "{}");
const base = Number(process.argv.includes("--phone-base") ? process.argv[process.argv.indexOf("--phone-base") + 1] : "9090909070");
const people = [
  { key: "asha", name: "QA Asha Approver", email: "animesh.sharma@procol.in", phone: String(base + 1) },
  { key: "bikram", name: "QA Bikram Approver", email: "animesh.sharma+bikram@procol.in", phone: String(base + 2) },
  { key: "chetan", name: "QA Chetan Colleague", email: "animesh.sharma+chetan@procol.in", phone: String(base + 3) },
];
for (const p of people) {
  if (U[p.key]?.uuid) { console.log(p.key, "already", U[p.key].uuid); continue; }
  const r = await api("POST", "/users/create_user", { name: p.name, email: p.email, phone: p.phone, phone_prefix: "+91", role: "member", teams: [], erpId: undefined });
  const j = r.json || {};
  const got = { uuid: j.uuid, id: j.uuid ? idOf(j.uuid) : null, email: j.email, name: `${j.first_name || ""} ${j.last_name || ""}`.trim(), status: j.status, approval: j.approval_status, workflows: j.approval_workflows?.length || 0 };
  console.log(p.key, r.status, errOf(r), JSON.stringify(got));
  if (r.status === 200 && j.uuid) {
    if ((j.email || "").toLowerCase() !== p.email.toLowerCase()) console.log("  !! an existing user was mapped instead (email differs) — not saving; rerun with another --phone-base after removing it");
    else { U[p.key] = { ...got, phone: p.phone, wanted: p.email }; writeFileSync(OUT, JSON.stringify(U, null, 1)); }
  }
}
console.log(JSON.stringify(U, null, 1));
