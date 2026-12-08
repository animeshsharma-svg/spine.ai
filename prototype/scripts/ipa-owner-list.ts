/**
 * READ ONLY: the users the Change Owner pop-up offers for a project (GET /event_groups/<uuid>/team_buyers — the same
 * call the pop-up makes). Prints names only, never e-mails or tokens.
 *
 *   npx tsx scripts/ipa-owner-list.ts --company 55379 --eg <eventGroupUuid> [--eg <uuid> …]
 */
import { openClientContext } from "../src/executor.js";

const args = process.argv.slice(2);
const company = Number(args[args.indexOf("--company") + 1] ?? 55379);
const egs = args.flatMap((a, i) => (a === "--eg" ? [args[i + 1]] : []));
const c: any = await openClientContext(company);
try {
  for (const eg of egs) {
    const r = await c.ctx.buyerApi.attempt("GET", `/event_groups/${eg}/team_buyers`);
    const list = Array.isArray(r.data) ? r.data : [];
    console.log(`${eg}: HTTP ${r.status}, ${list.length} user(s)`);
    for (const u of list) console.log(`  ${u.user_name}`);
  }
} finally {
  await c.close?.().catch(() => {});
}
process.exit(0);
