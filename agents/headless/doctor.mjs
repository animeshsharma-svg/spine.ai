#!/usr/bin/env node
/**
 * Check this Mac is ready for headless Claude Code runs on the Claude plan (no API billing).
 *   node agents/headless/doctor.mjs            # checks only, uses no Claude quota
 *   node agents/headless/doctor.mjs --ping     # also one tiny headless call (a few tokens) to prove the sign-in works
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const ok = (m) => console.log(`✔ ${m}`);
const bad = (m) => { console.log(`✘ ${m}`); process.exitCode = 1; };
const warn = (m) => console.log(`! ${m}`);

try { ok(`Claude Code ${execFileSync("claude", ["--version"], { encoding: "utf8" }).trim()}`); } catch { bad("claude is not on PATH — install Claude Code"); process.exit(1); }

for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"]) {
  if (process.env[k]) warn(`${k} is set in this shell — run-case.mjs removes it for its runs, but remove it from your shell profile so plain "claude -p" uses the plan too`);
  else ok(`${k} not set (runs use your Claude plan)`);
}

try {
  const s = JSON.parse(spawnSync("claude", ["auth", "status"], { encoding: "utf8" }).stdout);
  if (!s.loggedIn) bad("not signed in — run: claude auth login");
  else if (s.authMethod !== "claude.ai") warn(`signed in with ${s.authMethod}, not the Claude plan (claude.ai) — runs may be billed to the API`);
  else ok(`signed in with the Claude plan (org ${s.orgName ?? "?"}), sign-in valid until ${s.loginExpiresAt ?? "?"}`);
} catch { warn("could not read `claude auth status`"); }

const mcp = "/Users/animesh/Desktop/procol/.mcp.json";
if (!existsSync(mcp)) bad(`${mcp} missing`);
else {
  const names = Object.keys(JSON.parse(readFileSync(mcp, "utf8")).mcpServers ?? {});
  for (const n of ["procol", "spine", "browser-headless"]) names.includes(n) ? ok(`MCP server "${n}" configured`) : bad(`MCP server "${n}" missing from .mcp.json`);
}
existsSync("/Users/animesh/Desktop/procol/procol-ui-tests/.auth/browser-session.json") ? ok("browser session file exists (browser_signin refreshes it)") : warn("no browser session file yet — the first run calls browser_signin");
warn("Claude in Chrome (--browser chrome): Chrome must be open with the Claude extension signed in to the same account; check once with /chrome in an interactive claude session");

if (process.argv.includes("--ping")) {
  const env = { ...process.env }; delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
  const r = spawnSync("claude", ["-p", "Reply with the word ok.", "--output-format", "json", "--max-turns", "1", "--model", "claude-haiku-5-5", "--no-session-persistence", "--strict-mcp-config", "--permission-mode", "dontAsk"], { encoding: "utf8", env, timeout: 120_000 });
  try {
    const j = JSON.parse(r.stdout.trim().split("\n").pop());
    j.is_error ? bad(`headless call failed: ${j.result}${/OAuth|authenticate/i.test(j.result) ? " — run: claude auth login (then try again)" : ""}`) : ok(`headless call works on the plan (answer: ${String(j.result).slice(0, 40)})`);
  } catch { bad(`headless call gave no JSON: ${(r.stderr || r.stdout).slice(0, 300)}`); }
}
