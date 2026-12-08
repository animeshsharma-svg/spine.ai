// GET one console API path as the M3M buyer (support) and print the reply's shape (read-only)
import "dotenv/config";
import { openClientContext } from "../../src/executor.js";
const [path, depth] = process.argv.slice(2);
const c: any = await openClientContext(43569);
const r = await c.ctx.buyerApi.raw("GET", path);
const show = (v: any, d: number): any => d <= 0 ? (Array.isArray(v) ? `[${v.length}]` : v && typeof v === "object" ? `{${Object.keys(v).slice(0, 12).join(",")}}` : v) : Array.isArray(v) ? v.slice(0, 3).map((x) => show(x, d - 1)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).slice(0, 25).map(([k, x]) => [k, show(x, d - 1)])) : v;
console.log(r.status, r.ok ? JSON.stringify(show(r.data, Number(depth ?? 2))).slice(0, 3000) : r.message);
await c.dispose(); process.exit(0);
