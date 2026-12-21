/**
 * A BUILD-YOUR-OWN-FLOW CASE, THROUGH THE API (Aanya, 15 Dec 2026: "why no api?" … "i want to run api automation
 * for this").
 *
 * Every flow saved from the regression page (FLOW-…, sheet your-own-flows) is a browser case. Its twin FLOW-…-API
 * walks the same flow through Procol's API with the event journey (eventJourney.ts): the same PR and number of its
 * lines, the same real vendors invited by name, the same bidders at the same prices, the window closed, the award to
 * L1. Each request is saved with the run, so the session's Requests tab lists it and Postman can replay it.
 *
 * The award goes to the vendor that bid first (eventJourney's award steps), so the L1 vendor bids first here.
 * The PO is not made through the API yet (the P2P collection that did it is not on this machine): a flow asking
 * for one passes on what it checks (its Expected says the PO is not checked through the API), and says so.
 */
import { openClientContext } from "../executor.js";
import { providerLabel } from "../ai/llm.js";
import { newRunId, saveRun } from "../runStore.js";
import { journeyPlan, stepsFor, type JourneyStepRecord } from "./journeyModel.js";
import { runEventJourney } from "./eventJourney.js";
import { pickPrLines } from "./apiPlanRunner.js";
import { addSheetCases, sheetCases, type SheetCase } from "./sheetCases.js";

export const FLOW_SHEET = "your-own-flows";
export const API_SUFFIX = "-API";

export const isFlowApiCase = (c: { id: string }) => /^FLOW-.+-API$/i.test(c.id);
export const isFlowUiCase = (c: { id: string; sheet?: string }) => /^FLOW-/i.test(c.id) && !isFlowApiCase(c) && (!c.sheet || c.sheet === FLOW_SHEET);

export interface FlowSpec {
  prNo?: string;
  lines: number;
  qty?: number;
  invite: string[];
  bidders: Array<{ name: string; price: number }>;
  award: boolean;
  po: boolean;
}

/** What the flow asks for, read back from the browser case's own words (public/regression.js flowCase). */
export function flowSpec(c: Pick<SheetCase, "steps" | "testData" | "realVendors" | "preconditions">): FlowSpec {
  const text = c.steps.join("\n");
  const prNo = text.match(/Find PR "([^"]+)"/)?.[1] ?? c.preconditions?.match(/\bPR (\S+) on\b/)?.[1];
  const lines = Number(text.match(/tick (\d+) of its open line/)?.[1] ?? text.match(/Tick (\d+) open material PR line/)?.[1] ?? text.match(/Add (\d+) lines?:/)?.[1] ?? 1);
  const qty = Number(text.match(/quantity (\d+(?:\.\d+)?) each/)?.[1]) || undefined;
  const bidders: FlowSpec["bidders"] = [];
  for (const m of text.matchAll(/Log in to the vendor portal as (.+?), open the event and quote (\d+(?:\.\d+)?) per unit/g)) bidders.push({ name: m[1].trim(), price: Number(m[2]) });
  if (!bidders.length) for (const m of String(c.testData ?? "").matchAll(/([^;:]+): (\d+(?:\.\d+)?) per unit/g)) bidders.push({ name: m[1].trim(), price: Number(m[2]) });
  const named = text.match(/Search and add by name: ([^.]+)\. Do not press/)?.[1];
  const invite = c.realVendors?.length ? c.realVendors : named ? named.split(/,\s*/).map((s) => s.trim()).filter(Boolean) : bidders.map((b) => b.name);
  return { prNo, lines: Math.max(1, lines), qty, invite, bidders, award: /Award the whole quantity/i.test(text), po: /generate the PO/i.test(text) };
}

/** The API twin of a flow's browser case: same flow, its own id, layer "api". */
export function flowApiTwin(ui: SheetCase): SheetCase {
  const f = flowSpec(ui);
  const l1 = [...f.bidders].sort((a, b) => a.price - b.price)[0];
  const steps = [
    "Sign in as the buyer through the API (the client's web-console session)",
    f.prNo ? `Create a draft event from PR ${f.prNo}'s ${f.lines} open line${f.lines === 1 ? "" : "s"} (POST /event_groups with each PR line linked)` : `Create a draft event with ${f.lines} line${f.lines === 1 ? "" : "s"}${f.qty ? `, quantity ${f.qty} each` : ""}`,
    "Add the RFQ pricing round with the RFQ template",
    `Invite by name: ${f.invite.join(", ")}; publish`,
    ...[...f.bidders].sort((a, b) => a.price - b.price).map((b) => `${b.name} signs in through the vendor API and bids ${b.price} per unit on every line; submits`),
    ...(f.award ? ["Wait for bidding to close", `Open the award proposal, award the whole quantity of every line to the L1 vendor${l1 ? ` (${l1.name} at ${l1.price})` : ""}, check the approval workflow, submit`] : []),
    ...(f.po ? ["The PO is not made through the API yet — the browser case covers it"] : []),
  ];
  const exp = [
    `The event is published with ${f.invite.join(", ")} invited`,
    ...(f.bidders.length ? [`each bid is accepted (${f.bidders.map((b) => `${b.name} ${b.price}`).join(", ")})`] : []),
    ...(f.award && l1 ? [`the award proposal gives ${l1.name} the whole quantity at ${l1.price} and is submitted`] : []),
  ];
  return {
    ...ui,
    id: `${ui.id}${API_SUFFIX}`,
    title: `${ui.title.replace(/^Own flow:/, "Own flow (API):")}`,
    portal: "API",
    layer: "api",
    steps,
    expected: `${exp.join("; ")}.${f.po ? " The PO is not checked through the API." : ""}`,
    status: "Not Run",
  };
}

export interface FlowApiResult {
  status: "Pass" | "Fail" | "Partly checked" | "Not run" | "Couldn't tell";
  why: string;
  steps: Array<{ n: number; words: string; outcome: "done" | "failed" | "not reached" | "checked"; detail?: string }>;
  runId?: string;
  failed?: JourneyStepRecord;
  ms: number;
}

/** Walk the flow through the API. Never throws: every failure is a verdict with its reason. */
export async function runFlowApi(c: SheetCase, companyId: number, line: (l: string) => void, onStep?: (st: JourneyStepRecord) => void): Promise<FlowApiResult> {
  const t0 = Date.now();
  // the twin's steps are API words (flowApiTwin); a browser flow case is read from its own words
  const spec: FlowSpec = isFlowApiCase(c) ? flowSpecFromTwin(c) : flowSpec(c);
  if (!spec.bidders.length && spec.award) return { status: "Not run", why: "The flow names no vendor to bid, so there is nothing to award.", steps: [], ms: 0 };
  let client: any;
  try {
    client = await openClientContext(companyId);
  } catch (e) {
    return { status: "Not run", why: `Could not sign in to Procol's API: ${(e as Error).message.split("\n")[0].slice(0, 200)}`, steps: [], ms: Date.now() - t0 };
  }
  try {
    let fromPr: any;
    let swapped = "";
    if (spec.prNo) {
      line(`Reading PR ${spec.prNo}'s open lines…`);
      let got = await pickPrLines(client.ctx.buyerApi, spec.lines, spec.prNo);
      // the flow's PR used up by earlier runs (15 Dec: PR 0260000042 down to one service line): the nearest that
      // fits — another open PR with that many lines — and the verdict says so (guess first, then ask)
      // nearest first: the same PR with the lines it still has (its vendors stay mapped to its products)
      for (let k = spec.lines - 1; "why" in got && k >= 1; k--) {
        const fewer = await pickPrLines(client.ctx.buyerApi, k, spec.prNo);
        if (!("why" in fewer)) {
          swapped = `PR ${spec.prNo} has only ${k} open line${k === 1 ? "" : "s"} left (earlier runs used the rest), so the event has ${k} instead of ${spec.lines}.`;
          line(swapped);
          got = fewer;
        }
      }
      if ("why" in got) {
        const other = await pickPrLines(client.ctx.buyerApi, spec.lines);
        if (!("why" in other)) {
          swapped = `PR ${spec.prNo} could not be used (${got.why}), so PR ${other.prNo ?? other.prUuid} was used instead.`;
          line(swapped);
          got = other;
        }
      }
      if ("why" in got) {
        // NO PR FITS: a STANDALONE event with the flow's lines, vendors and prices (Aanya, 15 Dec: "I asked to make a
        // standalone event") — the run goes on and says so, instead of stopping at "Not run"
        swapped = `PR ${spec.prNo} could not be used (${got.why}) and no other open PR has ${spec.lines} line${spec.lines === 1 ? "" : "s"} left, so a standalone event with ${spec.lines} line${spec.lines === 1 ? "" : "s"} was made instead (no PR).`;
        line(swapped);
      } else {
        fromPr = got;
        line(`PR ${spec.prNo}: ${got.lines.map((l) => `${l.name} (${l.qty} ${l.unit} open)`).join("; ")}.`);
      }
    }
    // L1 bids first: the award goes to the first bidder (eventJourney's award steps)
    const order = [...spec.bidders].sort((a, b) => a.price - b.price);
    const plan = journeyPlan(["events.rfq_only"], { bidders: Math.max(1, order.length) });
    if (!spec.award) {
      plan.reach = "bid";
      plan.steps = stepsFor(plan.stages, plan.features, "bid");
    }
    const walked = await runEventJourney(client, plan, {
      // the window only has to outlast the bids: ~12 s per bidder (sign in, open, price, submit) after the round
      // opens, plus slack. A fixed 150 s left the run idle ~2.5 min after both bids were in (15 Dec)
      stageSeconds: Math.max(45, 30 + 15 * order.length),
      buildVariationsEvent: false,
      eventVendors: true,
      namedVendors: { invite: spec.invite, bidders: order.map((b) => b.name) },
      bidPrices: order.map((b) => b.price),
      ...(fromPr ? { fromPr } : { lineItemCount: spec.lines, ...(spec.qty ? { quantity: spec.qty } : {}) }),
      title: `spine-API-flow-${c.id.replace(/-API$/i, "")}`,
      onStep: (st) => {
        line(`${st.verdict === "worked" ? "✓" : st.verdict === "not-run" ? "–" : "✗"} ${st.n}. ${st.title} — ${st.actual}`);
        onStep?.(st);
      },
      onLine: (l) => line(l),
    });
    const journey = walked.journey;
    const runId = newRunId();
    try {
      saveRun({
        id: runId,
        ts: new Date().toISOString(),
        request: `own flow (API): ${c.title}`,
        companyId,
        companyName: client.companyName ?? null,
        provider: providerLabel(),
        durationMs: Date.now() - t0,
        report: undefined,
        events: [],
        flowResults: [],
        validationResults: [],
        checkResults: [],
        journey,
      } as any);
    } catch (e) {
      line(`The run could not be saved: ${(e as Error).message}`);
    }
    const steps = journey.steps.map((s) => ({
      n: s.n,
      words: `${s.title}${s.call ? ` — ${s.call.method} ${s.call.path}` : ""}`,
      outcome: (s.verdict === "worked" ? "done" : s.verdict === "not-run" ? "not reached" : "failed") as FlowApiResult["steps"][number]["outcome"],
      detail: s.verdict === "not-run" ? s.reason ?? s.actual : s.actual,
    }));
    const bad = journey.steps.find((s) => s.verdict !== "worked" && s.verdict !== "not-run");
    const notRun = journey.steps.filter((s) => s.verdict === "not-run");
    const said = swapped ? ` ${swapped}` : "";
    if (bad) return { status: "Fail", why: `Step ${bad.n} (${bad.title}) ${bad.status ? `came back ${bad.status}` : "did not work"}: ${bad.message ?? bad.actual}${said}`, steps, runId, failed: bad, ms: Date.now() - t0 };
    if (notRun.length) return { status: "Couldn't tell", why: `${notRun.length} step${notRun.length === 1 ? "" : "s"} did not run — first: ${notRun[0].title} (${notRun[0].reason ?? notRun[0].actual}).${said}`, steps, runId, ms: Date.now() - t0 };
    const did = `All ${journey.steps.length} API steps worked.${said}`.replace(/\.\.$/, ".").replace(/\.$/, "");
    // 15 Dec (Aanya: "why 0 passed and 1 partly checked, I want passed"): the API case's own Expected says the PO is
    // not checked through the API — every step it promises worked, so it passes; the PO is the browser case's part.
    return { status: "Pass", why: spec.po ? `${did}. The PO is the browser case's part (not made through the API yet).` : did, steps, runId, ms: Date.now() - t0 };
  } catch (e) {
    return { status: "Couldn't tell", why: `The API run stopped: ${(e as Error).message.split("\n")[0].slice(0, 200)}`, steps: [], ms: Date.now() - t0 };
  } finally {
    await Promise.resolve(client?.dispose?.()).catch(() => {});
  }
}

/** The twin keeps the flow's vendors, PR and prices in its own fields (realVendors, flowPr, testData, preconditions). */
export function flowSpecFromTwin(c: Pick<SheetCase, "steps" | "testData" | "realVendors">): FlowSpec {
  const text = c.steps.join("\n");
  const bidders: FlowSpec["bidders"] = [];
  for (const m of text.matchAll(/^(.+?) signs in through the vendor API and bids (\d+(?:\.\d+)?) per unit/gm)) bidders.push({ name: m[1].trim(), price: Number(m[2]) });
  if (!bidders.length) for (const m of String(c.testData ?? "").matchAll(/([^;:]+): (\d+(?:\.\d+)?) per unit/g)) bidders.push({ name: m[1].trim(), price: Number(m[2]) });
  return {
    prNo: text.match(/from PR (\S+?)'s/)?.[1],
    lines: Number(text.match(/(\d+) open line/)?.[1] ?? text.match(/with (\d+) lines?/)?.[1] ?? 1),
    qty: Number(text.match(/quantity (\d+(?:\.\d+)?) each/)?.[1]) || undefined,
    invite: c.realVendors?.length ? c.realVendors : text.match(/Invite by name: ([^;]+);/)?.[1]?.split(/,\s*/) ?? [],
    bidders,
    award: /award the whole quantity/i.test(text),
    po: /The PO is not made through the API/i.test(text),
  };
}

/**
 * Every saved own flow has its API twin in the same sheet: made when the flow is saved (routes/sheets.ts), and for
 * flows saved before 15 Dec the first time the suite is read. Returns how many were added.
 */
export function ensureFlowApiTwins(): number {
  const flows = sheetCases(FLOW_SHEET);
  const have = new Set(flows.map((c) => c.id.toUpperCase()));
  const missing = flows.filter((c) => isFlowUiCase(c) && !have.has(`${c.id}${API_SUFFIX}`.toUpperCase()));
  if (!missing.length) return 0;
  addSheetCases(missing.map((c) => { const { sheet: _s, ...t } = flowApiTwin(c); return t; }), FLOW_SHEET);
  return missing.length;
}
