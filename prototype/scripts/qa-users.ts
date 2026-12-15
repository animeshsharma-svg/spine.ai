/**
 * The other people a sheet case needs on a test company: a second buyer, an approver, two requesters
 * (execution brief part 4; Animesh, 3 Dec 2026: "create four QA users … Second Buyer (same role as the main QA
 * buyer), Approver, Requester A, Requester B").
 *
 *   npx tsx scripts/qa-users.ts users  [--company 198678]   create the missing ones (qaIdentities.ensureQaUsers)
 *   npx tsx scripts/qa-users.ts signin [--company 198678] [--key second_buyer]   each signs in once, as a run would
 *   npx tsx scripts/qa-users.ts list   [--company 198678]   what is recorded (data/qa-identities.json, git-ignored)
 *   npx tsx scripts/qa-users.ts activate [--company 198678] [--key approver]   Recover (Users screen) an in_active user, then the QA team
 *
 * Only qa_…@example.com users named "QA_Platform …", only on a company in config/qa-workspaces.json, never a real
 * person. Adding a user to an approval workflow is NOT done here: that is a workflow change and needs a yes each time.
 * Never prints a login code or a token.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { openClientContext, PROCOL_TEST } from "../src/executor.js";
import { ensureQaTeam, ensureQaUsers, loadIdentities, markIdentity, type PersonaSpec } from "../src/checks/qaIdentities.js";

/** The people the bug-case sheet names, and the words it uses for them. */
export const SHEET_PERSONAS: PersonaSpec[] = [
  {
    key: "second_buyer",
    plays: ["Second Buyer", "second buyer", "second test buyer", "second authorised buyer", "another buyer session", "Buyer 2"],
    role: "super_admin",
    note: "the same global role as the account runs sign in as on PROCOL DEMO (Procol Support, super admin)",
  },
  { key: "approver", plays: ["Approver", "the approver", "PO approver", "test approver", "award approver"], note: "in an approval workflow only after a yes for that change" },
  { key: "requester_a", plays: ["Requester A", "requester", "the requester", "test requester"] },
  { key: "requester_b", plays: ["Requester B", "second requester"] },
];

const args = process.argv.slice(2);
const arg = (k: string) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const company = Number(arg("company") ?? 198678);
const cmd = args[0] ?? "list";

if (cmd === "list") {
  for (const i of loadIdentities(company)) console.log(`${i.key}: ${i.name} (user ${i.userId}, ${i.status}) — plays ${i.plays.join(" / ")}`);
  process.exit(0);
}

const c: any = await openClientContext(company);
try {
  if (cmd === "users") {
    const r = await ensureQaUsers(company, SHEET_PERSONAS, { buyerApi: c.ctx.buyerApi, onLine: (l) => console.log(l) });
    console.log(`QA users on ${company}: ${r.identities.length} recorded, ${r.created} created now.`);
  } else if (cmd === "activate") {
    // Animesh, 8 Dec: "Yes, activate them … then add them to the QA team by name. If the team add is refused again,
    // send the refusal's own words and the user id." Same calls as the Users screen: user details show
    // status "in_active" as Deleted with a Recover button → POST /users/recover/<uuid>. Read back with SELECT.
    const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);
    for (const id of loadIdentities(company).filter((i) => !arg("key") || i.key === arg("key"))) {
      if (!id.userUuid) { console.log(`✗ ${id.key} (user ${id.userId}): no user uuid recorded, so its details can't be read — run "users" again to record it`); continue; }
      const show = await c.ctx.buyerApi.attempt("GET", `/users/show?user_uuid=${encodeURIComponent(id.userUuid)}`);
      const before = show.data?.status ?? show.data?.user?.status ?? show.data?.data?.status;
      if (!show.ok) { console.log(`✗ ${id.key} (user ${id.userId}): user details refused — HTTP ${show.status} ${show.errorMessage ?? ""}`); continue; }
      if (before === "in_active") {
        const r = await c.ctx.buyerApi.attempt("POST", `/users/recover/${encodeURIComponent(id.userUuid)}`);
        if (!r.ok) console.log(`✗ ${id.key} (user ${id.userId}): Recover refused — HTTP ${r.status} ${r.errorMessage ?? ""} ${JSON.stringify(r.data ?? r.body ?? "").slice(0, 300)}`);
      } else console.log(`… ${id.key} (user ${id.userId}): the Users screen shows "${before}", so Recover was not pressed`);
      const [m] = await query(`select status from user_company_mappings where user_id = $1 and company_id = $2 order by id desc limit 1`, [id.userId, company]);
      const active = Number(m?.status) === 1;
      if (active) markIdentity(company, id.key, { status: "active" } as any);
      console.log(`${active ? "✓" : "✗"} ${id.key} (user ${id.userId}): screen said "${before}"; the company link is now status ${m?.status}`);
    }
    await ensureQaTeam(company, { buyerApi: c.ctx.buyerApi, onLine: (l) => console.log(l) });
  } else if (cmd === "signin") {
    const [{ authenticate }, { CONFIG }, { query }] = await Promise.all([
      import(pathToFileURL(join(PROCOL_TEST, "src", "auth/login.ts")).href),
      import(pathToFileURL(join(PROCOL_TEST, "src", "config.ts")).href),
      import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href),
    ]);
    for (const id of loadIdentities(company).filter((i) => !arg("key") || i.key === arg("key"))) {
      const [u] = await query(`select phone from users where id = $1`, [id.userId]);
      const phone = String(u?.phone ?? "").split("/").pop();
      try {
        // the email marks it a QA test user, the only kind whose Terms of Use the login accepts on its own (705)
        const login = await authenticate({ ...CONFIG.identities.buyer, phone, email: id.email, tenantCompanyId: company });
        console.log(`✓ ${id.key} (${id.name}) signed in${login?.otpSource ? ` with ${login.otpSource}` : ""}`);
      } catch (e) {
        console.log(`✗ ${id.key} (${id.name}) could not sign in — ${String((e as Error).message).split("\n")[0].replace(/\d{6}/g, "******")}`);
      }
    }
  } else {
    console.log(`unknown command ${cmd}`);
  }
} finally {
  await c.dispose().catch(() => {});
}
