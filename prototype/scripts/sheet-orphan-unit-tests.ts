/**
 * ARG-7LVCC (13 Dec): runs cut off by their server, and browser runs that leave no result.
 *   npx tsx scripts/sheet-orphan-unit-tests.ts
 */
import { mkdtempSync, writeFileSync, readFileSync, utimesSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeOrphanRuns, noResultWhy } from "../src/checks/sheetRunner.js";

let failed = 0;
const ok = (name: string, cond: boolean, got?: unknown) => {
  console.log(`${cond ? "✓" : "✗"} ${name}${cond ? "" : ` — got ${JSON.stringify(got)}`}`);
  if (!cond) failed++;
};

// ── closeOrphanRuns ──
const dir = mkdtempSync(join(tmpdir(), "sheet-runs-"));
const rec = (id: string, extra: Record<string, unknown>) => {
  const f = join(dir, `${id}.json`);
  writeFileSync(f, JSON.stringify({ id, sheet: "s", companyId: 1, startedAt: new Date().toISOString(), status: "running", total: 5, cases: [{ id: "A", status: "Pass", why: "" }], ...extra }));
  return f;
};
rec("dead-pid", { pid: 999_999 });
rec("live-pid", { pid: 4242 });
rec("mine", { pid: process.pid });
const old = rec("old-no-pid", {});
const t = (Date.now() - 45 * 60_000) / 1000;
utimesSync(old, t, t);
rec("fresh-no-pid", {});
rec("done", { status: "done", endedAt: new Date().toISOString(), pid: 999_999 });
const closed = closeOrphanRuns(dir, (pid) => pid === 4242);
ok("a run whose process is gone is closed", closed.includes("dead-pid"), closed);
ok("a run whose process is alive is left running", !closed.includes("live-pid"), closed);
ok("this process's own run is left running", !closed.includes("mine"), closed);
ok("an old record without pid, untouched 30+ min, is closed", closed.includes("old-no-pid"), closed);
ok("a fresh record without pid is left running", !closed.includes("fresh-no-pid"), closed);
ok("a finished run is not touched", !closed.includes("done"), closed);
const r = JSON.parse(readFileSync(join(dir, "dead-pid.json"), "utf8"));
ok("closed run is stopped with an end time", r.status === "stopped" && !!r.endedAt, r.status);
ok("the 4 cases it never reached are named as one reason", (r.blocks ?? []).some((b: any) => b.count === 4 && /server stopped/.test(b.title)), r.blocks);
rmSync(dir, { recursive: true, force: true });

// ── noResultWhy ──
const login = noResultWhy(["[plan] start", "login failed: Invalid OTP 482913 for +91 9876543210"], 1, false);
ok("a failed sign-in says so and is Not run", login.status === "Not run" && /could not sign in/.test(login.why), login);
ok("no code or phone number in the words", !/482913|9876543210/.test(login.why), login.why);
const killed = noResultWhy(["[plan] 2/9 open_event"], null, false);
ok("a browser closed from outside is Not run with that reason", killed.status === "Not run" && /closed from outside/.test(killed.why), killed);
const stopped = noResultWhy([], 0, true);
ok("a run the tester stopped says stopped", stopped.status === "Not run" && /stopped/.test(stopped.why), stopped);
const net = noResultWhy([], 1, false, "net::ERR_TIMED_OUT");
ok("a network failure is still said as such", /network problem/.test(net.why), net);
const other = noResultWhy(["[plan] 1/9 open_prepared", "Error: page.goto: Target closed"], 1, false);
ok("anything else quotes the browser's last words", other.status === "Couldn't tell" && /Target closed/.test(other.why) && /exit code 1/.test(other.why), other);
ok("the old guess is gone", !/it may have been stopped, or the login failed/.test(other.why), other.why);

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
