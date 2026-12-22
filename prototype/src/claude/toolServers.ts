/**
 * THE AGENT'S TOOL SERVERS, FROM THIS CHECKOUT (22 Dec 2026): .mcp.json named one laptop's folders, so on any other
 * Mac the agent's procol / spine / browser servers pointed at paths that did not exist. Spine now builds them from
 * where this file is, and the spine server talks to the port THIS spine is running on (PORT, default 4300).
 * Env a server has in .mcp.json is kept (values that are ${…} placeholders for interactive sessions are not).
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PROTO = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const RCA = resolve(PROTO, "..");

export type ToolServer = { command: string; args: string[]; env?: Record<string, string> };

/** the browser server's program: missing until `npm install` has run in agents/ */
export const PLAYWRIGHT_MCP = join(RCA, "agents", "node_modules", ".bin", "playwright-mcp");

export function toolServers(): { procol: ToolServer; spine: ToolServer; browser: ToolServer } {
  let fromFile: Record<string, any> = {};
  try { fromFile = JSON.parse(readFileSync(join(RCA, ".mcp.json"), "utf8")).mcpServers ?? {}; } catch { /* none: defaults */ }
  const envOf = (name: string): Record<string, string> =>
    Object.fromEntries(Object.entries(fromFile[name]?.env ?? {}).filter(([, v]) => typeof v === "string" && !v.includes("${"))) as Record<string, string>;
  const tsx = join(PROTO, "node_modules", ".bin", "tsx");
  return {
    procol: { command: tsx, args: [join(RCA, "agents", "procol-mcp", "server.ts")], env: envOf("procol") },
    spine: { command: tsx, args: [join(RCA, "agents", "spine-mcp", "server.ts")], env: { ...envOf("spine"), SPINE_URL: `http://127.0.0.1:${process.env.PORT ?? 4300}` } },
    browser: { command: PLAYWRIGHT_MCP, args: [] },
  };
}

/** what is missing for the tool servers on this computer, in plain words ("" = nothing) */
export function toolServersMissing(): string {
  if (!existsSync(join(PROTO, "node_modules", ".bin", "tsx"))) return "the prototype's packages are not installed — run `npm install` in prototype/";
  if (!existsSync(PLAYWRIGHT_MCP)) return "the agents' packages are not installed — run `npm install` in agents/";
  return "";
}
