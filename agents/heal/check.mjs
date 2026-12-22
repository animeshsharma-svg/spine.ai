#!/usr/bin/env node
// THE GATE for a heal: the type-check and the fast unit tests must pass before a fix is committed or applied.
//   node agents/heal/check.mjs          (run from the repository root; exit 0 = all green)
// Tests: the list below plus any file named in agents/heal/tests.json (["scripts/x-unit-tests.ts", …]) — a heal
// that adds a unit test adds its path there, so the test guards every later heal too.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PROTO = join(ROOT, "prototype");
const bin = (n) => join(PROTO, "node_modules", ".bin", n);
const BASE = ["scripts/argus-triage-unit-tests.ts", "scripts/vocabulary-gaps-unit-tests.ts"];
let extra = [];
try { extra = JSON.parse(readFileSync(join(ROOT, "agents", "heal", "tests.json"), "utf8")); } catch { /* none yet */ }
const tests = [...new Set([...BASE, ...extra])].filter((t) => /^scripts\/[\w.-]+\.ts$/.test(t) && existsSync(join(PROTO, t)));

let failed = 0;
const run = (label, cmd, args, secs) => {
  const r = spawnSync(cmd, args, { cwd: PROTO, encoding: "utf8", timeout: secs * 1000 });
  const ok = r.status === 0;
  console.log(`${ok ? "✓" : "✗"} ${label}${ok ? "" : `\n${String((r.stdout || "") + (r.stderr || "")).trim().split("\n").slice(-15).join("\n")}`}`);
  if (!ok) failed++;
};
run("type-check (prototype)", bin("tsc"), ["--noEmit", "-p", "."], 300);
for (const t of tests) run(t, bin("tsx"), [t], 180);
for (const f of ["agents/procol-mcp/server.ts", "agents/procol-mcp/helpers.ts", "agents/spine-mcp/server.ts"]) {
  if (existsSync(join(ROOT, f))) run(`parses: ${f}`, join(PROTO, "node_modules", "esbuild", "bin", "esbuild"), [join(ROOT, f), "--log-level=error", "--format=esm", "--platform=node", "--outfile=/dev/null"], 60);
}
console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
