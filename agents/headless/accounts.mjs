#!/usr/bin/env node
/**
 * The Claude sign-ins spine may use (16 Dec 2026) — list them, add one, pick the active one.
 *
 *   node agents/headless/accounts.mjs list            every account, signed in or not, and which one spine uses now
 *   node agents/headless/accounts.mjs use <name>      make <name> the active account ("default" = this Mac's own sign-in)
 *   node agents/headless/accounts.mjs add <name> <configDir> [who]   (add-account.sh calls this after the sign-in)
 *
 * accounts.json (git-ignored) holds only names and config folders — never a token. active-account holds the name spine
 * reads on every call (prototype/src/claude/account.ts), so a switch needs no restart. Only accounts that are yours or
 * assigned to you by Procol's Claude admin.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIST = join(HERE, "accounts.json");
const ACTIVE = join(HERE, "active-account");
const load = () => { try { return JSON.parse(readFileSync(LIST, "utf8")); } catch { return { accounts: {} }; } };
const save = (j) => writeFileSync(LIST, JSON.stringify(j, null, 1) + "\n", { mode: 0o600 });
const active = () => { try { return readFileSync(ACTIVE, "utf8").trim() || "default"; } catch { return "default"; } };
function status(dir) {
  const env = { ...process.env }; delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN;
  if (dir) env.CLAUDE_CONFIG_DIR = dir; else delete env.CLAUDE_CONFIG_DIR;
  try { const s = JSON.parse(spawnSync("claude", ["auth", "status"], { encoding: "utf8", env, timeout: 20_000 }).stdout || "{}"); return s; } catch { return {}; }
}
const line = (name, dir, who) => {
  const s = status(dir);
  const ok = s.loggedIn && s.authMethod === "claude.ai";
  return `${name === active() ? "→" : " "} ${name.padEnd(14)} ${ok ? "signed in" : "NOT signed in"}${s.orgName ? ` · ${s.orgName}` : ""}${s.subscriptionType ? ` · ${s.subscriptionType}` : ""}${who ? ` · ${who}` : ""}  (${dir ?? join(homedir(), ".claude")})`;
};

const [cmd, name, dir, ...rest] = process.argv.slice(2);
if (cmd === "add") {
  if (!/^[a-z0-9][a-z0-9_-]{0,30}$/i.test(name ?? "") || name === "default" || !dir) { console.error("add <name> <configDir> [who]"); process.exit(1); }
  const j = load();
  j.accounts = j.accounts ?? {};
  j.accounts[name] = { configDir: dir, who: rest.join(" ") || j.accounts[name]?.who || "" };
  save(j);
  const s = status(dir);
  if (!(s.loggedIn && s.authMethod === "claude.ai")) { console.log(`Saved "${name}", but it is NOT signed in with a Claude plan yet — run the sign-in again.`); process.exit(2); }
  writeFileSync(ACTIVE, `${name}\n`);
  console.log(`Saved "${name}" and made it the account spine uses now (no restart needed).`);
  console.log(line(name, dir, j.accounts[name].who));
} else if (cmd === "use") {
  const j = load();
  if (name !== "default" && !j.accounts?.[name]) { console.error(`No account "${name}". Known: default, ${Object.keys(j.accounts ?? {}).join(", ") || "(none)"}`); process.exit(1); }
  writeFileSync(ACTIVE, `${name}\n`);
  console.log(`Spine now uses "${name}".`);
  console.log(line(name, name === "default" ? undefined : j.accounts[name].configDir, j.accounts?.[name]?.who));
} else {
  const j = load();
  console.log("Claude accounts spine can use (→ = the one in use; when it reaches its limit spine moves to the next signed-in one):");
  console.log(line("default", undefined, "this Mac's own sign-in"));
  for (const [n, a] of Object.entries(j.accounts ?? {})) console.log(line(n, a.configDir, a.who));
  if (!existsSync(LIST)) console.log("\nAdd one with:  agents/headless/add-account.sh <name>");
}
