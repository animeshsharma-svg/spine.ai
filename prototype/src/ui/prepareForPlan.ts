/**
 * A typed case that starts from an EXISTING event ("on an event where a vendor has bid, …")
 * compiles to a plan that opens that event by route (open_prepared). Run tests used to hand such
 * a plan to the browser with no event behind it, and the run stopped at step 1 with "the API
 * setup did not build one" (8 of 46 prompts, 22 Oct). This builds the state first, the way the
 * Screens page does, so the plan opens a real event in the state the words ask for.
 */
import type { AuctionStrategy } from "./uiCasePrep.js";
import { buildUiState, type StateShape, type UiState } from "./uiSetup.js";
import { prepFor } from "./uiCasePrep.js";

export interface PlanLike {
  steps?: Array<{ step?: string; args?: Record<string, unknown> }>;
  context?: Record<string, unknown>;
}

/** Which state the words and the plan ask for; null when the plan starts from nothing. */
export function stateForPlan(text: string, plan: PlanLike): { state: UiState; screen: string; technical: boolean; auction?: boolean } | null {
  if (plan.context?.eventGroupUuid) return null; // already built
  // "On a live RFQ, …" compiled to open_event with no title: there is no such event to search for — build one
  // in the state the words name and open it by route instead.
  const opener = plan.steps?.[0];
  if (opener?.step === "open_event" && !opener.args?.title && /\b(live|upcoming|closed|awarded|evaluation|bid|published|existing)\b/i.test(text)) {
    opener.step = "open_prepared";
    opener.args = { screen: /settings|extend|withdraw|reschedule|counter|responses|compare/i.test(text) ? "responses" : "summary" };
  }
  const first = plan.steps?.find((s) => s.step === "open_prepared");
  if (!first) return null;
  const screen = String(first.args?.screen ?? "summary");
  const p = prepFor({ id: "typed", group: "", title: text, setup: "", steps: "", expected: "" });
  const t = text.toLowerCase();
  // A case that places the bid itself (a surrogate bid, Add Bid) starts from a live event with the vendor invited and
  // no bid yet: its "Responses" / "Master QCS" / "the vendor's bid" are what it checks AFTER bidding, not the start
  // state (19 Nov, guided-session sanity FL3 ran on a state whose vendor had already bid, so Add Bid was gone).
  const placesOwnBid = /\bsurrogate (bid|response)|on behalf of the vendor|\badd bid\b|\b(place|enter|submit)s? an? (surrogate )?bid\b/.test(t) && !/\b(has|have) (already )?bid|already (placed|submitted|bid)|second (bid|vendor)|another vendor|two (bids|vendors)|other vendor/.test(t);
  if (placesOwnBid) return { state: "live", screen, technical: /technical|rfp|questionnaire|evaluat/.test(t), ...(p.ok && p.auction ? { auction: p.auction } : {}) };
  if (p.ok && p.prepared && p.state !== "none") return { state: p.state, screen, technical: p.technical, auction: p.auction };
  const state: UiState = /proposal|nfa/.test(t) || screen === "proposal" ? "proposal" : /award|bids? in|has (already )?bid|vendor('s)? bid|master qcs|compare|responses|analytics|counter offer|l1/.test(t) || /master_qcs|responses|analytics/.test(screen) ? "bid" : /closed|history|expired/.test(t) ? "closed" : /draft/.test(t) ? "draft" : "live";
  return { state, screen, technical: /technical|rfp|questionnaire|evaluat/.test(t) };
}

/**
 * STATE POOL (18 Nov 2026, In-Principle Approval: 194 cases in hours, not a day). While on, cases that start from
 * the SAME state and shape share one built project instead of building a fresh one each (the build + waiting for
 * bidding to close is ~5 of a case's ~6 minutes). Only for cases that LOOK — a case that changes the project
 * (raise, approve, publish…) runs with the pool off, so it never leaves a shared project in another state.
 */
type Prepared = { context?: Record<string, unknown>; state?: UiState; why?: string };
type Explicit = { state: UiState; technical?: boolean; auction?: boolean; shape?: StateShape; strategy?: AuctionStrategy };
const pool = new Map<string, Promise<Prepared>>();
let pooling = false;
export function setStatePool(on: boolean): void {
  pooling = on;
  if (!on) pool.clear();
}

/** Build that state through the API and return the context the plan needs (or why not). */
export async function contextForPlan(
  text: string,
  plan: PlanLike,
  companyId: number,
  onLine?: (l: string) => void,
  /** the state the case's own pre-conditions name (a test-case sheet) — used instead of guessing from the words */
  explicit?: Explicit,
): Promise<Prepared> {
  if (!pooling || !explicit) return buildContextForPlan(text, plan, companyId, onLine, explicit);
  const { title: _title, ...shape } = (explicit.shape ?? {}) as StateShape & { title?: string };
  const key = JSON.stringify([companyId, explicit.state, !!explicit.technical, !!explicit.auction, shape, explicit.strategy ?? null]);
  const have = pool.get(key);
  if (have) {
    const r = await have;
    if (r.context) {
      onLine?.(`shared project reused: "${String(r.context.title ?? r.context.eventGroupUuid)}" (${explicit.state}) — this case only looks, so it shares the project built for the cases before it`);
      return r;
    }
  }
  const p = buildContextForPlan(text, plan, companyId, onLine, { ...explicit, shape: { ...shape, title: `QA IPA shared ${explicit.state}` } as StateShape });
  pool.set(key, p);
  const r = await p;
  if (!r.context) pool.delete(key);
  return r;
}

async function buildContextForPlan(
  text: string,
  plan: PlanLike,
  companyId: number,
  onLine?: (l: string) => void,
  explicit?: Explicit,
): Promise<Prepared> {
  const guessed = stateForPlan(text, plan);
  const need = guessed && explicit ? { ...guessed, state: explicit.state, technical: !!explicit.technical, auction: explicit.auction } : guessed;
  if (!need) return {};
  onLine?.(`building a "${need.state}" event through the API${need.state === "bid" || need.state === "closed" ? " (a vendor's bid in)" : ""} — the case starts from an existing event`);
  if (explicit?.strategy) onLine?.(`the auction round carries the case's strategy: ${explicit.strategy.dynamic ? `dynamic time extension (trigger ${explicit.strategy.dynamic.triggerMinutes} min, extend by ${explicit.strategy.dynamic.extendByMinutes} min, top ${explicit.strategy.dynamic.topBids} bids)` : ""}${explicit.strategy.trafficLight ? `${explicit.strategy.dynamic ? "; " : ""}traffic light by ${explicit.strategy.trafficLight.by}` : ""}`);
  const b: any = await buildUiState(companyId, need.state, { technical: need.technical, auction: need.auction, onLine, ...(explicit?.shape ? { shape: explicit.shape } : {}), ...(explicit?.strategy ? { strategy: explicit.strategy } : {}) }).catch((e) => ({ ok: false, why: (e as Error).message }));
  const x = b.ok ? b.context : null;
  if (!x) return { state: need.state, why: `the API could not build the ${need.state} state this case starts from: ${b.why}` };
  onLine?.(`event ready: "${x.title ?? x.eventGroupUuid}" (${need.state})${x.vendorName ? ` · vendor ${x.vendorName}` : ""}`);
  return { state: need.state, context: { state: x.state, eventGroupUuid: x.eventGroupUuid, stageUuid: x.stageUuid, technicalStageUuid: x.technicalStageUuid, proposalUuid: x.made?.proposalUuid, title: x.title, vendorName: x.vendorName, ...(x.otherVendorEmail ? { otherVendorEmail: x.otherVendorEmail, otherVendorName: x.otherVendorName } : {}), vendorEmail: x.vendorEmail, values: x.values, buyerUserId: x.buyerUserId } };
}
