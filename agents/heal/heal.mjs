#!/usr/bin/env node
/**
 * THE HEALER (22 Dec 2026) — the fixing half of spine's healing loop, unattended.
 *
 *   Argus (prototype/src/argus): run → triage (root cause) → platform gaps land in docs/argus/inbox/ARG-*.md
 *   The healer (this file):      one brief → a headless Claude Code session fixes the ROOT cause on branch `heal`
 *                                in its own worktree (../procol-heal-wt), the gate (check.mjs) must pass, commit.
 *   apply:                       merge `heal` into this checkout when no run is going, gate again, tell Argus
 *                                `fix-ready` — Argus then watches the next runs: Verified after 3 passes, Came back if seen again.
 *
 *   node agents/heal/heal.mjs                next brief (a fix that came back first)
 *   node agents/heal/heal.mjs ARG-XXXXX      that brief
 *   node agents/heal/heal.mjs --dry          show the brief and the command, run nothing
 *   node agents/heal/heal.mjs status         what waits, what is healed and not applied yet
 *   node agents/heal/heal.mjs apply          merge the healed fixes here + mark them fix-ready (restart spine after for src/ changes)
 *
 * Safety: the session edits ONLY the heal worktree — never this checkout, never a running spine. It may read, search,
 * edit and run the gate; no network, no git push, no other shell. Nothing is merged or marked fixed unless the gate
 * passes. It uses the Claude plan sign-in (never an API key) — run it from a terminal where `claude auth status` is
 * signed in. A brief that turns out to be a Procol bug or a test-data matter is reported, not "fixed".
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const WT = resolve(ROOT, "..", "procol-heal-wt");
const INBOX = join(ROOT, "docs", "argus", "inbox");
const DECISIONS = join(ROOT, "prototype", "data", "argus", "decisions.json");
const PENDING = join(ROOT, "agents", "heal", "healed.json"); // healed on the branch, not applied yet (git-ignored)
const readJson = (f, d) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } };
const git = (cwd, ...a) => spawnSync("git", a, { cwd, encoding: "utf8" });
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const cmd = args.find((a) => !a.startsWith("--")) ?? "next";

function waiting() {
  const d = readJson(DECISIONS, { issues: {} }).issues ?? {};
  const healed = new Set(readJson(PENDING, []).map((h) => h.id));
  const files = existsSync(INBOX) ? readdirSync(INBOX).filter((f) => /^ARG-[A-Z0-9]{5}\.md$/.test(f)).map((f) => f.slice(0, -3)) : [];
  return files.filter((id) => ["sent", "came-back"].includes(d[id]?.status) && !healed.has(id))
    .sort((a, b) => (d[a]?.status === "came-back" ? 0 : 1) - (d[b]?.status === "came-back" ? 0 : 1) || String(d[a]?.statusAt).localeCompare(String(d[b]?.statusAt)));
}
/** a sheet run still marked "running" whose record was written in the last 15 minutes */
const runGoing = () => {
  const dir = join(ROOT, "prototype", "data", "sheet-runs");
  try { return readdirSync(dir).filter((f) => f.endsWith(".json")).some((f) => Date.now() - statSync(join(dir, f)).mtimeMs < 15 * 60_000 && readJson(join(dir, f), {}).status === "running"); } catch { return false; }
};

if (cmd === "status") {
  const w = waiting(), h = readJson(PENDING, []);
  console.log(w.length ? `Waiting for a fix (${w.length}): ${w.join(", ")}` : "Nothing waits in the inbox.");
  console.log(h.length ? `Healed on branch heal, not applied yet (${h.length}):\n${h.map((x) => `  ${x.id}  ${x.commit}  ${x.summary}`).join("\n")}\n→ node agents/heal/heal.mjs apply` : "Nothing healed is waiting to be applied.");
  process.exit(0);
}

if (cmd === "apply") {
  const h = readJson(PENDING, []);
  if (!h.length) { console.log("Nothing to apply."); process.exit(0); }
  if (runGoing()) { console.log("A run is going — apply after it ends (a merge is safe, but the restart it needs would stop the run)."); process.exit(1); }
  if (git(ROOT, "status", "--porcelain", "--untracked-files=no", "--", "prototype/src", "agents", ".claude", "procol-ui-tests/src").stdout.trim()) { console.log("This checkout has uncommitted code changes — commit them first, then apply."); process.exit(1); }
  const m = git(ROOT, "merge", "--no-edit", "heal");
  if (m.status !== 0) { git(ROOT, "merge", "--abort"); console.log(`The merge did not go through cleanly — nothing applied.\n${(m.stdout + m.stderr).trim().split("\n").slice(-6).join("\n")}`); process.exit(1); }
  const gate = spawnSync("node", [join(ROOT, "agents", "heal", "check.mjs")], { cwd: ROOT, encoding: "utf8" });
  if (gate.status !== 0) { console.log(`Merged, but the gate fails here — look before running anything:\n${gate.stdout.split("\n").slice(-12).join("\n")}`); process.exit(1); }
  for (const x of h) {
    const r = spawnSync(join(ROOT, "prototype", "node_modules", ".bin", "tsx"), ["scripts/argus.ts", "fix-ready", x.id, x.summary], { cwd: join(ROOT, "prototype"), encoding: "utf8" });
    console.log(r.status === 0 ? `${x.id}: fix ready — Argus watches the next runs` : `${x.id}: could not mark fix-ready (${(r.stderr || r.stdout).trim().slice(0, 120)})`);
  }
  writeFileSync(PENDING, "[]\n");
  console.log("Applied. Changes under prototype/src need a spine restart; tools and agent notes are live from the next case.");
  process.exit(0);
}

const id = /^ARG-[A-Z0-9]{5}$/.test(cmd) ? cmd : waiting()[0];
if (!id) { console.log("Nothing waits in the inbox (docs/argus/inbox). Argus fills it after its triage: cd prototype && npx tsx scripts/argus.ts triage"); process.exit(0); }
const briefFile = join(INBOX, `${id}.md`);
if (!existsSync(briefFile)) { console.log(`No brief ${briefFile}`); process.exit(1); }
const brief = readFileSync(briefFile, "utf8");

// the heal worktree: branch `heal`, brought up to this checkout's branch before each heal
const cur = git(ROOT, "rev-parse", "--abbrev-ref", "HEAD").stdout.trim();
if (!dry) {
  if (!existsSync(WT)) { const r = git(ROOT, "worktree", "add", "-B", "heal", WT, cur); if (r.status !== 0) { console.log(`could not make the heal worktree: ${r.stderr.trim()}`); process.exit(1); } }
  const up = git(WT, "merge", "--no-edit", cur);
  if (up.status !== 0) { git(WT, "merge", "--abort"); console.log("The heal branch could not take this checkout's latest commits — apply or reset the heal branch first."); process.exit(1); }
  for (const d of ["prototype/node_modules", "procol-ui-tests/node_modules", "agents/node_modules"]) { const to = join(WT, d); if (!existsSync(to) && existsSync(join(ROOT, d))) { mkdirSync(dirname(to), { recursive: true }); symlinkSync(join(ROOT, d), to); } }
}

const SCHEMA = { type: "object", required: ["fixed", "summary"], properties: {
  fixed: { type: "boolean", description: "true only when the root cause is fixed in code / tools / agent notes and the gate passes" },
  summary: { type: "string", description: "one line: what changed (goes to Argus as the fix line)" },
  not_platform: { type: "string", description: "when this is really a Procol bug or a test-data matter: say why — and change nothing" },
  files: { type: "array", items: { type: "string" } }, test: { type: "string", description: "the unit test added or extended" }, lesson: { type: "string" } } };
const system = `You are spine.ai's healer. You fix ONE platform issue that Argus found, at its ROOT, in this checkout (the heal worktree of spine.ai). Follow .claude/skills/argus/SKILL.md and docs/LESSONS.md.
- The brief's root cause comes from a model's triage: check it against the cases it quotes (run records under ${join(ROOT, "prototype", "data")} are readable) before you build. If it is really a Procol bug or a test-data matter, set not_platform and change nothing.
- Fix it for every case like these, never for one run, client, vendor or event. Places: prototype/src (the runner, the agent's instructions in src/claude/claudeCase.ts), agents/procol-mcp + agents/spine-mcp (the agent's tools — keep their guards: approved companies, QA records, our own records only), agents/recipes, CLAUDE.md (the notes every case agent reads).
- Add or extend a unit test under prototype/scripts/*-unit-tests.ts and list it in agents/heal/tests.json. Add one line to docs/LESSONS.md: what went wrong, the rule now.
- Prove it: run \`node agents/heal/check.mjs\` until it passes. You may not run anything else, commit, push or touch the network.
- Never put a login, phone, code, token or private address in a file. Never weaken a guard to make a case pass.
Your final answer is ONLY the JSON object of the schema.`;
const claudeArgs = ["-p", `Heal this issue.\n\n${brief}`, "--output-format", "json", "--json-schema", JSON.stringify(SCHEMA), "--model", process.env.HEAL_MODEL ?? "claude-opus-5-5",
  "--effort", process.env.HEAL_EFFORT ?? "high", "--max-turns", "120", "--permission-mode", "acceptEdits",
  "--allowedTools", "Read", "Grep", "Glob", "Edit", "Write", "Bash(node agents/heal/check.mjs)", "Bash(node agents/heal/check.mjs:*)",
  "--disallowedTools", "WebFetch", "WebSearch", "NotebookEdit", "--strict-mcp-config", "--append-system-prompt", system, "--add-dir", join(ROOT, "prototype", "data")];
if (dry) { console.log(`Would heal ${id} in ${WT} (branch heal, from ${cur}):\n\n${brief.split("\n").slice(0, 14).join("\n")}\n…\n\nclaude ${claudeArgs.map((a) => (a.length > 60 ? `'${a.slice(0, 57)}…'` : a)).join(" ")}`); process.exit(0); }

console.log(`Healing ${id} on branch heal (${WT}) — this can take 10–30 minutes…`);
const env = { ...process.env }; delete env.ANTHROPIC_API_KEY; delete env.ANTHROPIC_AUTH_TOKEN; // the Claude plan, never API billing
const out = await new Promise((res) => {
  const c = spawn("claude", claudeArgs, { cwd: WT, env, stdio: ["ignore", "pipe", "inherit"] });
  let o = ""; c.stdout.on("data", (b) => (o += b));
  const t = setTimeout(() => { try { c.kill("SIGTERM"); } catch { /* gone */ } }, 45 * 60_000);
  c.on("close", () => { clearTimeout(t); res(o); }); c.on("error", () => { clearTimeout(t); res(o); });
});
let last = null; try { last = JSON.parse(out); } catch { /* no JSON came back */ }
const res = last?.structured_output ?? (() => { const m = String(last?.result ?? "").match(/\{[\s\S]*\}/); try { return m ? JSON.parse(m[0]) : null; } catch { return null; } })();
if (!res) { console.log(`The session ended without a result (${String(last?.subtype ?? last?.result ?? "no answer").slice(0, 160)}). Nothing committed; the worktree keeps what it wrote.`); process.exit(1); }
if (res.not_platform) { git(WT, "checkout", "--", "."); console.log(`${id}: not a platform fix — ${res.not_platform}\nMove it in Argus to "Procol bug" or "Test setup or data"; nothing was changed.`); process.exit(2); }
const gate = spawnSync("node", [join(WT, "agents", "heal", "check.mjs")], { cwd: WT, encoding: "utf8" });
const changed = git(WT, "status", "--porcelain").stdout.trim();
if (!res.fixed || gate.status !== 0 || !changed) {
  console.log(`${id}: NOT healed — ${!changed ? "the session changed nothing" : gate.status !== 0 ? "the gate fails" : "the session says it is not fixed"}.\n${res.summary ?? ""}\n${gate.status !== 0 ? gate.stdout.split("\n").slice(-10).join("\n") : ""}\nThe worktree keeps the attempt: ${WT}`);
  process.exit(1);
}
git(WT, "add", "-A");
const msg = `Heal ${id}: ${String(res.summary).slice(0, 200)}\n\n${res.lesson ? `Lesson: ${res.lesson}\n\n` : ""}Healed by agents/heal/heal.mjs from Argus's brief; gate (agents/heal/check.mjs) green.\n\nCo-Authored-By: Claude <noreply@anthropic.com>`;
const cm = git(WT, "commit", "-q", "-m", msg);
if (cm.status !== 0) { console.log(`could not commit: ${(cm.stdout + cm.stderr).trim().slice(0, 200)}`); process.exit(1); }
const sha = git(WT, "rev-parse", "--short", "HEAD").stdout.trim();
writeFileSync(PENDING, JSON.stringify([...readJson(PENDING, []).filter((x) => x.id !== id), { id, commit: sha, summary: String(res.summary).slice(0, 200), at: new Date().toISOString() }], null, 1) + "\n");
console.log(`${id}: healed on branch heal (${sha}) — ${res.summary}\nNext: node agents/heal/heal.mjs apply   (merges it here when no run is going and tells Argus to watch)`);
