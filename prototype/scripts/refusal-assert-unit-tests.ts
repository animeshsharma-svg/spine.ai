/**
 * A refusal the case expects is checked against the refusal (ARG-HZELV, 15 Dec). No model, no network.
 *   npx tsx scripts/refusal-assert-unit-tests.ts
 */
import assert from "node:assert/strict";
import { judgeAssertion, refusalBody } from "../src/checks/apiPlanRunner.js";

const refused = { status: 422, ok: false, data: null, code: "2", message: "Insufficient parameters", ms: 1 };
const j = (path: string, op: string, value: unknown, reply: any = refused) => judgeAssertion({ path, op } as any, reply, value);

// API-XDPRE-011, as it ran on 14 Dec: 422, error.code 2 (a number) — all three now decided, all pass
assert.equal(j("", "status", 422).pass, true);
assert.equal(j("error.code", "equals", 2).pass, true);
assert.equal(j("error.code", "type_is", "number").pass, true);
assert.equal(j("error.message", "contains", "Insufficient").pass, true);
assert.equal(j("$.message", "equals", "Insufficient parameters").pass, true);

// a refusal with a different code fails (it is the case's own check), it is not left undecided
assert.equal(j("error.code", "equals", 455).pass, false);

// the reply's own body wins when it carries the path
const withBody = { ...refused, data: { error: { code: 7, message: "own body" } } };
assert.equal(j("error.code", "equals", 7, withBody).pass, true);

// any other field of a refused read still can't be checked
assert.equal(j("data.status", "equals", "draft").pass, null);
assert.equal(j("event_group.title", "exists", true).pass, null);

// nothing came back / not sent: no refusal to read
assert.equal(refusalBody({ status: 0, data: null, message: "no reply" }, "error.code"), undefined);
assert.equal(refusalBody({ status: 0, data: null, notSent: "vendor-only API" }, "error.code"), undefined);

// an accepted reply is read as before
assert.equal(j("data.status", "equals", "draft", { status: 200, ok: true, data: { data: { status: "draft" } }, ms: 1 }).pass, true);

console.log("refusal-assert: 11/11 ok");
