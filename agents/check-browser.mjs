// smoke test for the browser MCP server: open the buyer console with the saved session, read the page
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const t = new StdioClientTransport({ command: "/Users/animesh/Desktop/procol-rca-wt/agents/node_modules/.bin/playwright-mcp", args: ["--browser", "chrome", "--headless", "--isolated", "--storage-state", "/Users/animesh/Desktop/procol/procol-ui-tests/.auth/browser-session.json", "--viewport-size", "1440,900"], stderr: "pipe" });
const c = new Client({ name: "smoke", version: "0" }); await c.connect(t);
const tools = await c.listTools(); console.log("browser tools:", tools.tools.length, tools.tools.map((x) => x.name).slice(0, 14).join(", "), "…");
const nav = await c.callTool({ name: "browser_navigate", arguments: { url: "https://cpanel.ag-ri.in/purchase-order-flexi" } });
await new Promise((r) => setTimeout(r, 12000));
const snap = await c.callTool({ name: "browser_snapshot", arguments: {} });
const s = String(snap.content?.map((x) => x.text).join("\n") ?? "");
console.log("signed in?", /Purchase Order|Sourcing|Logout|Dashboard/i.test(s) && !/Enter your phone|Login with OTP|Sign in/i.test(s) ? "looks signed in" : "NOT signed in");
console.log(s.split("\n").filter((l) => /heading|tab "|link "Purchase|button "/.test(l)).slice(0, 12).join("\n"));
await c.close(); process.exit(0);
