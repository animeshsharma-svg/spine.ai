// read-only SELECT helper for this session: npx tsx scripts/_q.ts "<select …>"
import "dotenv/config";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PROCOL_TEST } from "../src/executor.js";
const { query } = await import(pathToFileURL(join(PROCOL_TEST, "src", "db/pool.ts")).href);
const sql = process.argv[2] ?? "";
if (!/^\s*select\b/i.test(sql)) throw new Error("SELECT only");
const rows = await query(sql, []);
console.log(JSON.stringify(rows, null, 1).slice(0, 8000));
process.exit(0);
