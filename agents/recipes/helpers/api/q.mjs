// READ THE UAT DATABASE, SAFELY: one SELECT inside a read-only transaction that is rolled back. Anything that is not a
// SELECT / WITH is refused. Prints the rows as JSON.
//   node q.mjs "<select …>" ['[param, …]']
import { createRequire } from "node:module";
import { join } from "node:path";
import { PT, readEnvFile } from "../_lib.mjs";

const sql = process.argv[2] ?? "";
if (!/^\s*(select|with)\b/i.test(sql)) { console.error("SELECT only"); process.exit(1); }
const require = createRequire(join(PT, "package.json")); const pg = require("pg");
const env = readEnvFile(join(PT, ".env"));
const c = new pg.Client({ connectionString: env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect(); await c.query("BEGIN READ ONLY");
try { const r = await c.query(sql, JSON.parse(process.argv[3] || "[]")); console.log(JSON.stringify(r.rows, null, 1)); }
finally { await c.query("ROLLBACK"); await c.end(); }
