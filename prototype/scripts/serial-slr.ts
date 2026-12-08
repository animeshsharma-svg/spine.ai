/**
 * Serial bidding run — SLR Metaliks Ltd (44158), module 11 (auction team) — the
 * buyer side, signed in with the SLR login kept in procol-ui-tests/.auth/slr.json.
 *
 *   npx tsx scripts/serial-slr.ts login
 *       sign in on screen in spine's own headless browser, keep the session in
 *       procol-ui-tests/.auth/serial-slr.json, photograph /home
 *   npx tsx scripts/serial-slr.ts shot [--url /home] --out SER-SLR-001-1
 *       open a page with the kept session, photograph it, print its text
 *   npx tsx scripts/serial-slr.ts api GET /v1/... [--body '{...}']
 *       one buyer API call as this login, answer printed (trimmed)
 *   … --as team       any command as the Auction Team login (session .auth/serial-slr-team.json)
 *   npx tsx scripts/serial-slr.ts invite --v 1
 *       invite QA SER Vn (qa_ser_vn@example.com) to SLR, the call Vendor
 *       Management's Invite Vendor makes; only the three serial-run addresses
 *
 * The login values and codes are never printed.
 */
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, type Page } from "playwright";

import { PROCOL_TEST } from "../src/executor.js";

const ROOT = join(PROCOL_TEST, "..");
const AUTH = join(ROOT, "procol-ui-tests", ".auth");
const SHOTS = join(ROOT, "prototype", "data", "evidence", "serial", "shots");
const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const KEPT = JSON.parse(readFileSync(join(AUTH, "slr.json"), "utf8")) as {
  apiUrl: string; webUrl: string; companyId: number; loginPhone: string; loginCode: string; teamLoginPhone?: string; teamLoginCode?: string;
};
// --as team: the Auction Team login (a Procol Support login never counts as auction team)
const TEAM = arg("as") === "team";
if (TEAM && !KEPT.teamLoginPhone) throw new Error("no team login in slr.json");
const SLR = { ...KEPT, ...(TEAM ? { loginPhone: KEPT.teamLoginPhone!, loginCode: KEPT.teamLoginCode! } : {}) };
const COMPANY = 44158;
if (SLR.companyId !== COMPANY) throw new Error("slr.json is not SLR Metaliks (44158)");
const statePath = join(AUTH, TEAM ? "serial-slr-team.json" : "serial-slr.json");
mkdirSync(SHOTS, { recursive: true });

const cmd = process.argv[2];
const imp = (rel: string) => import(pathToFileURL(join(PROCOL_TEST, "src", rel)).href);
const redact = (s: string) => s.replaceAll(SLR.loginCode, "<code>").replaceAll(SLR.loginPhone, "<phone>")
  .replace(/"(access_token|access-token|token|otp)"\s*:\s*"[^"]*"/gi, '"$1":"<redacted>"');

async function text(page: Page): Promise<string> {
  return (await page.locator("body").innerText().catch(() => "")).replace(/\n{2,}/g, "\n").slice(0, Number(arg("chars") ?? 4000));
}

async function buyerApi(): Promise<any> {
  const [{ authenticate }, { CONFIG }, { ApiClient }] = await Promise.all([imp("auth/login.ts"), imp("config.ts"), imp("api/client.ts")]);
  const login = await authenticate({
    ...CONFIG.identities.buyer, phone: SLR.loginPhone, otp: SLR.loginCode, tenantCompanyId: COMPANY, baseURL: SLR.apiUrl,
  });
  return ApiClient.create(login, { baseURL: SLR.apiUrl, appVersion: login.appVersion, identity: "buyer", companyId: COMPANY });
}

async function screenLogin(page: Page): Promise<void> {
  await page.goto(`${SLR.webUrl}/login`, { waitUntil: "domcontentloaded" });
  const mobile = page.getByRole("button", { name: /continue with mobile number/i });
  if (await mobile.waitFor({ state: "visible", timeout: 8000 }).then(() => true, () => false)) await mobile.click();
  const phone = page.getByPlaceholder(/phone|mobile/i).or(page.getByRole("textbox", { name: /phone|mobile/i })).first();
  await phone.fill(SLR.loginPhone, { timeout: 30_000 });
  await page.getByRole("button", { name: /send otp|send verification code|get otp|^continue$/i }).first().click();
  const box = page.getByPlaceholder(/otp/i).or(page.getByRole("textbox", { name: /otp|password/i })).first();
  await box.waitFor({ timeout: 30_000 });
  await box.fill(SLR.loginCode);
  await page.getByRole("button", { name: /^log ?in$/i }).or(page.locator('button[type="submit"]')).first().click();
  const left = await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 30_000 }).then(() => true, () => false);
  if (!left) throw new Error("the SLR login did not get past the sign-in screen — stopping, ask the user");
  console.log(`signed in to SLR on screen → ${new URL(page.url()).pathname}`);
}

async function withPage(fn: (page: Page) => Promise<void>, fresh = false): Promise<void> {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...(!fresh && existsSync(statePath) ? { storageState: statePath } : {}),
  });
  const page = await ctx.newPage();
  try {
    await fn(page);
    await ctx.storageState({ path: statePath });
  } finally {
    await browser.close();
  }
}

async function photograph(page: Page, out: string): Promise<void> {
  await page.waitForTimeout(Number(arg("wait") ?? 4000));
  const file = join(SHOTS, `${out}.png`);
  await page.screenshot({ path: file, fullPage: !!arg("full") });
  console.log(`shot: ${file}`);
}

if (cmd === "login") {
  await withPage(async (page) => {
    await screenLogin(page);
    await page.goto(`${SLR.webUrl}/home`, { waitUntil: "domcontentloaded" });
    await photograph(page, arg("out") ?? "SLR-login-home");
    console.log(redact(await text(page)).slice(0, 800));
  }, true);
} else if (cmd === "shot") {
  await withPage(async (page) => {
    await page.goto(`${SLR.webUrl}${arg("url") ?? "/home"}`, { waitUntil: "domcontentloaded" });
    if (page.url().includes("/login")) throw new Error("the kept SLR session has expired — run login again");
    await photograph(page, arg("out") ?? "SLR-shot");
    console.log(redact(await text(page)));
  });
} else if (cmd === "api") {
  const [method, path] = [process.argv[3], process.argv[4]];
  const api = await buyerApi();
  const body = arg("body") ? JSON.parse(arg("body")!) : undefined;
  const r = await api.attempt(method, path, body ? { body } : {});
  console.log(`HTTP ${r.status} ${r.ok ? "ok" : `${r.errorCode ?? ""} ${r.errorMessage ?? ""}`}`);
  console.log(redact(JSON.stringify(r.data ?? null, null, 1)).slice(0, Number(arg("chars") ?? 4000)));
  await Promise.resolve(api.dispose?.()).catch(() => {});
} else if (cmd === "invite") {
  const v = Number(arg("v"));
  if (![1, 2, 3].includes(v)) throw new Error("--v 1|2|3");
  const api = await buyerApi();
  const r = await api.attempt("POST", "/invitations/send_invite", {
    body: {
      invite_type: "vendor_invite", firm_name: `QA SER V${v}`, name: `QA SER V${v}`, email: `qa_ser_v${v}@example.com`,
      category: "manufacturer", address: `QA test address, Sector ${v}`, city_id: 8, skip_vendor_onboarding: true,
    },
  });
  console.log(`invite QA SER V${v}: HTTP ${r.status} ${r.ok ? "ok" : `${r.errorCode ?? ""} ${r.errorMessage ?? ""}`}`);
  await Promise.resolve(api.dispose?.()).catch(() => {});
} else {
  console.log("commands: login | shot | api | invite");
}
process.exit(0);
