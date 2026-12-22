// SIGN ANY EXISTING USER IN, NO SMS: reads the user's phone and the company's UAT code from the read-only DB (never
// printed), writes a temporary env file, runs signin.mjs with it, deletes the env file. Works for companies spine's own
// sign-in list does not know yet (18 Dec: Epsilon Carbon, DLF Hospitality).
//   node signin-db.mjs <who> <company id> <user id>
import { createRequire } from "node:module";
import { writeFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { HELPERS, PT, W, readEnvFile } from "../_lib.mjs";

const [who, company, user] = process.argv.slice(2);
if (!who || !company || !user) { console.log("usage: node signin-db.mjs <who> <company id> <user id>"); process.exit(1); }
const require = createRequire(join(PT, "package.json"));
const pg = require("pg");
const env = readEnvFile(join(PT, ".env"));
const c = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
await c.query("BEGIN READ ONLY");
const u = (await c.query("select u.phone from users u join user_company_mappings m on m.user_id=u.id and m.company_id=$1 and m.status=1 where u.id=$2", [company, user])).rows[0];
const o = (await c.query("select defaults->>'value' v from master_configurations where item_type=1 and config_key='uat_login_otp' and company_id=$1", [company])).rows[0];
await c.query("ROLLBACK"); await c.end();
if (!u?.phone || !o?.v) { console.log(`no ${!u?.phone ? "active user/phone" : "UAT code"} for user ${user} on company ${company}`); process.exit(1); }
const [pre, local] = String(u.phone).split("/");
const tmp = join(W, `.tmp-${who}.env`);
writeFileSync(tmp, `PHONE_PREFIX=${pre}\nPHONE=${local}\nCODE=${o.v}\n`, { mode: 0o600 });
try { process.stdout.write(execFileSync("node", [join(HELPERS, "session", "signin.mjs"), who, tmp], { env: { ...process.env, W } }).toString()); }
catch (e) { process.stdout.write((e.stdout || "").toString()); process.exitCode = 2; }
finally { unlinkSync(tmp); }
