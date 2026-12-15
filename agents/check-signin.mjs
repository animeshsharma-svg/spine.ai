// smoke test for browser_signin: buyer (M3M support login) + vendor (QA_Platform Vendor 1) → shared storage-state file; prints no values
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { readFileSync } from "node:fs";
const t = new StdioClientTransport({ command: "/Users/animesh/Desktop/procol-rca-wt/prototype/node_modules/.bin/tsx", args: ["/Users/animesh/Desktop/procol-rca-wt/agents/procol-mcp/server.ts"], stderr: "pipe" });
const c = new Client({ name: "signin-smoke", version: "0" }); await c.connect(t);
const show = (r) => console.log(String(r.content?.[0]?.text ?? "").slice(0, 500));
const [app, company, who] = process.argv.slice(2);
if (app === "buyer") show(await c.callTool({ name: "browser_signin", arguments: { app: "buyer", company: Number(company), user: Number(who) } }));
else if (app === "vendor") show(await c.callTool({ name: "browser_signin", arguments: { app: "vendor", company: Number(company), vendor_company: Number(who) } }));
else if (app === "refuse") { show(await c.callTool({ name: "browser_signin", arguments: { app: "vendor", company: Number(company), qa_vendor_email: "someone@m3mindia.com" } })); show(await c.callTool({ name: "browser_signin", arguments: { app: "buyer", company: 1, user: 2 } })); }
const st = JSON.parse(readFileSync("/Users/animesh/Desktop/procol/procol-ui-tests/.auth/browser-session.json", "utf8"));
console.log("storage-state origins:", st.origins.map((o) => `${o.origin} [${o.localStorage.map((x) => x.name).join(", ")}]`).join(" | "));
await c.close(); process.exit(0);
