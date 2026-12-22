/**
 * A saved API run as a Postman collection + environment that REPLAYS it on UAT
 * (Aanya, 19 Nov 2026: "give the export button for the requests tab, and the
 * environment or smthing so that if I run the collection on Postman it runs").
 *
 * Built from the run's own record (runStore: journey.steps with actor, call,
 * produced ids and the reply), not from the page's lossy request log, so it
 * knows who made each call, which ids each call created, and where those ids
 * are used later.
 *
 * SIGN-IN, BYTE FOR BYTE AS THE SUITE (procol test/src/auth/token.ts + login.ts):
 *   access-token on generate_otp / verify_otp  = btoa(`${appKey}:${appSecret}`)
 *   access-token on every later call           = btoa(`${appKey}:${appSecret}:${verify.access_token}`)
 *   lightspeed-token                            = btoa(JSON.stringify({ "device-type": "web-console", uuid: <10 nanoid chars> }))
 *   app-version                                 = the console's (buyer, evaluator) or the vendor app's (vendor)
 *   generate_otp body: buyer/evaluator { phone, phone_prefix: "+91" } · vendor { email }
 *   verify_otp body:   the same + { otp, push_token: null, device_info: {…}, device_id: <32 hex> }
 * The exported collection carried phone_prefix "91": UAT answers 422 "Invalid phone
 * number" to that, so no code was ever sent and verify_otp could only fail — the
 * root cause behind the 401/422 cascade seen on 19 Nov. A wrong app key or secret
 * typed into the environment gives 401 on generate_otp itself.
 *
 * The token builders below are the SAME functions the scripts embed (their source
 * text is written into the pre-request / test scripts), and the unit tests compare
 * them with token.ts on identical inputs.
 */

export type Actor = "buyer" | "vendor" | "evaluator" | "platform" | string;

export interface ExportCall {
  method: string;
  path: string;
  body?: unknown;
}

export interface ExportStep {
  n: number;
  title: string;
  actor: Actor;
  call?: ExportCall;
  alsoCalled?: ExportCall[];
  status?: number;
  ms?: number;
  produced?: Record<string, string>;
  response?: unknown;
  verdict?: string;
}

export interface ExportSecrets {
  appKey?: string;
  appSecret?: string;
  vendorAppKey?: string;
  vendorAppSecret?: string;
  buyerPhone?: string;
  buyerOtp?: string;
  vendorOtp?: string;
  evaluatorPhone?: string;
  evaluatorOtp?: string;
}

export interface ExportInput {
  runId: string;
  companyId: number | null;
  companyName: string | null;
  /** the environment's name on the page ("UAT", or a custom host) */
  envLabel: string;
  /** the run's own words for what it did (kept in the description) */
  request: string;
  journeyLabel: string;
  ts: string;
  baseUrl: string;
  consoleAppVersion: string;
  vendorAppVersion: string;
  phonePrefix: string;
  steps: ExportStep[];
  /** the vendor's e-mail, read from the run when it signed a vendor in */
  vendorEmail?: string;
  secrets?: ExportSecrets;
}

export interface PostmanExport {
  name: string;
  slug: string;
  collection: Record<string, unknown>;
  environment: Record<string, unknown>;
  /** facts worth telling the reader (steps that cannot replay, ids left literal) */
  notes: string[];
}

// ── token builders — mirrored from procol test/src/auth/token.ts ─────────────

/** Base64 of an ASCII/UTF-8 string, the way the console's btoa does it. */
export function b64(s: string): string {
  if (typeof btoa === "function") return btoa(unescape(encodeURIComponent(s)));
  return Buffer.from(s, "utf-8").toString("base64");
}
/** 2-segment bootstrap token: `${appKey}:${appSecret}`. */
export function bootstrapToken(appKey: string, appSecret: string): string {
  return b64(`${appKey}:${appSecret}`);
}
/** 3-segment access token: `${appKey}:${appSecret}:${secret}` where secret = verify_otp's access_token. */
export function accessToken(appKey: string, appSecret: string, secret: string): string {
  return b64(`${appKey}:${appSecret}:${secret}`);
}
/** Lightspeed device token: JSON with "device-type" FIRST, then uuid (10 nanoid characters). */
export function lightspeedToken(uuid: string): string {
  return b64(JSON.stringify({ "device-type": "web-console", uuid }));
}
export const NANOID_ALPHABET = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";
/** 10 characters from nanoid's URL alphabet (A-Za-z0-9_-), as nanoid(10) would give. */
export function nanoid10(random: () => number = Math.random): string {
  let out = "";
  for (let i = 0; i < 10; i++) out += NANOID_ALPHABET[Math.floor(random() * NANOID_ALPHABET.length)];
  return out;
}
export function deviceId32(random: () => number = Math.random): string {
  const h = "0123456789abcdef";
  let s = "";
  for (let i = 0; i < 32; i++) s += h[Math.floor(random() * 16)];
  return s;
}
export const DEVICE_INFO = { browser: "Chrome", os: "OS X 10.15.7 64-bit", browser_version: "149.0.0.0", resolution: "1440x900" };

// ── roles ────────────────────────────────────────────────────────────────────

export interface RoleVars {
  role: "buyer" | "vendor" | "evaluator";
  appKey: string;
  appSecret: string;
  appVersion: string;
  token: string;
  lightspeed: string;
  bootstrap: string;
  deviceId: string;
  /** phone + prefix (console users) or email (vendor) */
  idBody: Record<string, string>;
  otp: string;
  label: string;
}

export function roleOf(actor: Actor): "buyer" | "vendor" | "evaluator" | null {
  if (actor === "buyer" || actor === "vendor" || actor === "evaluator") return actor;
  return null;
}

export function roleVars(role: "buyer" | "vendor" | "evaluator"): RoleVars {
  if (role === "vendor")
    return { role, appKey: "vendorAppKey", appSecret: "vendorAppSecret", appVersion: "vendorAppVersion", token: "vendorAccessToken", lightspeed: "vendorLightspeedToken", bootstrap: "vendorBootstrapToken", deviceId: "vendorDeviceId", idBody: { email: "{{vendorEmail}}" }, otp: "vendorOtp", label: "the vendor" };
  if (role === "evaluator")
    return { role, appKey: "appKey", appSecret: "appSecret", appVersion: "consoleAppVersion", token: "evaluatorAccessToken", lightspeed: "evaluatorLightspeedToken", bootstrap: "evaluatorBootstrapToken", deviceId: "evaluatorDeviceId", idBody: { phone: "{{evaluatorPhone}}", phone_prefix: "{{phonePrefix}}" }, otp: "evaluatorOtp", label: "the evaluator" };
  return { role, appKey: "appKey", appSecret: "appSecret", appVersion: "consoleAppVersion", token: "buyerAccessToken", lightspeed: "buyerLightspeedToken", bootstrap: "buyerBootstrapToken", deviceId: "buyerDeviceId", idBody: { phone: "{{buyerPhone}}", phone_prefix: "{{phonePrefix}}" }, otp: "buyerOtp", label: "the buyer" };
}

// ── scripts the collection carries ───────────────────────────────────────────

/** The token builders as script text, so Postman builds them exactly as this file (and token.ts) does. */
export function builderSource(): string[] {
  return [
    `const NANOID_ALPHABET = ${JSON.stringify(NANOID_ALPHABET)};`,
    // Base64 without btoa (deprecated in the Postman sandbox), byte-identical for the ASCII inputs used here.
    `const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";`,
    `const b64 = (s) => { const u = unescape(encodeURIComponent(s)); let o = ""; for (let i = 0; i < u.length; i += 3) { const a = u.charCodeAt(i), b = i + 1 < u.length ? u.charCodeAt(i + 1) : NaN, c = i + 2 < u.length ? u.charCodeAt(i + 2) : NaN; const n = (a << 16) | ((b || 0) << 8) | (c || 0); o += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (isNaN(b) ? "=" : B64[(n >> 6) & 63]) + (isNaN(c) ? "=" : B64[n & 63]); } return o; };`,
    `const bootstrapToken = (appKey, appSecret) => b64(appKey + ":" + appSecret);`,
    `const accessToken = (appKey, appSecret, secret) => b64(appKey + ":" + appSecret + ":" + secret);`,
    `const lightspeedToken = (uuid) => b64(JSON.stringify({ "device-type": "web-console", uuid: uuid }));`,
    `const nanoid10 = () => { let o = ""; for (let i = 0; i < 10; i++) o += NANOID_ALPHABET[Math.floor(Math.random() * NANOID_ALPHABET.length)]; return o; };`,
    `const deviceId32 = () => { const h = "0123456789abcdef"; let s = ""; for (let i = 0; i < 32; i++) s += h[Math.floor(Math.random() * 16)]; return s; };`,
  ];
}

/** Pre-request script of a role's sign-in requests: bootstrap, lightspeed and device id into the environment. */
export function signInPreRequest(v: RoleVars): string[] {
  return [
    ...builderSource(),
    `const key = pm.environment.get(${JSON.stringify(v.appKey)}) || ""; const secret = pm.environment.get(${JSON.stringify(v.appSecret)}) || "";`,
    `if (!key || !secret) console.log("Fill " + ${JSON.stringify(v.appKey)} + " and " + ${JSON.stringify(v.appSecret)} + " in the environment: ${v.label}'s sign-in needs them.");`,
    `pm.environment.set(${JSON.stringify(v.bootstrap)}, bootstrapToken(key, secret));`,
    `if (!pm.environment.get(${JSON.stringify(v.lightspeed)})) pm.environment.set(${JSON.stringify(v.lightspeed)}, lightspeedToken(nanoid10()));`,
    `if (!pm.environment.get(${JSON.stringify(v.deviceId)})) pm.environment.set(${JSON.stringify(v.deviceId)}, deviceId32());`,
  ];
}

/** Test script of verify_otp: the 3-segment token into the environment, or the server's reason in the console. */
export function verifyTest(v: RoleVars): string[] {
  return [
    ...builderSource(),
    `if (pm.response.code < 200 || pm.response.code > 204) console.log("verify_otp (${v.label}) answered " + pm.response.code + ": " + pm.response.text());`,
    `pm.test("signed in as ${v.label} (2xx)", () => pm.response.to.be.success);`,
    `const j = pm.response.json(); if (!j.access_token) throw new Error("no access_token in the reply — keys: " + Object.keys(j).join(", "));`,
    `pm.environment.set(${JSON.stringify(v.token)}, accessToken(pm.environment.get(${JSON.stringify(v.appKey)}) || "", pm.environment.get(${JSON.stringify(v.appSecret)}) || "", j.access_token));`,
  ];
}

export function generateTest(v: RoleVars): string[] {
  return [
    `if (pm.response.code < 200 || pm.response.code > 204) console.log("generate_otp (${v.label}) answered " + pm.response.code + ": " + pm.response.text());`,
    `pm.test("code sent to ${v.label} (2xx)", () => pm.response.to.be.success);`,
  ];
}

/** The status check of a replayed request, with the server's reason in the console when it differs. */
export function statusTest(expected: number | undefined, title: string): string[] {
  if (typeof expected !== "number") return [`pm.test(${JSON.stringify(`${title}: answered`)}, () => pm.response.code > 0);`];
  return [
    `if (pm.response.code !== ${expected}) console.log(${JSON.stringify(`${title}: expected ${expected}, got `)} + pm.response.code + ": " + pm.response.text());`,
    `pm.test(${JSON.stringify(`${title}: status ${expected}, as in the spine.ai run`)}, () => pm.response.to.have.status(${expected}));`,
  ];
}

// ── ids: where each one was first returned, and every later use ──────────────

/** The JSON path to the first place `value` occurs in `obj` ("uuid", "user.company.uuid", "[0].uuid"), or null. */
export function jsonPathOf(obj: unknown, value: string, depth = 0): string | null {
  if (depth > 8 || obj == null) return null;
  if (typeof obj === "string") return obj === value ? "" : null;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const p = jsonPathOf(obj[i], value, depth + 1);
      if (p != null) return `[${i}]${p}`;
    }
    return null;
  }
  if (typeof obj === "object") {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const p = jsonPathOf(v, value, depth + 1);
      if (p != null) return `${/^[A-Za-z_$][\w$]*$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`}${p}`;
    }
  }
  return null;
}

export interface CapturedId {
  name: string;
  value: string;
  /** the step (n) whose reply first carried it */
  fromStep: number;
  /** JSON path inside that reply, or null when it must be taken from a known field */
  path: string | null;
}

const SIGN_IN_FALLBACK_PATHS: Record<string, string> = {
  vendorUserUuid: ".user.uuid",
  vendorCompanyUuid: ".user.company.uuid",
  buyerUserUuid: ".user.uuid",
  buyerCompanyUuid: ".user.company.uuid",
};

/** Literal ids a later request would reuse: every `produced` value, keyed by the step that first returned it. */
export function captureIds(steps: ExportStep[]): CapturedId[] {
  const out: CapturedId[] = [];
  const seen = new Set<string>();
  for (const st of steps) {
    for (const [name, value] of Object.entries(st.produced ?? {})) {
      if (!value || seen.has(name) || typeof value !== "string") continue;
      // Counts and names are not ids; only values that look like Procol ids (base64-ish or digits, 4+ chars).
      if (!/^[A-Za-z0-9+/=_-]{4,}$/.test(value) || /^\d{1,3}$/.test(value)) continue;
      seen.add(name);
      const path = jsonPathOf(st.response, value) ?? SIGN_IN_FALLBACK_PATHS[name] ?? null;
      out.push({ name, value, fromStep: st.n, path });
    }
  }
  return out;
}

/** Replace a literal id, plain or URL-encoded, with its {{variable}}. */
export function substituteText(text: string, ids: CapturedId[], beforeStep: number): string {
  let out = text;
  for (const id of ids) {
    if (id.fromStep >= beforeStep) continue;
    const enc = encodeURIComponent(id.value);
    if (enc !== id.value) out = out.split(enc).join(`{{${id.name}}}`);
    out = out.split(id.value).join(`{{${id.name}}}`);
  }
  return out;
}

export function substituteBody(body: unknown, ids: CapturedId[], beforeStep: number): unknown {
  if (body == null) return body;
  if (typeof body === "string") return substituteText(body, ids, beforeStep);
  if (Array.isArray(body)) return body.map((x) => substituteBody(x, ids, beforeStep));
  if (typeof body === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(body as Record<string, unknown>)) o[k] = substituteBody(v, ids, beforeStep);
    return o;
  }
  return body;
}

/** Test-script lines that save the ids a reply carries. */
export function captureScript(ids: CapturedId[], stepN: number): string[] {
  const mine = ids.filter((i) => i.fromStep === stepN);
  if (!mine.length) return [];
  const lines = [`let j = null; try { j = pm.response.json(); } catch (e) { console.log("reply is not JSON — ids not captured"); }`];
  for (const id of mine) {
    if (!id.path) continue;
    const expr = id.path.startsWith(".") || id.path.startsWith("[") ? `j${id.path}` : "j";
    lines.push(`try { const v = ${expr}; if (v != null) pm.environment.set(${JSON.stringify(id.name)}, String(v)); else console.log(${JSON.stringify(`${id.name} not in the reply at ${id.path}`)}); } catch (e) { console.log(${JSON.stringify(`${id.name}: `)} + e.message); }`);
  }
  return lines;
}

// ── the collection ───────────────────────────────────────────────────────────

const SIGN_IN_PATH = /\/v1\/(generate_otp|verify_otp)\b/;

export function pmUrl(path: string): Record<string, unknown> {
  const [p, q] = path.split("?");
  const query = q
    ? q.split("&").filter(Boolean).map((kv) => {
        const [k, ...v] = kv.split("=");
        return { key: safeDecode(k), value: safeDecode(v.join("=")) };
      })
    : [];
  return { raw: `{{baseUrl}}${p.startsWith("/") ? "" : "/"}${p}${q ? `?${q}` : ""}`, host: ["{{baseUrl}}"], path: p.replace(/^\//, "").split("/").filter(Boolean), ...(query.length ? { query } : {}) };
}
function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

function headers(tokenVar: string, appVersionVar: string, lightspeedVar: string) {
  return [
    { key: "access-token", value: `{{${tokenVar}}}`, type: "text" },
    { key: "lightspeed-token", value: `{{${lightspeedVar}}}`, type: "text" },
    { key: "app-version", value: `{{${appVersionVar}}}`, type: "text" },
    { key: "Content-Type", value: "application/json", type: "text" },
  ];
}

function rawBody(body: unknown) {
  if (body == null || body === "") return undefined;
  return { mode: "raw", raw: typeof body === "string" ? body : JSON.stringify(body, null, 2), options: { raw: { language: "json" } } };
}

function item(name: string, method: string, path: string, hdrs: unknown[], body: unknown, opts: { pre?: string[]; test?: string[]; description?: string } = {}) {
  const it: Record<string, unknown> = { name, request: { method, header: hdrs, url: pmUrl(path), ...(opts.description ? { description: opts.description } : {}) } };
  const b = rawBody(body);
  if (b) (it.request as Record<string, unknown>).body = b;
  const ev: unknown[] = [];
  if (opts.pre?.length) ev.push({ listen: "prerequest", script: { type: "text/javascript", exec: opts.pre } });
  if (opts.test?.length) ev.push({ listen: "test", script: { type: "text/javascript", exec: opts.test } });
  if (ev.length) it.event = ev;
  return it;
}

function signInFolder(v: RoleVars, order: string): Record<string, unknown> {
  const idBody = v.idBody;
  const verifyBody = { ...idBody, otp: `{{${v.otp}}}`, push_token: null, device_info: DEVICE_INFO, device_id: `{{${v.deviceId}}}` };
  const h = headers(v.bootstrap, v.appVersion, v.lightspeed);
  return {
    name: `${order} · Sign in as ${v.label}`,
    description: `Runs first. generate_otp sends ${v.label} a one-time code; verify_otp turns the reply's access_token into the 3-segment access-token every later call of ${v.label} sends. On UAT the code is the tenant's fixed login code (uat_login_otp): put it in ${v.otp}.`,
    item: [
      item(`Send the login code to ${v.label} (generate_otp)`, "POST", "/v1/generate_otp", h, idBody, { pre: signInPreRequest(v), test: generateTest(v) }),
      item(`Enter ${v.label}'s code (verify_otp) → sets ${v.token}`, "POST", "/v1/verify_otp", h, verifyBody, { pre: signInPreRequest(v), test: verifyTest(v) }),
    ],
  };
}

export function slugOf(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

export function buildPostmanExport(input: ExportInput): PostmanExport {
  const notes: string[] = [];
  const steps = [...input.steps].sort((a, b) => a.n - b.n);
  const ids = captureIds(steps);
  const roles = new Set<"buyer" | "vendor" | "evaluator">();
  for (const st of steps) {
    const r = roleOf(st.actor);
    if (r && (st.call || st.alsoCalled?.length)) roles.add(r);
  }
  if (!roles.size) roles.add("buyer");

  const folders: Record<string, unknown>[] = [];
  const letters = ["0a", "0b", "0c"];
  const folderOf: Record<string, string> = {};
  let k = 0;
  for (const r of ["buyer", "vendor", "evaluator"] as const) {
    if (!roles.has(r)) continue;
    folderOf[r] = letters[k++];
    folders.push(signInFolder(roleVars(r), folderOf[r]));
  }

  const runItems: Record<string, unknown>[] = [];
  for (const st of steps) {
    const no = String(st.n).padStart(2, "0");
    const r = roleOf(st.actor) ?? "buyer";
    const v = roleVars(r);
    const call = st.call;
    if (!call || !call.method || !call.path) {
      // A pause or a check with no request: kept in place so the numbering holds, and said so.
      runItems.push(
        item(`${no} · ${st.title} — no request to replay`, "GET", "/v1/dashboard_configuration", headers(v.token, v.appVersion, v.lightspeed), undefined, {
          description: `The original run made no API call here${st.ms ? ` (it waited ${Math.round(st.ms / 1000)} s)` : ""}. This request only keeps ${v.label}'s session warm; nothing is asserted. Disable it if you prefer.`,
          test: [`pm.test(${JSON.stringify(`${no} · ${st.title}: a pause in the original run, nothing checked`)}, () => true);`],
        }),
      );
      notes.push(`Step ${st.n} "${st.title}" made no request; it is kept as a pause.`);
      continue;
    }
    if (SIGN_IN_PATH.test(call.path)) {
      // The role's sign-in folder stands in for this step; the ids its reply produced still get captured there.
      runItems.push(
        item(`${no} · ${st.title} — done by folder ${folderOf[r] ?? "0"}`, "GET", "/v1/dashboard_configuration", headers(v.token, v.appVersion, v.lightspeed), undefined, {
          description: `In the original run this step signed ${v.label} in (generate_otp → verify_otp). The sign-in folder at the top does that for this replay and sets ${v.token}; this request only proves the token works.`,
          test: [`pm.test(${JSON.stringify(`${no} · ${v.label} is signed in (token accepted)`)}, () => pm.response.to.be.success);`],
        }),
      );
      continue;
    }
    const path = substituteText(call.path, ids, st.n);
    const body = substituteBody(call.body, ids, st.n);
    const test = [...statusTest(st.status, `${no} · ${st.title}`), ...captureScript(ids, st.n)];
    const stillLiteral = ids.filter((i) => i.fromStep === st.n && !i.path).map((i) => i.name);
    if (stillLiteral.length) notes.push(`Step ${st.n}: the reply's ${stillLiteral.join(", ")} could not be located in the recorded reply, so later uses stay literal.`);
    runItems.push(item(`${no} · ${st.title}`, call.method.toUpperCase(), path, headers(v.token, v.appVersion, v.lightspeed), body, { test, description: `As ${v.label}.` }));
  }
  folders.push({ name: `1 · The run (${runItems.length} requests, in order)`, item: runItems });

  const client = input.companyName || (input.companyId ? `company ${input.companyId}` : "Procol");
  const when = input.ts ? new Date(input.ts) : new Date();
  const stamp = isNaN(when.getTime()) ? "" : `${when.toISOString().slice(0, 10)} ${String(when.getHours()).padStart(2, "0")}:${String(when.getMinutes()).padStart(2, "0")}`;
  const name = `${client} · ${input.envLabel || "UAT"} · ${input.journeyLabel || "API journey"}${stamp ? ` · ${stamp}` : ""}`;
  const slug = `${slugOf(client)}-${slugOf(input.journeyLabel || "api")}-${(input.ts || new Date().toISOString()).slice(0, 16).replace(/[:T]/g, "-")}`;

  const roleList = [...roles].map((r) => roleVars(r).label).join(", ");
  const collection = {
    info: {
      name,
      description:
        `Exported from spine.ai run ${input.runId}. What the run was: ${input.request}\n\n` +
        `How to run: import this collection AND the environment file of the same name, select that environment, fill appKey/appSecret (the console app's; vendorAppKey/vendorAppSecret for the vendor app when a vendor signs in), ` +
        `${[...roles].map((r) => (r === "vendor" ? "vendorEmail + vendorOtp" : `${r}Phone + ${r}Otp`)).join(", ")}, then Run collection in order. ` +
        `Folder 0 signs ${roleList} in and sets the access tokens; folder 1 replays the run's requests, each as the role that made it. ` +
        `Ids the run created (event, bid, proposal…) are captured from the replies and re-used as {{variables}}, so a fresh run creates fresh records. ` +
        `On UAT the login code is the tenant's fixed code (uat_login_otp); a wrong app key/secret answers 401 on generate_otp, a wrong phone prefix 422 "Invalid phone number".` +
        (notes.length ? `\n\nNotes:\n- ${notes.join("\n- ")}` : ""),
      schema: "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    item: folders,
  };

  const s = input.secrets ?? {};
  const val = (k: string, v: string | undefined, description: string, secret = false) => ({ key: k, value: v ?? "", enabled: true, type: secret ? "secret" : "default", description });
  const values = [
    val("baseUrl", input.baseUrl, "the API the run was made against"),
    val("phonePrefix", input.phonePrefix, "country code WITH the plus sign, as the console sends it"),
    val("consoleAppVersion", input.consoleAppVersion, "app-version header of the buyer console"),
    val("vendorAppVersion", input.vendorAppVersion, "app-version header of the vendor app"),
    val("appKey", s.appKey, "console app key (bootstrap = btoa(appKey:appSecret))", true),
    val("appSecret", s.appSecret, "console app secret", true),
    ...(roles.has("vendor") ? [val("vendorAppKey", s.vendorAppKey, "vendor app key", true), val("vendorAppSecret", s.vendorAppSecret, "vendor app secret", true), val("vendorEmail", input.vendorEmail, "the vendor who bid in the run signs in by e-mail"), val("vendorOtp", s.vendorOtp, "the vendor's UAT login code", true)] : []),
    val("buyerPhone", s.buyerPhone, "the buyer's phone, digits only (the run signed in with the account that operates this client)", true),
    val("buyerOtp", s.buyerOtp, "the buyer's UAT login code", true),
    ...(roles.has("evaluator") ? [val("evaluatorPhone", s.evaluatorPhone, "the evaluator's phone, digits only", true), val("evaluatorOtp", s.evaluatorOtp, "the evaluator's UAT login code", true)] : []),
    ...[...roles].flatMap((r) => {
      const v = roleVars(r);
      return [val(v.bootstrap, "", "set by the sign-in requests"), val(v.lightspeed, "", "set by the sign-in requests"), val(v.deviceId, "", "set by the sign-in requests"), val(v.token, "", `set by verify_otp (${v.label})`)];
    }),
    ...ids.map((i) => val(i.name, "", `set by step ${i.fromStep}'s reply (${i.path ?? "known field"})`)),
  ];
  const environment = { name, values, _postman_variable_scope: "environment" };
  return { name, slug, collection, environment, notes };
}
