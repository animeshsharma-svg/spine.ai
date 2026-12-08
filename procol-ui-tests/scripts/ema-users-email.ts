// Moves the three test users to the tester's personal Gmail (plus-aliases for Bikram and Chetan) and updates users.json.
//   npx tsx scripts/ema-users-email.ts --base animeshsharmaa208@gmail.com
import { readFileSync, writeFileSync } from "node:fs";
import { api, errOf } from "./aw-lib";
const F = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals/users.json";
const U = JSON.parse(readFileSync(F, "utf8"));
const base = process.argv[process.argv.indexOf("--base") + 1]; const [local, domain] = base.split("@");
const want: Record<string, string> = { asha: base, bikram: `${local}+bikram@${domain}`, chetan: `${local}+chetan@${domain}` };
for (const k of Object.keys(want)) {
  if (U[k].email === want[k]) { console.log(k, "already", want[k]); continue; }
  const r = await api("PATCH", `/users/update_user/${U[k].uuid}`, { name: U[k].name, role: "member", email: want[k], phone: U[k].phone, phone_prefix: "+91" });
  console.log(k, U[k].uuid, r.status, errOf(r), String(r.text).slice(0, 160).replace(/\n/g, " "));
  if (r.status === 200) { U[k].previousEmail = U[k].email; U[k].email = r.json?.email || want[k]; }
}
writeFileSync(F, JSON.stringify(U, null, 1));
