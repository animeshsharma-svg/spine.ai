/**
 * Serial bidding run — sign an approver in on the buyer screen in spine's own
 * headless browser, by user id (the approver named on the proposal's approval
 * workflow), and keep the session for serial-driver.ts.
 *
 *   npx tsx scripts/serial-approver.ts --user 23666 --company 68835 --name nfa
 *       → procol-ui-tests/.auth/serial-nfa.json   (then: serial-driver.ts --state nfa)
 *
 * The phone comes from Procol's database (read-only) and the code from the UAT
 * code lookup; neither is printed.
 */
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

import { PROCOL_TEST } from "../src/executor.js";

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i >= 0 ? process.argv[i + 1] : undefined; };
const userId = Number(arg("user"));
const company = Number(arg("company"));
const name = arg("name");
if (!userId || !company || !name) throw new Error("--user <id> --company <id> --name <state name>");
const imp = (rel: string) => import(pathToFileURL(join(PROCOL_TEST, "src", rel)).href);
const statePath = join(PROCOL_TEST, "..", "procol-ui-tests", ".auth", `serial-${name}.json`);

const { query } = await imp("db/pool.ts");
const [u] = await query(`select phone from users where id = $1 and status = 1`, [userId]);
if (!u?.phone) throw new Error(`user ${userId} has no active phone login`);
const phone = String(u.phone).replace(/^.*\//, "");
const prefix = String(u.phone).includes("/") ? String(u.phone).split("/")[0] : "+91";
const { loginOtpCandidates } = await imp("auth/uatOtp.ts");
const codes: Array<{ otp: string; source?: string }> = await loginOtpCandidates({ phone: `${prefix}/${phone}` }, company);
if (!codes.length) throw new Error(`no UAT login code found for user ${userId}`);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
try {
  await page.goto("https://cpanel.ag-ri.in/login", { waitUntil: "domcontentloaded" });
  const mobile = page.getByRole("button", { name: /continue with mobile number/i });
  if (await mobile.waitFor({ state: "visible", timeout: 8000 }).then(() => true, () => false)) await mobile.click();
  await page.getByPlaceholder(/phone|mobile/i).or(page.getByRole("textbox", { name: /phone|mobile/i })).first().fill(phone, { timeout: 30_000 });
  await page.getByRole("button", { name: /send otp|send verification code|get otp|^continue$/i }).first().click();
  const box = page.getByPlaceholder(/otp/i).or(page.getByRole("textbox", { name: /otp|password/i })).first();
  await box.waitFor({ timeout: 30_000 });
  let ok = false;
  for (const c of codes.slice(0, 4)) {
    await box.fill(c.otp);
    await page.getByRole("button", { name: /^log ?in$/i }).or(page.locator('button[type="submit"]')).first().click();
    ok = await page.waitForURL((x) => !x.pathname.includes("/login"), { timeout: 15_000 }).then(() => true, () => false);
    if (ok) { console.log(`signed in user ${userId} (code from ${c.source ?? "lookup"}) → ${new URL(page.url()).pathname}`); break; }
  }
  if (!ok) throw new Error(`user ${userId} could not sign in with ${codes.length} looked-up codes — stopping`);
  await ctx.storageState({ path: statePath });
  console.log(`session kept: serial-${name}.json`);
} finally {
  await browser.close();
}
process.exit(0);
