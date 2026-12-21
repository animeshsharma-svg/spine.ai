/**
 * STEP 2 — PROVE THE HAPPY PATH BEFORE WRITING A SINGLE CASE.
 *
 * Each flow on the understanding card (one happy path per feature) becomes a temporary house-format
 * case — title, pre-conditions, steps, expected end state, the settings the PRD's rules name — and runs
 * through the sheet runner exactly as a written case would: the start state built by API, the settings
 * switched and restored, one browser, a framed screenshot per action, the fairness rules. So the sanity
 * step costs nothing new and its verdicts mean what the Test sheets page's verdicts mean.
 *
 * The verdict per flow, in the tester's words:
 *   works          every step ran and the end state held (the runner's Pass)
 *   broken         a step ran and the app did not do what the PRD says (the runner's Fail — already re-read
 *                  by the fairness rules, never a locator timeout or a guessed label)
 *   couldn't reach the automation could not do or build something (Couldn't tell / Not run / Partly
 *                  checked), with the reason and the blockers — a setting that cannot be switched, a
 *                  vendor the company lacks, a step the vocabulary does not have yet
 *
 * Cases written on a broken or unreachable flow are noise, so the session moves on to "cases" only when
 * at least one flow works; the card shows the rest so the user decides what to fix or skip.
 */
import { prdTextOf } from "./intake.js";
import { addSheetCases, type SheetCase } from "../checks/sheetCases.js";
import { runSheetCases, type SheetEvent, type SheetRunCase } from "../checks/sheetRunner.js";
import { advance, updateSession, type Session } from "./store.js";
import { askAndWait, askLater, onAnswer, plural } from "./questions.js";
import type { Flow, Rule, Understanding } from "./understanding.js";

export type FlowVerdict = "works" | "broken" | "couldn't reach";

export interface SanityFlow {
  id: string;
  name: string;
  caseId: string;
  layer: "ui" | "api";
  verdict: FlowVerdict;
  why: string;
  blockers: string[];
  shots: string[];
  steps: SheetRunCase["steps"];
  settings?: SheetRunCase["settings"];
  ms: number;
  /** a broken flow's bug, as the runner wrote it in plain words */
  bug?: { title: string; whatHappened: string; expected: string };
}

export interface SanityResult {
  at: string;
  runId: string;
  sheet: string;
  flows: SanityFlow[];
  tally: Record<FlowVerdict, number>;
}

export type SanityEvent =
  | { type: "line"; line: string }
  | { type: "flow-start"; id: string; name: string; index: number; total: number }
  | { type: "frame"; frame: string }
  | { type: "tester"; id: string; ask: Record<string, unknown> }
  | { type: "flow-done"; flow: SanityFlow }
  | { type: "done"; result: SanityResult }
  | { type: "error"; why: string };

const VENDOR = /\bvendor\b|\bsupplier\b/i;

/** The settings a flow needs: what the PRD's rules name (when the company does not already have it), plus the two DEMO facts every create-and-publish flow needs. */
export function configsFor(flow: Pick<Flow, "feature" | "steps" | "preconditions">, rules: Rule[], s: Session): string {
  const lines: string[] = [];
  const now = (s.env?.snapshot?.settings?.key ?? {}) as Record<string, unknown>;
  for (const r of rules) {
    if (!r.settingKey || (r.feature && flow.feature && r.feature !== flow.feature)) continue;
    // "when X is off the action is hidden" → the flow needs X on; only switch when the company has it off
    const wantsOn = /\b(off|disabled|not enabled)\b/i.test(r.text) && /\b(hidden|not shown|not offered|refused|cannot)\b/i.test(r.text);
    if (wantsOn && now[r.settingKey] === false) lines.push(`${r.settingKey} = On — the PRD says the feature needs it (${r.id})`);
  }
  const text = `${flow.steps.join(" ")} ${flow.preconditions.join(" ")}`.toLowerCase();
  if (/\b(create|publish)\b/.test(text) && !/\bauction\b/.test(text) && now.lock_vendors_addition_in_event_creation === true) lines.push("lock_vendors_addition_in_event_creation = Off — with it On the create screen greys out Invite Vendor and Publish");
  if (/\b(single[- ]stage|create)\b/.test(text) && /\brfq\b/.test(text) && now.default_event_type !== "rfq") lines.push("default_event_type = rfq — the create screen must open with this type selected");
  // a feature the company has off, which the tester asked to switch on for the runs: the gate's reason names the flag
  const feat = ((s.understanding as any)?.features ?? []).find((x: any) => x.id === flow.feature);
  if (feat?.testAnyway) {
    const key = String(feat.off ?? "").match(/"([a-z][a-z0-9]*(?:_[a-z0-9]+)+)"/i)?.[1] ?? String(feat.off ?? "").match(/\b([a-z][a-z0-9]*(?:_[a-z0-9]+)+)\b/i)?.[1];
    if (key && now[key] !== true) lines.push(`${key} = On — you asked to switch the feature "${feat.name}" on for the runs (it is off on this company)`);
  }
  return lines.length ? lines.join("\n") : "None";
}

/** The flows to run: the ones named, else every flow the tester has not left out. */
export function chosenFlows(card: Understanding, flowIds?: string[]): Flow[] {
  const want = flowIds?.length ? new Set(flowIds) : null;
  return card.flows.filter((f) => (want ? want.has(f.id) : !f.skip));
}

/**
 * A FLOW NO BROWSER RUN CAN DO: a developer's script, a signed list handed to the Procol team, an undo file, an ERP
 * record, a server log, a company setting only Procol staff switch. It is not tried in the quick check (it would only
 * come back "couldn't reach") — its cases are written for a person. 3 Dec 2026: 11 of the 32 Direct PO flows.
 */
export const FOR_A_PERSON_FLOW = /\b(procol (team|dev|developer|staff)|developer|dev team|run the (load|undo|script)|undo (file|operation)|signed (list|approved)|sign off|approved-code|code list|load (the|a) (signed|list)|erp\b|sap\b|server log|company configuration|company settings|configure (the )?company)\b/i;
export function forAPerson(f: Pick<Flow, "name" | "role" | "steps" | "preconditions">): boolean {
  return FOR_A_PERSON_FLOW.test(`${f.name} ${f.role} ${f.steps.join(" ")} ${f.preconditions.join(" ")}`);
}

/** the words that say a flow starts on an event that is still being made (not yet published) */
export const STARTS_UNPUBLISHED = /\b(not (yet )?(been )?published|unpublished|configured|draft|before (it is |the )?publish(ing)?|(is|while|still) (creating|configuring|setting up|drafting|building)|being (created|configured|set up|drafted)|create screen)\b/i;
const CREATES_EVENT = /\b(create|creates|new event|single-stage)\b/i;
/**
 * THE STEPS THAT LEAD UP TO A FLOW THAT STARTS ON AN UNPUBLISHED EVENT. Such a flow runs as the continuation of
 * the flows before it, from the nearest one that creates the event — create, then invite, then (this flow) publish
 * — on the create screen itself. Until 24 Nov only the flow directly before was looked at; with "Invite the
 * vendor" between "Create the RFQ" and "Publish", the publish flow fell back to a draft built by API and reopened,
 * and publishing that draft on PROCOL DEMO put every vendor mapped to the product on the event (248), though the
 * screen showed one. Null when the flow starts elsewhere, or nothing before it creates the event.
 */
export function leadIn(card: Pick<Understanding, "flows">, f: Flow, pre: string): { steps: string[]; preconditions: string[]; from: Flow; flows: Flow[] } | null {
  const at = card.flows.findIndex((x) => x.id === f.id);
  const publishes = (x: Flow) => /\bpublish/i.test(x.steps.join(" "));
  // A SURROGATE BID is not a state the set-up can build: its "bid" state is a bid the vendor placed in the portal,
  // so a flow that starts from "the buyer has entered a surrogate bid" found no surrogate bid and failed on the
  // set-up, not on the product (24 Nov). It runs after the flow that enters the surrogate bid, from that flow's start.
  if (/\bsurrogate\b/i.test(pre) && !/\bsurrogate\b/i.test(f.steps.join(" "))) {
    for (let k = at - 1; k >= 0; k--) {
      const c = card.flows[k];
      if (/\bsurrogate\b/i.test(c.steps.join(" "))) return { steps: c.steps, preconditions: c.preconditions, from: c, flows: [c] };
    }
  }
  for (let k = at - 1; k >= 0; k--) {
    const c = card.flows[k];
    if (!CREATES_EVENT.test(`${c.name} ${c.steps.join(" ")}`)) continue;
    // Is the event still unpublished when this flow starts? Its words say so ("not yet published", "is configuring",
    // "draft") — or its place does: it sits in a journey that goes on to publish, before any flow that publishes,
    // and its words do not put it on a later state. (The words alone missed "The buyer is configuring the RFQ".)
    const says = STARTS_UNPUBLISHED.test(pre);
    const later = /\b(live|published|closed|ended|awarded|has (a )?bid|bids? (is|are|was|were)|quoted)\b/i.test(pre);
    const firstPublish = card.flows.findIndex((x, j) => j > k && publishes(x));
    const byPlace = firstPublish >= 0 && at <= firstPublish && !later;
    if (!says && !byPlace) return null;
    // …and of the flows between, only those still on the unpublished event: the chain ends where one publishes
    // (after that the event is live), and a flow about an event with NO vendor does not take the invite along
    const noVendor = /\bno (vendor|participant|supplier)s?\b|without (a |any |an invited )?(vendor|participant|supplier)|\bnot? (been )?invited\b/i.test(`${pre} ${f.name}`);
    const flows: Flow[] = [c];
    for (let j = k + 1; j < at; j++) {
      const x = card.flows[j];
      if (publishes(x)) break;
      if (noVendor && /\b(invite|vendor|participant|supplier)s?\b/i.test(`${x.name} ${x.steps.join(" ")}`)) continue;
      flows.push(x);
    }
    return { steps: flows.flatMap((x) => x.steps), preconditions: c.preconditions, from: c, flows };
  }
  return null;
}

/**
 * ONE JOURNEY, ONE SIGN-IN (15 Dec, Aanya on Home: "it logs in every step and starts from scratch again — make event →
 * add line items to it and make the whole journey"). In the quick check, a run of same-side flows where each one says it
 * "Continues from" the one before (create → line items → participants → schedule → publish) becomes ONE case: one
 * browser, one sign-in, one event, each flow's own steps once, in order. Flows on the other side (a vendor), or that
 * start somewhere else (a refusal, a greyed-out button), stay cases of their own.
 */
const sideOf = (f: Flow) => (VENDOR.test(f.role) && !/\bbuyer\b/i.test(f.role) ? `vendor:${f.role.toLowerCase().replace(/\s+/g, " ").trim()}` : "buyer");
const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
function continuesFrom(card: Pick<Understanding, "flows">, f: Flow, prev: Flow): boolean {
  if (sideOf(f) !== sideOf(prev) || f.layer === "api" || prev.layer === "api") return false;
  const said = f.preconditions.map((p) => /^\s*continues from:?\s*(.+?)\.?\s*$/i.exec(p)?.[1]).find(Boolean);
  if (said) return norm(said) === norm(prev.name);
  const lead = leadIn(card, f, f.preconditions.join(" "));
  return !!lead && lead.flows[lead.flows.length - 1]?.id === prev.id;
}
export function journeysOf(card: Pick<Understanding, "flows">, flows: Flow[]): Flow[][] {
  const out: Flow[][] = [];
  for (const f of flows) {
    const cur = out[out.length - 1];
    if (cur && continuesFrom(card, f, cur[cur.length - 1])) cur.push(f);
    else out.push([f]);
  }
  return out;
}
/** Which member of a journey a run stopped in: the one whose own steps share most words with the step that failed. */
function stoppedIn(members: Flow[], r: SheetRunCase): number {
  const bad = r.steps.find((x) => x.outcome === "failed") ?? r.steps.find((x) => x.outcome === "not reached");
  if (!bad) return r.status === "Pass" ? -1 : 0;
  const words = new Set(norm(`${bad.words} ${bad.detail ?? ""}`).split(" ").filter((w) => w.length > 3));
  let best = 0, score = -1;
  members.forEach((m, i) => {
    const mine = new Set(norm(`${m.name} ${m.steps.join(" ")}`).split(" ").filter((w) => w.length > 3));
    let n = 0; for (const w of words) if (mine.has(w)) n++;
    if (n > score) { best = i; score = n; }
  });
  return best;
}

/** One temporary case per flow, in the house format the sheet runner reads. */
export function flowsAsCases(s: Session, card: Understanding, flowIds?: string[]): SheetCase[] {
  const sheet = `session-${s.id}`;
  const flows = chosenFlows(card, flowIds);
  return flows.map((f, i) => {
    const feature = card.features.find((x) => x.id === f.feature);
    const vendorSide = VENDOR.test(f.role) && !/\bbuyer\b/i.test(f.role);
    let steps = f.steps;
    let preList = f.preconditions;
    // A flow that starts from the unpublished event an earlier flow builds ("configured … not yet published")
    // cannot start from a draft the API builds: a draft's schedule and publish live on the create screen the
    // earlier flow is on. So it runs as a continuation: the earlier flow's steps first, then its own (12 Nov, FL2).
    const lead = leadIn(card, f, preList.join(" "));
    if (lead) {
      steps = [...lead.steps, ...f.steps];
      preList = lead.preconditions;
    }
    // The feature the PRD is about goes into the pre-conditions (17 Nov): the sheet prep reads them for the start
    // state's kind and strategy — "Traffic Light Auction with Dynamic Time Extension" builds a live traffic-light
    // auction round with the extension on, not a plain RFQ (sanity FL2–FL4 ran on an RFQ and could not reach the zones)
    const about = card.title ? `This flow is part of "${card.title}". ` : "";
    // the PRD's own test data (its product, quantity, location, vendors) travels with every flow case (17 Nov): the
    // sheet prep reads it for the event's shape — the API-built event is then on the product the words name
    const prdText = (() => { try { return prdTextOf(s) ?? ""; } catch { return ""; } })();
    const dataLines = prdText.split(/\n+/).map((l) => l.trim()).filter((l) => /test data|\bproduct\b|quantity|delivery location|\bvendors?\b.*@/i.test(l)).slice(0, 4);
    const testData = dataLines.join(" ").slice(0, 700) || "-";
    const pre = about + (preList.length ? preList.map((p) => p.replace(/\.?$/, ".")).join(" ") : "The buyer can create events.");
    return {
      id: `SAN-${String(i + 1).padStart(3, "0")}`,
      sheet,
      module: card.module,
      scenario: feature?.name ?? f.name,
      title: f.name,
      role: f.role || (vendorSide ? "Vendor" : "Buyer"),
      portal: vendorSide ? "Supplier portal" : f.layer === "api" ? "API" : "Buyer portal",
      preconditions: pre,
      configs: configsFor({ ...f, steps, preconditions: preList }, card.rules, s),
      testData,
      steps,
      expected: f.endState || "The flow completes as the PRD describes.",
      priority: "P1",
      testType: "Happy path",
      status: "",
      reference: `flow ${f.id} of the PRD "${card.title}"`,
      layer: f.layer === "api" ? "api" : "ui",
    };
  });
}

function blockersOf(why: string): string[] {
  const out: string[] = [];
  const m = why.match(/Blocked: it needs ([^.]+)\./i);
  if (m) out.push(`needs ${m[1].trim()} on the test company`);
  if (/no QA test vendor/i.test(why)) out.push("the company has no QA test vendor to invite");
  if (/could not be built|does not build/i.test(why)) out.push("the start state could not be built by API");
  if (/no step yet for: ([^.]+)/i.test(why)) out.push(`the automation has no step yet for: ${why.match(/no step yet for: ([^.]+)/i)![1].trim()}`);
  if (/could not do step \d+ \(([^)]+)\)/i.test(why)) out.push(`the automation could not do: ${why.match(/could not do step \d+ \(([^)]+)\)/i)![1].trim()}`);
  if (/setting could not be switched|cannot be switched/i.test(why)) out.push("a company setting could not be switched for the flow");
  return out;
}

const verdictOf = (c: SheetRunCase): FlowVerdict => (c.status === "Pass" ? "works" : c.status === "Fail" ? "broken" : "couldn't reach");

/** Run the chosen flows (all when none are named). Streams the sheet runner's events as flow events. */
/** `opts.askPerFlow: false` — the caller asks one question about all the flows that did not work, instead of one per flow; `opts.quick` — each flow is tried once, without the automation's own repairs (the home screen's guide). */
export async function runSanity(s: Session, flowIds: string[] | undefined, emit: (e: SanityEvent) => void, opts: { askPerFlow?: boolean; quick?: boolean } = {}): Promise<Session> {
  const card = s.understanding as unknown as Understanding | undefined;
  if (!card?.flows?.length) { emit({ type: "error", why: "There are no flows to run: read the requirement first (the understanding card lists the happy flows)." }); return s; }
  if (!s.env) { emit({ type: "error", why: "Choose the environment first: the flows run on its company and its QA vendors." }); return s; }
  if (s.env.kind !== "uat") { emit({ type: "error", why: `The sanity run needs a company on Procol's UAT (the start states are built from its database); ${s.env.companyName ?? s.env.url} is a ${s.env.kind} account, which the runners cannot build states on yet.` }); return s; }
  const person = chosenFlows(card, flowIds).filter(forAPerson);
  if (person.length) {
    emit({ type: "line", line: `${person.length === 1 ? "One flow is" : `${person.length} flows are`} for a person, not a browser run (a developer's script, a signed list, the ERP, a company setting): ${person.map((f) => `“${f.name}”`).join(", ")}. Not tried; their cases are written for a person.` });
    flowIds = chosenFlows(card, flowIds).filter((f) => !forAPerson(f)).map((f) => f.id);
  }
  const cases = flowsAsCases(s, card, flowIds);
  if (!cases.length) { emit({ type: "error", why: flowIds?.length ? "None of the chosen flow ids is on the card." : "Every flow was left out when you answered “which flows should I test?”; reopen the requirement step to pick some." }); return s; }
  const chosen0 = chosenFlows(card, flowIds);
  const byCase = new Map(cases.map((c, i) => [c.id, chosen0[i]]));
  const members = new Map<string, Flow[]>();
  if (opts.quick) {
    const journeys = journeysOf(card, chosen0);
    const merged: SheetCase[] = [];
    for (const j of journeys) {
      const first = cases[chosen0.indexOf(j[0])];
      if (j.length === 1) { merged.push(first); continue; }
      const parts = j.map((f) => cases[chosen0.indexOf(f)]);
      const configs = [...new Set(parts.flatMap((c) => String(c.configs ?? "").split(/\n+/)).map((x) => x.trim()).filter((x) => x && x !== "-"))].join("\n") || "-";
      merged.push({ ...first, title: `Journey: ${j.map((f) => f.name).join(" → ")}`.slice(0, 240), steps: j.flatMap((f) => f.steps), configs, expected: j[j.length - 1].endState || first.expected, reference: `flows ${j.map((f) => f.id).join(", ")} of the PRD "${card.title}", as one journey` });
      members.set(first.id, j);
      emit({ type: "line", line: `One journey, one sign-in: ${j.map((f) => `“${f.name}”`).join(" → ")} — on the same event, each part once.` });
    }
    cases.splice(0, cases.length, ...merged);
  }
  const chosen = chosen0;
  const company = s.env.companyName ?? `company ${s.env.companyId}`;
  // a company with no QA test vendor cannot prove a flow that invites one: ask before holding the browser
  // Only a flow that INVITES a vendor to an event needs a QA vendor; a flow that merely names one (the vendor typed on a
  // PO form, a vendor's product code) does not (3 Dec 2026: every Direct PO flow was held for a vendor nobody needed).
  const inviting = chosen.filter((f) => /\binvit(e|es|ed|ing)\b/i.test(`${f.steps.join(" ")} ${f.preconditions.join(" ")}`) && /\b(vendor|supplier|participant)s?\b/i.test(`${f.steps.join(" ")} ${f.preconditions.join(" ")}`));
  if (inviting.length && (s.env.snapshot?.vendors?.count ?? 0) === 0) {
    const a = await askAndWait(s, {
      step: "sanity", source: "sanity", kind: "one",
      text: `${company} has no QA test vendor, and ${inviting.length === chosen.length ? (chosen.length === 1 ? "the flow" : "every flow") : plural(inviting.length, "flow")} invites one. What should I do?`,
      why: "Without a QA vendor the invite step cannot be done, so those flows will come back “couldn't reach”.",
      options: [
        { value: "run", label: "Run anyway", means: "The flows without an invite are proved; the others stop at the invite step." },
        { value: "stop", label: "Stop, I'll add a QA vendor first", means: "Nothing runs; come back to this step when the company has one." },
      ],
      suggested: "run",
    }, 90_000);
    // no answer in time = run: the flows without an invite still get their check, and the others say why they stopped
    if (a.answer !== null && /^stop/i.test(a.answer)) { emit({ type: "error", why: `Stopped before the run: ${company} has no QA test vendor. Add one (invite + vendor sign-up on UAT) and run the sanity step again.` }); return s; }
    emit({ type: "line", line: `Running anyway; the ${inviting.length === 1 ? "flow" : `${inviting.length} flows`} that invite a vendor will stop at the invite, since ${company} has no QA vendor.` });
  }
  // kept in the sheet store so the run has a report on the Test sheets page too
  addSheetCases(cases.map(({ sheet: _sheet, ...c }) => c), cases[0].sheet);
  emit({ type: "line", line: `${cases.length} happy flow(s) to prove on ${s.env.companyName ?? s.env.companyId}, one at a time${cases.some((c) => /\b(event|rfq|auction|bid)\b/i.test(`${c.title} ${c.preconditions}`)) ? ", an event flow on a fresh event built by API" : ""}.` });
  const flows: SanityFlow[] = [];
  const t0 = Date.now();
  const run = await runSheetCases(cases, {
    companyId: s.env.companyId,
    sheet: cases[0].sheet,
    headed: false,
    repair: opts.quick ? "light" : true,
    // quick: the flow is tried as written. The careful reading of a case holds the WHOLE case back when one of its
    // checks cannot be made here (24 Nov: "Send a counter offer" was not run at all because its last line mentions an
    // e-mail and the run has no mailbox); a flow tried once should do what it can and say what it could not check.
    ...(opts.quick ? { understand: false } : {}),
    emit: (e: SheetEvent) => {
      if (e.type === "case-start") { const f = byCase.get(e.id); emit({ type: "flow-start", id: f?.id ?? e.id, name: f?.name ?? e.title, index: chosen.indexOf(f!) + 1 || e.index, total: chosen.length }); }
      else if (e.type === "line") emit({ type: "line", line: e.line });
      else if (e.type === "frame") emit({ type: "frame", frame: e.frame });
      else if (e.type === "tester") emit(e);
      else if (e.type === "block") emit(e as any);
      else if (e.type === "case-done") {
        const r = e.result;
        const f = byCase.get(r.id);
        const base = (x: Flow | undefined): SanityFlow => ({ id: x?.id ?? r.id, name: x?.name ?? r.title, caseId: r.id, layer: r.layer, verdict: verdictOf(r), why: r.why, blockers: blockersOf(r.why), shots: (r.shots ?? []).map((y: any) => y.file ?? String(y)), steps: r.steps, settings: r.settings, ms: r.ms, ...(r.bug ? { bug: { title: r.bug.title, whatHappened: r.bug.whatHappened, expected: r.bug.expected } } : {}) });
        const j = members.get(r.id);
        // a journey: the parts before the one it stopped in worked, that one gets the run's verdict, the rest were not reached
        const out: SanityFlow[] = !j ? [base(f)] : (() => {
          const k = stoppedIn(j, r);
          return j.map((m, i) => {
            const fl = base(m);
            if (k < 0 || i < k) return { ...fl, verdict: "works" as FlowVerdict, why: `Done as part of the journey (one sign-in, one event).`, blockers: [], bug: undefined };
            if (i === k) return fl;
            return { ...fl, verdict: "couldn't reach" as FlowVerdict, why: `Not reached: the journey stopped at “${j[k].name}”.`, blockers: [], bug: undefined, shots: [] };
          });
        })();
        for (const flow of out) {
          flows.push(flow);
          emit({ type: "flow-done", flow });
          if (opts.askPerFlow !== false) askAboutVerdict(s, flow);
        }
      }
    },
  });
  const tally: Record<FlowVerdict, number> = { works: 0, broken: 0, "couldn't reach": 0 };
  for (const f of flows) tally[f.verdict]++;
  const result: SanityResult = { at: new Date().toISOString(), runId: run.id, sheet: cases[0].sheet, flows, tally };
  updateSession(s, (f) => { f.sanity = result as unknown as Record<string, unknown>; });
  emit({ type: "line", line: `Sanity done in ${Math.round((Date.now() - t0) / 60_000)} min: ${tally.works} work, ${tally.broken} broken, ${tally["couldn't reach"]} could not be reached.` });
  emit({ type: "done", result });
  if (tally.works > 0) advance(s, "sanity");
  else emit({ type: "line", line: "No flow worked yet, so the session stays on this step: fix what blocked them, or go on to the cases knowing they rest on an unproven path." });
  return s;
}

/** The user chooses to write cases anyway (a broken flow is itself worth cases). */
export function acceptSanity(s: Session): Session {
  return advance(s, "sanity");
}

/**
 * A flow that did not work makes the platform ask what to do with it, without holding the run:
 * a flow it could not reach (skip it, try again later, or write cases anyway) and a broken one
 * (cases are worth writing: the bug is already there; or leave it out).
 */
function askAboutVerdict(s: Session, flow: SanityFlow): void {
  if (flow.verdict === "works") return;
  const because = flow.blockers.length ? flow.blockers.join("; ") : flow.why.replace(/\s+/g, " ").slice(0, 200);
  if (flow.verdict === "couldn't reach") {
    askLater(s, {
      step: "sanity", source: "sanity", kind: "one",
      text: `I couldn't get through the flow “${flow.name}”. What should I do with it?`,
      why: `What stopped me: ${because}.`,
      options: [
        { value: "again", label: "I'll fix that, try it again", means: "The flow stays in; run the sanity step again when it is fixed." },
        { value: "cases", label: "Write cases for it anyway", means: "Its cases are written and marked as resting on a flow the run could not prove." },
        { value: "skip", label: "Leave it out", means: "No cases for this flow." },
      ],
      suggested: "again",
      ref: { flowId: flow.id },
    });
  } else {
    askLater(s, {
      step: "sanity", source: "sanity", kind: "one",
      text: `The flow “${flow.name}” is broken: the app did not do what the PRD says. Should I still write cases for it?`,
      why: `What went wrong: ${because}.`,
      options: [
        { value: "cases", label: "Yes, write them", means: "The cases will catch the same break every run until it is fixed." },
        { value: "skip", label: "Leave it out", means: "No cases for this flow." },
      ],
      suggested: "cases",
      ref: { flowId: flow.id },
    });
  }
}

onAnswer("sanity", (s, q) => {
  const id = q.ref?.flowId;
  if (!id) return;
  if (q.skipped) return "Skipped: the flow stays in, unproven.";
  const a = (q.answer ?? "").toLowerCase();
  const pick = /^(skip|leave)/.test(a) ? "skip" : /^(cases|yes|write)/.test(a) ? "cases" : /^(again|i'll fix|try)/.test(a) ? "again" : null;
  if (!pick) return `I couldn't read “${q.answer}” as one of the choices; nothing changed.`;
  let name = id;
  updateSession(s, (f) => {
    const c = f.understanding as unknown as Understanding | undefined; const fl = c?.flows.find((x) => x.id === id); if (!fl) return;
    name = fl.name;
    fl.skip = pick === "skip"; fl.unproven = pick === "cases";
  });
  return pick === "skip" ? `“${name}” is left out: no cases for it.` : pick === "cases" ? `Cases will be written for “${name}”, marked as resting on a flow the sanity run could not prove.` : `“${name}” stays in; run the sanity step again when it is fixed.`;
});
