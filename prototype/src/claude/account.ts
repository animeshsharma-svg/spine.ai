/**
 * WHICH CLAUDE SIGN-IN SPINE USES (16 Dec 2026). Every `claude` spine starts (the case agent, the case writer, the AI
 * calls in ai/llm.ts) takes its environment from claudeEnv(): the Claude plan (API keys removed) and, when an account
 * other than this Mac's default is active, that account's own config folder (CLAUDE_CONFIG_DIR).
 *
 * Accounts are added with agents/headless/add-account.sh <name> (it signs the account in and makes it active). The list
 * lives in agents/headless/accounts.json (git-ignored, no secrets — only folder names), the active one's name in
 * agents/headless/active-account ("default" or missing = ~/.claude). Both are read on every call, so switching needs no
 * restart. When a call says the plan's limit is reached, switchToNextAccount() moves spine to the next signed-in account.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HEADLESS = resolve(dirname(fileURLToPath(import.meta.url)), "../../../agents/headless");
const LIST = join(HEADLESS, "accounts.json");
const ACTIVE = join(HEADLESS, "active-account");

interface Acc { configDir: string; who?: string }
function accounts(): Record<string, Acc> {
  try { return JSON.parse(readFileSync(LIST, "utf8")).accounts ?? {}; } catch { return {}; }
}
/** the active account's name ("default" = this Mac's own sign-in) */
export function activeAccount(): string {
  try { const n = readFileSync(ACTIVE, "utf8").trim(); if (n && (n === "default" || accounts()[n])) return n; } catch { /* none */ }
  return "default";
}
/** the environment for a `claude` child: the Claude plan, the active account's folder */
export function claudeEnv(name = activeAccount()): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN; // the Claude plan, never API billing
  const dir = name === "default" ? undefined : accounts()[name]?.configDir;
  if (dir) env.CLAUDE_CONFIG_DIR = dir; else delete env.CLAUDE_CONFIG_DIR;
  return env;
}
/** is this account signed in with a Claude plan? (cached a minute per account) */
const seen = new Map<string, { ok: boolean; at: number; org?: string }>();
export function accountSignedIn(name = activeAccount()): { ok: boolean; org?: string } {
  const c = seen.get(name);
  if (c && Date.now() - c.at < 60_000) return c;
  let ok = false, org: string | undefined;
  try {
    const r = spawnSync("claude", ["auth", "status"], { encoding: "utf8", timeout: 20_000, env: claudeEnv(name) });
    const st = JSON.parse(r.stdout || "{}");
    ok = !!(st.loggedIn && st.authMethod === "claude.ai"); org = st.orgName;
  } catch { ok = false; }
  const v = { ok, at: Date.now(), org };
  seen.set(name, v);
  return v;
}
/** the plan words that mean "this account is used up for now" */
export const LIMIT_RE = /usage limit|limit reached|rate limit|out of (credits|usage)|credit balance|plan (has )?expired|subscription/i;
const spent = new Set<string>();
/** this account hit its limit: make the next signed-in account active (returns its name, or null when none is left) */
export function switchToNextAccount(why: string): string | null {
  const now = activeAccount();
  spent.add(now);
  const order = ["default", ...Object.keys(accounts())];
  for (const n of order) {
    if (spent.has(n)) continue;
    if (!accountSignedIn(n).ok) continue;
    try { writeFileSync(ACTIVE, `${n}\n`); } catch { return null; }
    console.log(`[claude] account "${now}" reached its limit (${why.replace(/\s+/g, " ").slice(0, 80)}) — switched to "${n}"`);
    return n;
  }
  console.log(`[claude] account "${now}" reached its limit and no other signed-in account is left`);
  return null;
}
export const accountsFileExists = () => existsSync(LIST);
/** extra thinking: SPINE_CLAUDE_EFFORT=low|medium|high|xhigh|max for EXECUTION (the case agent); writing and AI calls take
 *  SPINE_CLAUDE_EFFORT_WRITE (unset = Claude's default — extra effort there made writing several times slower, 15 Dec) */
export function effortArgs(scope: "run" | "write" = "run"): string[] {
  const e = String((scope === "run" ? process.env.SPINE_CLAUDE_EFFORT : process.env.SPINE_CLAUDE_EFFORT_WRITE) ?? "").trim();
  return /^(low|medium|high|xhigh|max)$/.test(e) ? ["--effort", e] : [];
}
