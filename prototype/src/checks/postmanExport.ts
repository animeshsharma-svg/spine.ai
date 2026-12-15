/**
 * API AUTOMATIONS → A POSTMAN COLLECTION + ENVIRONMENT (16 Dec 2026), for CI/CD.
 *
 * Exports the API cases that are one plain request (data/api-cases.json + data/api-cases-extra/*.json: method, path,
 * body, expected accept / reject / no-5xx, expected result in words) as a Postman v2.1 collection in the SAME shape the
 * developers' own CI uses (procol-backend/.github/postman/*.json, run by Newman in postman-smoke-test.yml /
 * amns-pr-gate.yml): {{BASE_URL}}, a "0. Sign in" folder (generate_otp → verify_otp, whose test script builds
 * access_token and lightspeed_token), then one folder per feature with one request per case and Postman tests that
 * check what the case expects. The environment carries every variable the requests use; secrets (phone, OTP) stay
 * empty — CI fills them from its own secret store (--env-var). Cases that run through spine's code-based runner (no
 * single request) are listed as not exportable, with the reason, never silently dropped.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data");

interface ApiCase {
  id: string; feature?: string; title?: string; type?: string; priority?: string; severity?: string;
  preconditions?: string; steps?: string[] | string; method?: string; path?: string; body?: unknown;
  expected?: string; expectedResult?: string; rationale?: string; expectedStatus?: number; expectedCode?: number | string;
  notRunnable?: unknown;
}

let cache: Map<string, ApiCase> | null = null;
/** every API case that is one plain request, by id */
export function declarativeApiCases(): Map<string, ApiCase> {
  if (cache) return cache;
  const out = new Map<string, ApiCase>();
  const add = (x: any) => { if (x && typeof x === "object" && x.id && !out.has(String(x.id))) out.set(String(x.id), x as ApiCase); };
  try { const d = JSON.parse(readFileSync(join(DATA, "api-cases.json"), "utf8")); (Array.isArray(d) ? d : d.cases ?? []).forEach(add); } catch { /* none */ }
  const dir = join(DATA, "api-cases-extra");
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((n) => n.endsWith(".json")).sort()) {
    try { const d = JSON.parse(readFileSync(join(dir, f), "utf8")); (Array.isArray(d) ? d : d.cases ?? []).forEach(add); } catch { /* skip a bad file */ }
  }
  cache = out;
  return out;
}

/** what each start-state variable is, for the reader filling the environment */
const VAR_HELP: Record<string, string> = {
  vendorUuid: "a QA vendor company's uuid (invited to the event)",
  productUuid: "a product's uuid in this company's catalogue",
  productQualityUuid: "that product's quality (variant) uuid",
  eventGroupUuid: "the uuid of an event (event group) the run built",
  tradeId: "the uuid of that event's round (trade)",
  lineItemUuid: "a line item uuid of that round",
  bidUuid: "a bid placed on that round",
  proposalUuid: "an awarding proposal of that event",
  locationUuid: "a delivery location (buyer hub) uuid",
  userUuid: "a user uuid of this company",
  prItemId: "a purchase requisition line id",
  stamp: "a unique suffix (Postman fills it with {{$timestamp}})",
};

const SECRET_KEYS = new Set(["Phone_Number", "OTP"]);

function plainSteps(c: ApiCase): string {
  const s = Array.isArray(c.steps) ? c.steps.join("\n") : String(c.steps ?? "");
  return s.trim();
}

function testsFor(c: ApiCase): string[] {
  const exp = String(c.expected ?? "").toLowerCase();
  const words = `${c.expectedResult ?? ""}`;
  const t: string[] = [`pm.test("no server error (5xx)", () => pm.expect(pm.response.code, "the server crashed on this request").to.be.below(500));`];
  if (exp === "accept") t.push(`pm.test("accepted (2xx)", () => pm.expect(pm.response.code, "the case expects the request to be accepted").to.be.within(200, 299));`);
  if (exp === "reject") t.push(`pm.test("refused (4xx)", () => pm.expect(pm.response.code, "the case expects the request to be refused").to.be.within(400, 499));`);
  const status = c.expectedStatus ?? Number(/\bHTTP\s+(\d{3})\b/.exec(words)?.[1] ?? NaN);
  if (Number.isFinite(status) && status >= 200 && status < 600) t.push(`pm.test("HTTP ${status}", () => pm.response.to.have.status(${status}));`);
  const code = c.expectedCode ?? /error\.code\s*(?:=|is|of)?\s*(\d+)/i.exec(words)?.[1];
  if (code !== undefined && code !== null && `${code}` !== "") {
    t.push(`pm.test("error code ${code}", () => { let j = {}; try { j = pm.response.json(); } catch (e) {} const got = (j && j.error && j.error.code !== undefined) ? j.error.code : j && j.code; pm.expect(String(got), "the refusal's error code").to.eql("${code}"); });`);
  }
  return t;
}

const headers = (): Array<{ key: string; value: string }> => [
  { key: "accept", value: "application/json" },
  { key: "content-type", value: "application/json" },
  { key: "access-token", value: "{{access_token}}" },
  { key: "lightspeed-token", value: "{{lightspeed_token}}" },
  { key: "app-version", value: "{{app_version}}" },
];

function urlOf(path: string) {
  const p = path.replace(/\{\{stamp\}\}/g, "{{$timestamp}}");
  const raw = /^https?:\/\//.test(p) ? p : `{{BASE_URL}}${p.startsWith("/") ? "" : "/"}${p}`;
  return { raw };
}

function itemFor(c: ApiCase) {
  const body = c.body === undefined || c.body === null ? undefined
    : { mode: "raw", raw: JSON.stringify(c.body, null, 2).replace(/\{\{stamp\}\}/g, "{{$timestamp}}"), options: { raw: { language: "json" } } };
  const desc = [
    `**${c.title ?? c.id}**`,
    c.preconditions ? `**Before:** ${c.preconditions}` : "",
    plainSteps(c) ? `**Steps:**\n${plainSteps(c)}` : "",
    c.expectedResult ? `**Expected:** ${c.expectedResult}` : "",
    c.rationale ? `**Why it matters:** ${c.rationale}` : "",
    `spine case ${c.id} · ${[c.type, c.priority, c.severity].filter(Boolean).join(" · ")}`,
  ].filter(Boolean).join("\n\n");
  return {
    name: `${c.id} — ${c.title ?? ""}`.slice(0, 200),
    request: { method: String(c.method ?? "GET").toUpperCase(), header: headers(), ...(body ? { body } : {}), url: urlOf(String(c.path)), description: desc },
    event: [{ listen: "test", script: { type: "text/javascript", exec: testsFor(c) } }],
  };
}

/** the two sign-in requests, the developers' way (their M3M collection): the verify script builds the session tokens */
function signInFolder() {
  const pre = { key: "access-token", value: "{{app_token}}" };
  const dev = { key: "lightspeed-token", value: "{{device_token}}" };
  const base = [{ key: "accept", value: "*/*" }, { key: "content-type", value: "application/json" }, pre, dev, { key: "app-version", value: "{{app_version}}" }];
  return {
    name: "0. Sign in",
    description: "Signs the test buyer in with {{Phone_Number}} and {{OTP}} (CI passes both with --env-var from its secret store) and keeps the session in access_token / lightspeed_token for every request after it.",
    item: [
      {
        name: "generate_otp",
        request: { method: "POST", header: base, body: { mode: "raw", raw: JSON.stringify({ phone: "{{Phone_Number}}", phone_prefix: "+91" }, null, 2), options: { raw: { language: "json" } } }, url: { raw: "{{BASE_URL}}/v1/generate_otp" } },
        event: [{ listen: "test", script: { type: "text/javascript", exec: [`pm.test("OTP requested", () => pm.expect(pm.response.code).to.be.within(200, 299));`] } }],
      },
      {
        name: "verify_otp",
        request: { method: "POST", header: base, body: { mode: "raw", raw: JSON.stringify({ phone: "{{Phone_Number}}", otp: "{{OTP}}", phone_prefix: "+91", push_token: null }, null, 2), options: { raw: { language: "json" } } }, url: { raw: "{{BASE_URL}}/v1/verify_otp" } },
        event: [{ listen: "test", script: { type: "text/javascript", exec: [
          `pm.test("signed in", () => pm.expect(pm.response.code).to.be.within(200, 299));`,
          `const j = pm.response.json();`,
          `pm.environment.set("access_token", CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(pm.environment.get("key") + ":" + pm.environment.get("secret") + ":" + j.access_token)));`,
          `pm.environment.set("lightspeed_token", CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(JSON.stringify({ "device-type": "web-console", uuid: j.user && j.user.uuid }))));`,
        ] } }],
      },
    ],
  };
}

export interface PostmanExport {
  collection: unknown; environment: unknown;
  exported: number; skipped: Array<{ id: string; title: string; why: string }>; variables: string[];
}

/**
 * ids = the cases to export (the regression page's picked API cases); none = every exportable API case.
 * titles: optional id → title, so a skipped case is named in words.
 */
export function buildPostmanExport(ids: string[] | null, opts: { name?: string; baseUrl?: string; appVersion?: string; titles?: Record<string, string> } = {}): PostmanExport {
  const store = declarativeApiCases();
  const want = ids && ids.length ? ids : [...store.keys()];
  const skipped: PostmanExport["skipped"] = [];
  const byFeature = new Map<string, unknown[]>();
  const vars = new Set<string>();
  let exported = 0;
  for (const id of want) {
    const c = store.get(id);
    if (!c || !c.method || !c.path) { skipped.push({ id, title: opts.titles?.[id] ?? "", why: "runs through spine's code-based API runner (a sequence it builds at run time), so there is no single request to export yet" }); continue; }
    if (c.notRunnable) { skipped.push({ id, title: c.title ?? "", why: `marked not runnable: ${typeof c.notRunnable === "string" ? c.notRunnable : "needs a person or a state the API cannot build"}` }); continue; }
    for (const m of JSON.stringify([c.path, c.body ?? null]).matchAll(/\{\{(\w+)\}\}/g)) if (m[1] !== "stamp") vars.add(m[1]);
    const f = String(c.feature ?? c.id.split("-")[0] ?? "Other");
    byFeature.set(f, [...(byFeature.get(f) ?? []), itemFor(c)]);
    exported++;
  }
  const day = new Date().toISOString().slice(0, 10);
  const name = opts.name ?? `spine API checks — ${day} (${exported} cases)`;
  const varList = [...vars].sort();
  const howTo = [
    `Exported from spine on ${day}: ${exported} API case${exported === 1 ? "" : "s"}, one request each, with Postman tests for what each case expects.`,
    "",
    "Run it like the developers' CI does:",
    "`npx newman run <this collection> -e <the environment> --env-var \"Phone_Number=$QA_PHONE\" --env-var \"OTP=$QA_OTP\" --reporters cli,junit --reporter-junit-export results.xml`",
    "",
    "Before the first run, fill the start-state variables in the environment (they name records of a test company on the environment you point BASE_URL at):",
    ...varList.map((v) => `- **${v}**: ${VAR_HELP[v] ?? "a record the case's \"Before\" describes"}`),
    "",
    "Folder 0 signs the test buyer in; never put a real person's phone or OTP in the file — CI passes them from its secret store.",
  ].join("\n");
  const collection = {
    info: { name, description: howTo, schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json" },
    event: [{ listen: "prerequest", script: { type: "text/javascript", exec: [
      `// the app's own pre-sign-in token, built from key:secret (the developers' environment uses the same two values)`,
      `if (!pm.environment.get("app_token")) pm.environment.set("app_token", CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(pm.environment.get("key") + ":" + pm.environment.get("secret"))));`,
      `if (!pm.environment.get("device_token")) pm.environment.set("device_token", CryptoJS.enc.Base64.stringify(CryptoJS.enc.Utf8.parse(JSON.stringify({ "device-type": "web-console", uuid: "spine-ci" }))));`,
    ] } }],
    item: [signInFolder(), ...[...byFeature.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([f, item]) => ({ name: f, item }))],
  };
  const env = (key: string, value = "") => ({ key, value, type: SECRET_KEYS.has(key) ? "secret" : "default", enabled: true });
  const environment = {
    name: `spine API checks — environment (${day})`,
    values: [
      env("BASE_URL", opts.baseUrl ?? "https://sec-api.ag-ri.in/api"),
      env("Phone_Number"), env("OTP"),
      env("key", "console_app_key"), env("secret", "console_app_secret"),
      env("app_version", opts.appVersion ?? "9.4.291"),
      env("app_token"), env("device_token"), env("access_token"), env("lightspeed_token"),
      ...varList.map((v) => env(v)),
    ],
    _postman_variable_scope: "environment",
  };
  return { collection, environment, exported, skipped, variables: varList };
}
