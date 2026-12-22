/**
 * THE PLATFORM SERVER — serves the web UI + streams the AI run live.
 *
 * One self-contained Node process (run with tsx) that reuses our working
 * engine directly, so there is no bundler between the UI and the flows.
 *
 *   npm run serve   →   http://localhost:4300
 *
 * Endpoints:
 *   GET /                      the single-page UI
 *   GET /api/clients           the demo client list
 *   GET /api/capability?c=ID   that client's capability map (config-driven)
 *   GET /api/run?c=ID&q=TEXT   Server-Sent Events: each agent event, then report
 */
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { readEvidence } from "./checks/vendorBulkExtras.js";
import { resolveVbuWorkspace } from "./checks/vendorBulk.js";
import { fileURLToPath, pathToFileURL } from "node:url";
import { getCapabilityMap, openClientContext, runFlow } from "./executor.js";
import { needsEventFixture } from "./checks/eventsFixture.js";
import { journeyPlan, journeyWalksFeature, STEP_META, MAX_BIDDERS } from "./checks/journeyModel.js";
import { qaVendorsOnly } from "./checks/eventVendors.js";
import type { JourneyRecord, JourneyStepRecord } from "./checks/journeyModel.js";
import { mergeFieldChecks } from "./report/journeyReport.js";
import { runEventJourney, journeyToSetupSteps, journeyToSetupSummary } from "./checks/eventJourney.js";
import { FEATURE_TREE, defaultSelection, findFeature } from "../config/featureTree.js";
import { apiModulesFor, singleApiModule } from "../config/apiModules.js";
import { caseCountsByFeature, lineItemCaseCountsByFeature, casesForFeatures, buildChecksFromCases, idsFromReply, loadCases, resolveCaseContext, resolveActor, configRequirementOf, orderForSharedCopy, resolveCaseSettings, setAsideKind } from "./checks/caseLibrary.js";
import { disposeVendorSession } from "./checks/actors.js";
import { runOrchestrator } from "./agents/orchestrator.js";
import type { CheckResult } from "./ai/types.js";
import { providerLabel, usageReport, llmMode } from "./ai/llm.js";
import { slotState } from "./ui/browserSlot.js";
import { JourneyTrail } from "./ui/journeySteps.js";
import { saveTrail, readTrail, deleteTrail, listTrails } from "./ui/trailStore.js";
import { DEFAULT_CLIENT } from "../config/settings.js";
import { type TokenClient, isTokenClient, tokenClient } from "../config/tokenClients.js";
import { buildUiState } from "./ui/uiSetup.js";
import { prepFor } from "./ui/uiCasePrep.js";
import { readEnvVar, readToken, tokenClientChoices } from "./tokenClient.js";
import { qaVendorsFor } from "./checks/matrixVendors.js";
import { compileApiPlan, applyLineItemCount, applyFromPr, repairBidActs, strictOutcome, applyPriceCap } from "./agents/apiPlanner.js";
import { runApiPlan, planCheckResults } from "./checks/apiPlanRunner.js";
import { inputProblem, latestRfpRunId, readRfpRun, readRfpRunHtml, rfpFeatureCases, rfpJourney, rfpReady, runRfp } from "./rfpRunner.js";
import { defectsFromRfpRun } from "./report/rfpDefects.js";
import { saveRun, listRuns, getRun, newRunId, deleteRun } from "./runStore.js";
import { defectsFromRun } from "./report/checkDefects.js";
import { buildChecksForFlow, ALL_SUITES } from "./checks/suites.js";
import { runCheck } from "./checks/engine.js";
import type { Check } from "./checks/engine.js";
import { loadCompanyConfig, featureConfigState, isFlagOn } from "./checks/companyConfig.js";
import { featureGatesFor, mergeConfigState, offReason } from "./checks/featureGates.js";
import { UI_FLOWS, uiFlowsFor, runUiFlow, runUiPlan, runUiExplore, readPlanResult, clampLineItems, readStuck, readLearned, runTeach, handPlan, callOffWarm, clearWarmMarker, type UiRunEvent } from "./ui/uiFlowRunner.js";
import { buildPlanRun, deletePlanRun, listPlanRuns, savePlanRun } from "./ui/planRunStore.js";
import { contextForPlan } from "./ui/prepareForPlan.js";
import { findSheetCase, listSheets, sheetCaseProse, sheetPrep, compilePrepared } from "./checks/sheetCases.js";
import { campaignIntent, startCampaign } from "./checks/sheetCampaign.js";
import { VALUE_KEYS } from "./agents/screenModel.js";
import { casesForJourney, markTested, discoverFromRun, saveJourney, type JourneyRecord as TypedJourney, type JourneyCase } from "./agents/journeyCases.js";
import { exploreJourney } from "./agents/journeyExplore.js";
import { cancelQuestions } from "./agents/questions.js";
import { readRunVerdicts, summariseFindings } from "./agents/oracle.js";
import { interpret } from "./agents/uiIntent.js";
import { type CompileResult, type PlanStep, type TestPlan, compileTestCase } from "./agents/planner.js";
import * as plannerApi from "./agents/planner.js";
import { compileCached } from "./agents/compileCache.js";
import { recall, stats as ragStats, isBuilt } from "./rag/knowledgeBase.js";
import { ensureEmbedderReady } from "./rag/embedder.js";
import { buildMarkdownReport } from "./report/bugReport.js";
import { allDefects, renderBugSheet, stillOpenFor } from "./report/bugSheet.js";
import { planMediaPath, planShotPath, plainPending, withPlain } from "./report/plainBugs.js";
import { uiRunDefects } from "./report/uiFrictionDefects.js";
import { isTriageField, loadTriage, saveTriageField } from "./triageStore.js";
import { featuresOfRun, latestRun, renderTestReport } from "./report/testReport.js";
import { renderUiReport, uiShotPath } from "./report/uiReport.js";
import { renderUiRunReport } from "./report/uiRunReport.js";
import { renderSimpleApiReport, renderSimpleBugReport, renderSimpleUiReport } from "./report/simpleReport.js";
import { readPoRun, readPoRunHtml, deletePoRun, listPoRuns } from "./poRunStore.js";
import { defectsFromPoRun } from "./report/poRunDefects.js";
import { checkToken, poInputSummary, runPoFlow } from "./poRunner.js";
import { resolveToken } from "./tokenMint.js";
import { FOLDERS as P2P_FOLDERS, collectionFeatureCases, collectionReady, collectionReportHtml, collectionSteps, folderGate, readCollectionRun, rememberPo, runCollection } from "./p2pCollection.js";
import { TIERS, runSuiteTier, type SuiteTier } from "./suiteRunner.js";
import { findCases, sections, caseById, caseAsProse, catalogStats } from "./checks/testCatalog.js";
import { routeFor, routingCoverage } from "./checks/caseRouting.js";
import { buildJourneys } from "./checks/journeys.js";
import { buildCaseBook } from "./checks/caseBook.js";
import { runApiCases, matchApiCase, type ApiCaseOutcome } from "./checks/apiCaseRunner.js";
import { readVocabularyGaps } from "./agents/vocabularyGaps.js";
import { flowToCases, loadRecording } from "./checks/flowToCases.js";
import { replayCase, disposeReplay } from "./checks/flowReplay.js";
import { parsePastedCases, runPastedCases } from "./checks/pastedCases.js";
import { dispatch as dispatchRoute } from "./routes/index.js";
import { loadConsoleBugs, reportConsoleBug } from "./report/consoleBugs.js";

/**
 * WHICH IDS A REAL RUN HAD, so Run tests can promise what a run will build.
 *
 * A case whose request needs an id the run cannot fill waits for an earlier
 * case to create it, and only the run knows whether one will. Each features
 * run notes the NAMES of the ids it had — never the values: the client's own
 * records (a PR, a vendor, a category…) per company, its role, and the ids a
 * journey made per journey shape. /api/run-preview builds cases with them.
 */
interface RunCtxKeys {
  clients: Record<string, { keys: string[]; role?: string; at: string }>;
  journeys: Record<string, { keys: string[]; at: string }>;
}
const runCtxFile = () => join(DATA_DIR, "run-ctx-keys.json");
function readRunCtxKeys(): RunCtxKeys {
  try {
    const j = JSON.parse(readFileSync(runCtxFile(), "utf8"));
    return { clients: j.clients ?? {}, journeys: j.journeys ?? {} };
  } catch {
    return { clients: {}, journeys: {} };
  }
}
function noteRunCtxKeys(update: (k: RunCtxKeys) => void): void {
  try {
    const k = readRunCtxKeys();
    update(k);
    writeFileSync(runCtxFile(), JSON.stringify(k, null, 2));
  } catch {
    /* a note for the preview, never a reason for a run to fail */
  }
}
/** The names of the ids in a case context: strings and numbers only, never their values. */
const idKeys = (o: Record<string, unknown>) => Object.keys(o).filter((k) => typeof o[k] === "string" || typeof o[k] === "number");
/** What resolveCaseContext usually fills, for an account no run has noted yet. */
const USUAL_CLIENT_KEYS = ["productUuid", "productQualityUuid", "locationUuid", "vendorUuid", "vendorCompanyId", "prId", "prItemId", "categoryUuid", "familyUuid", "cityUuid", "teamUuid", "userUuid"];
const previewVbuCache = new Map<number, { at: number; vbu: unknown }>();
async function previewVbu(companyId: number): Promise<unknown> {
  const hit = previewVbuCache.get(companyId);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.vbu;
  const vbu = await resolveVbuWorkspace(companyId).catch(() => null);
  if (vbu) previewVbuCache.set(companyId, { at: Date.now(), vbu });
  return vbu ?? undefined;
}

/** Company settings for /api/catalogue, cached ten minutes per company (three SELECTs each). */
const catalogueSettingsCache = new Map<number, { at: number; settings: Record<string, boolean | null> }>();
async function catalogueSettings(companyId: number): Promise<Record<string, boolean | null>> {
  const hit = catalogueSettingsCache.get(companyId);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.settings;
  const settings = await resolveCaseSettings(companyId).catch(() => ({}) as Record<string, boolean | null>);
  // A failed read is not kept: the next load tries again.
  if (Object.values(settings).some((v) => v !== null)) catalogueSettingsCache.set(companyId, { at: Date.now(), settings });
  return settings;
}


const here = dirname(fileURLToPath(import.meta.url));
const PROCOL_TEST_DIR = join(here, "..", "..", "procol test");
const PUBLIC = join(here, "..", "public");
const DATA_DIR = join(here, "..", "data");
const REC_DIR = join(here, "..", "..", "procol-ui-tests", "recordings");

/**
 * The live "Run" view and the static HTML report must read as the same test
 * case, so both fold a field's presence/type/value checks into one row the
 * same way — this reuses `journeyReport.ts`'s merge instead of redoing it in
 * `app.js`. The browser's renderer only understands single id/title/expected/
 * actual per row, so a merged group is flattened back into that shape.
 */
function stepForClient(step: JourneyStepRecord): JourneyStepRecord {
  if (!step.assertions) return step;
  const merged = mergeFieldChecks(step.assertions.results, step.kind);
  return {
    ...step,
    assertions: {
      ...step.assertions,
      results: merged.map((m) => ({
        id: m.ids.length > 1 ? `${m.ids[0]} (${m.ids.length} checks)` : m.ids[0],
        path: m.path,
        op: m.ops[0],
        title: m.title,
        expected: m.expected,
        severity: m.severity,
        pass: m.pass,
        humanTitle: m.title,
        humanExpected: m.expected,
        humanActual: m.actual,
      })),
    },
  };
}

/**
 * The base URL this request should talk to, when the reader has chosen one.
 *
 * "Custom URL" in the header sends `?base=`; without it the client's own
 * configured host is used, which is what every existing caller expects. Only
 * http(s) is accepted — a base URL is a destination for real requests, and
 * anything else is either a mistake or an attempt to make the server fetch
 * something it should not.
 */
function baseOverride(url: URL): string | undefined {
  const raw = url.searchParams.get("base")?.trim();
  if (!raw) return undefined;
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:" ? raw.replace(/\/$/, "") : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Where the API automation suite writes its reports.
 *
 * The maintained suite is the repo this platform sits inside
 * (p2p_endtoend_flow_api_automation); "procol test" is the earlier copy kept
 * as a fallback so an older checkout still serves something rather than 404ing.
 * First one that has the file wins.
 */
const SUITE_REPORT_DIRS = [
  join(here, "..", "..", "api-suite", "reports"),
  join(here, "..", "..", "..", "reports"),
  join(here, "..", "..", "procol test", "reports"),
];
const SUITE_NAME = "the API automation suite";

/** The newest copy of a report file across the known suites, if any. */
function suiteFile(name: string): string | undefined {
  const found = SUITE_REPORT_DIRS.map((dir) => join(dir, name)).filter((file) => existsSync(file));
  if (found.length <= 1) return found[0];
  return found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}
/**
 * A typed case that asks for more line items than this company allows is a
 * test of the limit, not of publishing: "67 line items on a 65-max company"
 * passes when the app REFUSES. The compiler cannot know the company's ceiling,
 * so it plans a normal publish and the run fails on the app doing its job.
 * Rewrite the ending to expect the refusal, and say so on the plan.
 * Returns the note, or null when the plan is within the limit.
 */
function expectRefusalOverLimit(plan: { steps: Array<{ step: string; args?: Record<string, unknown>; note?: string }> }, limit: number): string | null {
  if (!limit) return null;
  const total = plan.steps
    .filter((st) => st.step === "add_line_items")
    .reduce((n, st) => n + (Number(st.args?.count) || 1), 0);
  if (total <= limit) return null;
  const at = plan.steps.findIndex((st) => st.step === "publish");
  if (at < 0) return null;
  // publish + its success check become one "publishing is refused" check.
  const rest = plan.steps.slice(at + 1).filter((st) => st.step !== "expect_published" && st.step !== "expect_no_error");
  plan.steps = [
    ...plan.steps.slice(0, at),
    { step: "expect_publish_blocked", args: {}, note: `${total} line items is over this company's maximum of ${limit}, so the app must refuse to publish.` },
    ...rest,
  ];
  return `This company allows at most ${limit} line items per event and the case asks for ${total}, so the test expects publishing to be refused.`;
}

const PORT = Number(process.env.PORT ?? 4300);
/** This report's own address with &full=1 — the old, detailed page, linked from the simple one. */
const withFull = (url: URL): string => {
  const q = new URLSearchParams(url.searchParams);
  q.set("full", "1");
  return `${url.pathname}?${q}`;
};

// Curated demo clients (PROCOL DEMO is the known-fresh default).
/**
 * A CASE ON A TENANT'S OWN SCREENS, ONE STEP AT A TIME (12 Nov, Decathlon short close: the whole case went
 * to the explorer as one goal and it went round in circles on a Draft PO looking for "Short Close"). The
 * case's own steps ("Steps: 1. … 2. …") become one on-screen goal each, carrying the preconditions and
 * data they need, and the expected result becomes the last goal — a check. A wait folds into the goal
 * after it. Each goal also carries what this tenant's screens are like: a record's actions live under the
 * ⋮ menu at the top right when they are not buttons, and a step that opens "a Purchase Order" means one
 * whose status fits the action (not a Draft when the action needs an approved document).
 */
function ownScreensPlan(tenant: string, caseText: string): TestPlan {
  const text = caseText.replace(/\r/g, "");
  const pick = (label: string) =>
    (text.match(new RegExp(`(?:^|\\n)\\s*${label}:\\s*([\\s\\S]*?)(?=\\n\\s*(?:Preconditions|Steps|Test data|Expected result|Expected):|$)`, "i"))?.[1] ?? "").replace(/\s+/g, " ").trim();
  const title = (text.split("\n")[0] || caseText).replace(/[.\s]+$/, "").trim();
  const pre = pick("Preconditions");
  const data = pick("Test data");
  const expected = pick("Expected result") || pick("Expected");
  const stepsText = pick("Steps");
  const steps = stepsText ? stepsText.split(/(?:^|\s)\d+\.\s+/).map((t) => t.trim()).filter(Boolean) : [];
  const hint =
    `On ${tenant}'s screens a record's actions (Short Close, Cancel, Submit…) sit under the ⋮ menu at the top right of the record when they are not shown as buttons — open it and look there before saying a button is missing. ` +
    `When a step says to open "a Purchase Order" (or a Rent / Gift PO), open one from its list whose status fits the action: an approved or Released one for Short Close, Cancel or GRN; never a Draft for those. Do not create a new record unless the step says so.`;
  const ctx = [pre ? `Before: ${pre}` : "", data ? `Data: ${data}` : ""].filter(Boolean).join(" ");
  const out: PlanStep[] = [];
  let pendingWait = "";
  steps.forEach((st, i) => {
    const wait = st.match(/^wait\b[^.]*?(\d+)\s*(?:seconds?|s)\b/i);
    if (wait) {
      pendingWait = `Wait about ${wait[1]} seconds first. `;
      return;
    }
    out.push({ step: "do_on_screen", args: { goal: `Step ${i + 1} of ${steps.length}: ${pendingWait}${st}${/[.!?]$/.test(st) ? "" : "."} ${ctx} ${hint}`.replace(/\s+/g, " ").trim() }, note: st });
    pendingWait = "";
  });
  if (!out.length) out.push({ step: "do_on_screen", args: { goal: `${caseText} ${hint}`.replace(/\s+/g, " ").trim() }, note: title });
  if (expected) out.push({ step: "do_on_screen", args: { goal: `${pendingWait}Check, without changing anything: ${expected} Say what the screen shows for each part of that.`.replace(/\s+/g, " ").trim() }, note: `Check: ${expected.slice(0, 80)}` });
  return { title: title.length > 80 ? `${title.slice(0, 77)}…` : title, steps: out };
}

const CLIENTS = [
  { id: 198678, name: "PROCOL DEMO", note: "best all-round · fresh session" },
  { id: 32461, name: "Demo Account 2", note: "BOQ on" },
  { id: 39490, name: "M/s Moon Beverages", note: "workspace client · BOQ off" },
  { id: 47053, name: "GMMCO LIMITED", note: "vendor onboarding v2 · contactless bulk upload · dedup on GST+address+pincode+account group" },
];

// Cache capability maps so re-selecting a client is instant.
const capCache = new Map<string, any>();

/** Feature trees, keyed by company. Ten minutes: a config change is rare, and
 * a stale tree for that long is a smaller problem than a 36-second wait. */
const featureCache = new Map<string, { at: number; payload: unknown }>();
/** /api/ui-flows: each company's line-item limit, eRFX mode and BOQ setting, by company + base. */
const uiFlowsCfg = new Map<string, { at: number; limits: any; erfx: boolean | null; boqAllowed: boolean | null }>();
const FEATURE_CACHE_MS = 10 * 60 * 1000;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

/** Reads a request body, capped — nothing here needs more than a few kB. */
function readBody(req: import("node:http").IncomingMessage, limit = 64_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > limit) reject(new Error("body too large"));
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  const path = url.pathname;

  try {
    // Route modules in src/routes/ (one file per platform area) answer first.
    if (path.startsWith("/api/") && (await dispatchRoute(req, res, url))) return;

    // ── API: client list ──
    if (path === "/api/clients") {
      // UAT companies first, then the accounts that live on their own
      // deployment — same dropdown, because to a reader they are both "which
      // account am I testing".
      return json(res, {
        clients: [...CLIENTS, ...tokenClientChoices()],
        defaultClient: DEFAULT_CLIENT.companyId,
        provider: providerLabel(),
      });
    }

    /**
     * THROW ONE RUN AWAY.
     *
     * A run that wrote a purchase order nobody wanted, or one made while
     * testing the platform itself, is noise — in the history, in the reports
     * built from it, and in the bug sheet, which counts a defect's blast
     * radius by the runs that hit it. Deleting has to reach all three stores
     * because a "run" is an API run, a PO run or a browser journey depending
     * on what started it, and the reader pressing the button does not care
     * which.
     */
    /**
     * SAVE A RUN — keep it on purpose (Aanya, 27 Oct: "for each run, give the option to save the run
     * and discard if it is not useful, minimal buttons"). Saved runs carry a star in Sessions and have
     * their own filter; Discard is /api/run-delete below.
     *   GET  /api/run-save            → { saved: { <runId>: { at } } }
     *   POST /api/run-save { run, saved: true | false }
     */
    if (path === "/api/run-save") {
      const file = join(DATA_DIR, "run-saved.json");
      const read = (): Record<string, { at: string }> => {
        try {
          return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
        } catch {
          return {};
        }
      };
      if (req.method === "POST") {
        let raw = "";
        for await (const c of req) raw += c;
        const b = (() => { try { return JSON.parse(raw || "{}"); } catch { return {}; } })();
        const id = String(b?.run ?? "");
        if (!/^[\w.-]{3,80}$/.test(id)) {
          res.writeHead(400, { "content-type": "application/json" });
          return res.end(JSON.stringify({ ok: false, error: "no run id given" }));
        }
        const all = read();
        if (b?.saved === false) delete all[id];
        else all[id] = { at: new Date().toISOString() };
        writeFileSync(file, JSON.stringify(all, null, 1));
        return json(res, { ok: true, saved: !!all[id] });
      }
      return json(res, { saved: read() });
    }

    if (path === "/api/run-delete") {
      const id = url.searchParams.get("run") ?? "";
      if (!id) {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: "no run id given" }));
      }
      const removed = [
        deleteRun(id) ? "api run" : null,
        deletePoRun(id) ? "PO run" : null,
        deleteTrail(id) ? "journey trail" : null,
        deletePlanRun(id) ? "typed browser run" : null,
        (await import("./checks/sheetRunner.js")).deleteSheetRun(id) ? "test sheet run" : null,
      ].filter(Boolean);
      // A discarded run is no longer a saved one.
      try {
        const file = join(DATA_DIR, "run-saved.json");
        if (existsSync(file)) {
          const all = JSON.parse(readFileSync(file, "utf8"));
          if (all[id]) {
            delete all[id];
            writeFileSync(file, JSON.stringify(all, null, 1));
          }
        }
      } catch {}
      return json(res, { deleted: removed.length > 0, removed, runId: id });
    }

    /**
     * THE TEST CATALOGUE ITSELF.
     *
     * Every other view answers "what happened when we ran it". None of them
     * answered "what is there to run" — the tree counts cases per feature and
     * stops, so the 283 written cases could be counted but never read. Someone
     * asking whether a scenario is already covered had to open the library
     * file. This serves the catalogue as it is written, scoped to the account
     * the way the tree is, so the answer matches what that account can run.
     */
    /**
     * The journey catalogue: the same 648 cases the test-case view lists, but
     * ordered into the 17 journeys a buyer actually walks, each case in the
     * position its journey exercises it.
     *
     * Derived from the catalog (`buildJourneys`) so it is always in sync with
     * the written cases; `data/journeys.json` is the dumped copy of that same
     * derivation (scripts/build-journeys.ts). `?source=file` serves the dumped
     * file as-is, and the file is also the fallback when the derivation
     * cannot run in this checkout.
     */
    if (path === "/api/journeys") {
      const file = join(DATA_DIR, "journeys.json");
      const readFile = () => {
        if (!existsSync(file)) return { journeys: [], orphans: [], missing: true };
        try {
          return JSON.parse(readFileSync(file, "utf8"));
        } catch (e) {
          return { journeys: [], orphans: [], error: e instanceof Error ? e.message : String(e) };
        }
      };
      if (url.searchParams.get("source") === "file") return json(res, readFile());
      try {
        const { journeys, orphans } = buildJourneys();
        return json(res, { journeys, orphans });
      } catch {
        return json(res, readFile());
      }
    }

    /**
     * WHAT A FEATURES RUN OF THIS SELECTION WILL RUN, for Run tests.
     *
     * The page counted from its own copy of the run's rules, and the copy
     * drifted: "the journey + 4 cases" for a run that walked them and ran 0,
     * "the journey + 1 case" for a run of 35 checks, 16 for a run of 14
     * (15 Oct). This answers with the run's own code — the same edge and
     * journey filters (/api/features-run), the same set-aside reasons
     * (setAsideKind) and the same case builder, fed the ids a real run of this
     * account had. A case waiting for a record an earlier case may create is
     * said as "maybe": only the run can know whether it will.
     */
    if (path === "/api/run-preview") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const ids = (url.searchParams.get("features") ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      const account = isTokenClient(c) ? tokenClient(c) : undefined;
      const plan = journeyPlan(ids, { stopAtTicked: true, bidders: 1 });
      const isEdge = (cs: { id: string }) => /^EDGE-/.test(cs.id);
      const settings = account ? undefined : await catalogueSettings(c);
      const known = readRunCtxKeys();
      const noted = known.clients[String(c)];
      const shape = plan.wanted ? known.journeys[plan.steps.join(">")] : undefined;
      // A journey always makes the event, its round and its line item; the rest only once seen.
      const journeyKeys = plan.wanted ? shape?.keys ?? ["eventGroupUuid", "tradeId", "lineItemUuid"] : [];
      const ctx: Record<string, unknown> = { caseSettings: settings, vbu: account ? undefined : await previewVbu(c), vbuCreate: true };
      for (const k of [...(noted?.keys?.length ? noted.keys : USUAL_CLIENT_KEYS), ...journeyKeys]) ctx[k] = `preview-${k}`;
      const fake: any = {
        ctx: { companyId: c, catalog: { productUuid: "preview", productQualityUuid: "preview", locationUuid: "preview" }, vendor: { uuid: "preview" }, buyerApi: {}, buyerUserId: 0 },
      };
      // The builder's own refusals, in the page's groups. "not on the allowlist":
      // the run may not send that request at all yet (EVAL-QCS-001…004, 15 Oct).
      const kindOfSkip = (why: string) =>
        /not on the allowlist/i.test(why) ? "not-allowed"
        : /authenticated as|role|permission|app is not enabled|may not call/i.test(why) ? "access"
        : /setting|workspace|switched/i.test(why) ? "setting"
        : "other";
      const depth = (withEdges: boolean) => {
        let cases = casesForFeatures(ids);
        if (!withEdges) cases = cases.filter((cs) => !isEdge(cs));
        if (plan.wanted) cases = cases.filter((cs) => isEdge(cs) || !journeyWalksFeature(cs.feature, plan));
        const aside: Record<string, number> = {};
        const rest = [];
        for (const cs of cases) {
          const k = setAsideKind(cs, settings);
          if (k) aside[k] = (aside[k] ?? 0) + 1;
          else rest.push(cs);
        }
        const built = buildChecksFromCases(fake, rest, ctx as any, { role: noted?.role }, {});
        for (const sk of built.skipped) {
          const k = kindOfSkip(sk.reason);
          aside[k] = (aside[k] ?? 0) + 1;
        }
        return { cases: cases.length, run: built.checks.length, maybe: built.deferred.length, aside };
      };
      return json(res, {
        journey: plan.wanted,
        walked: plan.wanted ? ids.filter((x) => journeyWalksFeature(x, plan)) : [],
        main: depth(false),
        all: depth(true),
        // false until a run of this account has noted the ids it had: the counts are then an estimate
        knownClient: !!noted?.keys?.length,
        knownJourney: !plan.wanted || !!shape,
      });
    }

    if (path === "/api/catalogue") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const account = isTokenClient(c) ? tokenClient(c) : undefined;
      // The company settings some cases depend on, read as a run reads them,
      // so a case this account's settings rule out is not promised.
      const settings = account ? undefined : await catalogueSettings(c);
      const scope = account?.featureScope;
      const inScope = (feature: string) =>
        !scope || scope.some((s) => feature === s || feature.startsWith(`${s}.`));

      const cases = loadCases()
        .filter((t) => inScope(t.feature))
        .map((t) => ({
          id: t.id,
          feature: t.feature,
          title: t.title,
          type: t.type,
          priority: t.priority,
          severity: t.severity,
          method: t.method,
          path: t.path,
          expected: t.expected,
          expectedResult: t.expectedResult,
          preconditions: t.preconditions,
          steps: t.steps ?? [],
          // The payload IS the test data on an API case — the values the
          // scenario is actually exercised with, which is the column a QA
          // sheet reads first.
          body: t.body ?? null,
          /**
           * Where the endpoint came from, for cases imported from the written
           * catalog: "stated" (the case names it), "carried" (an earlier case
           * in the same section named it) or "anchor" (the section's default).
           * A red result on an inferred path may be our inference rather than
           * the product, and the reader has to be able to tell which.
           */
          pathSource: (t as any).pathSource ?? null,
          writtenRef: (t as any).writtenRef ?? null,
          // Why a run sets it aside here, grouped (caseLibrary setAsideKind):
          // "as-written", "state", "setting", "access", "other"; null when a
          // run tries it. Run tests promises only those (accuracy check P1).
          ...((aside) => ({ runnable: aside === null, aside }))(setAsideKind(t, settings)),
        }));

      // Grouped the way the tree groups, so the drawer reads like the rest of
      // the platform rather than as a flat dump of 283 rows.
      const groups = FEATURE_TREE.map((g) => ({
        id: g.id,
        label: g.label,
        icon: g.icon,
        what: g.what,
        features: g.children
          .map((child) => ({
            id: child.id,
            label: child.label,
            what: child.what,
            cases: cases.filter((t) => t.feature === child.id),
          }))
          .filter((f) => f.cases.length > 0),
      })).filter((g) => g.features.length > 0);

      return json(res, { total: cases.length, groups, scopeNote: account?.scopeNote ?? null });
    }

    // ── API: what the AI has cost, and what holds the browser ───────────
    if (path === "/api/ai-usage") {
      return json(res, { provider: providerLabel(), mode: llmMode(), ...usageReport() });
    }
    if (path === "/api/run-state") {
      return json(res, slotState());
    }
    // What the written cases asked for that no step can do yet — the to-do
    // list for growing the automation, most-asked-for first.
    if (path === "/api/vocabulary-gaps") {
      return json(res, { gaps: readVocabularyGaps() });
    }

    // ── API: capability map ──
    if (path === "/api/capability") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const capKey = `${c}:${baseOverride(url) ?? "default"}`;
      if (capCache.has(capKey)) return json(res, capCache.get(capKey));
      const map = await getCapabilityMap(c);
      capCache.set(capKey, map);
      return json(res, map);
    }

    // ── API: run history ──
    if (path === "/api/runs") {
      /**
       * EVERY RUN THE PLATFORM HAS KEPT — which is what the page claims.
       *
       * It listed API runs only. Browser journeys and PO runs are kept too,
       * with their own reports, and neither appeared here: 26 journeys and 22
       * purchase-order runs on disk, none of them reachable from the one view
       * whose job is to reach them. A reader who had just watched a journey
       * finish could not find it again.
       *
       * Each run also says which reports it HAS. A journey has no API test
       * report and an API run has no screenshots; offering every link on every
       * card would just be three links, one of which is always empty.
       */
      const q = (id: string) => encodeURIComponent(id);
      const api = listRuns(20).map((r) => ({
        ...r,
        kind: "api" as const,
        reports: [
          { label: "📊 Test report", href: `/api/test-report?run=${q(r.id)}` },
          { label: "🐞 Bug sheet", href: `/api/bug-report?run=${q(r.id)}` },
        ],
      }));

      const journeys = listTrails(20).map((t) => {
        // A suite that states its own verdict (decath "RBV_003 ⊘ NOT TESTED — …"): a case it did
        // not test is inconclusive, though Playwright exited 0 (it read "passed", 21 Oct).
        const said = (t.steps ?? []).filter((st) => st.phase === "decath");
        const notTested = t.exitCode === 0 && said.some((st) => /⊘ NOT TESTED/.test(st.text)) && !said.some((st) => /✓ PASS/.test(st.text));
        return {
        id: t.runId,
        ts: t.startedAt,
        request: `browser journey: ${t.flowKey}`,
        companyName: t.companyId ? String(t.companyId) : null,
        headline: notTested ? (said.find((st) => /⊘ NOT TESTED/.test(st.text))?.text ?? null) : t.stoppedAt?.text ?? null,
        // "RBV_016 · Verify … — expected: …": the case as it was when it ran (sheets get renumbered).
        title: said[0]?.text?.match(/^(\S+ · .+?) — expected:/)?.[1] ?? null,
        passed: t.exitCode === 0 && !notTested ? 1 : 0,
        failed: t.exitCode === 0 ? 0 : 1,
        inconclusive: notTested ? 1 : 0,
        checks: 0,
        findings: 0,
        mismatches: 0,
        provider: "",
        kind: "journey" as const,
        steps: t.steps?.length ?? 0,
        durationMs: t.durationMs,
        reports: [
          { label: "🖥 UI report", href: `/api/ui-report?run=${q(t.runId)}` },
          { label: "🐞 Bug sheet", href: `/api/bug-report?run=${q(t.runId)}` },
        ],
        };
      });

      const poRuns = listPoRuns(20).map((r) => ({
        id: r.runId,
        ts: r.startedAt,
        request: `PO automation on ${r.companyName ?? "this account"}`,
        companyName: r.companyName ?? null,
        headline: r.issues?.length ? "created, but did not finish the flow" : null,
        passed: r.exitCode === 0 && !r.issues?.length ? 1 : 0,
        failed: r.exitCode === 0 ? 0 : 1,
        inconclusive: r.issues?.length ? 1 : 0,
        checks: 0,
        findings: 0,
        mismatches: 0,
        provider: "",
        kind: "po" as const,
        reports: [
          { label: "📊 PO run report", href: `/api/po-report?run=${q(r.runId)}` },
          { label: "🐞 Bug sheet", href: `/api/bug-report?run=${q(r.runId)}` },
        ],
      }));

      // Typed test cases run in the browser (a compiled plan, or the explorer).
      const typed = listPlanRuns(20).map((r) => {
        const stopped = !r.passed && r.explored;
        return {
          id: r.runId,
          ts: r.startedAt,
          request: r.ask,
          companyName: r.companyId ? String(r.companyId) : null,
          headline: r.passed ? null : r.reason ?? r.steps.find((s) => s.status === "failed")?.detail ?? null,
          passed: r.passed ? 1 : 0,
          // An explorer that stopped is "stopped early", not a broken product step.
          failed: r.passed || stopped ? 0 : 1,
          inconclusive: stopped ? 1 : 0,
          checks: 0,
          findings: 0,
          mismatches: 0,
          provider: "",
          kind: "plan" as const,
          explored: r.explored,
          // steps the tester did in the browser: Sessions reads the run as "Partly tested"
          byHand: r.byHand || 0,
          // parts with no step, skipped or unanswered (ask_tester): also "Partly tested"
          untested: r.untested || 0,
          steps: r.steps.length,
          // the step strip, one entry per step
          items: r.steps.map((s) => (s.status === "ok" ? "ok" : s.status === "failed" ? "bad" : "nc")),
          durationMs: r.durationMs,
          reports: [] as Array<{ label: string; href: string }>,
        };
      });

      // Test-sheet runs (a guided session's Run step, or a sheet run from Test sheets): one row per run,
      // so a session's verdicts are reachable here too (10 Dec — they were listed nowhere on this page).
      const { listSheetRuns, loadSheetRun } = await import("./checks/sheetRunner.js");
      const sheetRuns = listSheetRuns(20).map((s) => {
        const full = loadSheetRun(s.id);
        const c = s.counts;
        const inc = (c["Partly checked"] ?? 0) + (c["Couldn't tell"] ?? 0) + (c["Not run"] ?? 0);
        return {
          id: s.id,
          ts: s.startedAt,
          // 22 Dec ("it doesnt show the run that happened today"): it did, as "typed-cases (1 cases)" — name the cases
          request: (() => {
            const cs = full?.cases ?? [];
            const named = cs.slice(0, 3).map((x: any) => `${x.id}${cs.length === 1 && x.title ? ` · ${x.title}` : ""}`).join(", ");
            return cs.length ? `${named}${cs.length > 3 ? ` +${cs.length - 3} more` : ""}${s.sheet === "typed-cases" ? "" : ` — sheet ${s.sheet}`}` : `test sheet: ${s.sheet} (${s.total} cases)`;
          })(),
          companyName: full?.companyId != null ? String(full.companyId) : null,
          headline: c.Fail ? `${c.Fail} of ${s.total} cases failed`
            : s.total === 1 && full?.cases[0] ? `${full.cases[0].status}: ${String(full.cases[0].why ?? "").replace(/\s+/g, " ").slice(0, 140)}` : null,
          passed: c.Pass ?? 0,
          failed: c.Fail ?? 0,
          inconclusive: inc,
          checks: s.total,
          findings: full?.cases.filter((x) => x.bug).length ?? 0,
          mismatches: 0,
          provider: "",
          kind: "sheet" as const,
          durationMs: s.endedAt ? Date.parse(s.endedAt) - Date.parse(s.startedAt) : undefined,
          reports: [
            { label: "📊 Sheet report", href: `/api/sheets/report?run=${q(s.id)}` },
            { label: "📗 Workbook", href: `/api/sheets/export?run=${q(s.id)}` },
          ],
        };
      });

      const runs = [...api, ...journeys, ...poRuns, ...typed, ...sheetRuns]
        .sort((a, b) => String(b.ts ?? "").localeCompare(String(a.ts ?? "")))
        .slice(0, 40);
      return json(res, { runs });
    }
    if (path.startsWith("/api/runs/")) {
      const rec = getRun(decodeURIComponent(path.slice("/api/runs/".length)));
      if (!rec) {
        res.writeHead(404);
        return res.end("no such run");
      }
      return json(res, rec);
    }

    // ── API: run the orchestrator (SSE) ──
    if (path === "/api/run") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const q = url.searchParams.get("q") ?? "Create and award an RFQ event, and try to break the inputs";
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const send = (event: string, data: any) =>
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const started = Date.now();
      try {
        const result = await runOrchestrator(q, c, (e) => send("agent", e));
        // persist to the platform's own memory
        const id = newRunId();
        saveRun({
          id,
          ts: new Date().toISOString(),
          request: q,
          companyId: c,
          companyName: result.state.companyName ?? null,
          provider: result.provider,
          durationMs: Date.now() - started,
          report: result.state.report,
          events: result.events,
          flowResults: result.state.flowResults ?? [],
          validationResults: result.state.validationResults ?? [],
          checkResults: result.state.checkResults ?? [],
        });
        send("report", { report: result.state.report, provider: result.provider });
        send("end", { ok: true, runId: id });
      } catch (err: any) {
        send("fatal", { message: err?.message ?? String(err) });
      }
      return res.end();
    }

    // ── API: test cases pasted into the dashboard, run one by one ────────
    // A numbered list in the reader's own words. Each case is a row on the
    // live panel, runs in turn, and the run is saved so its test report and
    // bug sheet can be opened. Streams the same events as a features run so
    // the dashboard needs no second listener.
    if (path === "/api/cases-run") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const text = url.searchParams.get("text") ?? "";
      const cases = parsePastedCases(text);
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      if (!cases.length) {
        send("fatal", { message: "No test cases found in what was pasted — number them, one per line." });
        return res.end();
      }
      // The pasted-list runner replays SCRIPTED demo outcomes (config/demoCases.ts)
      // — nothing in it reaches Procol. It is off unless a demo explicitly turns
      // it on, so a pasted list can never be mistaken for a real run.
      if (process.env.SPINE_SCRIPTED_CASES !== "1") {
        send("fatal", {
          message:
            "A pasted list of test cases is not run as a batch yet. Paste one test case and press “Compile this test case & run it”, " +
            "or pick the cases you want under Test cases → Run.",
        });
        return res.end();
      }
      const startedAt = Date.now();
      const companyName = isTokenClient(c) ? (tokenClient(c)?.name ?? null) : (await openClientContext(c).then(async (cl) => { const cfg = await loadCompanyConfig(cl, c).catch(() => null); await cl.dispose().catch(() => {}); return cfg?.companyName ?? null; }).catch(() => null));
      send("plan", { cases: cases.length, runnable: cases.length, skipped: [], pasted: true });
      try {
        const { results, records } = await runPastedCases(cases, {
          check: (check) => send("check", { check }),
          line: (line) => send("line", { line }),
          progress: (done, total) => send("progress", { done, total }),
        });
        const savedRunId = newRunId();
        saveRun({
          id: savedRunId,
          ts: new Date().toISOString(),
          request: `test cases: ${cases.length} pasted`,
          companyId: c,
          companyName,
          provider: providerLabel(),
          durationMs: Date.now() - startedAt,
          report: undefined,
          events: [{ agent: "System", kind: "plan", text: "pasted cases", data: { skipped: [] } } as any],
          flowResults: [],
          validationResults: [],
          checkResults: results,
          pastedCases: records,
        });
        send("done", { ok: true, total: results.length, runId: savedRunId });
      } catch (err: any) {
        send("fatal", { message: err?.message ?? String(err) });
      }
      return res.end();
    }

    /**
     * ── API: one free-text test case, matched to a real registered contract
     * case and run for real (SSE) ──
     *
     * The chat box's "Run (API)" button. Unlike `/api/cases-run` above (a
     * numbered list, replayed against scripted fixtures), this takes ONE
     * instruction and either runs a real, already-automated contract case for
     * real, or says plainly that nothing matched closely enough — it never
     * guesses or fabricates a verdict for an instruction it cannot place.
     */
    if (path === "/api/run-case-api") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const text = url.searchParams.get("text") ?? "";
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const startedAt = Date.now();
      const noMatchRow = (): CheckResult => ({
        id: "API-NOMATCH",
        flowId: "api.instruction",
        module: "events",
        // No scenario/inputSummary line — the typed text is already right
        // there in the box above; repeating it here was pure noise.
        scenario: "",
        type: "functional",
        category: "Functional",
        priority: "P2",
        severity: "low",
        expected: "accept",
        inconclusive: true,
        layer: "api",
        inputSummary: "",
        httpStatus: null,
        accepted: false,
        message: "No registered case matched closely enough — try different wording.",
        durationMs: 0,
        pass: false,
        verdict: "no matching registered case — not run",
      });
      try {
        if (!text.trim()) {
          send("fatal", { message: "Type a test case first." });
          return res.end();
        }
        /**
         * A PURCHASE-ORDER CASE ON A PURCHASE-TO-BILL ACCOUNT runs the PO flow, not an event plan.
         *
         * "create a PO with 2 line items and submit the PO" on Decathlon compiled into an RFQ
         * journey (rfq_with_bid) that could not even sign in (Aanya, 10 Nov). The account says what
         * it carries (featureScope "po"), and the API suite already drives its PO end to end — so
         * the typed case becomes that run: its own input file with the line items the case asks
         * for, one check per step of the suite's report.
         */
        const poAccount = isTokenClient(c) ? tokenClient(c) : undefined;
        /**
         * JINDAL REDESIGN (10 Dec): the redesign's PO → GRN suite (checks/jindalPoGrn.ts) — the API planner knows
         * only event calls. One check per request, saved as an API run so its failures are filed on the Bugs page.
         */
        if (poAccount?.suite === "jindal-po-grn") {
          const { runJindalPoGrn } = await import("./checks/jindalPoGrn.js");
          send("line", { line: `Running the PO → GRN API suite on ${poAccount.name}: create a PO with every field, submit, release, receive it on a GRN, and the rules each step must keep.` });
          send("plan", { cases: 20, runnable: 20, skipped: [] });
          const rows: CheckResult[] = [];
          await runJindalPoGrn(
            poAccount,
            (k) => {
              const row = noMatchRow();
              Object.assign(row, {
                id: k.id, flowId: k.flowId, module: k.flowId === "po" ? "po" : "grn", scenario: k.title, priority: k.priority,
                severity: k.priority === "P0" ? "high" : k.priority === "P1" ? "medium" : "low",
                expected: k.expected, inconclusive: !!k.inconclusive, inputSummary: `${k.method} ${k.path}`,
                request: { method: k.method, path: k.path, ...(k.body !== undefined ? { body: k.body } : {}) },
                httpStatus: k.status, accepted: !!k.status && k.status < 300, message: `${k.message}${!k.pass && k.bug ? ` (${k.bug} on the Jindal bug sheet)` : ""}`,
                durationMs: k.ms, pass: k.pass,
                verdict: k.pass ? `${k.id} — passed` : `${k.id} — failed: expected the API to ${k.expected === "reject" ? "refuse it" : "accept it"}`,
                // a failure the team already logged carries its row of the Jindal bug sheet: the Bugs page names it by that
                ...(!k.pass && k.bug ? { knownBug: { id: k.bug, sheet: "Jindal Redesign P2P Bugs", title: `[${k.bug}] ${k.title}`, status: "OPEN", reported: "", priority: k.priority, blocker: false } } : {}),
              });
              rows.push(row);
              send("check", { check: row });
            },
            (line) => send("line", { line }),
          ).catch((e) => {
            // the suite could not start (sign-in or the first call never answered): one not-tested row that says why,
            // instead of "no API test could be written" (11 Dec: the sandbox stopped answering for minutes at a time)
            const why = String((e as Error).message).slice(0, 200);
            send("line", { line: `The suite stopped: ${why}` });
            if (!rows.length) {
              const row = noMatchRow();
              Object.assign(row, { id: "JR-API-00", flowId: "po", module: "po", scenario: "Reach the Jindal sandbox", inconclusive: true, pass: false, message: `not tested — the sandbox did not answer (${why})`, verdict: "not tested — the sandbox did not answer" });
              rows.push(row);
              send("check", { check: row });
            }
          });
          const savedRunId = newRunId();
          saveRun({
            id: savedRunId, ts: new Date(startedAt).toISOString(), request: `API: ${text}`, companyId: c, companyName: String(c),
            provider: providerLabel(), durationMs: Date.now() - startedAt, report: undefined, events: [], flowResults: [], validationResults: [],
            checkResults: rows,
          });
          const failed = rows.filter((r) => !r.pass && !r.inconclusive).length;
          send("line", { line: `${rows.length - failed} passed, ${failed} failed — the failures are on the Bugs page. Test report: /api/test-report?run=${savedRunId}` });
          send("done", { ok: true, total: rows.length, runId: savedRunId });
          return res.end();
        }
        /**
         * A TYPED CASE ON A P2P-COLLECTION ACCOUNT names folders of the collection: "invoice",
         * "GRN", "bill", "acknowledge", "intake", "purchase request", "event". Those run as the
         * collection, one check per request. A case about the purchase order alone stays with
         * the API suite's PO flow below (it builds the PO the collection's later folders use).
         */
        const COLLECTION_WORDS: Array<[RegExp, string]> = [
          [/\bintake\b/i, "p2p.intake_to_pr"],
          [/\b(purchase[ -]requests?|\bprs?\b)\b.*\b(po|purchase[ -]order)/i, "p2p.pr_to_po"],
          [/\b(acknowledg|vendor)/i, "p2p.vendor_auth"],
          [/\binvoice/i, "p2p.po_to_invoice"],
          [/\b(grn|goods[ -]receipt)/i, "p2p.invoice_to_grn"],
          [/\bbill/i, "p2p.invoice_to_bill"],
          [/\b(event|rfq|rfp|auction)\b/i, "p2p.pr_to_event"],
          [/\b(bid|award|approv)/i, "p2p.event_to_po"],
        ];
        const folderIds = poAccount?.suite === "p2p-collection" ? [...new Set(COLLECTION_WORDS.filter(([re]) => re.test(text)).map(([, id]) => id))] : [];
        if (poAccount && folderIds.length) {
          const chain = ["p2p.po_to_invoice", "p2p.invoice_to_grn", "p2p.invoice_to_bill"];
          // "invoice → bill" needs the goods receipt in between: the collection chains them.
          if (folderIds.includes("p2p.invoice_to_bill") && !folderIds.includes("p2p.invoice_to_grn")) folderIds.push("p2p.invoice_to_grn");
          if (folderIds.some((f) => chain.includes(f)) && !folderIds.includes("p2p.po_to_invoice")) folderIds.unshift("p2p.po_to_invoice");
          send("line", { line: `Running the P2P collection on ${poAccount.name}: ${folderIds.map((id) => P2P_FOLDERS.find((f) => f.id === id)?.label ?? id).join(", ")}.` });
          send("plan", { cases: 1, runnable: 1, skipped: [] });
          const gaps: string[] = [];
          await new Promise<void>((resolve) => {
            const run = runCollection(poAccount, folderIds, (e) => {
              if (e.type === "log" && e.line) send("line", { line: e.line });
              if (e.type === "run-error" && e.line) gaps.push(e.line);
              if (e.type === "case" && e.case) {
                const cs = e.case;
                const row = noMatchRow();
                row.id = `P2P-${cs.id}`; row.module = "p2p"; row.flowId = cs.feature; row.scenario = cs.title;
                row.inconclusive = cs.verdict === "not-run"; row.pass = cs.verdict === "pass"; row.accepted = cs.verdict === "pass";
                row.httpStatus = cs.status; row.durationMs = cs.ms; (row as any).expectedResult = cs.expected;
                row.inputSummary = `${cs.method ?? ""} ${cs.path ?? ""}`.trim();
                row.message = cs.verdict === "not-run" ? `not run — ${cs.reason ?? ""}` : cs.verdict === "pass" ? cs.actual : `${cs.actual}${cs.failed.length ? ` Failed: ${cs.failed.join("; ")}.` : ""}`;
                row.verdict = cs.verdict === "pass" ? "passed" : cs.verdict === "fail" ? "failed" : "not run";
                (row as any).request = cs.method ? { method: cs.method, path: cs.path } : undefined;
                send("check", { check: row });
              }
              if (e.type === "done") {
                if (e.runId) send("line", { line: `Collection run report: /api/collection-report?run=${e.runId}` });
                resolve();
              }
            });
            req.on("close", () => run.stop());
          });
          if (gaps.length) send("line", { line: `Not covered by this API test: ${gaps.join("; ")}.` });
          send("done", { ok: true, total: 1 });
          return res.end();
        }
        if (poAccount?.suiteClientId && poAccount.featureScope?.includes("po") && /\b(po|pos|purchase[ -]orders?)\b/i.test(text)) {
          // "1 line item", "one line item", "a single line item" all mean one (11 Nov: "with 1 line item" ran with the
          // base input's three, because only a digit was read).
          const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
          const wm = text.match(/\b(\d+|a|an|one|single|two|three|four|five|six|seven|eight|nine|ten)\s+(?:single\s+)?(?:line[ -]?items?|lines?|items?)\b/i);
          const wanted = wm ? Number(wm[1]) || WORDS[wm[1].toLowerCase()] || 0 : 0;
          const submit = !/\b(?:do not|don'?t|without|never|no)\s+submit/i.test(text);
          const poRunId = `po-${Date.now().toString(36)}`;
          const summary = poInputSummary();
          let base: any = {};
          try { base = summary.exists ? JSON.parse(readFileSync(summary.file, "utf8")) : {}; } catch { base = {}; }
          const given: any[] = Array.isArray(base.lineItems) && base.lineItems.length ? base.lineItems : [{ quantity: 5, unit_price: 100 }];
          const lineItems = wanted ? Array.from({ length: wanted }, (_, i) => given[i % given.length]) : given;
          const inputDir = join(here, "..", "data", "po-runs");
          mkdirSync(inputDir, { recursive: true });
          const inputFile = join(inputDir, `${poRunId}-input.json`);
          writeFileSync(inputFile, JSON.stringify({ ...base, _readme: undefined, client: poAccount.suiteClientId, lineItems }, null, 2));
          send("line", { line: `A purchase order on ${poAccount.name}: ${lineItems.length} line item${lineItems.length === 1 ? "" : "s"}${submit ? ", submitted into its approval flow" : ", left unsubmitted"} — the PO API flow, not an event.` });
          let fresh: { token: string; source: string };
          try {
            fresh = await resolveToken(poAccount);
          } catch (err) {
            const row = noMatchRow();
            row.id = "PO-LOGIN"; row.module = "po"; row.flowId = "po.create"; row.scenario = text;
            row.message = `never ran — ${poAccount.name} could not sign in: ${(err as Error).message}`;
            send("check", { check: row });
            send("done", { ok: true, total: 0 });
            return res.end();
          }
          send("plan", { cases: 1, runnable: 1, skipped: [] });
          const steps: Array<{ title: string; status: string; calls: number; failed: number; ms: number }> = [];
          const issues: string[] = [];
          await new Promise<void>((resolve) => {
            const run = runPoFlow(
              { clientId: poAccount.suiteClientId!, submit, tokenVar: poAccount.tokenVar, token: fresh.token, runId: poRunId, companyId: c, companyName: poAccount.name, input: inputFile },
              (e) => {
                if (e.type === "log" && e.line) {
                  const m = e.line.match(/^\s*(?:!\s+not submitted|✗)\s+(.{4,400})$/);
                  if (m) issues.push(m[1].trim());
                  // "✓ created record <uuid>": the purchase order the collection's invoice / GRN / bill folders start from.
                  const made = e.line.match(/✓ created\s+record\s+(\S+)/);
                  if (made) rememberPo(c, made[1], poRunId);
                  send("line", { line: e.line.replace(/^\$\s+npx .*$/, "running the PO flow…") });
                }
                if (e.type === "step" && e.step) steps.push(e.step);
                if (e.type === "run-error" && e.line) issues.push(e.line);
                if (e.type === "done" || e.type === "run-error") resolve();
              },
            );
            req.on("close", () => run.stop());
          });
          // PLAIN WORDS, ONE LINE A STEP (Aanya, 11 Nov: "nothing clear from this, what ur trying to do"): the
          // suite's step names ("resolve header relations", "line item 1: create") become what a person would
          // say, the look-ups that only feed the next step are folded away when they passed, and the request
          // count no longer gets a line of its own.
          const plainPo = (title: string): string | null => {
            const t = title.trim();
            let m: RegExpMatchArray | null;
            if (/^resolve header relations$/i.test(t)) return null;
            if ((m = t.match(/^line item (\d+):\s*resolve relations$/i))) return null;
            if (/^create po header$/i.test(t)) return "Created the purchase order (header)";
            if ((m = t.match(/^line item (\d+):\s*create$/i))) return `Added line item ${m[1]}`;
            if (/^submit/i.test(t)) return "Submitted the purchase order into its approval flow";
            if (/^fetch|^read|^get\b/i.test(t)) return `Read it back — ${t.replace(/^(fetch|read|get)\s*/i, "")}`;
            return t.charAt(0).toUpperCase() + t.slice(1);
          };
          let i = 0;
          for (const st of steps) {
            i++;
            const ok = /pass/i.test(st.status) && st.failed === 0;
            const said = plainPo(st.title);
            if (said === null && ok) continue; // a look-up that fed the next step: nothing to tell
            const row = noMatchRow();
            row.id = `PO-${String(i).padStart(2, "0")}`; row.module = "po"; row.flowId = "po.create"; row.inconclusive = false;
            row.scenario = said ?? `Looked up ${st.title.replace(/resolve (header )?relations/i, "the references").replace(/^line item (\d+):\s*/i, "line item $1's ")}`;
            row.pass = ok; row.accepted = ok; row.durationMs = st.ms;
            row.message = ok ? `Decathlon's API accepted it${st.calls > 1 ? ` (${st.calls} requests)` : ""}` : `refused — ${st.failed} of ${st.calls} request${st.calls === 1 ? "" : "s"} came back with an error`;
            row.verdict = ok ? "passed" : "failed";
            send("check", { check: row });
          }
          if (!steps.length) {
            const row = noMatchRow();
            row.id = "PO-RUN"; row.module = "po"; row.flowId = "po.create"; row.scenario = text;
            row.message = `the PO flow stopped before it wrote a report${issues.length ? `: ${issues.slice(0, 2).join("; ")}` : ""}`;
            send("check", { check: row });
          } else if (issues.length) {
            send("line", { line: `Not covered by this API test: ${issues.slice(0, 3).join("; ")}.` });
          }
          send("line", { line: `PO run report: /api/po-report?run=${poRunId}` });
          send("done", { ok: true, total: steps.length, runId: poRunId });
          return res.end();
        }
        const match = await matchApiCase(text);
        if (!match) {
          /**
           * No library case says this — so write the API test from the text,
           * the way Run (UI) compiles browser steps: the API test compiler
           * plans setup → requests → read-backs, and the plan runner sends
           * them for real. Only a plan the compiler can stand behind runs;
           * otherwise the reply says what it could not express.
           */
          send("line", { line: "No ready-made case matches — writing an API test from your sentence…" });
          // An event from a purchase request is planned in code (apiPlanner applyFromPr); the rest by the compiler.
          const compiled = strictOutcome(await applyPriceCap(await repairBidActs(await applyFromPr(applyLineItemCount(await compileApiPlan({ text }, { llm: true, allowReason: false }).catch(() => null as any)), text), text), text), text);
          if (!compiled?.plan || compiled.coverage === "none" || compiled.errors?.length) {
            const row = noMatchRow();
            row.message = compiled?.gaps?.length
              ? `Could not write an API test for this: ${compiled.gaps.join("; ")}.`
              : row.message;
            send("plan", { cases: 1, runnable: 0, skipped: [{ id: "API-NOMATCH", title: text, reason: row.message }] });
            send("check", { check: row });
            send("done", { ok: true, total: 0 });
            return res.end();
          }
          const plan = compiled.plan;
          plan.caseId = plan.caseId ?? "API-TYPED";
          // Same rule as Run (UI): over the company's line-item ceiling, a
          // publish is expected to be refused.
          const limit = await openClientContext(c, baseOverride(url))
            .then(async (cl) => {
              const cfg = await loadCompanyConfig(cl, c).catch(() => null);
              await cl.dispose().catch(() => {});
              return Number(cfg?.flags?.allowed_maximum_line_items?.non_boq) || 0;
            })
            .catch(() => 0);
          const n = plan.setup.lineItems ?? 1;
          if (limit && n > limit && plan.act.some((a) => a.op === "publish_event")) {
            plan.expected = { outcome: "reject" };
            send("line", { line: `This company allows at most ${limit} line items and the test asks for ${n}, so publishing is expected to be refused.` });
          }
          if (compiled.gaps.length) send("line", { line: `Not covered by this API test: ${compiled.gaps.join("; ")}.` });
          send("plan", { cases: 1, runnable: 1, skipped: [] });
          // EVERY REQUEST AS IT IS SENT (Aanya, 15 Dec: "why dont we see the logged requests in the request tab??"):
          // the Requests tab got the plan's calls only after the whole run, and never the setup's (sign in, create,
          // invite, bid). Each one now goes out the moment it answers; the check rows at the end update the same lines.
          const result = await runApiPlan(plan, {
            companyId: c, baseURL: baseOverride(url), confirm: false, onLine: (line) => send("line", { line }),
            onSetupStep: (st) => {
              if (!st.call) return;
              send("request", { request: { key: `setup:${st.n}`, method: st.call.method, path: st.call.path, status: st.status, ms: st.ms, title: `Setup ${st.n}. ${st.title}`, pass: st.verdict === "worked" ? true : st.verdict === "broken" ? false : null, body: st.call.body, reply: st.response, message: st.message } });
            },
            onStep: (s) => {
              if (!s.call) return;
              send("request", { request: { key: `api:${plan.caseId}·${s.phase}${s.n}`, method: s.call.method, path: s.call.path, status: s.status, ms: s.ms, title: s.title, pass: s.verdict === "couldn't tell" || s.verdict === "not run" ? null : s.verdict === "passed" || s.verdict === "done", body: s.call.body, reply: s.reply, message: s.message } });
            },
          });
          for (const check of planCheckResults(result)) send("check", { check });
          // the saved run's id: the Requests tab's Postman export is built from its record (routes/postmanExport.ts)
          send("done", { ok: true, total: 1, runId: result.runId });
          return res.end();
        }
        send("plan", { cases: 1, runnable: 1, skipped: [] });
        const results: ApiCaseOutcome[] = [];
        await runApiCases(
          [match.id],
          (r) => {
            results.push(r);
            const expected: CheckResult["expected"] = (r.expectedStatus ?? 200) >= 400 ? "reject" : "accept";
            send("check", {
              check: {
                id: r.id,
                flowId: "api.instruction",
                module: r.area || "events",
                // The box above already shows what was typed — this line is
                // just which real case it matched, not a repeat of the input.
                scenario: r.title,
                type: "functional",
                category: "Functional",
                priority: "P1",
                severity: r.severity ?? "medium",
                expected,
                layer: "api",
                inputSummary: `${r.method ?? ""} ${r.path ?? ""}`.trim(),
                request: r.method && r.path ? { method: r.method, path: r.path } : undefined,
                httpStatus: r.httpStatus ?? null,
                accepted: r.status === "passed",
                message: r.status === "passed" ? null : (r.message ?? r.reason ?? "failed"),
                durationMs: r.durationMs,
                pass: r.status === "passed",
                inconclusive: r.status === "skipped",
                verdict: r.status === "passed" ? `${r.id} — passed` : r.status === "skipped" ? `${r.id} — skipped: ${r.reason}` : `${r.id} — failed`,
              } satisfies CheckResult,
            });
          },
          (line) => send("line", { line }),
          c,
        );
        const savedRunId = newRunId();
        saveRun({
          id: savedRunId,
          ts: new Date().toISOString(),
          request: `API: ${text}`,
          companyId: c,
          companyName: null,
          provider: providerLabel(),
          durationMs: Date.now() - startedAt,
          report: undefined,
          events: [],
          flowResults: [],
          validationResults: [],
          checkResults: results.map((r) => ({ id: r.id, title: r.title, status: r.status }) as any),
        });
        send("done", { ok: true, total: results.length, runId: savedRunId });
      } catch (err: any) {
        send("fatal", { message: err?.message ?? String(err) });
      }
      return res.end();
    }

    // ── API: multi-company (company switcher) checks against the sandbox env ──
    if (path === "/api/multi-company") {
      const { runMultiCompanyChecks } = await import("./flows/multiCompanyChecks.js");
      const base = url.searchParams.get("env") || process.env.SANDBOX_BASE_URL || "https://procol-sandbox-demo-rfx-qa.ag-ri.in/api";
      const uid = Number(url.searchParams.get("user") || process.env.SANDBOX_USER_ID || 16297);
      const results = await runMultiCompanyChecks({
        baseUrl: base,
        userId: uid,
        accessToken: process.env.SANDBOX_ACCESS_TOKEN,
        appKey: process.env.SANDBOX_APP_KEY,
        appSecret: process.env.SANDBOX_APP_SECRET,
        appVersion: process.env.SANDBOX_APP_VERSION,
      });
      return json(res, { env: base, userId: uid, results });
    }

    // ── API: the feature tree, per-company config-aware ──
    // Pass ?c=ID and we read THAT company's live configuration (the same
    // endpoint the real Procol frontend uses), so each feature reports whether
    // this client actually has it switched on.
    if (path === "/api/features") {
      const counts = caseCountsByFeature();
      const lineItemCounts = lineItemCaseCountsByFeature();
      const cid = url.searchParams.get("c");

      /**
       * Cached per company.
       *
       * Reading a company's configuration means opening a live client — a
       * database session lookup, then the catalog, the vendor and the evaluator
       * — which took 36 seconds for PROCOL DEMO, during which the tree sat
       * empty and the platform looked broken. The answer only changes when the
       * company's own configuration does, so it is worth keeping.
       */
      // The base URL is part of the identity of this answer: the same company
      // on a different host is a different configuration, and keying without
      // it served the previous environment's tree after switching.
      const cacheKey = `features:${cid ?? "none"}:${baseOverride(url) ?? "default"}`;
      const cached = featureCache.get(cacheKey);
      if (cached && Date.now() - cached.at < FEATURE_CACHE_MS) {
        return json(res, cached.payload);
      }
      /**
       * An account whose tests are a suite of their own.
       *
       * Its tree is that suite: the journey stages in its scope keep their
       * place and order, the stage the suite covers lists the suite's parts,
       * and every other feature is shown with no tests — greyed out, so the
       * reader sees where the automation stands on the journey rather than a
       * short list that looks like something failed to load. Nothing is read
       * from the company for it, so it answers at once.
       */
      const suiteAccount = cid && isTokenClient(Number(cid)) ? tokenClient(Number(cid)) : undefined;
      /**
       * A PURCHASE-TO-PAY ACCOUNT'S TREE IS THE P2P COLLECTION (Aanya, 11 Nov).
       *
       * One module, its folders as the features, each counting its requests. A folder the
       * account cannot run (no intake here, no vendor login yet) stays in the list greyed
       * out with the reason, so what is missing is read, not guessed.
       */
      if (suiteAccount?.suite === "p2p-collection") {
        const covered = collectionFeatureCases();
        const gate = folderGate(suiteAccount);
        const children = P2P_FOLDERS.filter((f) => !f.always).map((f) => ({
          id: f.id,
          label: f.label,
          what: gate[f.id] ? `${f.what} Not on this account: ${gate[f.id]}.` : f.what,
          portal: f.actor === "vendor" ? "vendor" : "buyer",
          cases: gate[f.id] ? 0 : covered[f.id] ?? 0,
          lineItemCases: 0,
          config: { state: "n/a" },
        }));
        const groups = [{ id: "p2p", label: "P2P API collection", icon: "📦", what: "Aanya's Postman journey, request by request, on this account.", step: 1, children }];
        const ready = collectionReady();
        return json(res, {
          groups,
          defaults: [],
          scope: null,
          totalCases: children.reduce((n, f) => n + f.cases, 0),
          company: null,
          suite: { id: "p2p-collection", ...ready, defaults: {}, journey: collectionSteps().map((st) => ({ id: st.id, title: st.title, actor: st.actor, feature: st.feature })) },
        });
      }
      if (suiteAccount?.suite === "aanya-rfp") {
        // The same tree every account sees, module for module. The features
        // this suite tests carry its case counts; every other one has none and
        // is greyed out, exactly as an unbuilt feature is anywhere else.
        const covered = rfpFeatureCases();
        /**
         * The surrogate bid sits with the RFP it bids on.
         *
         * The shared tree files it under Bidding, several modules down — where
         * nobody running an RFP looks for it. For this suite it is the next
         * thing after publishing, so it moves to Sourcing events, straight
         * under "Publish event", and leaves Bidding so it is not listed twice.
         */
        const MOVE = ["bids.surrogate", "bids.place"];
        const all = FEATURE_TREE.flatMap((g) => g.children);
        const surrogate = all.find((f) => f.id === "bids.surrogate");
        const place = all.find((f) => f.id === "bids.place");
        const tree = FEATURE_TREE.map((g) => {
          if (g.id === "events") {
            const kids = [...g.children];
            const at = kids.findIndex((f) => f.id === "events.publish");
            const bids = [
              surrogate && { ...surrogate, what: "The buyer bids on the published RFP for an invited vendor — runs only when ticked." },
              place && {
                ...place,
                label: "Vendor bid (vendor portal)",
                what: "The vendor logs in to the portal with its email and OTP and bids on the published RFP itself — runs only when ticked.",
              },
            ].filter(Boolean) as typeof kids;
            kids.splice(at + 1, 0, ...bids);
            return { ...g, children: kids };
          }
          return { ...g, children: g.children.filter((f) => !MOVE.includes(f.id)) };
        });
        const groups = tree.map((g) => ({
          ...g,
          children: g.children.map((f) => {
            const n = covered[f.id] ?? 0;
            // "Event configuration" is a locked prerequisite on the case
            // library; here it is a set of cases of its own, so it is a choice.
            return { ...f, prerequisite: n ? undefined : f.prerequisite, cases: n, lineItemCases: n, config: { state: "n/a" } };
          }),
        }));
        return json(res, {
          groups,
          defaults: [],
          scope: null,
          totalCases: groups.reduce((n, g) => n + g.children.reduce((m, f) => m + (f.cases ?? 0), 0), 0),
          company: null,
          suite: { id: suiteAccount.suite, ...rfpReady(), defaults: { lineItems: 2, quantities: "5", vendors: 3, surrogateBids: 1, vendorBids: 1 }, journey: rfpJourney() },
        });
      }

      let cfg: Awaited<ReturnType<typeof loadCompanyConfig>> | null = null;
      if (cid) {
        const client = await openClientContext(Number(cid), baseOverride(url)).catch(() => null);
        if (client) {
          cfg = await loadCompanyConfig(client, Number(cid));
          await client.dispose().catch(() => {});
        }
      }
      // An account can declare that only part of the product applies to it —
      // the sandbox demo is a purchase-order tenant, so offering it sourcing
      // events would invite someone to tick a journey that cannot exist there.
      const scoped = cid && isTokenClient(Number(cid)) ? tokenClient(Number(cid)) : undefined;
      // What the backend itself would allow this client (licences, settings,
      // predicates — config/featureGates.json). Null without a database.
      const gates = cid && !scoped ? await featureGatesFor(Number(cid)) : null;
      /**
       * Scope to what this tenant actually has — down to the single feature.
       *
       * A scope of whole groups was too blunt: listing "p2p" brought delivery
       * tracking and quality notes with it, and "finance" brought payment and
       * credit notes, none of which exist on the sandbox. Someone ticking them
       * would be testing a module the tenant has no datasource for. An entry
       * is now either a group ("po") or one feature ("p2p.grn"), so the tree
       * can say exactly what is there.
       */
      const tree = scoped
        ? FEATURE_TREE.map((g) => {
            if (scoped.featureScope.includes(g.id)) return g;
            const picked = g.children.filter((f) => scoped.featureScope.includes(f.id));
            return picked.length ? { ...g, children: picked } : null;
          })
            .filter((g): g is (typeof FEATURE_TREE)[number] => Boolean(g))
            // Keep the reader's order: the scope lists the document's journey.
            .sort(
              (a, b) =>
                scoped.featureScope.findIndex((id) => id === a.id || id.startsWith(`${a.id}.`)) -
                scoped.featureScope.findIndex((id) => id === b.id || id.startsWith(`${b.id}.`)),
            )
        : FEATURE_TREE;

      const groups = tree.map((g) => ({
        ...g,
        children: g.children.map((f) => ({
          ...f,
          cases: counts[f.id] ?? 0,
          // How many of them send line items — decides whether the count field
          // applies to a selection at all.
          lineItemCases: lineItemCounts[f.id] ?? 0,
          config: mergeConfigState(
            cfg ? featureConfigState(cfg, f.requiresConfig) : { state: f.requiresConfig ? "unknown" : "n/a" },
            gates?.[f.id],
          ),
        })),
      }));

      // Defaults have to live inside the scope too, or the run would start with
      // features ticked that the tree does not even show.
      const inScope = new Set(groups.flatMap((g) => g.children.map((f) => f.id)));
      // …and never tick by default what this client does not have switched on.
      const offHere = new Set(groups.flatMap((g) => g.children.filter((f) => f.config?.state === "off").map((f) => f.id)));
      const defaults = defaultSelection().filter((id: string) => inScope.has(id) && !offHere.has(id));

      const payload = {
        groups,
        defaults,
        scope: scoped ? { note: scoped.scopeNote, name: scoped.name } : null,
        /**
         * The cases this account can actually run, not the library's total.
         *
         * A scoped account showed "283 cases" over a tree holding 35 of them:
         * the number described a library the reader could not reach from there.
         */
        totalCases: groups.reduce(
          (n, g) => n + g.children.reduce((m, f) => m + (f.cases ?? 0), 0),
          0,
        ),
        company: cfg
          ? {
              id: cfg.companyId,
              name: cfg.companyName,
              loaded: cfg.loaded,
              flagCount: Object.keys(cfg.flags).length,
              permissionCount: cfg.permissions.length,
              actorRole: cfg.actorRole,
              actorEmail: cfg.actorEmail,
              error: cfg.error,
            }
          : null,
      };
      featureCache.set(cacheKey, { at: Date.now(), payload });
      return json(res, payload);
    }

    // ── API: the browser journeys available, + this client's line-item limits ──
    if (path === "/api/ui-flows") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const tokenAccount = isTokenClient(c) ? tokenClient(c) : undefined;
      if (tokenAccount && !tokenAccount.browserJourneys) {
        /**
         * Almost none — but not none.
         *
         * The UAT journeys sign in through a database this deployment is not
         * part of, which is what this flag means. A journey pinned to THIS
         * account is a different matter: the purchase-to-bill suite signs into
         * this very tenant, so returning a flat empty list hid the one browser
         * journey that does work here.
         */
        const own = uiFlowsFor(c).filter((f) => f.clients?.includes(c));
        return json(res, {
          flows: own,
          limits: null,
          erfx: null,
          boqAllowed: null,
          note: own.length
            ? `${tokenAccount.browserNote ?? "Most browser journeys are not available for this account."} ` +
              `The ${own.length === 1 ? "journey" : "journeys"} below ${own.length === 1 ? "is" : "are"} the exception — ` +
              `built against this deployment, so ${own.length === 1 ? "it runs" : "they run"} here and nowhere else.`
            : (tokenAccount.browserNote ?? "Browser journeys are not available for this account."),
        });
      }
      /**
       * The company's settings, read once per 10 minutes. Signing in to read
       * them takes ~20 s, and Run tests marks every feature "API tests only"
       * while it waits — so the slow part is kept, not repeated per page load.
       * A read that could not sign in is not kept (it would pin nulls).
       */
      const cfgKey = `${c}|${baseOverride(url) ?? ""}`;
      let cfgNow = uiFlowsCfg.get(cfgKey);
      if (!cfgNow || Date.now() - cfgNow.at > 10 * 60_000) {
        const client = await openClientContext(c, baseOverride(url)).catch(() => null);
        if (client) {
          const cfg = await loadCompanyConfig(client, c);
          cfgNow = {
            at: Date.now(),
            limits: cfg.flags?.allowed_maximum_line_items ?? null,
            erfx: cfg.loaded ? isFlagOn(cfg.flags?.rfx_project_enabled) : null,
            boqAllowed: cfg.loaded ? isFlagOn(cfg.flags?.boq_in_erfx_allowed) : null,
          };
          if (cfg.loaded) uiFlowsCfg.set(cfgKey, cfgNow);
          await client.dispose().catch(() => {});
        }
      }
      return json(res, { flows: uiFlowsFor(c), limits: cfgNow?.limits ?? null, erfxMode: cfgNow?.erfx ?? null, boqAllowed: cfgNow?.boqAllowed ?? null });
    }

    // ── API: run ONE browser journey, streaming Playwright's output (SSE) ──
    if (path === "/api/ui-run") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const flowKey = url.searchParams.get("flow") ?? "";
      const wantItems = Number(url.searchParams.get("lineItems") ?? "") || undefined;
      const wantBoq = Number(url.searchParams.get("boqItems") ?? "") || undefined;
      // "5" or "5,10,2.5" — kept as typed; the journey types each value into the app.
      const wantQty = (url.searchParams.get("qty") ?? "").replace(/[^0-9.,-]/g, "") || undefined;
      const wantVendors = Math.max(1, Math.min(50, Number(url.searchParams.get("vendors")) || 1));
      // After the publish, this many invited vendors bid on the event (Run tests' "Place a bid").
      const wantBidders = Math.max(0, Math.min(4, Math.floor(Number(url.searchParams.get("bidders")) || 0)));
      const headed = url.searchParams.get("headed") !== "0";
      // "sign in on screen": the journey goes through the login page instead
      // of starting already signed in. Opt-in on the wire so older callers of
      // this endpoint keep the fast path; the dashboard's switch defaults on.
      const showLogin = url.searchParams.get("login") === "1";
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

      // Never ask for more line items than this client's config permits.
      let limits: any = null;
      const probe = await openClientContext(c, baseOverride(url)).catch(() => null);
      if (probe) {
        limits = (await loadCompanyConfig(probe, c)).flags?.allowed_maximum_line_items ?? null;
        await probe.dispose().catch(() => {});
      }
      const normal = clampLineItems(wantItems, limits, "non_boq");
      const boq = clampLineItems(wantBoq, limits, "boq");
      if (normal.capped)
        send("note", { line: `line items capped to ${normal.value} — this client allows max ${normal.limit} on normal events` });
      if (boq.capped) send("note", { line: `BOQ line items capped to ${boq.value} — this client allows max ${boq.limit}` });

      // Tag the run so the journey's Oracle findings can be picked up by id
      // instead of scraped out of stdout.
      const uiRunId = `ui-${Date.now().toString(36)}`;
      /**
       * The journey's narration, parsed once here.
       *
       * The page and the report both need the same steps; parsing on the
       * server means they cannot disagree about where a run stopped.
       */
      const trail = new JourneyTrail();
      const trailStart = Date.now();
      const { stop } = runUiFlow(
        {
          flowKey,
          companyId: c,
          runId: uiRunId,
          lineItems: wantItems ? normal.value : undefined,
          boqItems: wantBoq ? boq.value : undefined,
          quantity: wantQty,
          vendors: wantVendors,
          bidders: wantBidders,
          headed,
          showLogin,
        },
        async (e) => {
          const ending = e.type === "done" || e.type === "run-error";
          // Every narrated line becomes a step, streamed as it happens.
          if ((e.type === "log" || e.type === "queued") && e.line) {
            const step = trail.add(e.type === "queued" ? `[queue] ${e.line}` : e.line);
            if (step) send("step", step);
          }
          if (ending) {
            saveTrail({
              runId: uiRunId,
              flowKey,
              companyId: c,
              startedAt: new Date(trailStart).toISOString(),
              endedAt: new Date().toISOString(),
              durationMs: Date.now() - trailStart,
              exitCode: e.type === "done" ? (e.exitCode ?? null) : null,
              steps: trail.all(),
              stoppedAt: trail.lastMeaningful(),
            });
            // The verdict is the point of the run — a journey that failed
            // because the API 500'd is a very different result from one that
            // failed because a selector moved, and the dashboard should say so.
            //
            // Sent BEFORE the end event, because the browser closes the stream
            // the moment it sees `done`: anything written after it is dropped,
            // which is how the Oracle's verdicts stopped reaching the page.
            try {
              const verdicts = readRunVerdicts(uiRunId);
              if (verdicts.length) send("verdicts", { runId: uiRunId, verdicts });
            } catch {
              /* no findings written — nothing to add */
            }
          }
          // The client needs the run id to open this run's own report — carried
          // on the end event only, so every other event keeps its plain shape.
          send(e.type, ending ? { ...e, runId: uiRunId } : e);
          if (ending) res.end();
        },
      );
      req.on("close", () => stop());
      return;
    }

    // ── API: type an instruction, get a real automation run ─────────────
    if (path === "/api/ai-run") {
      const q = (url.searchParams.get("q") ?? "").trim();
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const headed = url.searchParams.get("headed") !== "0";
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      if (!q) {
        send("run-error", { line: "no instruction given" });
        res.end();
        return;
      }

      try {
        // 1 · Understand the instruction — which journey, which parameters.
        send("stage", { name: "interpret", line: `Reading: "${q}"` });
        const intent = await interpret(q);
        send("intent", intent);

        // 2 · Recall. Before touching the app, say what is expected of this
        //     area and what has broken here before — the second half is what a
        //     new tester would not know to look for.
        const moduleName = intent.flowKey.split(".")[0];
        try {
          const { expectations, experience } = await recall(q, moduleName, 4);
          send("recall", { expectations, experience });
        } catch {
          send("stage", { name: "recall", line: "QA memory not built yet — run `npm run rag:build`" });
        }

        // 3 · Run the real journey with those parameters.
        const uiRunId = `ai-${Date.now().toString(36)}`;
        send("stage", {
          name: "execute",
          line: `Running ${intent.flowKey}${intent.lineItems ? ` · ${intent.lineItems} line items` : ""}${
            intent.template ? ` · template "${intent.template}"` : ""
          }${intent.scheduleMinutes ? ` · ${intent.scheduleMinutes} min` : ""}`,
        });
        const { stop } = runUiFlow(
          {
            flowKey: intent.flowKey,
            companyId: c,
            runId: uiRunId,
            lineItems: intent.lineItems,
            boqItems: intent.boqItems,
            template: intent.template,
            scheduleMinutes: intent.scheduleMinutes,
            headed,
            showLogin: url.searchParams.get("login") === "1",
          },
          (e) => {
            const ending = e.type === "done" || e.type === "run-error";
            if (ending) {
              // 4 · Judge. The verdict, not the exit code, is the answer — and
              // it goes out before `done`, which closes the stream at the far
              // end and would take the verdict with it.
              try {
                send("verdicts", { runId: uiRunId, verdicts: readRunVerdicts(uiRunId) });
              } catch {
                /* nothing recorded */
              }
            }
            send(e.type, e);
            if (ending) res.end();
          },
        );
        req.on("close", () => stop());
      } catch (err: any) {
        send("run-error", { line: `could not run that instruction: ${err?.message ?? err}` });
        res.end();
      }
      return;
    }

    // ── API: write a test case, watch it compiled and run ───────────────
    if (path === "/api/plan-run") {
      const startedAt = Date.now();
      const testCase = (url.searchParams.get("q") ?? "").trim();
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const headed = url.searchParams.get("headed") !== "0";
      const showLogin = url.searchParams.get("login") === "1";
      const slowMo = Number(url.searchParams.get("slowmo") ?? 0) || 0;
      const dryRun = url.searchParams.get("dry") === "1";
      // A run from the session waits, once its steps are done, for what the tester says next (support/converse.ts).
      const converse = url.searchParams.get("converse") === "1";
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      if (!testCase) {
        send("run-error", { line: "no test case given" });
        res.end();
        return;
      }
      // An account the browser cannot sign into (Decathlon's own deployment): say so as "not run"
      // instead of opening a browser that waits on a UAT database session that never comes (10 Nov).
      const noBrowser = isTokenClient(c) ? tokenClient(c) : undefined;
      if (noBrowser && !noBrowser.browserJourneys && !noBrowser.browserLogin) {
        send("done", { exitCode: 0, notRun: true, why: `${noBrowser.name}: ${noBrowser.browserNote ?? "browser journeys are not available for this account."}` });
        res.end();
        return;
      }

      /**
       * WARM START (Aanya, 27 Oct: "too slow", "boring for the user watching"): the browser starts
       * with the compile, not after it — it opens and signs in (≈10 s) while the case compiles
       * (15–25 s), so the live view is busy from the first second and the steps start as soon as
       * they exist. The plan is handed over when compiled (handPlan); a case that ends up not
       * running a plan here — the explorer takes it, nothing compiled, it was stopped — calls the
       * warm run off (callOffWarm), and that run ends without testing anything or being kept.
       * warm=0 (or SPINE_WARM_START=0) starts the browser after the compile, as before.
       */
      const warmId = `plan-${Date.now().toString(36)}`;
      const warmOn = !dryRun && url.searchParams.get("warm") !== "0" && process.env.SPINE_WARM_START !== "0";
      let warmTo: ((e: UiRunEvent) => void) | null = null; // the plan's own handler, once handed over
      let warmEnded = false;
      let warmOff = false;
      let warmDone: () => void = () => {};
      const warmGone = new Promise<void>((r) => (warmDone = r));
      const warm = warmOn
        ? runUiPlan({ plan: null, warm: true, companyId: c, runId: warmId, headed, showLogin, slowMo, converse }, (e) => {
            const ending = e.type === "done" || e.type === "run-error";
            if (warmTo) return warmTo(e);
            if (ending) {
              warmEnded = true;
              warmDone();
              if (warmOff) clearWarmMarker(warmId);
              return;
            }
            // Before the hand-over: the live view and the sign-in lines go out; nothing after a call-off.
            if (!warmOff) send(e.type, e);
          })
        : null;
      /** No plan for the warm browser after all: stop it, and wait (≤8 s) until it has let the browser go. */
      const callOff = async (why: string) => {
        if (!warm || warmOff || warmTo) return;
        warmOff = true;
        callOffWarm(warmId, why);
        warm.stop();
        await Promise.race([warmGone, new Promise((r) => setTimeout(r, 8_000))]);
      };
      req.on("close", () => void callOff("the session closed while the case compiled"));

      try {
        // "run everything starting with create event" / "run the awarding module": the whole sheet (or those
        // modules) runs on its own, in flow order, as a campaign — followed on the Test sheets page.
        const defaultSheet = listSheets().find((x) => /sourcing/i.test(x.name))?.id ?? listSheets()[0]?.id;
        const intent = defaultSheet ? campaignIntent(testCase, defaultSheet) : null;
        if (intent) {
          await callOff("the whole sheet runs as a campaign, on its own");
          try {
            const camp = startCampaign({ sheet: defaultSheet!, companyId: c, from: intent.from, only: intent.only });
            const mods = camp.modules.map((m) => m.name.replace(/ — .*/, ""));
            send("campaign", { id: camp.id, modules: mods, total: camp.modules.reduce((n, m) => n + m.ids.length, 0), report: `/api/sheets/campaign/report?id=${camp.id}` });
            send("done", { exitCode: 0, campaign: camp.id });
          } catch (e) {
            send("run-error", { line: (e as Error).message });
            send("done", { exitCode: 1 });
          }
          res.end();
          return;
        }
        // A case from a test-case sheet (typed by its ID, e.g. SRC-AWD-012, or by its title) runs with
        // every column of the sheet: its pre-conditions decide which event is built first and which
        // screen opens, its steps and expected result are what gets compiled.
        const sheetCase = findSheetCase(testCase);
        const sheetStart = sheetCase ? sheetPrep(sheetCase) : null;
        const caseText = sheetCase ? sheetCaseProse(sheetCase) : testCase;
        if (sheetCase) {
          send("stage", { name: "compile", line: `Running ${sheetCase.id} from the "${sheetCase.sheet}" sheet: ${sheetCase.title}` });
          send("sheet-case", { case: sheetCase, startsFrom: sheetStart ? (sheetStart.unbuilt ? `needs ${sheetStart.why} — ${sheetStart.unbuilt}` : `${sheetStart.why} (built by API, opened on ${sheetStart.screenWhat})`) : "from scratch" });
          if (sheetStart?.unbuilt) {
            await callOff("the event this case starts from cannot be built yet");
            send("log", { line: `[plan] not run — ${sheetCase.id} starts from: ${sheetStart.why} ${sheetStart.unbuilt}` });
            send("done", { exitCode: 0, notRun: true, why: `${sheetCase.id} starts from ${sheetStart.why.toLowerCase()} ${sheetStart.unbuilt}. Run its set-up case first, or run it by hand.` });
            res.end();
            return;
          }
        } else send("stage", { name: "compile", line: `Compiling: "${testCase.slice(0, 120)}"` });
        // The company's line-item ceiling, read alongside the compile: the
        // compiler does not know it, and a case over it is a refusal test.
        const limitP = openClientContext(c, baseOverride(url))
          .then(async (cl) => {
            const cfg = await loadCompanyConfig(cl, c).catch(() => null);
            await cl.dispose().catch(() => {});
            return Number(cfg?.flags?.allowed_maximum_line_items?.non_boq) || 0;
          })
          .catch(() => 0);
        // A draft of the plan in the first second, no model (planner.quickOutline), while the compile
        // runs — not sent when the compile is back within 400 ms (a reused one), so nothing flickers.
        const quick = (plannerApi as unknown as { quickOutline?: (t: string) => { title: string; steps: unknown[]; draft: true } }).quickOutline;
        const outlineTimer = quick
          ? setTimeout(() => {
              try {
                const o = quick(caseText);
                if (o?.steps?.length) send("outline", o);
              } catch {
                /* no draft: the compiled plan still comes */
              }
            }, 400)
          : null;
        // "Run it again" and the same words again reuse their compiled steps (agents/compileCache.ts).
        // A sheet case compiles with the state its pre-conditions name (prepared), so its plan opens that event.
        const compileOpts = sheetStart?.prepared ? { prepared: compilePrepared(sheetStart, VALUE_KEYS[sheetStart.state] ?? []) } : {};
        // A TENANT WITH ITS OWN SCREENS (12 Nov, Decathlon: "these steps are for event creation, not purchase order
        // making"): the step catalog is Procol UAT's sourcing journey, so the compiler wrote an RFQ → bid → award →
        // PO plan for a tenant that has no events at all. An account that signs in on its own console and carries
        // no sourcing scope gets no event steps: its case is one on-screen goal, worked out step by step there.
        const ownScreens = ((): TokenClient | undefined => {
          const tc = isTokenClient(c) ? tokenClient(c) : undefined;
          return tc?.browserLogin && !(tc.featureScope ?? []).some((f) => /^(events|sourcing|rfx|auction)/.test(f)) ? tc : undefined;
        })();
        const cachedCompile = ownScreens
          ? ((): { result: CompileResult; reused: false } => {
              outlineTimer && clearTimeout(outlineTimer);
              return {
                reused: false,
                result: {
                  plan: ownScreensPlan(ownScreens.name, caseText),
                  reasoning: `Doing this on ${ownScreens.name}'s own screens, one step at a time, with a screenshot of each.`,
                  context: { expectations: [], experience: [] },
                  source: "llm",
                  warnings: [],
                  coverage: "full",
                  gaps: [],
                },
              };
            })()
          : await compileCached(caseText, (t) => compileTestCase(t, "events", compileOpts)).finally(() => outlineTimer && clearTimeout(outlineTimer));
        const compiled = cachedCompile.result;
        if (cachedCompile.reused) send("note", { line: `Reused the steps compiled for this exact case ${Math.max(1, Math.round((cachedCompile.ageMs ?? 0) / 60_000))} min ago — the compiler and its steps have not changed since.` });
        const overLimit = expectRefusalOverLimit(compiled.plan, await limitP);
        if (overLimit) {
          compiled.warnings = [...(compiled.warnings ?? []), overLimit];
          compiled.reasoning = `${compiled.reasoning ? compiled.reasoning + " " : ""}${overLimit}`;
        }
        const unreachable = (compiled.warnings ?? []).some((w: string) => /could not be reached|did not return JSON/i.test(w));
        const noSteps = compiled.coverage === "none" || !compiled.plan.steps.length;
        const wordsFailed = compiled.source === "fallback" && !unreachable && url.searchParams.get("force") !== "1";
        // explore=0 keeps the old "not tested" answer; explore=journey uses the screen-first explorer
        // (journeyExplore.ts: find the console screen, photograph it, write its cases, run them, ask on the way).
        const exploreMode = url.searchParams.get("explore") ?? "";
        const explores = (noSteps || wordsFailed) && exploreMode !== "0";
        // A plan that will not run is not shown as the plan: the explorer's own steps are.
        if (!explores || dryRun) send("plan", {
          title: compiled.plan.title,
          steps: compiled.plan.steps,
          reasoning: compiled.reasoning,
          source: compiled.source,
          warnings: compiled.warnings,
          coverage: compiled.coverage,
          gaps: compiled.gaps,
          context: {
            expectations: compiled.context.expectations.length,
            experience: compiled.context.experience.length,
          },
        });
        const runId = warmId;
        // The test cases this journey carries (one per assertion, plus the journey) and the ones a
        // senior tester would add, matched against the catalog — drafted while the browser runs,
        // shown as soon as they are ready, marked from the run's result at the end (journeyCases.ts).
        const discover = url.searchParams.get("discover") !== "0";
        const journey: TypedJourney = { runId, text: testCase, companyId: c, at: new Date().toISOString(), plan: compiled.plan.steps, cases: [], newCases: [], screens: [] };
        const casesP = casesForJourney(caseText, compiled.plan, { companyId: c, onLine: (l) => send("log", { line: l }), planCases: compiled.coverage !== "none" && compiled.source !== "fallback" })
          .then((cases) => {
            journey.cases = cases;
            saveJourney(journey);
            send("cases", { runId, cases });
            return cases;
          })
          .catch((e) => {
            send("log", { line: `[journey] could not write the test cases: ${(e as Error).message}` });
            return [] as JourneyCase[];
          });
        const exportLinks = { csv: `/api/journey/export?run=${runId}&format=csv`, md: `/api/journey/export?run=${runId}&format=md`, xlsx: `/api/journey/export?run=${runId}&format=xlsx` };
        // The journey explorer's own events, so they never collide with the browser explorer's "explore" / "ask".
        const sendJourney = (event: string, data: unknown) => send(event === "explore" ? "journey-explore" : event === "ask" ? "journey-ask" : event === "answered" ? "journey-answered" : event, data);
        if (dryRun) {
          // A plan-only run still gets its test cases: that is most of what a typed journey is for.
          await casesP;
          send("journey", { runId, cases: journey.cases.length, newCases: 0, export: exportLinks });
          send("done", { exitCode: 0 });
          res.end();
          return;
        }
        /**
         * NO STEPS FOR IT: WORK IT OUT ON SCREEN.
         *
         * The compiler only has the browser catalog's steps (sourcing events).
         * A case beyond them — "make a PO, then an invoice from it" — used to
         * end here as not tested. Now the explorer takes it: it drives the app
         * toward the goal one screen at a time and asks the tester in the chat
         * when it cannot choose, is stuck, or is about to send or delete
         * something (procol-ui-tests/src/explore/). A model that never answered
         * is not a case with no steps, so the blocked branch below still says so.
         */
        if (explores && exploreMode === "journey") {
          await callOff("the journey explorer finds the screen the case is about");
          send("log", { line: `[plan] no step yet for: ${compiled.gaps.join("; ") || "what this case checks"} — exploring the screen instead` });
          send("stage", { name: "explore", line: "No step covers this yet — finding the screen it is about" });
          const closers: Array<() => void> = [];
          req.on("close", () => {
            cancelQuestions(runId);
            for (const f of closers) f();
          });
          const r = await exploreJourney({ text: testCase, gaps: compiled.gaps, companyId: c, runId, journey, send: sendJourney, onClose: (f) => closers.push(f), exportLinks, maxScreens: 2, maxCases: 6 }).catch((e) => ({ explored: [], asked: 0, why: (e as Error).message }));
          await casesP.catch(() => []);
          if (!r.explored.length) {
            send("log", { line: `[plan] not run — ${r.why ?? "no screen to explore"}` });
            send("done", { exitCode: 0, notRun: true, why: r.why });
            res.end();
            return;
          }
          send("done", { exitCode: r.explored.some((e) => e.broken) ? 1 : 0, explored: r.explored, asked: r.asked, runId });
          res.end();
          return;
        }
        if (explores) {
          await callOff("the explorer works this case out in its own browser");
          const exploreId = `plan-${Date.now().toString(36)}`;
          send("explore", {
            runId: exploreId,
            goal: testCase,
            why: compiled.gaps?.length ? `there is no ready-made step for: ${compiled.gaps.join("; ")}` : "the step catalog has nothing for this case",
          });
          send("stage", { name: "execute", line: "Working it out in the browser", runId: exploreId });
          const { stop } = runUiExplore({ goal: testCase, companyId: c, runId: exploreId, headed, showLogin, serverUrl: `http://127.0.0.1:${PORT}` }, (e) => {
            const ending = e.type === "done" || e.type === "run-error";
            if (ending) {
              const result = readPlanResult(exploreId);
              if (result) send("plan-result", result);
              // Kept as a session (Sessions lists it, opening it replays it).
              savePlanRun(buildPlanRun({ runId: exploreId, ask: testCase, companyId: c, startedAt, exitCode: e.exitCode ?? null, explored: true, result }));
              try {
                send("verdicts", { runId: exploreId, verdicts: readRunVerdicts(exploreId) });
              } catch {
                /* nothing recorded */
              }
            }
            send(e.type, e);
            if (ending) res.end();
          });
          req.on("close", () => stop());
          return;
        }

        // An empty plan would "pass" in zero steps. Say what is missing instead.
        if (noSteps) {
          await callOff("there is no step for this case");
          send("log", { line: `[plan] not run — the automation has no step yet for: ${compiled.gaps.join("; ") || "what this case checks"}` });
          send("done", { exitCode: 0, notRun: true });
          res.end();
          return;
        }

        /**
         * A plan the compiler did not get from your words is not your test case.
         *
         * When the model returns nothing usable, `compileTestCase` substitutes a
         * standard create-and-publish journey. Running that silently is how a
         * GRN test case turned into a sourcing-event run: the platform looked
         * like it ignored what was typed. It stops here instead, says why, and
         * offers the default as a suggestion — `force=1` runs it deliberately.
         */
        if (compiled.source === "fallback" && url.searchParams.get("force") !== "1") {
          await callOff("the case could not be compiled into steps");
          // Why, in the reader's terms: the model never answered (so try again),
          // or the words could not become steps. The purchase-to-bill note only
          // when the case is about those modules — after a model outage it read
          // as if a plain RFQ case had asked for GRN steps.
          const p2b = /\b(grn|goods receipt|invoices?|bills?|billing|purchase orders?|po)\b/i.test(testCase);
          send("blocked", {
            reason: unreachable
              ? "the AI that writes the browser steps did not answer (it was tried 3 times), so nothing ran in the browser — try again in a minute"
              : compiled.warnings.find((w) => /default plan|no runnable steps|no LLM/i.test(w)) ??
                "the compiler could not turn that text into steps",
            covers: p2b
              ? "The browser step catalog covers sourcing events: create an event, compose stages, " +
                "template, line items, sheet, schedule, invite a vendor, publish, bid, evaluate, award. " +
                "There are no GRN, invoice, bill or PO steps in it yet, so a purchase-to-bill case " +
                "cannot be compiled into a browser journey."
              : undefined,
            suggestion: compiled.plan.steps.map((st: { step: string }) => st.step),
            hint: p2b ? "Run the ready-made API cases for those modules instead, or add browser steps for them." : undefined,
          });
          send("done", { exitCode: 1 });
          res.end();
          return;
        }

        // A case that starts from an existing event gets that event built by API first — the state read from
        // the case's own words (or the sheet's pre-conditions), built through the API (prepareForPlan.ts).
        const prep = await contextForPlan(caseText, compiled.plan, c, (l) => send("stage", { name: "setup", line: l }), sheetStart?.prepared ? { state: sheetStart.state, technical: sheetStart.technical, auction: sheetStart.auction } : undefined);
        if (prep.why) {
          await callOff("the event this case starts from could not be built");
          send("blocked", { reason: `the event this case starts from could not be built through the API: ${prep.why}`, suggestion: compiled.plan.steps.map((st: { step: string }) => st.step) });
          send("done", { exitCode: 1 });
          res.end();
          return;
        }
        const planToRun = prep.context ? { ...compiled.plan, context: prep.context } : compiled.plan;
        send("stage", { name: "execute", line: `Running ${compiled.plan.steps.length} step(s)`, runId });
        let closed = false;
        const onRun = async (e: UiRunEvent) => {
          const ending = e.type === "done" || e.type === "run-error";
          if (ending) {
            // The result and the verdict go out before the end event: the
            // browser closes the stream on `done`, so anything written after
            // it is dropped — which is how a finished plan arrived with no
            // steps and no verdict attached.
            const result = readPlanResult(runId) as { passed?: boolean; steps?: Array<{ status: string; detail?: string }> } | null;
            if (result) send("plan-result", result);
            // Kept as a session (Sessions lists it, opening it replays it).
            savePlanRun(buildPlanRun({ runId, ask: testCase, companyId: c, startedAt, exitCode: e.exitCode ?? null, explored: false, result }));
            try {
              send("verdicts", { runId, verdicts: readRunVerdicts(runId) });
            } catch {
              /* nothing recorded */
            }
            // What the run proved for each case, then the cases its screens deserve.
            const cases = await casesP;
            if (result?.steps) {
              journey.cases = markTested(cases, { steps: result.steps });
              journey.result = { passed: !!result.passed, ok: result.steps.filter((s) => s.status === "ok").length, steps: result.steps.length };
              saveJourney(journey);
              send("cases-tested", { runId, cases: journey.cases, result: journey.result });
            }
            if (discover && !closed) {
              send("stage", { name: "discover", line: "Writing test cases from the screens this run passed through" });
              const found = await discoverFromRun(runId, compiled.plan.steps, c, (l) => send("log", { line: `[journey] ${l}` })).catch((err) => ({ cases: [] as JourneyCase[], screens: [] as string[], why: (err as Error).message }));
              journey.newCases = found.cases;
              journey.screens = found.screens;
              saveJourney(journey);
              send("new-cases", { runId, cases: found.cases, screens: found.screens });
            }
            // A partly covered journey: the part no step reaches is explored the same way, when
            // the words name its screen clearly (no question, nothing when they do not).
            if (compiled.coverage === "partial" && compiled.gaps.length && !closed && exploreMode === "journey") {
              const closers: Array<() => void> = [];
              req.on("close", () => {
                for (const f of closers) f();
              });
              const r = await exploreJourney({ text: testCase, gaps: compiled.gaps, companyId: c, runId, journey, send: sendJourney, onClose: (f) => closers.push(f), exportLinks, silent: true, maxScreens: 1, maxCases: 4 }).catch((e) => ({ explored: [], asked: 0, why: (e as Error).message }));
              if (r.explored.length) (e as any).explored = r.explored;
            }
            send("journey", { runId, cases: journey.cases.length, newCases: journey.newCases.length, export: exportLinks });
          }
          send(e.type, e);
          if (ending) res.end();
        };
        // The warm browser takes the plan, signed in already; one that died before it was handed a plan
        // (a sign-in that failed, say) is replaced by a fresh run of the same id, as before warm starts.
        let stop: () => void;
        if (warm && !warmEnded && !warmOff) {
          warmTo = onRun;
          if (discover) process.env.UI_DISCOVER = "1"; // the warm run was started before the plan: tell it the same way
          handPlan(runId, planToRun);
          stop = warm.stop;
        } else if (warmOff) {
          // Called off because the session closed while the case compiled: nobody to run it for.
          res.end();
          return;
        } else {
          ({ stop } = runUiPlan({ plan: planToRun, companyId: c, runId, headed, showLogin, slowMo, discover, converse }, onRun));
        }
        req.on("close", () => {
          closed = true;
          stop();
        });
      } catch (err: any) {
        await callOff("the case could not be compiled");
        send("run-error", { line: `could not compile that test case: ${err?.message ?? err}` });
        res.end();
      }
      return;
    }

    // ── API: where the automation got stuck, and what it has learned ────
    if (path === "/api/stuck") {
      json(res, { stuck: readStuck(), learned: readLearned() });
      return;
    }

    // ── API: teach the automation a locator it got stuck on ─────────────
    if (path === "/api/stuck/fix") {
      const stuckId = (url.searchParams.get("id") ?? "").trim();
      const instruction = url.searchParams.get("instruction") ?? undefined;
      const headed = url.searchParams.get("headed") !== "0";
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      if (!stuckId) {
        send("run-error", { line: "no stuck id given" });
        res.end();
        return;
      }
      const { stop } = runTeach({ stuckId, instruction, headed }, (e) => {
        send(e.type, e);
        if (e.type === "done" || e.type === "run-error") {
          // Show what the store holds now, so the improvement is visible.
          send("learned", { learned: readLearned() });
          res.end();
        }
      });
      req.on("close", () => stop());
      return;
    }

    // ── API: the bug report, as markdown a human can act on ─────────────
    if (path === "/api/report") {
      const md = await buildMarkdownReport({ withContext: url.searchParams.get("context") !== "0" });
      if (url.searchParams.get("download") === "1") {
        res.writeHead(200, {
          "content-type": "text/markdown; charset=utf-8",
          "content-disposition": `attachment; filename="qa-report-${new Date().toISOString().slice(0, 10)}.md"`,
        });
      } else {
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
      }
      res.end(md);
      return;
    }

    // ── API: defects the platform has found, grouped by defect ──────────
    if (path === "/api/findings") {
      // The same merged list the bug sheet renders, so the count in the UI and
      // the rows in the sheet can never disagree.
      // Each with its plain-words write-up (src/report/plainBugs.ts): written by
      // the model in the background from the bug's own evidence, a template until then.
      const groups = withPlain(allDefects());
      json(res, {
        groups,
        plainPending: plainPending(),
        totals: {
          defects: groups.filter((g) => g.kind === "product_defect" || g.kind === "contradiction").length,
          gaps: groups.filter((g) => g.kind === "product_rejected_input").length,
          harness: groups.filter((g) => g.kind === "automation_defect").length,
          environment: groups.filter((g) => g.kind === "environment").length,
        },
      });
      return;
    }

    // ── API: what the platform knows (the two-tier QA memory) ───────────
    if (path === "/api/knowledge") {
      if (!(await isBuilt())) {
        json(res, { built: false, note: "run `npm run rag:build` to index the knowledge base" });
        return;
      }
      const q = url.searchParams.get("q");
      const mod = url.searchParams.get("module") ?? undefined;
      if (!q) {
        json(res, { built: true, ...(await ragStats()) });
        return;
      }
      const { expectations, experience } = await recall(q, mod, 6);
      json(res, { built: true, query: q, expectations, experience });
      return;
    }

    // ── API: one company's resolved configuration (flags + permissions) ──
    if (path === "/api/company-config") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const client = await openClientContext(c, baseOverride(url));
      try {
        const cfg = await loadCompanyConfig(client, c);
        return json(res, cfg);
      } finally {
        await client.dispose().catch(() => {});
      }
    }

    // ── API: run the test cases for the ticked features (SSE) ──
    if (path === "/api/features-run") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const ids = (url.searchParams.get("features") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      /**
       * A run of nothing is not a clean run.
       *
       * With no features named this answered `ok: true, total: 0` — the same
       * shape a passing run has, so a caller that lost its parameter on the
       * way (a mis-sliced list, a dropped query string) was told everything
       * was fine. Nothing was tested; say that instead.
       */
      if (!ids.length) {
        send("run-error", {
          line: "no features were given, so nothing was run — tick at least one feature first",
        });
        send("done", { ok: false, total: 0, ran: false });
        return res.end();
      }
      /**
       * THE PLAN FIRST, THEN THE SIGN-IN.
       *
       * Opening the client is a database session lookup and a configuration
       * read — seven seconds on a good day, far more when UAT is busy — and
       * the plan needs none of it: it is computed from the ticked features
       * alone. Sending it before the client opens puts the whole journey on
       * screen in the first second, with a line saying what the wait is for,
       * instead of a blank card until the first call fires.
       */
      // "Bids from 2 vendors": the journey signs in and bids as each, one after another.
      let wantBidders = Math.max(1, Math.min(MAX_BIDDERS, Math.floor(Number(url.searchParams.get("bidders")) || 1)));
      const plan = journeyPlan(ids, { stopAtTicked: true, bidders: wantBidders });
      // A vendor's own bid and a surrogate one for another vendor: the plan asks for two.
      wantBidders = Math.max(wantBidders, plan.features.bidders ?? 1);
      if (plan.wanted) {
        send("journey-plan", {
          plan,
          steps: plan.steps.map((kind, i) => ({ n: i + 1, kind, ...STEP_META[kind] })),
        });
      }
      send("line", { line: "Opening a session for this client…" });
      /**
       * BOUNDED. A stalled UAT database held a run here for about ten minutes,
       * then ended "Connection terminated due to connection timeout" (15 Oct).
       * After 60 s the run stops and says so in plain words; a session that
       * opens after that is closed again, never used.
       */
      const opening = openClientContext(c, baseOverride(url));
      let client: Awaited<typeof opening>;
      try {
        client = await new Promise<Awaited<typeof opening>>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("no session within 60 s")), 60_000);
          opening.then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e) => { clearTimeout(timer); reject(e); },
          );
        });
      } catch (err: any) {
        const why = String(err?.message ?? err);
        const late = /^no session within/.test(why);
        if (late) opening.then((v) => v.dispose().catch(() => {}), () => {});
        const silent = late || /connection terminated|timeout|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET/i.test(why);
        send("fatal", {
          message:
            `couldn't open a session for this client${late ? " within 60 s" : ""} — ` +
            (silent ? "the UAT database or app didn't answer" : why) +
            ". Nothing was run; try again in a minute",
        });
        return res.end();
      }
      /** Contexts replaced mid-run; disposed together once the run ends. */
      const stale: Array<{ dispose?: () => Promise<unknown> }> = [];
      try {
        let cases = casesForFeatures(ids);
        // Optional: only these case ids (comma list) — e.g. re-running the
        // vendor bulk cases that failed, without the whole feature.
        const onlyCases = (url.searchParams.get("cases") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
        if (onlyCases.length) cases = cases.filter((cs) => onlyCases.includes(cs.id));
        // Edge and negative cases (EDGE-…) run unless the reader picked Main
        // flow (edges=0). That held only for the features the journey walks:
        // with Main flow, Invite vendors still ran its 17 edge cases, and a run
        // with no journey ignored the choice (accuracy check P1, 15 Oct).
        // Case ids asked for by name run as asked.
        const withEdges = url.searchParams.get("edges") !== "0";
        const isEdge = (cs: { id: string }) => /^EDGE-/.test(cs.id);
        if (!withEdges && !onlyCases.length) cases = cases.filter((cs) => !isEdge(cs));
        // Read real ids (a PR, a vendor, a category, a city…) out of the live
        // client so cases referencing them can actually run.
        // Off by default: writing to real proposals/bids/trades is opt-in only.
        // Started here, awaited only when the cases need them: the journey
        // does not, so these look-ups run alongside it instead of before it.
        const caseCtxP = resolveCaseContext(client, {
          allowExistingRecordWrites: url.searchParams.get("allowWrites") === "1",
        }).then((ctx) => {
          // Noted before the journey adds its own ids, for /api/run-preview.
          const keys = idKeys(ctx as any);
          noteRunCtxKeys((k) => { k.clients[String(c)] = { ...k.clients[String(c)], keys, at: new Date().toISOString() }; });
          return ctx;
        });
        const actorP = resolveActor(client).then((a) => {
          if (a.role) noteRunCtxKeys((k) => {
            const was = k.clients[String(c)];
            k.clients[String(c)] = { keys: was?.keys ?? [], at: was?.at ?? new Date().toISOString(), role: a.role };
          });
          return a;
        });
        const companyCfgP = loadCompanyConfig(client, c);

        /**
         * Walk the collection as a journey, BEFORE any case runs.
         *
         * The run used to open by building one RFQ event through a fixture and
         * then firing forty variations at its activation endpoint — and the
         * browser showed a single line about it. What a reader wanted to see
         * was the collection in order: sign in, create the draft, add the
         * rounds, publish, sign in as the vendor, respond, bid, wait for the
         * window to close, evaluate, award. So the run now walks exactly that,
         * one real request per step, and streams each step as it lands. The
         * library cases then act on a SECOND copy of the event the journey
         * builds, so the journey's own event can run to its close undisturbed.
         *
         * The runner never throws: a failure is a step verdict, and a step
         * whose prerequisites never appeared is recorded not-run with the
         * reason. A run of features that have nothing to do with sourcing
         * events (`plan.wanted` false) skips the journey entirely.
         */
        let journey: JourneyRecord | undefined;
        /** The shared copy of the event the edge cases act on, and how to get a fresh one. */
        let sandbox: { eventGroupUuid: string; tradeId?: string; lineItemUuid: string } | undefined;
        let rebuildSandbox: (() => Promise<typeof sandbox>) | undefined;
        if (plan.wanted) {
          /**
           * The journey IS the run for the sourcing features.
           *
           * The first version walked the journey and then fired the library's
           * hundred-odd variations at a second copy of the event — forty
           * activations of the same endpoint after the reader had just watched
           * the event be built, bid on and awarded. It read as padding, and it
           * doubled the run time. So a ticked sourcing feature now means "walk
           * the collection for that event type", and only the modules with no
           * journey (purchase requests, master data, users…) still run as
           * individual cases. The library is untouched; it is simply not
           * replayed after the thing it describes has already been done.
           */
          // Edge and negative cases (EDGE-…, data/api-cases-extra) are not the
          // journey tried again — each changes ONE thing a working request sends
          // and expects a refusal — so they stay (Main flow already dropped them).
          cases = cases.filter((cs) => isEdge(cs) || !journeyWalksFeature(cs.feature, plan));
          // Cases that end the shared copy's life (withdraw, close, revert to
          // draft, force-end…) go last, or every case after them would be
          // testing a dead event and report its refusal as a result.
          const destructive = (cs: { id: string; path: string; body?: unknown; preconditions?: string; title?: string }) =>
            isEdge(cs) &&
            (/destructive|own copy|run it last/i.test(`${cs.preconditions ?? ""} ${cs.title ?? ""}`) ||
              /withdraw|cancel|force_?(end|close)|close_trade|revert/i.test(cs.path) ||
              /"status":"(withdrawn|closed|cancelled|draft|in_active|deleted)"|"force_end":|"withdraw_remark"/.test(JSON.stringify(cs.body ?? {})));
          // Buyer cases, then the QA vendor's (a bid it places changes what later
          // buyer cases see), then the destructive ones.
          cases = orderForSharedCopy(cases, destructive);
          const edgeCount = cases.filter(isEdge).length;
          if (edgeCount) send("line", { line: `${edgeCount} edge / negative case(s) will run after the journey, on a second copy of the event.` });
          // The plan itself was sent before the client opened, so the list was
          // on screen while the session was being made.
          // The dashboard's quantity and vendor count. The journey's event has one
          // line item, so it takes the first quantity; extra vendors come from
          // this workspace's QA vendor pool and are invited only — the first
          // vendor is still the one that signs in and bids.
          const journeyQty = Number(String(url.searchParams.get("qty") ?? "").split(",")[0]) || undefined;
          const wantVendors = Math.max(wantBidders, Math.min(50, Number(url.searchParams.get("vendors")) || 1));
          let alsoInvite: string[] = [];
          /** the QA vendors that bid after the first, each signing in for itself */
          let extraBidders: Array<{ companyUuid: string; email: string; name: string }> = [];
          // Aanya, 2026-10-09: the bids come from the vendors invited — Procol's own
          // suggestion for the product — not QA test vendors (eventVendors.ts).
          // The journey says who it invited and who bids once it has read them.
          const eventVendors = !qaVendorsOnly(c);
          if (eventVendors) {
            send("line", {
              line:
                "The event goes to the vendors Procol suggests for this product (each gets Procol's invitation email); " +
                (wantBidders > 1 ? `the first ${wantBidders} of them who can sign in bid, one after another.` : "the first of them who can sign in bids."),
            });
          } else if (wantVendors > 1) {
            const first = client.ctx?.vendor?.uuid;
            const others = (await qaVendorsFor(c, client.ctx?.buyerApi, wantVendors + 1).catch(() => []))
              .filter((v) => v.vendorCompanyUuid && v.vendorCompanyUuid !== first);
            alsoInvite = others.map((v) => v.vendorCompanyUuid).slice(0, wantVendors - 1);
            extraBidders = others
              .filter((v) => v.email)
              .slice(0, wantBidders - 1)
              .map((v) => ({ companyUuid: v.vendorCompanyUuid, email: v.email, name: v.name || v.email }));
            const got = alsoInvite.length + 1;
            const bidding = extraBidders.length + 1;
            send("line", {
              line:
                (got < wantVendors
                  ? `Asked for ${wantVendors} vendors; this company has ${got} QA vendor${got === 1 ? "" : "s"} to invite, so the event goes to ${got}. `
                  : `The event is sent to ${wantVendors} QA vendors. `) +
                (wantBidders > 1
                  ? bidding < wantBidders
                    ? `${bidding} of them can sign in and bid (asked for ${wantBidders}); they bid one after another.`
                    : `${wantBidders} of them sign in and bid, one after another.`
                  : "The first one signs in and bids."),
            });
          }
          // The line-item count is the journey's own event too, not only the
          // cases': "Line items 3" on Run tests used to publish an event with one.
          const journeyLineItems = Math.max(1, Math.min(50, Math.floor(Number(url.searchParams.get("lineItems")) || 1)));
          if (journeyLineItems > 1 || journeyQty) {
            send("line", {
              line: `The event gets ${journeyLineItems} line item${journeyLineItems === 1 ? "" : "s"}` +
                (journeyQty ? `, quantity ${journeyQty}${journeyLineItems > 1 ? " each" : ""}` : "") + ".",
            });
          }
          const walked = await runEventJourney(client, plan, {
            baseURL: baseOverride(url),
            stageSeconds: Number(url.searchParams.get("stageSeconds")) || 45,
            buildVariationsEvent: false,
            quantity: journeyQty,
            lineItemCount: journeyLineItems,
            extraBidders,
            eventVendors,
            // "invite 3 vendors" named in the request: that many of Procol's suggestion.
            ...(Number(url.searchParams.get("invite")) > 0 ? { inviteCount: Math.min(50, Math.floor(Number(url.searchParams.get("invite")))) } : {}),
            alsoInvite,
            onStep: (step: JourneyStepRecord, planned: number) => send("journey-step", { step: stepForClient(step), planned }),
            onLine: (line: string) => send("line", { line }),
          });
          journey = walked.integrity ? { ...walked.journey, integrity: walked.integrity } : walked.journey;
          send("journey", { journey: { ...journey, steps: journey.steps.map(stepForClient) } });
          // The second event's ids are what `{{eventGroupUuid}}`, `{{tradeId}}`
          // and `{{lineItemUuid}}` resolve to in the cases that follow.
          const caseCtx = await caseCtxP;
          const hadKeys = new Set(idKeys(caseCtx as any));
          if (walked.forCases) Object.assign(caseCtx, walked.forCases);
          // Without a second copy, the cases that remain act on the journey's
          // own event — by then closed, which a case about a live event will
          // say, honestly, as "couldn't tell".
          const made = journey.made ?? {};
          // Ids only the journey makes (a bid, a proposal) are filled from it
          // either way; the second copy has no bids of its own.
          // Every other id the journey produced (technical response, its form,
          // the quoted line, the approval flow …) is available to the cases by its
          // own name, unless the second copy already set it.
          for (const [k, v] of Object.entries(made)) if (v && (caseCtx as any)[k] === undefined) (caseCtx as any)[k] = v;
          if (made.technicalTradeUuid) Object.assign(caseCtx, { rfpTradeId: made.technicalTradeUuid });
          if (made.evalFormUuid) Object.assign(caseCtx, { evalFormUuid: made.evalFormUuid });
          if (walked.forCases) {
            if (made.bidUuid && !caseCtx.bidUuid) Object.assign(caseCtx, { bidUuid: made.bidUuid });
            if (made.proposalUuid && !caseCtx.proposalUuid) Object.assign(caseCtx, { proposalUuid: made.proposalUuid });
          }
          if (!walked.forCases && made.eventGroupUuid) {
            Object.assign(caseCtx, {
              eventGroupUuid: made.eventGroupUuid,
              ...(made.pricingTradeUuid || made.technicalTradeUuid
                ? { tradeId: made.pricingTradeUuid ?? made.technicalTradeUuid }
                : {}),
              ...(made.lineItemUuid ? { lineItemUuid: made.lineItemUuid } : {}),
              ...(made.bidUuid ? { bidUuid: made.bidUuid } : {}),
              ...(made.proposalUuid ? { proposalUuid: made.proposalUuid } : {}),
            });
          }
          // The ids this journey shape gave the cases, for /api/run-preview.
          const gave = idKeys(caseCtx as any).filter((k) => !hadKeys.has(k));
          noteRunCtxKeys((k) => { k.journeys[plan.steps.join(">")] = { keys: gave, at: new Date().toISOString() }; });
        }

        // How many line items the events this run creates should carry. Capped
        // to the company's own `allowed_maximum_line_items` rather than sent as
        // asked — a request over the ceiling would be refused by the product
        // and read as a test failure, which is the platform's bug, not theirs.
        // Read once, here: the ceiling is needed before the checks are built,
        // and the feature gating below needs the same configuration.
        /**
         * NOTHING BEFORE THE FIRST CASE MAY WAIT FOREVER.
         *
         * Seen 2026-10-01: a run built its journey and test copy, then sat
         * idle with nothing streamed — one of the waits below never settled.
         * Each now has a deadline and a stated fallback, so a run always gets
         * to its cases and says what it had to do without.
         */
        const bounded = async <T,>(p: Promise<T>, ms: number, what: string, fallback: T): Promise<T> => {
          let timer: NodeJS.Timeout | undefined;
          const late = new Promise<T>((resolve) => {
            timer = setTimeout(() => {
              send("note", { line: `${what} took longer than ${Math.round(ms / 1000)} s — carrying on without it` });
              resolve(fallback);
            }, ms);
          });
          try {
            return await Promise.race([p.catch(() => fallback), late]);
          } finally {
            clearTimeout(timer);
          }
        };
        const caseCtx = await bounded(caseCtxP, 90_000, "reading the ids the cases need", {} as Awaited<typeof caseCtxP>);
        // Vendor bulk upload: Prospect-creating cases email the workspace's
        // vendor-management team, so they run only when asked for by name.
        // Only from this machine and from the dashboard's own page: a link on
        // another site (or a LAN neighbour) must never be able to send mail.
        const fetchSite = String(req.headers["sec-fetch-site"] ?? "same-origin");
        const loopback = /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? "");
        caseCtx.vbuRealMail = url.searchParams.get("realMail") === "1" && loopback && (fetchSite === "same-origin" || fetchSite === "none");
        caseCtx.vbuCreate = url.searchParams.get("vbuCreate") !== "0";
        const actor = await bounded(actorP, 60_000, "finding out who the run acts as", {} as Awaited<typeof actorP>);
        const companyCfg = await bounded(companyCfgP, 60_000, "reading the company's settings", {
          companyId: c, flags: {}, permissions: [], loaded: false, error: "timed out",
        } as unknown as Awaited<typeof companyCfgP>);
        const askedLineItems = Number(url.searchParams.get("lineItems") ?? "") || undefined;
        const lineItemCap = clampLineItems(
          askedLineItems,
          companyCfg.flags?.allowed_maximum_line_items ?? null,
          "non_boq",
        );
        const wantLineItems = askedLineItems ? lineItemCap.value : undefined;
        // "5" for every line, or "5,10,2.5" one per line — positive numbers only.
        const wantQuantities = String(url.searchParams.get("qty") ?? "")
          .split(",")
          .map((q) => Number(q.trim()))
          .filter((q) => Number.isFinite(q) && q > 0);

        const { checks, skipped, deferred, lineItems } = buildChecksFromCases(
          client,
          cases,
          caseCtx,
          actor,
          { lineItems: wantLineItems, quantities: wantQuantities },
        );
        if (wantQuantities.length && lineItems.quantified) {
          send("line", {
            line: `Quantities ${wantQuantities.join(", ")} written on the line items of ${lineItems.quantified} case(s); cases about quantity itself keep their own.`,
          });
        }
        /**
         * Ids created by this run, for the cases that come after.
         *
         * A case set usually opens by creating the record the rest of it acts
         * on. Resolving placeholders only before the run meant those later
         * cases were skipped every time — the RFQ set ran 1 of 3 cases, and
         * the two it skipped included an injection test.
         */
        const liveCtx: Record<string, unknown> = { ...caseCtx };

        // Drop the checks for features this company doesn't have switched on.
        // Without this, a feature that is simply OFF here looks like a product
        // bug — which is exactly how two unprovable BOQ "failures" were
        // reported before. (`companyCfg` was read above, for the line-item cap.)
        const byId = new Map(cases.map((cs) => [cs.id, cs]));
        const runGates = isTokenClient(c) ? null : await bounded(featureGatesFor(c), 60_000, "reading which features this client has", null);
        const runnable: typeof checks = [];
        for (const chk of checks) {
          // (a) the whole FEATURE may be switched off for this company
          const feat = findFeature(chk.flowId);
          const st = mergeConfigState(featureConfigState(companyCfg, feat?.requiresConfig), feat ? runGates?.[feat.id] : undefined);
          if (st.state === "off") {
            skipped.push({
              id: chk.id,
              title: chk.scenario,
              reason: `${offReason(st, companyCfg.companyName ?? "this company")} — the feature isn't enabled here, so a result would prove nothing`,
            });
            continue;
          }
          // (b) this individual CASE may depend on a setting that's off, which
          //     would make its expected outcome wrong rather than the product buggy
          // Vendor bulk upload cases gate themselves on the workspace's own
          // settings (vbuSkipReason); reading their preconditions here as well
          // judged vendor_onboarding_version = "v2" as OFF and skipped VBU-122.
          const rule = companyCfg.loaded && !byId.get(chk.id)?.bulk && !byId.get(chk.id)?.reval
            ? configRequirementOf(byId.get(chk.id)?.preconditions, companyCfg.flags)
            : null;
          if (rule) {
            const on = isFlagOn(companyCfg.flags[rule.flag]);
            // Both directions, because a case can need a setting ON (the rule it
            // tests only exists then) or OFF (the refusal it expects is that
            // setting's absence). Running one in the wrong workspace does not
            // find a bug, it manufactures one.
            const wrong = rule.mustBe === "on" ? !on : on;
            if (wrong) {
              skipped.push({
                id: chk.id,
                title: chk.scenario,
                reason:
                  `this case only holds when "${rule.flag}" is ${rule.mustBe.toUpperCase()}; it is ` +
                  `${on ? "ON" : "OFF"} for ${companyCfg.companyName ?? "this company"}, so the outcome ` +
                  `it expects would not apply here`,
              });
              continue;
            }
          }
          runnable.push(chk);
        }

        send("actor", { role: actor.role, email: actor.email });
        send("company", {
          id: c,
          name: companyCfg.companyName,
          configLoaded: companyCfg.loaded,
          flagCount: Object.keys(companyCfg.flags).length,
          permissionCount: companyCfg.permissions.length,
        });
        checks.length = 0;
        checks.push(...runnable);
        // Deferred cases are expected to run, so the reader's denominator
        // counts them rather than jumping when they do.
        send("plan", {
          features: ids,
          cases: cases.length,
          runnable: runnable.length + deferred.length,
          skipped,
          // Said out loud, because a count that reached only some of the set
          // would otherwise look like it reached all of it.
          lineItems: {
            ...lineItems,
            asked: askedLineItems,
            capped: lineItemCap.capped,
            limit: lineItemCap.limit,
          },
        });

        let done = 0;
        const results: CheckResult[] = [];
        const startedAt = Date.now();
        const harvest = (data: unknown, chk: Check) =>
          Object.assign(liveCtx, idsFromReply(chk.request?.path ?? "", data));

        const plannedTotal = runnable.length + deferred.length;

        /**
         * A DEAD SESSION IS NOTICED, NOT GROUND THROUGH.
         *
         * Sessions on this environment age out in minutes, and a 250-case run
         * takes longer than that. Measured on a full sweep: the session died
         * after 65 checks, and the platform carried on firing the remaining 93
         * — every one of them a 401, every one recorded "inconclusive", none
         * of them testing anything — for another 39 seconds, and then reported
         * `ok: true`. Half a run of noise, presented as a clean result.
         *
         * Three consecutive auth failures is not a flake, it is the credential
         * being gone. Log in again and carry on; if the second session is
         * refused too, stop and say how far it got rather than filling the
         * report with checks that never ran.
         */
        let consecutiveAuthFails = 0;
        /**
         * Renewing is worth ONE try, and only one.
         *
         * The session is not something this platform logs in for — it is read
         * out of the `sessions` table, freshest first, and belongs to whoever
         * last signed into that company's web console. So "renewing" re-reads
         * the database: it helps when a newer row has appeared or the context
         * itself went stale, and does nothing at all when the only session
         * there has expired server-side. Twelve renewals proved that the hard
         * way — 12 attempts, 36 checks spent failing, and it still stopped.
         *
         * One retry, then stop and name the only thing that actually fixes it.
         */
        let renewals = 0;
        const MAX_RENEWALS = 1;
        let stoppedEarly: string | null = null;

        const isAuthFailure = (r: CheckResult) =>
          r.httpStatus === 401 || /authentication failed/i.test(String(r.message ?? ""));

        /**
         * A 401 IS NOT ALWAYS THE SESSION.
         *
         * The bids API answers the buyer's web-console token with 401
         * "Authentication failed": bidding is a vendor-app action, and the
         * token is the wrong actor for it, not an expired one. Thirty bid
         * cases in a row read exactly like a dead session to the counter
         * above, and a run with a perfectly good session was stopped at 78 of
         * 120 checks with a message telling someone to log in again.
         *
         * So before the session is declared dead it is asked: one GET of the
         * dashboard configuration, the same call the journey opens with. If
         * that is accepted the session is alive, the refusals belong to the
         * endpoints, and the run carries on — the cases stay "couldn't tell",
         * which is what they are. Only a probe that is itself refused, or
         * that cannot be made, goes on to the renewal below.
         */
        let actorRefusalsNoted = false;
        const sessionAlive = async (): Promise<boolean> => {
          try {
            const r = await client?.ctx?.buyerApi?.attempt?.("GET", "/v1/dashboard_configuration", {});
            return r?.ok === true;
          } catch {
            return false;
          }
        };

        const runOne = async (chk: any): Promise<CheckResult | null> => {
          const result = await runCheck(client, chk, harvest);
          // A 401 on the QA vendor's own token says nothing about the buyer's
          // session (the vendor session signs itself in again on its next case).
          if (chk.actor === "vendor") return result;
          if (!isAuthFailure(result)) {
            consecutiveAuthFails = 0;
            return result;
          }
          if (++consecutiveAuthFails < 3) return result;

          if (await sessionAlive()) {
            consecutiveAuthFails = 0;
            if (!actorRefusalsNoted) {
              actorRefusalsNoted = true;
              send("note", {
                line:
                  `three calls in a row were refused as unauthorised, but the buyer's session is alive — ` +
                  `those endpoints (${chk.request?.method ?? ""} ${String(chk.request?.path ?? "").split("?")[0]} and its ` +
                  `neighbours) do not accept the buyer's console token; they need the vendor's. The cases are recorded as ` +
                  `"couldn't tell" and the run carries on.`,
              });
            }
            return result;
          }

          if (renewals < MAX_RENEWALS) {
            renewals += 1;
            send("note", {
              line: `the session expired — signing in again and carrying on (renewal ${renewals})`,
            });
            try {
              /**
               * The old context is kept until the run is over, not disposed
               * here. These clients share a Playwright request context, so
               * tearing the stale one down mid-run closed the new one with it
               * — "Target page, context or browser has been closed" on the
               * next twenty-one checks. Dropped on the floor here, cleaned up
               * in the `finally` once nothing is using it.
               */
              stale.push(client);
              client = await openClientContext(c, baseOverride(url));
              consecutiveAuthFails = 0;
              // Re-run the one that exposed it, now that there is a session.
              return await runCheck(client, chk, harvest);
            } catch (err) {
              stoppedEarly =
                `the session expired and signing in again failed (${(err as Error).message}) — ` +
                `stopped after ${done} check(s)`;
              return null;
            }
          }
          stoppedEarly =
            `the session expired after ${done} check(s) and the database has no fresher one — re-reading it ` +
            `returned the same dead session. Someone needs to log into this company's web console, which ` +
            `writes a new session row; then run this again. Nothing after this point was attempted, because ` +
            `every call would have been a 401 and proved nothing.`;
          return null;
        };

        /**
         * ONE CASE MUST NOT DECIDE THE NEXT CASE'S VERDICT.
         *
         * The edge cases share one copy of the event. Re-checked by hand on
         * 2026-10-01: a single wrongly-typed field (a number as the title)
         * crashes the update AND leaves the event refusing every later update,
         * even a correct one — so the cases after it "failed" for that reason,
         * not their own (about a quarter of a run's recorded crashes). Same for
         * a case that withdraws or closes the copy. So after a mutating case
         * crashes the copy, or ends its life, the remaining cases move to a
         * fresh copy before they run. Bounded; each move is said out loud.
         */
        let sandboxRebuilds = 0;
        const MAX_SANDBOX_REBUILDS = 40;
        const ENDS_LIFE = /"status":"(withdrawn|closed|cancelled|draft|in_active|deleted)"|"force_end":|"withdraw_remark"/;
        const retarget = (pending: any[], from: NonNullable<typeof sandbox>, to: NonNullable<typeof sandbox>) => {
          const pairs = ([["eventGroupUuid"], ["tradeId"], ["lineItemUuid"]] as const)
            .map(([k]) => [from[k], to[k]] as const)
            .filter(([a, b]) => a && b && a !== b) as Array<readonly [string, string]>;
          const swap = (x: string) => pairs.reduce((acc, [a, b]) => acc.split(a).join(b), x);
          for (const c of pending) {
            if (!c?.request) continue;
            const body = c.request.body === undefined ? undefined : JSON.parse(swap(JSON.stringify(c.request.body)));
            c.request = { ...c.request, path: swap(String(c.request.path)), ...(body === undefined ? {} : { body }) };
            if (typeof c.inputSummary === "string") c.inputSummary = swap(c.inputSummary);
          }
          for (const [k, v] of Object.entries(to)) if (v) (liveCtx as any)[k] = v;
        };
        /**
         * A case that changes the copy in a way the next case would inherit
         * (adds a round, moves the window, hands the event over, changes the
         * audience) runs on a fresh copy of its OWN; the shared copy is left
         * as it was. Bounded; a case that cannot get one is not run.
         */
        let ownCopies = 0;
        const MAX_OWN_COPIES = 40;
        const giveOwnCopy = async (chk: any): Promise<boolean> => {
          if (!chk?.ownCopy) return true;
          if (!sandbox || !rebuildSandbox) return true; // no shared copy either: it runs where every case runs
          const own = ownCopies < MAX_OWN_COPIES ? await bounded(rebuildSandbox(), 180_000, "building a copy for one case", undefined) : undefined;
          if (!own) {
            skipped.push({
              id: chk.id,
              title: chk.scenario,
              reason: `needs a fresh copy of the event of its own (${chk.ownCopy}) and ${ownCopies >= MAX_OWN_COPIES ? `this run already built ${MAX_OWN_COPIES}` : "one could not be built"} — not run, rather than run on the shared copy`,
            });
            send("skips", { skipped });
            return false;
          }
          ownCopies += 1;
          const from = sandbox;
          const pairs = ([["eventGroupUuid"], ["tradeId"], ["lineItemUuid"]] as const)
            .map(([k]) => [from[k], own[k]] as const)
            .filter(([a, b]) => a && b && a !== b) as Array<readonly [string, string]>;
          const swap = (x: string) => pairs.reduce((acc, [a, b]) => acc.split(a).join(b), x);
          chk.request = { ...chk.request, path: swap(String(chk.request.path)), ...(chk.request.body === undefined ? {} : { body: JSON.parse(swap(JSON.stringify(chk.request.body))) }) };
          if (typeof chk.inputSummary === "string") chk.inputSummary = swap(chk.inputSummary);
          return true;
        };
        const guardSandbox = async (chk: any, result: CheckResult, pending: any[]) => {
          if (chk?.ownCopy) return; // it had a copy of its own; the shared one is untouched
          if (!sandbox || !rebuildSandbox || sandboxRebuilds >= MAX_SANDBOX_REBUILDS) return;
          const req = chk.request ?? {};
          if (String(req.method ?? "GET").toUpperCase() === "GET") return;
          const text = `${req.path ?? ""} ${JSON.stringify(req.body ?? {})}`;
          const touches = text.includes(sandbox.eventGroupUuid) || (!!sandbox.tradeId && text.includes(sandbox.tradeId));
          if (!touches) return;
          const crashed = (result.httpStatus ?? 0) >= 500;
          const ended = !crashed && (result.httpStatus ?? 0) >= 200 && (result.httpStatus ?? 0) < 300 &&
            (ENDS_LIFE.test(JSON.stringify(req.body ?? {})) || /withdraw|cancel|force_?(end|close)|close_trade|revert/i.test(String(req.path ?? "")));
          if (!crashed && !ended) return;
          sandboxRebuilds += 1;
          const fresh = await rebuildSandbox();
          if (!fresh) {
            send("note", { line: `${chk.id} ${crashed ? "crashed" : "ended"} the test event and a fresh copy could not be built — later cases on it may fail for that reason` });
            return;
          }
          retarget(pending, sandbox, fresh);
          send("note", { line: `${chk.id} ${crashed ? "crashed the server and left the test event unusable" : "ended the test event's life"} — the remaining ${pending.length} case(s) continue on a fresh copy, so they are judged on their own` });
          sandbox = fresh;
        };

        for (let i = 0; i < runnable.length; i++) {
          const chk = runnable[i];
          if (!(await giveOwnCopy(chk))) continue;
          const result = await runOne(chk);
          if (!result) break;
          results.push(result);
          send("check", { check: result });
          send("progress", { done: ++done, total: plannedTotal });
          await guardSandbox(chk, result, runnable.slice(i + 1));
        }

        /**
         * Now the cases that were waiting on a record this run created.
         *
         * Repeated while it keeps unblocking something, so a chain deeper than
         * one step resolves too. Whatever is still unresolved at the end is
         * reported as skipped with its original reason — never silently lost.
         */
        let waiting = deferred;
        while (waiting.length) {
          const built = buildChecksFromCases(
            client,
            waiting.map((d) => d.record),
            liveCtx,
            actor,
            // Same count as the first pass. A deferred case rebuilt without it
            // would quietly run with one line item while the rest of the run
            // used the count that was asked for.
            { lineItems: wantLineItems },
          );
          if (!built.checks.length) {
            for (const d of waiting) {
              skipped.push({
                id: d.record.id,
                title: d.record.title,
                reason:
                  `needs ${d.needs.join(", ")}, which no case in this run produced — ` +
                  "tick the case that creates it, or run the feature that does",
              });
            }
            send("skips", { skipped });
            break;
          }
          if (stoppedEarly) break;
          for (let i = 0; i < built.checks.length; i++) {
            const chk = built.checks[i];
            if (!(await giveOwnCopy(chk))) continue;
            const result = await runOne(chk);
            if (!result) break;
            results.push(result);
            send("check", { check: result });
            send("progress", { done: ++done, total: Math.max(plannedTotal, done) });
            await guardSandbox(chk, result, built.checks.slice(i + 1));
          }
          if (stoppedEarly) break;
          const ran = new Set(built.checks.map((c) => c.id));
          waiting = built.deferred.filter((d) => !ran.has(d.record.id));
          if (built.skipped.length) skipped.push(...built.skipped);
        }

        /**
         * Keep the run.
         *
         * It used to stream every verdict to the browser and keep none of it,
         * so the moment the page was closed the evidence was gone — and the
         * test report had nothing to join its case list against. Saving it
         * also puts a features run in "Recent runs" beside the agent runs,
         * where a reader looks for it.
         */
        const savedRunId = newRunId();
        saveRun({
          id: savedRunId,
          ts: new Date().toISOString(),
          request: `features: ${ids.join(", ")}`,
          companyId: c,
          companyName: companyCfg.companyName ?? null,
          provider: providerLabel(),
          durationMs: Date.now() - startedAt,
          report: undefined,
          // The skip reasons belong with the run: the report shows them as why
          // a case did not run, rather than leaving a bare "not run".
          events: [{ agent: "System", kind: "plan", text: "feature run", data: { skipped } } as any],
          flowResults: [],
          validationResults: [],
          checkResults: results,
          // The journey is the record; the two legacy shapes are derived from
          // it so readers written before the journey keep working.
          journey,
          setupSteps: journey ? journeyToSetupSteps(journey) : undefined,
          setupSummary: journey ? journeyToSetupSummary(journey) : undefined,
        });

        // What actually ran, including the cases that were waiting on a record
        // an earlier case created.
        // A run cut short by a dead credential is not `ok`, and the reader is
        // owed the reason rather than a total that quietly falls short.
        if (stoppedEarly) send("run-error", { line: stoppedEarly });
        send("done", {
          ok: !stoppedEarly,
          total: results.length,
          planned: plannedTotal,
          stoppedEarly,
          runId: savedRunId,
          // The journey's one-line verdict, so the run-complete dialog can say
          // it beside the check counts — the counts alone say nothing about
          // whether a buyer could run a sourcing round on this build.
          journey: journey ? { outcome: journey.outcome, stoppedAt: journey.stoppedAt } : undefined,
        });
      } catch (err: any) {
        send("fatal", { message: err?.message ?? String(err) });
      } finally {
        await disposeVendorSession(client);
        await client.dispose().catch(() => {});
        for (const old of stale) {
          await disposeVendorSession(old as any);
          await old.dispose?.().catch?.(() => {});
        }
      }
      return res.end();
    }


    // ── API: the written test catalog, for picking cases by hand ────────
    //
    // 648 cases live in `test-cases/*.md`. This serves them with the route
    // each one would take if run, so the dashboard can show a person what
    // will actually happen rather than an undifferentiated Run button.
    // ── API: the case book — every written case by journey, with its latest
    //         real result (expected vs actual) copied from the runs ──────────
    if (path === "/api/case-book") {
      return json(res, buildCaseBook());
    }

    if (path === "/api/test-cases") {
      const layer = url.searchParams.get("layer") as "ui" | "api" | null;
      const found = findCases({
        layer: layer ?? undefined,
        group: url.searchParams.get("group") ?? undefined,
        verdict: url.searchParams.get("verdict") ?? undefined,
        priority: url.searchParams.get("priority") ?? undefined,
        q: url.searchParams.get("q") ?? undefined,
      });
      const limit = Math.min(Number(url.searchParams.get("limit") ?? 400), 1000);
      return json(res, {
        total: found.length,
        stats: catalogStats(),
        coverage: routingCoverage(),
        sections: sections(layer ?? undefined),
        cases: found.slice(0, limit).map((c) => ({ ...c, route: routeFor(c) })),
      });
    }


    // ── API: the catalog arranged as USER JOURNEYS — see /api/journeys above ──

    // ── API: recorded flows → human test cases with field validations ───
    //
    // A FlowRecorder recording (procol-ui-tests/recordings/<name>.flow.json)
    // is the real /api/* traffic a browser flow fired. These routes turn it
    // into Postman-style cases with per-field checks, and can replay the READ
    // calls live (fresh token) for a genuine passed/failed — mutations are
    // never fired against live data.
    if (path === "/api/recorded-flows") {
      const converted = existsSync(DATA_DIR)
        ? readdirSync(DATA_DIR)
            .filter((f) => /^recorded-.*\.cases\.json$/.test(f))
            .map((f) => f.replace(/^recorded-/, "").replace(/\.cases\.json$/, ""))
        : [];
      const recordings = existsSync(REC_DIR)
        ? readdirSync(REC_DIR).filter((f) => f.endsWith(".flow.json")).map((f) => f.replace(/\.flow\.json$/, ""))
        : [];
      return json(res, {
        converted,
        recordings,
        pending: recordings.filter((r) => !converted.includes(r)),
      });
    }

    if (path === "/api/recorded-flow") {
      const name = (url.searchParams.get("name") ?? "").replace(/[^a-z0-9_-]/gi, "");
      const file = join(DATA_DIR, `recorded-${name}.cases.json`);
      if (!name || !existsSync(file)) return json(res, { error: `no converted flow "${name}"` });
      return json(res, JSON.parse(readFileSync(file, "utf-8")));
    }

    // Convert a recording into cases now (optionally replaying reads live), SSE.
    if (path === "/api/convert-flow") {
      const name = (url.searchParams.get("name") ?? "").replace(/[^a-z0-9_-]/gi, "");
      const replay = url.searchParams.get("replay") === "1";
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const src = join(REC_DIR, `${name}.flow.json`);
      if (!name || !existsSync(src)) {
        send("error", { line: `no recording "${name}" in procol-ui-tests/recordings/` });
        return res.end();
      }
      try {
        const fc = flowToCases(loadRecording(src), src);
        send("start", { name: fc.name, total: fc.cases.length, context: fc.context, replay });
        if (replay) {
          for (const c of fc.cases) {
            const { case: judged, outcome } = await replayCase(c);
            Object.assign(c, judged);
            send("case", {
              id: c.id, method: c.method, path: c.path, title: c.title,
              replayed: outcome.replayed, liveStatus: outcome.liveStatus,
              passed: outcome.passed, failed: outcome.failed, skipped: outcome.skipped,
              reason: outcome.reason,
            });
          }
          await disposeReplay();
        }
        mkdirSync(DATA_DIR, { recursive: true });
        writeFileSync(join(DATA_DIR, `recorded-${name}.cases.json`), JSON.stringify({ ...fc, replayed: replay }, null, 2));
        send("done", { ok: true, name: fc.name, cases: fc.cases.length });
      } catch (err: any) {
        send("error", { line: String(err?.message ?? err) });
      }
      return res.end();
    }

    // ── API: compile a whole journey's cases IN PARALLEL (many planner agents,
    //         no browser) — this is the "run multiple agents" that is safe with
    //         a single browser: planning fans out, execution stays sequential.
    if (path === "/api/journey-compile") {
      const jid = url.searchParams.get("id") ?? "";
      const conc = Math.max(1, Math.min(Number(url.searchParams.get("concurrency") ?? 6), 12));
      const { journeys } = buildJourneys();
      const journey = journeys.find((j) => j.id === jid);
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      if (!journey) {
        send("error", { line: `no journey "${jid}"` });
        return res.end();
      }
      // Only the cases the compiler actually plans (a written UI case → a plan).
      const compilable = journey.cases.filter((c) => c.routeKind === "ui-compile");
      send("plan", { id: journey.id, title: journey.title, total: compilable.length, concurrency: conc });
      let cancelled = false;
      req.on("close", () => (cancelled = true));
      let i = 0;
      const worker = async () => {
        while (!cancelled) {
          const idx = i++;
          if (idx >= compilable.length) return;
          const jc = compilable[idx];
          const c = caseById(jc.id);
          if (!c) continue;
          send("compiling", { id: jc.id });
          try {
            const compiled = await compileTestCase(caseAsProse(c));
            send("compiled", {
              id: jc.id,
              title: jc.title,
              coverage: compiled.coverage,
              steps: compiled.plan.steps.map((st) => st.step),
              gaps: compiled.gaps,
              source: compiled.source,
            });
          } catch (err: any) {
            send("compiled", { id: jc.id, title: jc.title, coverage: "error", steps: [], gaps: [String(err?.message ?? err)], source: "error" });
          }
        }
      };
      await Promise.all(Array.from({ length: conc }, () => worker()));
      send("done", { ok: true });
      return res.end();
    }

    // ── API: run the cases a person ticked (SSE) ────────────────────────
    //
    // Each case goes to its own route, and cases are run one at a time: a UI
    // journey drives a real browser and the API cases share one login and one
    // set of fixtures, so running them at once would have them fight over the
    // same sandbox records.
    if (path === "/api/case-run") {
      const ids = (url.searchParams.get("ids") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const headed = url.searchParams.get("headed") !== "0";
      const showLogin = url.searchParams.get("login") === "1";
      const slowMo = Number(url.searchParams.get("slowmo") ?? 0) || 0;
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      let cancelled = false;
      let stopChild: (() => void) | null = null;
      req.on("close", () => {
        cancelled = true;
        stopChild?.();
      });

      const picked = ids.map((id) => caseById(id)).filter((x): x is NonNullable<typeof x> => !!x);
      if (!picked.length) {
        send("run-error", { line: "none of those case ids are in the catalog" });
        return res.end();
      }
      send("plan", {
        cases: picked.map((k) => ({ id: k.id, title: k.title, layer: k.layer, route: routeFor(k) })),
      });

      let index = 0;
      for (const k of picked) {
        if (cancelled) break;
        index += 1;
        const route = routeFor(k);
        send("case", { id: k.id, title: k.title, status: "running", route, index, total: picked.length });

        if (!route.runnable) {
          send("case", { id: k.id, status: "not-run", route, reason: route.because });
          continue;
        }

        try {
          if (route.kind === "api-case" || route.kind === "api-section") {
            const beIds = (route.target ?? "").split(",").filter(Boolean);
            // A section route runs the framework's cases for that AREA, which
            // is not the same as running this written case. Say so in the
            // stream so nobody reads the green as this case passing.
            if (route.kind === "api-section") {
              send("note", { id: k.id, line: `running ${beIds.length} API case(s) covering this area — not this case exactly` });
            }
            const results = await runApiCases(
              beIds,
              (r) => send("api-case", { id: k.id, result: r }),
              (line) => send("note", { id: k.id, line }),
              c,
            );
            const failed = results.filter((r) => r.status === "failed").length;
            const passed = results.filter((r) => r.status === "passed").length;
            send("case", {
              id: k.id,
              status: failed ? "failed" : passed ? "passed" : "skipped",
              route,
              summary: `${passed} passed · ${failed} failed · ${results.length - passed - failed} skipped`,
            });
            continue;
          }

          if (route.kind === "api-suite") {
            const client = await openClientContext(c, baseOverride(url));
            try {
              const checks = await buildChecksForFlow(client, route.target!);
              let failed = 0;
              for (const chk of checks) {
                if (cancelled) break;
                const done = await runCheck(client, chk);
                if (!done.pass) failed += 1;
                send("check", { id: k.id, check: done });
              }
              send("case", {
                id: k.id,
                status: failed ? "failed" : "passed",
                route,
                summary: `${checks.length - failed}/${checks.length} checks passed`,
              });
            } finally {
              await client.dispose().catch(() => {});
            }
            continue;
          }

          if (route.kind === "ui-journey") {
            const runId = `case-${k.id}-${Date.now().toString(36)}`;
            await new Promise<void>((resolve) => {
              const { stop } = runUiFlow({ flowKey: route.target!, companyId: c, runId, headed, showLogin }, (e) => {
                if (e.type === "log") send("note", { id: k.id, line: e.line });
                if (e.type === "queued") send("queued", { id: k.id, line: e.line });
                if (e.type === "done" || e.type === "run-error") {
                  send("case", {
                    id: k.id,
                    status: e.exitCode === 0 ? "passed" : "failed",
                    route,
                    summary: `journey ${route.target} exited ${e.exitCode ?? "?"}`,
                  });
                  resolve();
                }
              });
              stopChild = () => {
                stop();
                resolve();
              };
            });
            continue;
          }

          // ui-compile: the written case becomes a plan, which is streamed
          // before it runs so a person can see what it decided to do.
          const compiled = await compileTestCase(caseAsProse(k));
          send("compiled", {
            id: k.id,
            title: compiled.plan.title,
            steps: compiled.plan.steps,
            warnings: compiled.warnings,
            source: compiled.source,
            coverage: compiled.coverage,
            gaps: compiled.gaps,
          });
          // No step can observe what this case is about. Running the nearest
          // steps would produce a green tick that means nothing — so it is
          // reported as untestable, and the gap is on the ledger to build.
          if (compiled.coverage === "none") {
            send("case", {
              id: k.id,
              status: "not-run",
              route,
              reason: `the automation has no step yet for: ${compiled.gaps.join("; ") || "what this case checks"}`,
            });
            continue;
          }
          const partial = compiled.coverage === "partial";
          const runId = `case-${k.id}-${Date.now().toString(36)}`;
          const prep = await contextForPlan(`${k.title}. ${k.setup ?? ""} ${k.steps ?? ""} ${k.expected ?? ""}`, compiled.plan, c, (l) => send("note", { id: k.id, line: l }));
          if (prep.why) {
            send("note", { id: k.id, line: prep.why });
            continue;
          }
          const planToRun = prep.context ? { ...compiled.plan, context: prep.context } : compiled.plan;
          await new Promise<void>((resolve) => {
            const { stop } = runUiPlan({ plan: planToRun, companyId: c, runId, headed, showLogin, slowMo }, (e) => {
              if (e.type === "log") send("note", { id: k.id, line: e.line });
              if (e.type === "queued") send("queued", { id: k.id, line: e.line });
              if (e.type === "done" || e.type === "run-error") {
                const result = readPlanResult(runId) as { steps?: Array<{ status?: string }> } | null;
                const steps = result?.steps;
                const stepSummary = steps
                  ? `${steps.filter((s) => s.status === "ok").length}/${steps.length} steps`
                  : `plan exited ${e.exitCode ?? "?"}`;
                // A partial plan that passes is not this case passing.
                const passed = e.exitCode === 0;
                send("case", {
                  id: k.id,
                  status: passed ? (partial ? "partial" : "passed") : "failed",
                  route,
                  summary: partial && passed ? `${stepSummary} — but only part of the case is covered (no step for: ${compiled.gaps.join("; ")})` : stepSummary,
                  planResult: result,
                });
                resolve();
              }
            });
            stopChild = () => {
              stop();
              resolve();
            };
          });
        } catch (err: any) {
          send("case", { id: k.id, status: "failed", route, summary: `could not run it: ${err?.message ?? err}` });
        }
      }

      send("done", { ok: true });
      return res.end();
    }

    // ── API: every runnable validation suite (for the suites panel) ──
    if (path === "/api/suites") {
      return json(res, { suites: ALL_SUITES });
    }

    // ── API: run MANY suites back-to-back, streaming every check (SSE) ──
    if (path === "/api/suites-run") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const only = (url.searchParams.get("kind") ?? "all") as "all" | "read" | "write";
      const ids = (url.searchParams.get("ids") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const wanted = ids.length
        ? ALL_SUITES.filter((s) => ids.includes(s.id))
        : ALL_SUITES.filter((s) => only === "all" || s.kind === only);
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const client = await openClientContext(c, baseOverride(url));
      try {
        send("plan", { suites: wanted.map((s) => ({ id: s.id, label: s.label, kind: s.kind })) });
        for (const s of wanted) {
          send("suite", { id: s.id, label: s.label, kind: s.kind, status: "running" });
          try {
            const checks = await buildChecksForFlow(client, s.id);
            send("suite", { id: s.id, label: s.label, kind: s.kind, status: "built", total: checks.length });
            for (const chk of checks) send("check", { check: await runCheck(client, chk) });
            send("suite", { id: s.id, label: s.label, kind: s.kind, status: "done", total: checks.length });
          } catch (err: any) {
            // One suite failing to set up must never abort the whole run.
            send("suite", { id: s.id, label: s.label, kind: s.kind, status: "error", message: err?.message ?? String(err) });
          }
        }
        send("done", { ok: true });
      } catch (err: any) {
        send("fatal", { message: err?.message ?? String(err) });
      } finally {
        await client.dispose().catch(() => {});
      }
      return res.end();
    }

    // ── API: run ONE flow directly (control-panel button) → functional result ──
    if (path === "/api/flow-run") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const flow = url.searchParams.get("flow") ?? "";
      return json(res, { result: await runFlow(flow, c) });
    }

    // ── API: run a flow's whole validation suite directly (SSE) ──
    if (path === "/api/flow-checks") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const flow = url.searchParams.get("flow") ?? "";
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const client = await openClientContext(c, baseOverride(url));
      try {
        const checks = await buildChecksForFlow(client, flow);
        send("total", { total: checks.length });
        for (const chk of checks) send("check", { check: await runCheck(client, chk) });
        send("done", { ok: true });
      } catch (err: any) {
        send("fatal", { message: err?.message ?? String(err) });
      } finally {
        await client.dispose().catch(() => {});
      }
      return res.end();
    }

    // ── API: re-run ONE check on demand ──
    if (path === "/api/rerun-check") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      const flow = url.searchParams.get("flow") ?? "";
      const id = url.searchParams.get("id") ?? "";
      const client = await openClientContext(c, baseOverride(url));
      try {
        const checks = await buildChecksForFlow(client, flow);
        const check = checks.find((k) => k.id === id);
        if (!check) return json(res, { error: `no check ${id} in ${flow}` });
        return json(res, { check: await runCheck(client, check) });
      } finally {
        await client.dispose().catch(() => {});
      }
    }

    // ── API: headed UI automation (SSE) — launches a visible Chromium ──
    if (path === "/api/ui-run") {
      const c = Number(url.searchParams.get("c") ?? DEFAULT_CLIENT.companyId);
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      try {
        const { runUiAutomation } = await import("./ui/browserRunner.js");
        const results = await runUiAutomation(c, (e) => send("ui", e));
        send("ui-done", { results });
      } catch (err: any) {
        send("fatal", { message: err?.message ?? String(err) });
      }
      return res.end();
    }

    // ── API: the api-automation test report, generated by the `procol test`
    //         Playwright suite next door. Served from here so the dashboard can
    //         link straight to it — it lives outside PUBLIC, so the static
    //         handler below would (correctly) refuse to serve it. ──
    if (path === "/api/api-report" || path === "/api/api-report/meta") {
      const report = suiteFile("api-report.html");
      const summary = suiteFile("api-report.json");
      if (path.endsWith("/meta")) {
        if (!report) {
          return json(res, { exists: false, hint: `run \`npm test\` in ${SUITE_NAME} to generate it` });
        }
        const stat = statSync(report);
        let totals: any = null;
        let modules: string[] = [];
        let moduleScope: string | undefined;
        if (summary) {
          try {
            const model = JSON.parse(readFileSync(summary, "utf8"));
            totals = model.totals ?? null;
            moduleScope = model.moduleScope ?? undefined;
            // Which modules that report actually covers, so the UI can say
            // whether the module someone ticked is in it.
            modules = [
              ...new Set(
                (model.clients ?? []).flatMap((c: any) => (c.modules ?? []).map((m: any) => m.module))
              ),
            ] as string[];
          } catch {
            totals = null;
          }
        }
        return json(res, {
          exists: true,
          generatedAt: stat.mtime.toISOString(),
          bytes: stat.size,
          totals,
          modules,
          moduleScope,
        });
      }
      if (!report) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end(`No api-report.html yet — run \`npm test\` in ${SUITE_NAME}.`);
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(readFileSync(report));
    }

    // ── API: the test report — the ticked modules' cases, verdict, curl ──
    // Built from the case library (what the module asks for) joined to the last
    // run (what the product did). "features" is what the UI had ticked, so the
    // module is chosen once, there, and never typed on a command line.
    if (path === "/api/test-report") {
      res.setHeader("cache-control", "no-store");
      const asked = (url.searchParams.get("features") ?? "")
        .split(",")
        .map((f) => f.trim())
        .filter(Boolean);
      const runId = url.searchParams.get("run");
      const run = runId ? getRun(runId) : latestRun();
      // Default to the modules the RUN covered, not to the whole library. A
      // report that answers "how did the Intake run go?" with 283 unrelated
      // cases is not a report about that run.
      const features = asked.length ? asked : featuresOfRun(run);
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      // The simple, shareable page (simpleReport.ts); the full one stays one link away (&full=1).
      if (run && !asked.length && url.searchParams.get("full") !== "1") return res.end(renderSimpleApiReport(run, withFull(url)));
      return res.end(renderTestReport({ features, run }));
    }

    // ── API: what the next PO run will create ───────────────────────────
    if (path === "/api/po-input") {
      const summary = poInputSummary();
      const account = isTokenClient(Number(url.searchParams.get("c") ?? 0))
        ? tokenClient(Number(url.searchParams.get("c")))
        : undefined;
      // An account whose tests are a suite of their own (the RFP account) has
      // no PO flow: offering the button would create a purchase order on an
      // account that is here for sourcing events, and it hid "Run selected".
      if (!account || account.suite) return json(res, { ...summary, account: null, suiteClient: null });

      /**
       * Get a working credential now, so the UI can say "this will not run"
       * before anyone presses a button that writes real data.
       *
       * An expired token is no longer a dead end: this account can log itself
       * in, so `resolveToken` tries the stored one and mints a fresh one when
       * it has aged out. Only a login that fails outright is worth reporting.
       */
      let token: { ok: boolean; status?: number; message?: string; source?: string };
      try {
        const resolved = await resolveToken(account);
        token = {
          ...(await checkToken({
            apiBaseUrl: account.apiBaseUrl,
            headerName: account.headerName,
            appVersion: account.appVersion,
            token: resolved.token,
          })),
          source: resolved.source,
        };
      } catch (err) {
        token = { ok: false, message: (err as Error).message };
      }
      return json(res, {
        ...summary,
        account: account.name,
        suiteClient: account.suiteClientId ?? null,
        token,
        tokenVar: account.tokenVar,
      });
    }

    // ── API: the suite's tiers, and what each one does ──────────────────
    if (path === "/api/suite-tiers") {
      return json(res, { tiers: TIERS });
    }

    // ── API: run one tier of the API suite (SSE) ─────────────────────────
    // The same command a person would type, scoped by MODULE= to whatever is
    // ticked here, so the run and its report are the suite's own.
    if (path === "/api/suite-run") {
      const tier = (url.searchParams.get("tier") ?? "config") as SuiteTier;
      if (!TIERS.some((t) => t.id === tier)) {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: `unknown tier "${tier}"` }));
      }
      const module = url.searchParams.get("module") ?? undefined;
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const run = runSuiteTier({ tier, module }, (e) => send(e.type, e));
      req.on("close", () => run.stop());
      return;
    }

    // ── API: run the RFP suite for this account (SSE) ───────────────────
    // Publishes a real RFP event on the account, so it only runs when someone
    // presses the button. The parts ticked, the line-item count, the
    // quantities and the vendor count travel as query parameters.
    // ── API: the P2P collection, run for a purchase-to-pay account (SSE, same events as the RFP suite) ──
    if (path === "/api/collection-run") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const send = (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const fail = (line: string) => {
        send("run-error", { type: "run-error", line });
        send("done", { type: "done", exitCode: 1 });
        res.end();
      };
      const c = Number(url.searchParams.get("c") ?? 0);
      const account = isTokenClient(c) ? tokenClient(c) : undefined;
      if (!account || account.suite !== "p2p-collection") return fail("this account does not run the P2P collection");
      const ready = collectionReady();
      if (!ready.ready) return fail(ready.reason ?? "the P2P collection is not ready");
      const features = (url.searchParams.get("features") ?? "").split(",").map((f) => f.trim()).filter((f) => P2P_FOLDERS.some((x) => x.id === f));
      if (!features.length) return fail("tick at least one part of the collection");
      const run = runCollection(account, features, (e) => {
        send(e.type, e);
        if (e.type === "done") res.end();
      });
      req.on("close", () => run.stop());
      return;
    }
    if (path === "/api/collection-report") {
      const rec = readCollectionRun(url.searchParams.get("run") ?? "");
      if (!rec) {
        res.writeHead(404, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: "no such collection run" }));
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(collectionReportHtml(rec));
    }

    if (path === "/api/rfp-run") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const send = (event: string, data: unknown) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const fail = (line: string) => {
        send("run-error", { type: "run-error", line });
        send("done", { type: "done", exitCode: 1 });
        res.end();
      };
      const c = Number(url.searchParams.get("c") ?? 0);
      const account = isTokenClient(c) ? tokenClient(c) : undefined;
      if (!account || account.suite !== "aanya-rfp") return fail("this account has no RFP suite to run");
      const ready = rfpReady();
      if (!ready.ready) return fail(ready.reason ?? "the RFP suite is not ready");
      const covered = rfpFeatureCases();
      const features = (url.searchParams.get("features") ?? "")
        .split(",")
        .map((f) => f.trim())
        .filter((f) => covered[f]);
      if (!features.length) return fail("none of the ticked features has RFP cases");
      const num = (k: string) => {
        const v = url.searchParams.get(k);
        return v === null || v === "" ? undefined : Number(v);
      };
      const inputs = {
        features,
        lineItems: num("lineItems"),
        quantities: url.searchParams.get("qty")?.trim() || undefined,
        vendors: num("vendors"),
        // Only when the surrogate bid is part of this run.
        surrogateBids: features.includes("bids.surrogate") ? num("sbBids") : undefined,
        vendorBids: features.includes("bids.place") ? num("vbBids") : undefined,
      };
      const problem = inputProblem(inputs);
      if (problem) return fail(problem);
      let token: string;
      let lightspeed: string | undefined;
      try {
        const resolved = await resolveToken(account);
        token = resolved.token;
        lightspeed = resolved.lightspeed;
      } catch (e) {
        // The token lives in the suite's own .env, not the PO suite's.
        return fail(`${account.name}: ${(e as Error).message.replace(/the API suite's \.env/g, "aanya_events/rfp/.env")}`);
      }
      const run = runRfp(account, { token, lightspeed: lightspeed ?? readEnvVar(account, "AANYA_EVENTS_LIGHTSPEED_TOKEN") }, inputs, (e) => {
        send(e.type, e);
        if (e.type === "done") res.end();
      });
      req.on("close", () => run.stop());
      return;
    }

    if (path === "/api/rfp-report") {
      const id = url.searchParams.get("run") || latestRfpRunId();
      const html = id ? readRfpRunHtml(id) : null;
      if (!html) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("No RFP report for that run — run the RFP suite first.");
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      return res.end(html);
    }

    // ── API: run the API suite's PO flow for this account (SSE) ─────────
    // Header -> line items -> submit for approval, with the values in the
    // suite's config/po-input.json. Creates real records, so it only ever runs
    // when someone presses the button.
    if (path === "/api/po-run") {
      const c = Number(url.searchParams.get("c") ?? 0);
      const account = isTokenClient(c) ? tokenClient(c) : undefined;
      if (!account || account.suite) {
        res.writeHead(400, { "content-type": "application/json" });
        return res.end(
          JSON.stringify({
            error:
              "The PO flow runs against an account that has the flexi purchase-order module — " +
              "pick Decathlon (57675) in the client list.",
          }),
        );
      }
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });
      const send = (event: string, data: any) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const submit = url.searchParams.get("submit") !== "0";
      /**
       * Hand the run a token that works right now — for the account SELECTED.
       *
       * Both halves of this used to name the sandbox outright: the token was
       * resolved for company 900001 whatever was picked, and the flow ran with
       * `--client procol_sandbox_demo`. So an account with a working login
       * could not be run at all, and the one that could be run had no login.
       *
       * The suite would otherwise read the .env copy, which is the one that
       * expires — the run would get as far as the first call and stop on a
       * 401. Logging in takes two requests and about a second; a failed run
       * against a live tenant costs far more than that.
       */
      if (!account.suiteClientId) {
        send("run-error", {
          line: `${account.name} has no purchase-order flow configured in the API suite.`,
        });
        return res.end();
      }
      let fresh: { token: string; source: string } | null = null;
      try {
        fresh = await resolveToken(account);
        if (fresh.source === "minted")
          send("log", { line: "· the stored token had expired — logged in and minted a fresh one" });
      } catch (err) {
        send("run-error", {
          line: `could not get a working token for ${account.name}: ${(err as Error).message}`,
        });
        return res.end();
      }
      /**
       * Every PO run gets an id of its own.
       *
       * Without one there was nothing to hang this run's reports off, so the
       * "Bug sheet" button after a PO run opened the platform's whole standing
       * sheet — every finding ever filed, from every module — instead of what
       * had just happened.
       */
      const poRunId = `po-${Date.now().toString(36)}`;
      send("log", { line: `· run id ${poRunId}` });
      const run = runPoFlow(
        {
          clientId: account.suiteClientId,
          submit,
          tokenVar: account.tokenVar,
          token: fresh?.token,
          runId: poRunId,
          companyId: c,
          companyName: account.name,
        },
        (e) => send(e.type, { ...e, runId: e.runId ?? poRunId }),
      );
      req.on("close", () => run.stop());
      return;
    }

    // ── API: the PO run's report ────────────────────────────────────────
    // Written by the suite at the end of every PO run: each phase, every call,
    // and the curl for it. Served here so the run and its evidence are one click
    // apart instead of one project apart.
    if (path === "/api/po-report") {
      /**
       * One run's report, when the link carries a run id.
       *
       * The suite keeps a single file and overwrites it, so opening "the PO
       * report" from a run finished ten minutes ago showed whichever run had
       * happened since. Each run's page is kept beside its report now.
       */
      const runId = url.searchParams.get("run");
      if (runId) {
        const html = readPoRunHtml(runId);
        if (html) {
          res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
          return res.end(html);
        }
        res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
        return res.end(
          `That run (${runId}) stopped before it wrote a report — its log and its bug sheet are what it left.`,
        );
      }
      const file = suiteFile("po-run-report.html");
      if (!file) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("No PO run report yet — run the PO automation first.");
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      return res.end(readFileSync(file));
    }

    // ── API: the UI automation report — what broke, and the screen it broke on ──
    if (path === "/api/ui-report") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      /**
       * One run, or every journey.
       *
       * The page opens this with the run id the moment the browser stops, so
       * the first thing on screen is the verdict for the thing just run —
       * and, when it broke, the step it stopped at.
       */
      const runId = url.searchParams.get("run");
      if (runId) return res.end(url.searchParams.get("full") === "1" ? renderUiRunReport(runId) : renderSimpleUiReport(runId, withFull(url)));
      return res.end(renderUiReport());
    }

    // ── API: one failure screenshot ─────────────────────────────────────
    // Path-guarded: the report only ever asks for files under the UI suite's
    // findings directory, and anything that resolves outside it is refused.
    // The exact vendor bulk upload sheet a case sent, rebuilt from its evidence
    // record (fixture + that run's values). Path-guarded by readEvidence.
    if (path === "/api/vbu/sheet") {
      const ev = readEvidence(url.searchParams.get("e") ?? "");
      const which = url.searchParams.get("which") ?? "main";
      const file = which === "second" ? ev?.fixture?.file2 : ev?.fixture?.file;
      if (!ev || !file || !/^VBU-[\w-]+\.(xlsx|xls|csv|pdf|png|docx)$/.test(file)) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("no such evidence record");
      }
      try {
        const mod = await import(pathToFileURL(join(PROCOL_TEST_DIR, "src", "flows", "vendorBulkUpload.ts")).href);
        const { base64 } = mod.loadFixture(file, ev.fixture!.vars);
        const ext = file.split(".").pop()!;
        const name = `${ev.caseId}${which === "second" ? "-b" : ""}-uploaded.${ext}`;
        const TYPES: Record<string, string> = {
          xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xls: "application/vnd.ms-excel",
          csv: "text/csv", pdf: "application/pdf", png: "image/png",
          docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        };
        res.writeHead(200, {
          "content-type": TYPES[ext],
          "content-disposition": `attachment; filename="${name}"`,
          "cache-control": "no-store",
        });
        return res.end(Buffer.from(base64, "base64"));
      } catch (err) {
        res.writeHead(500, { "content-type": "text/plain" });
        return res.end(`could not rebuild the sheet: ${(err as Error).message}`);
      }
    }

    // A planned browser run's step screenshot, for a bug's write-up: only a
    // plan run id and a step file name, inside that run's own evidence folder.
    if (path === "/api/plan-shot") {
      const file = planShotPath(url.searchParams.get("run") ?? "", url.searchParams.get("f") ?? "");
      if (!file) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("no such screenshot");
      }
      res.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" });
      return res.end(readFileSync(file));
    }

    // A failed plan run's video (seekable: byte ranges) or its Playwright trace (a download, opened at
    // trace.playwright.dev) — the bug list's Artifacts.
    if (path === "/api/plan-media") {
      const f = url.searchParams.get("f") ?? "";
      const file = planMediaPath(url.searchParams.get("run") ?? "", f);
      if (!file) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("no such video or replay");
      }
      const body = readFileSync(file);
      if (f === "trace.zip") {
        res.writeHead(200, { "content-type": "application/zip", "content-disposition": `attachment; filename="${url.searchParams.get("run")}-trace.zip"`, "cache-control": "no-store" });
        return res.end(body);
      }
      const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ""));
      if (range && (range[1] || range[2])) {
        const start = range[1] ? Number(range[1]) : Math.max(0, body.length - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
        res.writeHead(206, { "content-type": "video/webm", "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${body.length}`, "content-length": end - start + 1, "cache-control": "no-store" });
        return res.end(body.subarray(start, end + 1));
      }
      res.writeHead(200, { "content-type": "video/webm", "accept-ranges": "bytes", "content-length": body.length, "cache-control": "no-store" });
      return res.end(body);
    }

    if (path === "/api/ui-shot") {
      const rel = url.searchParams.get("f") ?? "";
      const file = uiShotPath(rel);
      if (!file) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end("no such screenshot");
      }
      res.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" });
      return res.end(readFileSync(file));
    }

    // ── API: which API module a feature selection means ─────────────────
    // The UI holds feature ids; the API report is keyed on modules. One place
    // translates, so the mapping cannot drift between the two.
    if (path === "/api/api-modules") {
      const features = (url.searchParams.get("features") ?? "")
        .split(",")
        .map((f) => f.trim())
        .filter(Boolean);
      return json(res, {
        modules: apiModulesFor(features),
        single: singleApiModule(features) ?? null,
      });
    }

    // ── API: the bug report, as the QA bug sheet ────────────────────────
    // This platform's own findings, in the columns the team's bug sheet uses.
    // /api/report is the same findings as markdown, for pasting into a ticket;
    // /api/suite-bug-report is the API suite's separate, hand-maintained list.
    // ── API: a person's edits to the bug sheet ──────────────────────────
    // One field per request, keyed on the defect's fingerprint, kept apart from
    // what the platform derives so a re-run never overwrites a decision.
    // ── API: console lines a tester reported as bugs from a run's Console tab ──
    // GET: the fingerprints already reported (so the tab can say so); POST: report one.
    if (path === "/api/console-bugs") {
      if (req.method === "POST") {
        let payload: any;
        try {
          payload = JSON.parse((await readBody(req)) || "{}");
        } catch {
          res.writeHead(400, { "content-type": "application/json" });
          return res.end(JSON.stringify({ error: "body must be JSON" }));
        }
        if (!payload.text) {
          res.writeHead(400, { "content-type": "application/json" });
          return res.end(JSON.stringify({ error: "text is required" }));
        }
        const bug = reportConsoleBug(payload);
        return json(res, { ok: true, fingerprint: bug.fingerprint, sightings: bug.sightings.length });
      }
      return json(res, { reported: loadConsoleBugs().map((b) => ({ fingerprint: b.fingerprint, sightings: b.sightings.length })) });
    }

    if (path === "/api/bug-triage") {
      if (req.method === "POST") {
        const raw = await readBody(req);
        let payload: any;
        try {
          payload = JSON.parse(raw || "{}");
        } catch {
          res.writeHead(400, { "content-type": "application/json" });
          return res.end(JSON.stringify({ error: "body must be JSON" }));
        }
        const id = typeof payload.id === "string" ? payload.id : "";
        const field = typeof payload.field === "string" ? payload.field : "";
        if (!id || !isTriageField(field)) {
          res.writeHead(400, { "content-type": "application/json" });
          return res.end(JSON.stringify({ error: "id and a known field are required" }));
        }
        const row = saveTriageField(id, field, String(payload.value ?? ""));
        return json(res, { ok: true, row });
      }
      return json(res, { triage: loadTriage() });
    }

    if (path === "/api/bug-report") {
      // The all-bugs sheet is the Bugs page now (public/bugs.js), where the
      // triage is edited; an old link or bookmark lands there. A run's own
      // sheet stays: a PO or RFP run's bugs are not in /api/findings.
      if (!url.searchParams.get("run")) {
        res.writeHead(302, { location: "/#/bugs", "cache-control": "no-store" });
        return res.end();
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      // The simple, shareable page (simpleReport.ts) unless the full sheet is asked for (&full=1).
      const sheet = (found: Parameters<typeof renderBugSheet>[0], scope: NonNullable<Parameters<typeof renderBugSheet>[1]>) =>
        url.searchParams.get("full") === "1"
          ? renderBugSheet(found, scope)
          : renderSimpleBugReport(found ?? [], { runId: scope.runId, ts: scope.ts, request: scope.request, companyName: scope.companyName, notes: scope.notes }, withFull(url));
      /**
       * Scoped to one run when asked.
       *
       * Opening the sheet straight after a run and reading someone else's
       * all-time list — hand-raised PO bugs at the top, after an Intake run —
       * is how the report stopped answering the question being asked.
       */
      const runId = url.searchParams.get("run");
      if (runId) {
        const run = getRun(runId);
        if (run) {
          const found = defectsFromRun(runId);
          return res.end(
            sheet(found, {
              runId,
              ts: run.ts,
              request: run.request,
              companyName: run.companyName,
              checks: run.checkResults?.length ?? 0,
              stillOpen: stillOpenFor(featuresOfRun(run), found),
            }),
          );
        }
        /**
         * Not an API run — a PO run.
         *
         * Its findings are the calls the app refused, which live in the report
         * the run filed under its own id. Read before the journey branch
         * because a PO run has neither checks nor a trail, and would otherwise
         * fall through to an empty journey sheet.
         */
        const poRun = readPoRun(runId);
        if (poRun) {
          return res.end(
            sheet(defectsFromPoRun(poRun), {
              runId,
              ts: poRun.startedAt,
              request: "PO automation: create a purchase order and take it through approval",
              companyName: poRun.companyName ?? null,
              kind: "journey",
              // "it passed" is about the calls; whether the document got where
              // it was going is a different question, and the one a reader is
              // actually asking after a purchase-order run.
              outcome: poRun.issues?.length
                ? "the purchase order was created, but the run could not finish the flow"
                : poRun.exitCode === 0
                  ? "it passed"
                  : "it stopped early",
              // Facts about the run, shown above the bugs and not counted as any.
              notes: poRun.issues,
            }),
          );
        }

        /** An RFP suite run: its failed cases, from the report it filed under its id. */
        const rfpRun = readRfpRun(runId);
        if (rfpRun) {
          const m = rfpRun.model ?? {};
          return res.end(
            sheet(defectsFromRfpRun(rfpRun), {
              runId,
              ts: rfpRun.startedAt,
              request: `RFP event publish: ${(rfpRun.inputs.features ?? (rfpRun.inputs as any).parts ?? []).join(", ")}`,
              companyName: rfpRun.companyName,
              checks: m.summary?.total ?? 0,
              outcome: m.event?.published
                ? m.summary?.failed
                  ? "the event was published, and some cases failed"
                  : "it passed"
                : "the event was not published",
              notes: m.stoppedAt ? [`The publish flow stopped at step ${m.stoppedAt.at}: ${m.stoppedAt.reason}`] : undefined,
            }),
          );
        }

        /**
         * Not an API run — a browser journey.
         *
         * Journeys keep their findings elsewhere (the Oracle writes them per
         * run into the UI suite), so looking only in the API run store meant a
         * journey's "Bug sheet" button fell through to the unscoped sheet: the
         * hand-raised PO list, opened straight after a PR journey. Same
         * question, different drawer to look in.
         */
        const trail = readTrail(runId);
        // A journey that passed files no finding, so this used to render an
        // empty sheet for a run that spent two minutes fighting the product.
        // Its friction — waits, retries, heals, failed background calls — is
        // the sheet for a green run.
        const found = [
          ...summariseFindings().filter((d) => d.runs.includes(runId)),
          ...uiRunDefects(runId),
        ];
        return res.end(
          sheet(found, {
            runId,
            ts: trail?.startedAt,
            request: trail?.flowKey ? `browser journey: ${trail.flowKey}` : undefined,
            companyName: trail?.companyId ? String(trail.companyId) : undefined,
            // No `checks`: a journey has steps, not checks, and the header's
            // "N checks ran" would be the wrong word for what it counted.
            kind: "journey",
            outcome:
              trail == null ? undefined : trail.exitCode === 0 ? "it passed" : "it broke",
          }),
        );
      }
      return res.end(renderBugSheet());
    }

    if (path === "/api/suite-bug-report") {
      const sheet = suiteFile("bug-report.html");
      if (!sheet) {
        res.writeHead(404, { "content-type": "text/plain" });
        return res.end(`No bug-report.html yet — run \`npm run report:bugs\` in ${SUITE_NAME}.`);
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(readFileSync(sheet));
    }

    /**
     * WHICH BUILD OF THE PAGE THIS IS.
     *
     * The static files are sent `no-store`, which stops a browser CACHING
     * them — and does nothing at all for a tab that loaded them an hour ago
     * and has been open ever since. That tab keeps running the JavaScript it
     * started with, so a fix lands on disk, the server serves it, and the
     * reader is still looking at the old page wondering why nothing changed.
     * It has already cost one round trip of "I fixed that" / "no you didn't".
     *
     * The page polls this and reloads itself when the answer changes.
     */
    if (path === "/api/build") {
      const parts = ["index.html", "app.js", "styles.css"].map((name) => {
        try {
          const st = statSync(join(PUBLIC, name));
          return `${name}:${st.mtimeMs}:${st.size}`;
        } catch {
          return `${name}:absent`;
        }
      });
      return json(res, { version: parts.join("|") });
    }

    // ── static files ──
    let file = path === "/" ? "/index.html" : path;
    const full = join(PUBLIC, file);
    if (full.startsWith(PUBLIC) && existsSync(full)) {
      // no-store, because these files carry no version and no validator: with
      // nothing to revalidate against, a browser is free to keep app.js for
      // hours — which is exactly what happened, and left the UI showing old
      // buttons wired to old endpoints while the server had moved on.
      res.writeHead(200, {
        "content-type": MIME[extname(full)] ?? "text/plain",
        "cache-control": "no-store, must-revalidate",
      });
      return res.end(readFileSync(full));
    }
    res.writeHead(404);
    res.end("Not found");
  } catch (err: any) {
    const message = err?.message ?? String(err);
    console.error(`[${req.method} ${req.url}] ${message}`);
    // A streaming endpoint has already sent its headers, and writing them
    // again throws INSIDE the catch — which took the whole process down. That
    // is why a failed run looked like "nothing happens": the server was gone.
    if (res.headersSent) {
      try {
        res.write(`event: fatal\ndata: ${JSON.stringify({ message })}\n\n`);
      } catch {
        /* the socket may already be closed */
      }
      return res.end();
    }
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: message }));
  }
});

/**
 * Last resort.
 *
 * One unhandled rejection used to exit the process, so a single bad run took
 * the UI down with it and every later click failed with "connection refused".
 * Log it and stay up: a dead server is a worse answer than a failed request.
 */
process.on("unhandledRejection", (reason) => {
  console.error(`[unhandled rejection] ${reason instanceof Error ? reason.message : String(reason)}`);
});
process.on("uncaughtException", (err) => {
  console.error(`[uncaught] ${err.message}`);
});

function json(res: any, body: any) {
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

server.listen(PORT, () => {
  // Settle which embedder is really available before anything reads the
  // memory, so the dashboard's stale/fresh verdict is about reality.
  ensureEmbedderReady().then((id) => console.log(`   Embedder: ${id}`)).catch(() => {});
  console.log(`\n🚀 spine.ai — Procol QA platform UI  →  http://localhost:${PORT}`);
  console.log(`   AI provider: ${providerLabel()}\n`);
  // Argus watches from the moment the server is up (22 Dec: its watcher used to start with the first page that polled
  // it, so after a restart with no page open the healing loop's triage sat idle)
  import("./argus/argus.js").then((m) => m.startArgus()).catch((e) => console.warn(`[argus] did not start: ${(e as Error).message}`));
});
