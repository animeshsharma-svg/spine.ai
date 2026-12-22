/**
 * Unit tests for the Postman exporter (report/postmanExport.ts).
 *   npx tsx --test prototype/test/postmanExport.test.ts
 * The token builders are compared with the API suite's own (procol test/src/auth/token.ts)
 * on identical inputs: a mismatch there is exactly the sign-in bug of 19 Nov 2026.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  bootstrapToken, accessToken, lightspeedToken, nanoid10, deviceId32, NANOID_ALPHABET,
  captureIds, substituteText, substituteBody, jsonPathOf, captureScript, buildPostmanExport, signInPreRequest, verifyTest, roleVars,
  type ExportStep,
} from "../src/report/postmanExport.ts";

const here = dirname(fileURLToPath(import.meta.url));
const tokenTs = join(here, "..", "..", "procol test", "src", "auth", "token.ts");

test("token builders match procol test/src/auth/token.ts byte for byte", async () => {
  const t = await import(pathToFileURL(tokenTs).href);
  assert.equal(bootstrapToken("key-1", "secret-2"), t.buildBootstrapToken("key-1", "secret-2"));
  assert.equal(accessToken("key-1", "secret-2", "abc.def"), t.buildAccessToken("key-1", "secret-2", "abc.def"));
  // lightspeed: same JSON shape and key order for the same uuid
  const uuid = "AbC_12-xyz";
  const ours = Buffer.from(lightspeedToken(uuid), "base64").toString("utf8");
  assert.equal(ours, JSON.stringify({ "device-type": "web-console", uuid }));
  const theirs = Buffer.from(t.buildLightspeedToken(), "base64").toString("utf8");
  assert.deepEqual(Object.keys(JSON.parse(theirs)), ["device-type", "uuid"]);
  assert.equal(JSON.parse(theirs).uuid.length, 10);
  assert.equal(nanoid10().length, 10);
  assert.match(nanoid10(), /^[A-Za-z0-9_-]{10}$/);
  assert.equal(new Set(NANOID_ALPHABET).size, 64);
  assert.match(deviceId32(), /^[0-9a-f]{32}$/);
});

test("the sign-in scripts build the same tokens as the module (the script text runs in a fake pm)", () => {
  const v = roleVars("buyer");
  const env = new Map<string, string>([["appKey", "k"], ["appSecret", "s"]]);
  const pm = { environment: { get: (x: string) => env.get(x) ?? "", set: (x: string, y: string) => env.set(x, y) }, response: { code: 200, json: () => ({ access_token: "tok" }), text: () => "", to: { be: { success: true } } }, test: (_n: string, f: () => void) => f() };
  const run = (lines: string[]) => new Function("pm", "btoa", "console", lines.join("\n"))(pm, (s: string) => Buffer.from(s, "binary").toString("base64"), { log() {} });
  run(signInPreRequest(v));
  assert.equal(env.get("buyerBootstrapToken"), bootstrapToken("k", "s"));
  const ls = Buffer.from(env.get("buyerLightspeedToken")!, "base64").toString("utf8");
  assert.deepEqual(Object.keys(JSON.parse(ls)), ["device-type", "uuid"]);
  assert.match(env.get("buyerDeviceId")!, /^[0-9a-f]{32}$/);
  run(verifyTest(v));
  assert.equal(env.get("buyerAccessToken"), accessToken("k", "s", "tok"));
});

const steps: ExportStep[] = [
  { n: 1, title: "Sign in as the buyer", actor: "buyer", call: { method: "GET", path: "/v1/dashboard_configuration" }, status: 200, response: { configurations: {} } },
  { n: 2, title: "Create the draft event", actor: "buyer", call: { method: "POST", path: "/event_groups", body: { status: "draft" } }, status: 200, produced: { eventGroupUuid: "a2Rja2da", lineItemUuid: "UVpncFpaZw==", lineItems: "1" }, response: { uuid: "a2Rja2da", line_items: [{ uuid: "UVpncFpaZw==" }] } },
  { n: 3, title: "Add the pricing round", actor: "buyer", call: { method: "POST", path: "/trade/template_input?template_name=trade", body: { event_group_uuid: "a2Rja2da" } }, status: 200, produced: { tradeUuid: "Y3BYRGdw" }, response: { uuid: "Y3BYRGdw" } },
  { n: 4, title: "Publish", actor: "buyer", call: { method: "PATCH", path: "/event_groups/a2Rja2da", body: { status: "active", line_item_uuids: ["UVpncFpaZw=="] } }, status: 200 },
  { n: 6, title: "Sign in as the vendor", actor: "vendor", call: { method: "POST", path: "/v1/verify_otp", body: { email: "qa_v@example.com", otp: "<redacted>" } }, alsoCalled: [{ method: "POST", path: "/v1/generate_otp", body: { email: "qa_v@example.com" } }], produced: { vendorUserUuid: "Y2NORE4=", vendorCompanyUuid: "Y1FjWlhj", vendorEmail: "qa_v@example.com" } },
  { n: 7, title: "Open the round as the vendor", actor: "vendor", call: { method: "GET", path: "/trade/Y3BYRGdw?response_type=template" }, status: 200 },
  { n: 8, title: "Open a bid", actor: "vendor", call: { method: "POST", path: "/v1/bids", body: { trade_request_uuid: "Y3BYRGdw", company_uuid: "Y1FjWlhj" } }, status: 200, produced: { bidUuid: "cGNjRGtE" }, response: { bid_uuid: "cGNjRGtE" } },
  { n: 11, title: "Wait for the bidding window to close", actor: "platform", ms: 49000 },
  { n: 12, title: "Open an award proposal", actor: "buyer", call: { method: "POST", path: "/proposal", body: { event_group_uuid: "a2Rja2da" } }, status: 200, produced: { proposalUuid: "WFpETmQ=" }, response: { uuid: "WFpETmQ=" } },
  { n: 13, title: "Award", actor: "buyer", call: { method: "POST", path: "/proposal/WFpETmQ=/add_response?lot_no=", body: { bid_uuid: "cGNjRGtE" } }, status: 200 },
];

test("ids are captured where first returned and substituted in URLs, query strings and bodies", () => {
  const ids = captureIds(steps);
  const byName = Object.fromEntries(ids.map((i) => [i.name, i]));
  assert.equal(byName.eventGroupUuid.fromStep, 2);
  assert.equal(byName.eventGroupUuid.path, ".uuid");
  assert.equal(byName.lineItemUuid.path, ".line_items[0].uuid");
  assert.equal(byName.vendorCompanyUuid.path, ".user.company.uuid"); // reply redacted: known field
  assert.ok(!byName.lineItems, "a count is not an id");
  assert.equal(substituteText("/event_groups/a2Rja2da", ids, 4), "/event_groups/{{eventGroupUuid}}");
  assert.equal(substituteText("/proposal/WFpETmQ%3D/add_response?lot_no=", ids, 13), "/proposal/{{proposalUuid}}/add_response?lot_no=");
  assert.equal(substituteText("/proposal/WFpETmQ=/add_response?x=WFpETmQ%3D", ids, 13), "/proposal/{{proposalUuid}}/add_response?x={{proposalUuid}}");
  assert.deepEqual(substituteBody({ status: "active", line_item_uuids: ["UVpncFpaZw=="] }, ids, 4), { status: "active", line_item_uuids: ["{{lineItemUuid}}"] });
  // never substituted on the step that creates it, or earlier
  assert.equal(substituteText("/event_groups/a2Rja2da", ids, 2), "/event_groups/a2Rja2da");
  const script = captureScript(ids, 2).join("\n");
  assert.match(script, /pm\.environment\.set\("eventGroupUuid", String\(v\)\)/);
  assert.match(script, /j\.line_items\[0\]\.uuid/);
  assert.equal(jsonPathOf({ a: { b: ["x", "y"] } }, "y"), ".a.b[1]");
});

test("every request carries the token of the role that made it, and no step is dropped", () => {
  const out = buildPostmanExport({ runId: "r1", companyId: 55379, companyName: "Amity University", envLabel: "UAT", request: "features: pr.list", journeyLabel: "RFQ only", ts: "2026-11-19T06:26:40.204Z", baseUrl: "https://api.example/api", consoleAppVersion: "9.4.291", vendorAppVersion: "2.30.308", phonePrefix: "+91", steps, vendorEmail: "qa_v@example.com" });
  const folders = out.collection.item as Array<{ name: string; item: Array<{ name: string; request: { header: Array<{ key: string; value: string }>; url: { raw: string } } }> }>;
  assert.deepEqual(folders.map((f) => f.name.slice(0, 2)), ["0a", "0b", "1 "]);
  const run = folders[2].item;
  assert.equal(run.length, steps.length, "one item per step, pauses and sign-ins included");
  const tokenOf = (name: string) => run.find((i) => i.name.startsWith(name))!.request.header.find((h) => h.key === "access-token")!.value;
  assert.equal(tokenOf("02"), "{{buyerAccessToken}}");
  assert.equal(tokenOf("07"), "{{vendorAccessToken}}");
  assert.equal(tokenOf("08"), "{{vendorAccessToken}}");
  assert.equal(tokenOf("12"), "{{buyerAccessToken}}");
  assert.equal(run.find((i) => i.name.startsWith("07"))!.request.header.find((h) => h.key === "app-version")!.value, "{{vendorAppVersion}}");
  assert.match(run.find((i) => i.name.startsWith("11"))!.name, /no request to replay/);
  assert.match(run.find((i) => i.name.startsWith("06"))!.name, /done by folder 0b/);
  assert.equal(run.find((i) => i.name.startsWith("13"))!.request.url.raw, "{{baseUrl}}/proposal/{{proposalUuid}}/add_response?lot_no=");
  // the sign-in folders send the bootstrap token, the vendor one by e-mail with the vendor app's version
  const vendorSignIn = folders[1].item[0].request;
  assert.equal(vendorSignIn.header.find((h) => h.key === "access-token")!.value, "{{vendorBootstrapToken}}");
  assert.equal(vendorSignIn.header.find((h) => h.key === "app-version")!.value, "{{vendorAppVersion}}");
  const bodyOf = (req: { body?: { raw: string } }) => JSON.parse(req.body!.raw);
  assert.deepEqual(bodyOf(vendorSignIn as never), { email: "{{vendorEmail}}" });
  const buyerVerify = bodyOf(folders[0].item[1].request as never);
  assert.equal(buyerVerify.phone_prefix, "{{phonePrefix}}");
  assert.equal(buyerVerify.device_id, "{{buyerDeviceId}}");
  assert.equal(buyerVerify.push_token, null);
  assert.ok(!out.name.includes("features:"), "the name is not the run's request text");
  assert.ok(out.name.length < 90);
});

test("no secret reaches the files unless asked; with secrets they land only in the environment", () => {
  const base = { runId: "r1", companyId: 1, companyName: "C", envLabel: "UAT", request: "x", journeyLabel: "RFQ only", ts: "2026-11-19T00:00:00.000Z", baseUrl: "https://b", consoleAppVersion: "9", vendorAppVersion: "2", phonePrefix: "+91", steps };
  const plain = buildPostmanExport(base);
  const envVals = (plain.environment.values as Array<{ key: string; value: string }>);
  for (const k of ["appKey", "appSecret", "buyerPhone", "buyerOtp", "vendorOtp", "buyerAccessToken"]) assert.equal(envVals.find((v) => v.key === k)!.value, "", k);
  const withSecrets = buildPostmanExport({ ...base, secrets: { appKey: "KEY-xyz", appSecret: "SECRET-abc", buyerPhone: "9876543210", buyerOtp: "884211" } });
  assert.ok(!JSON.stringify(withSecrets.collection).includes("SECRET-abc"), "the collection never carries a secret");
  assert.ok(!JSON.stringify(withSecrets.collection).includes("884211"));
  assert.equal((withSecrets.environment.values as Array<{ key: string; value: string; type: string }>).find((v) => v.key === "appSecret")!.type, "secret");
  const prefix = (withSecrets.environment.values as Array<{ key: string; value: string }>).find((v) => v.key === "phonePrefix")!.value;
  assert.equal(prefix, "+91", "the prefix carries the plus sign — '91' is refused by UAT (422 Invalid phone number)");
});
