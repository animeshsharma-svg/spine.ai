// The `spine` tools from the shell (tonight) — the same functions the MCP server exposes after a reconnect.
//   npx tsx agents/spine-mcp/cli.ts <tool> '<json args>'
// Run from /Users/animesh/Desktop/procol-rca-wt (prototype's tsx resolves the modules). Prints JSON.
import { tools } from "./tools.js";

const [, , name, raw] = process.argv;
if (!name || !(name in tools)) {
  console.log(JSON.stringify({ tools: Object.keys(tools), usage: "npx tsx agents/spine-mcp/cli.ts <tool> '<json>'" }, null, 1));
  process.exit(name ? 2 : 0);
}
let args: any = {};
try { args = raw ? JSON.parse(raw) : {}; } catch (e) { console.log(JSON.stringify({ error: `args are not JSON: ${(e as Error).message}` })); process.exit(2); }
(tools as any)[name](args)
  .then((r: unknown) => { console.log(JSON.stringify(r, null, 1)); process.exit(0); })
  .catch((e: Error) => { console.log(JSON.stringify({ error: e.message.slice(0, 400) })); process.exit(1); });
