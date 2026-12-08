// Open the buyer console as a user who ALREADY has a live console session (no code is typed, no login form):
// the console (Nov 2026 build) keeps four things in localStorage — the session (base64 of
// "console_app_key:console_app_secret:<session token>"), the user's profile, the sign-in time, and for a support
// account the client company it works in. The older src/db/dbLogin.ts sets only the first, in an older shape, and
// the console sends it back to /login. Nothing secret is printed or written to disk.
import { Page, request as pwRequest } from "@playwright/test";
import { resolveCompanyLogin } from "../../src/db/multiClient.js";
import { CONFIG } from "../../src/config.js";

export async function openConsoleAs(page: Page, companyId: number, userId: number): Promise<{ userId: number; company: string; profileName: string }> {
  const login = await resolveCompanyLogin(companyId, userId);
  if (!login || login.userId !== userId) throw new Error(`user ${userId} has no live console session — ask the tester to sign in once`);
  // resolveCompanyLogin already returns the wrapped session ("<key>:<secret>:<token>" in base64), as the console keeps it
  const session = login.accessToken;
  const device = Buffer.from(JSON.stringify({ "device-type": "web-console", uuid: Math.random().toString(36).slice(2, 12) })).toString("base64");
  const api = await pwRequest.newContext({ baseURL: CONFIG.apiUrl.replace(/\/$/, "") + "/", extraHTTPHeaders: { "access-token": session, "lightspeed-token": device, "app-version": String(login.appVersion ?? "") } });
  const res = await api.get("v1/dashboard_configuration");
  if (!res.ok()) throw new Error(`dashboard_configuration answered ${res.status()} — the session is not usable`);
  const cfg: any = await res.json();
  await api.dispose();
  const user = cfg?.config?.user ?? cfg?.user;
  if (!user) throw new Error("no user profile in dashboard_configuration");
  const companies: any[] = cfg?.allowed_client_companies ?? cfg?.config?.allowed_client_companies ?? user.allowed_client_companies ?? [];
  const want = companies.find((c) => Number(c.id) === companyId || /m3m/i.test(String(c.name ?? "")) && companyId === 43569);
  const companyUuid = want?.uuid ?? user.company?.uuid;
  // Support-dashboard mode (procol_support_dashboard_company) makes the console send client_company_uuid on every call,
  // and the backend's edit checks (Save as draft / Publish on PATCH /trade/<id>/template_input) then require the user
  // to be the company's CSM (ProcolTeamMember) — a user MAPPED to the company (user_company_mappings, like M3M's
  // "Support" login 20454) is refused with 101 "You are not allowed to perform this action" while reads, on-behalf bids
  // and awarding still work. The tester's own sign-in has no support company and publishes fine (RFX-750.1, 1 Dec 2026).
  // So: plain mode by default; POA_SUPPORT_MODE=1 only for a true CSM / Procol-employee login.
  const supportMode = process.env.POA_SUPPORT_MODE === "1";
  await page.addInitScript((d: any) => {
    try {
      localStorage.setItem("procol_access_token", JSON.stringify(d.session));
      localStorage.setItem("procol_user_profile", JSON.stringify(d.user));
      localStorage.setItem("procol_login_validity", JSON.stringify(Math.floor(Date.now() / 1000)));
      localStorage.setItem("procol_app_version", JSON.stringify(d.ver));
      localStorage.setItem("procol_current_selected_api", d.api);
      if (d.companyUuid) localStorage.setItem("procol_support_dashboard_company", JSON.stringify(d.companyUuid));
      else localStorage.removeItem("procol_support_dashboard_company");
    } catch { /* ignore */ }
  }, { session, user, ver: login.appVersion, api: CONFIG.apiUrl, companyUuid: supportMode ? companyUuid : null });
  return { userId: login.userId, company: String(want?.name ?? user.company?.name ?? "?"), profileName: String(user.first_name ?? user.name ?? "?") };
}
