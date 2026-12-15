// smoke test for the procol MCP server: list tools, call the read-only ones
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const t = new StdioClientTransport({ command: "/Users/animesh/Desktop/procol-rca-wt/prototype/node_modules/.bin/tsx", args: ["/Users/animesh/Desktop/procol-rca-wt/agents/procol-mcp/server.ts"], stderr: "pipe" });
const c = new Client({ name: "smoke", version: "0" });
await c.connect(t);
const tools = await c.listTools();
console.log("tools:", tools.tools.map((x) => x.name).join(", "));
const show = (r) => console.log(String(r.content?.[0]?.text ?? "").slice(0, 400).replace(/\n/g, " "));
show(await c.callTool({ name: "ids", arguments: { encode: [24707], decode: ["Y2tRTnBE"] } }));
show(await c.callTool({ name: "db_select", arguments: { sql: "select id, ref_id, status from event_groups where id = $1", params: [103920] } }));
show(await c.callTool({ name: "db_select", arguments: { sql: "update orders set status=0 where id=1" } }));
show(await c.callTool({ name: "procol_request", arguments: { company_id: 43569, method: "POST", path: "/approval_workflow/approval_requests/resolve_approval", body: {}, run: "x" } }));
show(await c.callTool({ name: "frontend_health", arguments: {} }));
await c.close(); process.exit(0);
