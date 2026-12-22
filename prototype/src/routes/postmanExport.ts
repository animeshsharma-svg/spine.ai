/**
 * GET /api/postman-export?run=<api run id>[&secrets=1]
 *   → { name, slug, collection, environment, notes }  (report/postmanExport.ts)
 *
 * The run's own record (journey steps with actor, call, produced ids, reply)
 * becomes a Postman v2.1 collection that signs each role in the way the API
 * suite does and replays the run with fresh ids. With secrets=1 the environment
 * is filled from this machine: the console/vendor app key and secret the suite
 * uses (procol test/src/config.ts CONST), the buyer's phone (the account that
 * operates the client, multiClient.ts) and the tenant's UAT login codes
 * (uatOtp.ts). Nothing is ever logged; the file lands only in the browser's
 * downloads.
 */
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { config as loadEnv } from "dotenv";
import type { RouteHandler } from "./index.js";
import { getRun } from "../runStore.js";
import { buildPostmanExport, type ExportStep, type ExportSecrets } from "../report/postmanExport.js";

const here = dirname(fileURLToPath(import.meta.url));
const PROCOL_TEST = join(here, "..", "..", "..", "procol test");
const UI_TESTS = join(here, "..", "..", "..", "procol-ui-tests");
loadEnv({ path: join(PROCOL_TEST, ".env") });

const suite = (rel: string) => import(pathToFileURL(join(PROCOL_TEST, "src", rel)).href);
const uiTests = (rel: string) => import(pathToFileURL(join(UI_TESTS, "src", rel)).href);

const DEFAULT_BASE = "https://sec-api-v1.ag-ri.in/api";

export const handle: RouteHandler = async (ctx) => {
  if (ctx.path !== "/api/postman-export") return false;
  const runId = ctx.url.searchParams.get("run") ?? "";
  const run = runId ? getRun(runId) : null;
  if (!run) {
    ctx.json({ error: "no such API run" }, 404);
    return true;
  }
  const journey = (run.journey ?? {}) as { label?: string; steps?: ExportStep[] };
  const steps = (journey.steps ?? []) as ExportStep[];
  if (!steps.length) {
    ctx.json({ error: "this run has no journey steps to replay (only cases)" }, 400);
    return true;
  }

  // The suite's facts: base URL, app versions, phone prefix — and, when asked, its keys.
  let cfg: any = null;
  try {
    cfg = await suite("config.ts");
  } catch {
    /* the suite is not installed: defaults below */
  }
  const CONST = cfg?.CONST ?? {};
  const active = cfg?.CONFIG ?? {};
  const baseUrl = String(active?.identities?.buyer?.baseURL ?? active?.baseURL ?? DEFAULT_BASE);
  const consoleAppVersion = String(active?.identities?.buyer?.appVersion ?? CONST.consoleAppVersion ?? "9.4.291");
  const vendorAppVersion = String(active?.identities?.vendor?.appVersion ?? CONST.agribidAppVersion ?? "");
  const phonePrefix = String(CONST.phonePrefix ?? "+91");
  const vendorEmail = steps.map((s) => s.produced?.vendorEmail).find(Boolean);

  let secrets: ExportSecrets | undefined;
  if (ctx.url.searchParams.get("secrets") === "1") {
    secrets = { appKey: CONST.consoleKey, appSecret: CONST.consoleSecret, vendorAppKey: CONST.agribidKey, vendorAppSecret: CONST.agribidSecret };
    try {
      const { resolveCompanyLogin } = await uiTests("db/multiClient.ts");
      const login = run.companyId ? await resolveCompanyLogin(run.companyId) : null;
      const raw = String(login?.phone ?? "");
      if (raw) {
        secrets.buyerPhone = raw.includes("/") ? raw.split("/").pop() : raw.replace(/^\+?91(?=\d{10}$)/, "");
        const { loginOtpCandidates } = await suite("auth/uatOtp.ts");
        const lookup = raw.includes("/") ? raw : `${phonePrefix}/${raw}`;
        const codes = await loginOtpCandidates({ phone: lookup }, run.companyId);
        if (codes?.[0]?.otp) secrets.buyerOtp = String(codes[0].otp);
        if (vendorEmail) {
          const vcodes = await loginOtpCandidates({ email: vendorEmail }, run.companyId);
          if (vcodes?.[0]?.otp) secrets.vendorOtp = String(vcodes[0].otp);
        }
      }
    } catch (e) {
      // Without the database the keys still fill; phone and codes stay for the tester to type.
      console.log(`[postman-export] secrets partly filled: ${(e as Error).message.split("\n")[0]}`);
    }
  }

  const out = buildPostmanExport({
    runId: run.id,
    companyId: run.companyId ?? null,
    companyName: run.companyName ?? null,
    envLabel: "UAT",
    request: run.request,
    journeyLabel: journey.label ?? "API journey",
    ts: run.ts,
    baseUrl,
    consoleAppVersion,
    vendorAppVersion,
    phonePrefix,
    steps,
    vendorEmail: vendorEmail ? String(vendorEmail) : undefined,
    secrets,
  });
  ctx.json(out);
  return true;
};
