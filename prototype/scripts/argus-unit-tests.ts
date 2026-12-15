/**
 * Argus — unit tests for the readers, the fingerprint, the buckets, the grouping and the
 * after-the-fix check. No server, no history: every record here is made up in place.
 *
 *   node --import tsx --test scripts/argus-unit-tests.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fromApiRun, fromPlanRun, fromPoRun, fromSheetRun, type Outcome } from "../src/argus/sources.js";
import { autoBucket, CHECKS, fingerprint, group, normalise, repeats } from "../src/argus/patterns.js";
import { sinceFix } from "../src/argus/argus.js";

const plan = (id: string, at: string, steps: any[], extra: any = {}) => ({
  runId: id,
  ask: "Open the event and invite a vendor",
  companyId: 55379,
  startedAt: at,
  endedAt: at,
  durationMs: 120_000,
  passed: false,
  steps,
  ...extra,
});

test("a browser run's first failed step and its words are the outcome", () => {
  const [o] = fromPlanRun(plan("plan-a", "2026-12-01T10:00:00Z", [{ step: "open_event", status: "ok" }, { step: "invite_vendor", status: "failed", detail: "Procol crashed — Oops! Something Broke Down" }]), "this branch");
  assert.equal(o.passed, false);
  assert.equal(o.step, "invite_vendor");
  assert.match(o.reason!, /Oops/);
  assert.deepEqual(o.okSteps, ["open_event"]);
});

test("a run that ends before any step is named, not silent", () => {
  const [o] = fromPlanRun(plan("plan-b", "2026-12-01T10:00:00Z", [], { exitCode: 1 }), "x");
  assert.equal(o.step, "(before any step)");
  const [p] = fromPlanRun({ ...plan("plan-c", "2026-12-01T10:00:00Z", []), endedAt: undefined }, "x");
  assert.equal(p.step, "(never finished)");
});

test("numbers, ids and quoted names don't split one issue into many", () => {
  const a = normalise('no event titled "spine-ui-automation-21041947" under Live after 30 s (run ZFhYY2RO)');
  const b = normalise('no event titled "spine-ui-automation-88120034" under Live after 45 s (run TmRYZFpaWg==)');
  assert.equal(a, b);
  // A Procol message in quotes keeps its first words: they ARE the issue.
  assert.notEqual(normalise('rejected: "Please add Evaluator to all items"'), normalise('rejected: "Title is missing"'));
});

test("buckets: stop, environment, Procol, setup, platform, unsure", () => {
  const b = (reason: string, failureClass?: string) => autoBucket({ reason, failureClass }).bucket;
  assert.equal(b("Stopped: you asked me to stop"), "stopped");
  assert.equal(b("could not sign in: the one-time code never came"), "environment");
  assert.equal(b("Procol crashed — it showed its error page “Oops! Something Broke Down”"), "procol");
  assert.equal(b("publish was rejected by the app: Please add Evaluator to all the line items"), "setup");
  assert.equal(b("The run ended (exit code 1) before any step ran, and recorded no reason."), "platform");
  assert.equal(b("the app does not meet the check: the badge reads 2"), "unsure");
  assert.equal(b("anything", "environment"), "environment");
  assert.equal(b("anything", "known-bug"), "procol");
});

test("a failed check with a known bug is a Procol bug; its message replaces a bare id", () => {
  const out = fromApiRun(
    {
      id: "r1",
      ts: "2026-12-10T10:00:00Z",
      companyId: 900004,
      checkResults: [
        { id: "JR-API-06", pass: false, verdict: "JR-API-06 — failed: expected the API to refuse it", message: "accepted — made GRN/2026/72", knownBug: { id: "R_107" } },
        { id: "JR-API-07", pass: true },
      ],
    },
    "x",
  );
  const fail = out.find((o) => o.step === "JR-API-06")!;
  assert.match(fail.reason!, /^Known bug R_107: .*made GRN/);
  assert.equal(autoBucket(fail).bucket, "procol");
  assert.deepEqual(out.find((o) => o.passed)?.okSteps, ["JR-API-07"]);
});

test("undecided checks group by verdict across check ids, counted once per run", () => {
  const run = (id: string, at: string) =>
    fromApiRun(
      {
        id,
        ts: at,
        checkResults: [
          { id: "EDGE-1", pass: false, inconclusive: true, verdict: 'rejected, but for a DIFFERENT reason — expected "A", got "B"' },
          { id: "EDGE-2", pass: false, inconclusive: true, verdict: 'rejected, but for a DIFFERENT reason — expected "C", got "D"' },
        ],
      },
      "x",
    );
  const issues = group([...run("r1", "2026-12-01T00:00:00Z"), ...run("r2", "2026-12-02T00:00:00Z")], { now: Date.parse("2026-12-03T00:00:00Z") });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].step, CHECKS);
  assert.deepEqual(issues[0].checks, ["EDGE-1", "EDGE-2"]);
  assert.equal(issues[0].runs, 2);
  assert.equal(issues[0].runIds.length, 2);
  assert.equal(issues[0].bucket, "platform");
});

test("grouping: same words → one issue with runs, minutes and recent count; passes are ignored", () => {
  const now = Date.parse("2026-12-12T00:00:00Z");
  const f = (id: string, at: string) => fromPlanRun(plan(id, at, [{ step: "invite_vendor", status: "failed", detail: `no "Add Bid" control on event ${id}-99812` }]), "x")[0];
  const ok = fromPlanRun(plan("ok", "2026-12-11T00:00:00Z", [{ step: "invite_vendor", status: "ok" }], { passed: true }), "x")[0];
  const issues = group([f("p1", "2026-12-10T00:00:00Z"), f("p2", "2026-11-01T00:00:00Z"), ok], { now });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].runs, 2);
  assert.equal(issues[0].recent, 1);
  assert.equal(issues[0].minutesLost, 4);
  assert.match(issues[0].id, /^ARG-[A-Z0-9]{5}$/);
  assert.equal(issues[0].lastSeen, "2026-12-10T00:00:00Z");
});

test("after a fix: runs that pass the step count; the issue seen again counts against it", () => {
  const fail = (id: string, at: string) => fromPlanRun(plan(id, at, [{ step: "invite_vendor", status: "failed", detail: "Timeout 10000ms exceeded" }]), "x")[0];
  const pass = (id: string, at: string) => fromPlanRun(plan(id, at, [{ step: "invite_vendor", status: "ok" }], { passed: true }), "x")[0];
  const before: Outcome[] = [fail("a", "2026-12-01T00:00:00Z"), fail("b", "2026-12-02T00:00:00Z")];
  const fixAt = "2026-12-03T00:00:00Z";
  const clean = [...before, pass("c", "2026-12-04T00:00:00Z"), pass("d", "2026-12-05T00:00:00Z"), pass("e", "2026-12-06T00:00:00Z")];
  const [issue] = group(clean);
  assert.deepEqual(sinceFix(issue, fixAt, clean), { passed: 3, again: 0 });
  const back = [...clean, fail("f", "2026-12-07T00:00:00Z")];
  const [again] = group(back);
  assert.equal(sinceFix(again, fixAt, back).again, 1);
});

test("after a fix to a run-level issue: later runs that got going count as passing", () => {
  const dead = (id: string, at: string) => fromPlanRun(plan(id, at, [], { exitCode: 1 }), "x")[0];
  const went = (id: string, at: string) => fromPlanRun(plan(id, at, [{ step: "open_event", status: "ok" }, { step: "publish", status: "failed", detail: "other" }]), "x")[0];
  const all = [dead("a", "2026-12-01T00:00:00Z"), dead("b", "2026-12-02T00:00:00Z"), went("c", "2026-12-04T00:00:00Z"), went("d", "2026-12-05T00:00:00Z")];
  const issue = group(all).find((i) => i.step === "(before any step)")!;
  assert.deepEqual(sinceFix(issue, "2026-12-03T00:00:00Z", all), { passed: 2, again: 0 });
});

test("a PO run's failed case and a PO run with no report are both read", () => {
  const [a] = fromPoRun({ runId: "po-1", startedAt: "2026-11-12T00:00:00Z", exitCode: 1, report: { cases: [{ test: { title: "resolve header relations", status: "failed", errorMessage: "422 You are not author" } }] } }, "x");
  assert.equal(a.step, "resolve header relations");
  assert.equal(autoBucket(a).bucket, "setup");
  const [b] = fromPoRun({ runId: "po-2", startedAt: "2026-11-12T00:00:00Z", exitCode: 1, issues: ["not eligible for approval"] }, "x");
  assert.equal(b.passed, false);
  assert.equal(b.step, "(run)");
  assert.deepEqual(fromPoRun({ _clients: {} }, "x"), []); // a config file in the folder is not a run
});

test("the fingerprint ignores which checkout kept the run", () => {
  const r = plan("p", "2026-12-01T00:00:00Z", [{ step: "publish", status: "failed", detail: "Please add Evaluator" }]);
  assert.equal(fingerprint(fromPlanRun(r, "this branch")[0]), fingerprint(fromPlanRun(r, "main checkout")[0]));
});

const sheet = (id: string, at: string, cases: any[], extra: any = {}) => ({ id, sheet: "exec-baseline-a-35", companyId: 198678, startedAt: at, status: "done", total: cases.length, endedAt: at, cases, ...extra });
const kase = (id: string, status: string, why: string, extra: any = {}) => ({ id, title: `case ${id}`, module: "Bid", layer: "ui", priority: "P0", status, why, steps: [], shots: [], ms: 60_000, ...extra });

test("a regression run gives one outcome per finished case, each a minute after the last", () => {
  const out = fromSheetRun(sheet("sheet-a", "2026-12-13T10:00:00Z", [
    kase("C-1", "Pass", "All steps worked.", { steps: [{ n: 1, words: "Open the event.", outcome: "done" }] }),
    kase("C-2", "Fail", "At step 2 the screen did not show it.", { failedStep: "expect_visible", bug: { title: "RFQ button missing" } }),
    kase("C-3", "Couldn't tell", "The browser run ended without a result."),
    kase("C-4", "Not run", "The run was stopped before this case.", { ms: 0 }),
  ]), "main checkout");
  assert.equal(out.length, 4);
  assert.deepEqual(out[0].okSteps, ["C-1", "Open the event."]);
  assert.equal(out[1].step, "expect_visible");
  assert.match(out[1].reason!, /^Filed as a bug: RFQ button missing\. /);
  assert.equal(out[1].at, "2026-12-13T10:02:00.000Z");
  assert.equal(autoBucket(out[2]).bucket, "platform");
  assert.equal(out[3].step, "(not run)");
  assert.equal(autoBucket(out[3]).bucket, "stopped");
  assert.equal(autoBucket({ reason: 'It needs the settings in its "Configs Needed" (template), but the setting could not be switched' }).bucket, "setup");
});

test("a regression run still going is read as far as it got; one left 'running' for half a day is named", () => {
  const going = sheet("sheet-b", "2026-12-13T10:00:00Z", [kase("C-1", "Pass", "ok")], { status: "running", endedAt: undefined, total: 35 });
  assert.equal(fromSheetRun(going, "x", Date.parse("2026-12-13T10:30:00Z")).length, 1);
  const dead = fromSheetRun(going, "x", Date.parse("2026-12-14T10:30:00Z"));
  assert.equal(dead.at(-1)!.step, "(never finished)");
  assert.equal(autoBucket(dead.at(-1)!).bucket, "platform");
});

test("regression issues count runs and cases apart; many cases in one run repeat", () => {
  const why = "The steps could not be turned into browser actions (the model gave no usable plan).";
  const out = fromSheetRun(sheet("sheet-c", "2026-12-13T10:00:00Z", [kase("C-1", "Not run", why), kase("C-2", "Not run", why), kase("C-3", "Not run", why)]), "x");
  const [issue] = group(out, { now: Date.parse("2026-12-13T12:00:00Z") });
  assert.equal(issue.runs, 1);
  assert.equal(issue.cases, 3);
  assert.deepEqual(issue.caseIds, ["C-1", "C-2", "C-3"]);
  assert.ok(repeats(issue));
  assert.equal(issue.bucket, "platform");
  assert.match(issue.title, /^Regression cases not run: /);
});
