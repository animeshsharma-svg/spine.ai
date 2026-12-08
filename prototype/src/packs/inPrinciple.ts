/**
 * FEATURE PACK — In-Principle Approval & Price Recovery (RFQ 2), Amity University (UAT 55379).
 *
 * The flow under test: after an RFQ closes, the buyer submits it for In-Principle Approval at its L1 value; while
 * the approval waits, RFQ 1 is locked and awarding is blocked; full approval creates "RFQ 2" (price recovery) as a
 * draft with RFQ 1's line items and vendors; the buyer publishes RFQ 2, the vendors quote again and the screen shows
 * the price recovered against the approved value. A rejection needs a reason; after it the project stays active and
 * a new attempt can be raised; the initiator can recall a waiting request.
 *
 * Runs as Amity's named QA buyer (Procol Support), who is also the one approver of the real team workflow that
 * applies to a small laptop purchase ("It hardware/software b", under ₹10,000) — the pack refuses to raise an approval
 * that would go to anyone else. Vendors are Amity's QA_Platform test vendors. Every project is titled "QA IPA …".
 * No company setting, template or workflow is changed; QA workflows on Amity are never created.
 */
import { PackNotRun, registerPack, type FeatureCase, type PackCtx } from "./core.js";
import { approvalsHistory, buildEvent, closeRound, dbQuery, draftLots, editLineItem, editTerms, extendSubmission, nowSec, pendingApprovals, readEvent, readRanks, sleep, startAwarding, stageClock, vendorQuote, vendorSession, withdrawEvent, type Built } from "./procol.js";
import { encodeId } from "../checks/procolIds.js";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { PROCOL_TEST } from "../executor.js";

const imp = (rel: string) => import(pathToFileURL(join(PROCOL_TEST, "src", rel)).href);
const AMITY = 55379;
/** "Laptop MJVG2HN/A MacBook Air 13-inch Core i5…" — the IT team's product, so the small-value IT workflow applies */
const LAPTOP = { productUuid: encodeId(661835), productQualityUuid: encodeId(669280) };
const SAFE_FLOW = /it hardware\/software/i;
const V = ["QA vendor A", "QA vendor B"];

let n = 0;
const id = () => `IPA-API-${String(++n).padStart(3, "0")}`;

interface IpaReq { id: number; uuid: string; status: number; currentStep: number }
async function requestOf(egId: number): Promise<IpaReq | null> {
  const rows = await dbQuery(
    `select ar.id, ar.status, ar.current_step from approval_requests ar join approval_flows f on f.id = ar.approval_flow_id join approvals a on a.id = f.approval_id
      where ar.resource_type = 'EventGroup' and ar.resource_id = $1 and a.key_attribute = 'in_principle_approval' order by ar.id desc limit 1`,
    [egId],
  );
  const r = rows[0];
  return r ? { id: Number(r.id), uuid: encodeId(Number(r.id)), status: Number(r.status), currentStep: Number(r.current_step) } : null;
}
// approval_requests.status as the app stores it (in_active 0, pending 1, completed 2, rejected 3, expired 4, withdrawn 5, modified 6, superseded 7)
const STATUS: Record<number, string> = { 0: "inactive", 1: "waiting", 2: "approved", 3: "rejected", 4: "expired", 5: "withdrawn", 6: "modified", 7: "superseded" };
const statusWord = (s: number | undefined) => (s === undefined ? "none" : STATUS[s] ?? `status ${s}`);

/** The submit pop-up's preview: eligible or not, the value, the L1 vendor and the one workflow that applies. */
async function preview(ctx: PackCtx, b: Built, title = "Open “Submit for In-Principle Approval” (the pop-up's preview)", opts: { waitEnded?: boolean } = {}) {
  let r = await ctx.call(title, "GET", `/event_groups/${b.eventGroupUuid}/in_principle_approval/preview`, undefined, { expect: "any" });
  // the app counts the round as ended a little after its clock says so: when the case ended it on purpose, read again for up to 3 minutes
  for (let i = 0; opts.waitEnded && i < 9 && r.data?.eligible !== true && /bidding_not_ended|not ended/i.test(String(r.data?.reason ?? "")); i++) {
    if (i === 0) ctx.note("The app still counts bidding as running — reading the pop-up again", "up to 3 minutes");
    await sleep(20_000);
    r = await ctx.call("Open the pop-up again", "GET", `/event_groups/${b.eventGroupUuid}/in_principle_approval/preview`, undefined, { expect: "any" });
  }
  const d = r.data ?? {};
  return { r, eligible: d.eligible === true, reason: String(d.reason ?? ""), value: Number(d.approval_value ?? 0), l1: String(d.l1_vendor?.name ?? ""), lines: Number(d.line_items_count ?? 0), flows: (d.approval_flows ?? []) as Array<{ uuid: string; name: string }> };
}

/** Only a workflow whose every approver is this very login (Procol Support) may be used — never one that reaches a real person. */
async function safeFlow(ctx: PackCtx, flows: Array<{ uuid: string; name: string }>): Promise<{ uuid: string; name: string }> {
  if (flows.length !== 1) throw new PackNotRun(`the pop-up offers ${flows.length} workflow(s) (${flows.map((f) => f.name).join(", ") || "none"}); the pack raises only when exactly one applies and it is the small-value IT workflow approved by this login.`);
  const f = flows[0];
  const me = Number(ctx.client.ctx?.buyerUserId);
  const r = await ctx.call(`Read the workflow “${f.name}” (who approves)`, "GET", `/approval_workflow/approval_flows/${f.uuid}`);
  const flow = r.data?.approval_flow ?? r.data ?? {};
  const approvers: any[] = (flow.steps ?? []).flatMap((s: any) => s.approvers ?? []);
  const mine = approvers.length > 0 && approvers.every((a) => String(a.uuid ?? "") === encodeId(me) || /procol support/i.test(String(a.name ?? "")));
  ctx.check(`every approver of “${f.name}” is this login (Procol Support), so no real person is asked to approve`, mine, approvers.map((a) => a.name ?? a.uuid).join(", ") || "no approvers read");
  if (!mine || !SAFE_FLOW.test(f.name)) throw new PackNotRun(`the workflow that applies (“${f.name}”, approvers ${approvers.map((a) => a.name ?? a.uuid).join(", ") || "?"}) is not the small-value IT workflow approved by this login — nothing was raised.`);
  return f;
}

async function raise(ctx: PackCtx, b: Built, flow: { uuid: string; name: string }, remarks: string, opts: { expect?: "accept" | "reject"; expectCode?: string } = {}) {
  const r = await ctx.call(`Submit for In-Principle Approval with “${flow.name}” and a note for the approvers`, "POST", `/event_groups/${b.eventGroupUuid}/in_principle_approval`, { approval_flow_uuid: flow.uuid, attachments: [], remarks, step_uuid_vs_user_uuid: {}, peer_uuid: null }, { expect: opts.expect ?? "accept", expectCode: opts.expectCode, decisive: true });
  let req: IpaReq | null = null;
  if (r.ok) for (let i = 0; i < 8 && !req; i++) { req = await requestOf(b.egId); if (!req) await sleep(1500); }
  return { r, req };
}

/** Approve or reject as the approver (this login's own approver row on the open step), as the approval page does. */
async function resolve(ctx: PackCtx, b: Built, req: IpaReq, resolution: "accepted" | "not_accepted", remarks: string, opts: { expect?: "accept" | "reject"; expectCode?: string } = {}) {
  const me = Number(ctx.client.ctx?.buyerUserId);
  const rows = await dbQuery(`select ap.id from approvers ap join approval_steps st on st.id = ap.approval_step_id where st.approval_request_id = $1 and ap.approver_identifier = $2 order by st."order", ap.id`, [req.id, `u-${me}`]);
  if (!rows.length) throw new PackNotRun(`this login is not an approver on request ${req.id} — the pack does not act as anyone else`);
  const r = await ctx.call(`The approver (Procol Support) ${resolution === "accepted" ? "approves" : "rejects"} on the approval page${remarks ? ` with the remark “${remarks}”` : " with no remark"}`, "POST", "/approval_workflow/approval_requests/resolve_approval", { approver_uuid: encodeId(Number(rows[0].id)), resolution, remarks, attachments: [] }, { expect: opts.expect ?? "accept", expectCode: opts.expectCode, decisive: true });
  await sleep(2000);
  return { r, after: await requestOf(b.egId) };
}

async function rfq2Of(b: Built, waitMs = 0): Promise<{ id: number; uuid: string; ref: string; title: string; status: number } | null> {
  const until = Date.now() + waitMs;
  for (;;) {
    const rows = await dbQuery(`select id, ref_id, title, status from trade_requests where event_group_id = $1 and id > $2 order by id desc limit 1`, [b.egId, b.tradeId]);
    if (rows[0]) return { id: Number(rows[0].id), uuid: encodeId(Number(rows[0].id)), ref: String(rows[0].ref_id), title: String(rows[0].title ?? ""), status: Number(rows[0].status) };
    if (Date.now() >= until) return null;
    await sleep(4000);
  }
}

/** Project flags the screen reads: the In-Principle status and the RFQ 1 lock. */
function ipaFlags(d: any): { lock: boolean | null; status: string; words: string } {
  const t = JSON.stringify(d ?? {});
  const keys = ["in_principle_approval", "in_principle_approval_status", "is_locked", "locked_by_stage", "price_recovery", "approved_value", "approval_value"].filter((k) => t.includes(`"${k}"`));
  let lock: boolean | null = null;
  const walk = (o: any) => { if (!o || typeof o !== "object") return; if (typeof o.is_locked === "boolean" && lock === null) lock = o.is_locked; for (const v of Object.values(o)) walk(v); };
  walk(d);
  const ipa = d?.in_principle_approval ?? d?.config?.in_principle_approval;
  const status = typeof ipa === "string" ? ipa : String(ipa?.status ?? ipa?.state ?? "");
  return { lock, status, words: keys.length ? `fields present: ${keys.join(", ")}${status ? `; In-Principle reads “${status}”` : ""}` : "no In-Principle field on the project read" };
}

const C: FeatureCase[] = [];

// ── Flow 1: the main flow — raise, lock, approve, RFQ 2, price recovered ────
C.push({
  id: id(), title: "Set-up: an RFQ for a laptop (under ₹10,000) with two QA vendors quoting, bidding ended", stage: 1, priority: "P1", kind: "Positive",
  preconditions: "Amity University with the In-Principle Approval feature on; its QA_Platform test vendors; the IT team's laptop product.",
  steps: ["Create a project with one line item: the laptop, 10 units (the small-value IT workflow applies to it).", "Publish an RFQ to two QA vendors with a 20-minute window and a 2-minute evaluation time.", "QA vendor A quotes ₹500 per unit, QA vendor B ₹600.", "End Submission Time and End Evaluation Time (or wait for the clock)."],
  expected: "The RFQ is closed with two quotes; the L1 total is ₹5,000 (before tax).",
  run: async (ctx) => {
    const b = await buildEvent(ctx, { key: "ipaMain", title: `QA IPA main ${Date.now().toString(36).slice(-4)}`, vendors: V, prices: [500, 600], quantity: 10, minutes: 20, evalMinutes: 2, ...LAPTOP });
    const c = await closeRound(ctx, b);
    ctx.check("bidding and evaluation are over on RFQ 1", c.over, c.over ? undefined : `the round is still ${c.current}`);
  },
});
C.push({
  id: id(), title: "The pop-up offers the approval at the L1 value, names the L1 vendor and the one workflow that applies", stage: 3, priority: "P0", kind: "Positive", needs: "ipaMain",
  preconditions: "The closed RFQ of the set-up case before.",
  steps: ["On Master QCS click In-Principle Approval: read the pop-up (Submit for In-Principle Approval)."],
  expected: "The project is eligible; Total Value for Approval (L1) is QA vendor A's total; No. of Line Items is 1; exactly one Approval Workflow is listed, with Procol Support as its approver.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const p = await preview(ctx, b, undefined, { waitEnded: true });
    ctx.check("the project is eligible for In-Principle Approval", p.eligible, p.eligible ? undefined : `not eligible: ${p.reason || "no reason given"}`);
    ctx.check("the L1 vendor named is QA vendor A (₹500 per unit)", p.l1 === b.vendors[0].name, `it names “${p.l1}”`);
    ctx.check("the approval value is QA vendor A's total (₹5,000 before tax, or with tax)", p.value === 5000 || (p.value > 5000 && p.value <= 5900), `it reads ₹${p.value}`);
    ctx.check("the number of line items is 1", p.lines === 1, `it reads ${p.lines}`);
    const f = await safeFlow(ctx, p.flows);
    ctx.state.values.ipaFlow = f;
  },
});
C.push({
  id: id(), title: "Submit for In-Principle Approval: a request is created and waits on step 1", stage: 3, priority: "P0", kind: "Positive", needs: "ipaMain",
  preconditions: "The same closed RFQ; the pop-up read in the case before.",
  steps: ["In the pop-up add the closing remark “Requesting in-principle approval at L1 so RFQ 2 can recover price” and click Submit.", "Read the project's approval request."],
  expected: "The request is created with status waiting on step 1; the project's In-Principle Approval shows as pending.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const f = ctx.state.values.ipaFlow ?? (await safeFlow(ctx, (await preview(ctx, b)).flows));
    const { r, req } = await raise(ctx, b, f, "Requesting in-principle approval at L1 so RFQ 2 can recover price.");
    if (!r.ok) return;
    ctx.check("an In-Principle approval request now exists on the project", !!req, req ? `request ${req.id}, ${statusWord(req.status)}, step ${req.currentStep}` : "no request found after the submit");
    if (req) { ctx.check("the request is waiting on step 1", req.status === 1 && req.currentStep <= 1, `it reads ${statusWord(req.status)}, step ${req.currentStep}`); ctx.state.values.ipaReq = req; }
  },
});
C.push({
  id: id(), title: "While the approval waits, RFQ 1 is locked and Start Awarding is refused", stage: 3, priority: "P0", kind: "Negative", needs: "ipaMain",
  preconditions: "The same project with its approval waiting.",
  steps: ["Read the project (its Locked tag on RFQ 1).", "Click Start Awarding on the project."],
  expected: "The project shows In-Principle Approval pending and RFQ 1 locked; Start Awarding is refused with the message that awarding is blocked until the approval completes (no proposal is created).",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const e = await readEvent(ctx, b, "Read the project while the approval waits");
    const fl = ipaFlags(e.data);
    ctx.check("the project read carries the In-Principle approval state", /pending|waiting|requested|in_progress|raised/i.test(fl.status) || fl.words.includes("in_principle"), fl.words);
    if (fl.lock !== null) ctx.check("RFQ 1 is locked while the approval waits", fl.lock === true, `is_locked reads ${fl.lock}`);
    const { reply, proposalUuid } = await startAwarding(ctx, b, { expect: "reject", title: "Click Start Awarding while the approval waits" });
    if (proposalUuid) { ctx.check("no awarding proposal was created", false, `a proposal ${proposalUuid} was created — awarding was NOT blocked`); await ctx.call("Discard the proposal that should not exist (clean-up)", "POST", "/proposal/discard_draft_proposal", { proposal_uuid: proposalUuid }, { expect: "any" }); }
    else if (!reply.ok) ctx.check("the refusal says awarding is blocked by the in-principle approval", /principle|approval|award/i.test(reply.message ?? ""), `it said “${reply.message ?? ""}” (code ${reply.code ?? "none"})`);
  },
});
/** the stages an awarding proposal covers (its report_status_data.active_report_stage_uuids) */
async function readProposalStages(ctx: PackCtx, b: Built, proposalUuid: string): Promise<string[]> {
  const r = await ctx.call("Read the proposal (which stage it awards)", "GET", `/proposal/${proposalUuid}`, undefined, { expect: "any" });
  const d = r.data ?? {};
  const list: string[] = d.report_status_data?.active_report_stage_uuids ?? [];
  if (list.length) return list.map(String);
  const one = d.trade_request_uuid ?? d.stage_uuid ?? d.trade_uuid;
  return one ? [String(one)] : [];
}
C.push({
  id: id(), title: "Raising a second In-Principle Approval while one waits is refused", stage: 3, priority: "P1", kind: "Negative", needs: "ipaMain",
  preconditions: "The same project with its approval waiting.",
  steps: ["Open the pop-up again and read it.", "Submit again with the same workflow."],
  expected: "The pop-up says the project is not eligible (an approval is pending) and a second submit is refused; still one request on the project.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const p = await preview(ctx, b, "Open the pop-up again while the approval waits");
    ctx.check("the pop-up says the project is not eligible now", !p.eligible, p.eligible ? "it still says eligible" : `reason: ${p.reason}`);
    ctx.check("the reason given is that an approval is pending", /pending|progress|already/i.test(p.reason), `reason reads “${p.reason}”`);
    const f = ctx.state.values.ipaFlow;
    if (!f) throw new PackNotRun("the workflow was not read earlier in this run");
    const before = await requestOf(b.egId);
    const { r } = await raise(ctx, b, f, "second attempt while pending — must be refused", { expect: "reject" });
    const after = await requestOf(b.egId);
    ctx.check("still the same single request on the project", !!before && !!after && before.id === after.id, `before ${before?.id ?? "none"}, after ${after?.id ?? "none"}`);
    if (r.ok) ctx.check("no second approval was created", false, "the app accepted a second submit");
  },
});
C.push({
  id: id(), title: "While the approval waits, RFQ 1's line items and Terms & Conditions cannot be edited", stage: 3, priority: "P0", kind: "Negative", needs: "ipaMain",
  preconditions: "The same project with its approval waiting.",
  steps: ["Open the project's line items and change the laptop's quantity from 10 to 12; Save.", "Edit the Terms & Conditions; Save."],
  expected: "Both saves are refused with the message that the RFQ is locked because of the in-principle approval; the line item still reads 10.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const e1 = await editLineItem(ctx, b, 12, { expect: "reject" });
    if (!e1.ok) ctx.check("the refusal names the in-principle lock (the buyer's own message)", /principle|locked/i.test(e1.message ?? ""), `it said “${e1.message ?? ""}” (code ${e1.code ?? "none"})`);
    const e2 = await editTerms(ctx, b, { expect: "reject" });
    if (!e2.ok) ctx.check("the Terms & Conditions refusal names the in-principle lock", /principle|locked/i.test(e2.message ?? ""), `it said “${e2.message ?? ""}” (code ${e2.code ?? "none"})`);
    const t = await ctx.call("Read RFQ 1's line item again", "GET", `/trade/${b.stageUuid}?response_type=template&additional_fields=order_details`, undefined, { expect: "any" });
    const qty = Number(t.data?.order_details?.[0]?.creator_quantity?.value ?? NaN);
    ctx.check("the laptop's quantity still reads 10", qty === 10, `it reads ${qty}`);
  },
});
C.push({
  id: id(), title: "While the approval waits, RFQ 1 cannot be extended, split into lots, or counter-offered", stage: 3, priority: "P1", kind: "Negative", needs: "ipaMain",
  preconditions: "The same project with its approval waiting.",
  steps: ["From the Settings menu try Extend Submission Time on RFQ 1 by 5 minutes.", "Try to split RFQ 1's line items into lots.", "Send QA vendor A a counter offer on RFQ 1."],
  expected: "Each is refused: the locked RFQ cannot be reopened, re-cut into lots, or negotiated while the approval waits.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const x = await extendSubmission(ctx, b, 5, { expect: "reject" });
    if (!x.ok) ctx.check("the extend refusal names the lock (or the ended round)", /principle|locked|ended|closed|extend/i.test(x.message ?? ""), `it said “${x.message ?? ""}” (code ${x.code ?? "none"})`);
    const l = await draftLots(ctx, b, { expect: "reject" });
    if (!l.ok) ctx.check("the lots refusal names the in-principle lock", /principle|locked/i.test(l.message ?? ""), `it said “${l.message ?? ""}” (code ${l.code ?? "none"})`);
    const { counterOffer } = await import("./procol.js");
    const co = await counterOffer(ctx, b, b.vendors[0], 480).catch((e) => ({ reply: { ok: false, status: 0, data: null, message: String(e?.message ?? e), ms: 0 } as any, requestUuid: undefined }));
    ctx.check("the counter offer on the locked RFQ 1 is refused", co.reply.status === 0 ? null : !co.reply.ok && co.reply.status < 500, co.reply.ok ? "the app ACCEPTED a counter offer on the locked RFQ" : `${co.reply.status || "could not be sent"} ${co.reply.message ?? ""}`);
  },
});
C.push({
  id: id(), title: "While the approval waits, a vendor's revised quote on RFQ 1 is refused with the supplier's own plain message (it never mentions the in-principle approval)", stage: 2, priority: "P0", kind: "Negative", needs: "ipaMain",
  preconditions: "The same project with its approval waiting; QA vendor A's supplier-app login.",
  steps: ["QA vendor A signs in to the supplier app, opens RFQ 1 and tries to submit a revised quote of ₹490.", "Read the message the supplier app shows."],
  expected: "The revise is refused; the message is the supplier's plain one (the RFQ cannot be quoted now) and does not reveal the buyer's in-principle approval.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const q = await vendorQuote(ctx, b, b.vendors[0], 490, { expect: "reject", what: "a revised quote on the locked RFQ 1" });
    ctx.check("the vendor's revised quote is refused", !q.ok, q.ok ? "the app ACCEPTED a new quote on the locked RFQ 1" : undefined);
    const m = q.refusedBy?.message ?? "";
    if (!q.ok) ctx.check("the supplier's message does not mention the in-principle approval (buyer-only words)", !/principle/i.test(m), `it said “${m}” (code ${q.refusedBy?.code ?? "none"})`);
  },
});
C.push({
  id: id(), title: "A vendor cannot read the approvals history, the sheet's price-recovery figures, or the pop-up's preview", stage: 3, priority: "P1", kind: "Negative", needs: "ipaMain",
  preconditions: "The same project with its approval waiting; QA vendor B's supplier-app login.",
  steps: ["As QA vendor B, ask for the project's approvals history (in-principle).", "As QA vendor B, read the Master QCS sheet's set-up and look for price-recovery figures.", "As QA vendor B, open the Submit for In-Principle Approval pop-up's preview on this project, and on a project that does not exist."],
  expected: "The history is refused; the sheet's set-up carries no price-recovery or best-RFQ 2 figures; the preview is refused, and the answer for the real project is the same as for a made-up one (a vendor cannot tell which projects exist).",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const v = b.vendors[1];
    const api = await vendorSession(ctx, v);
    await approvalsHistory(ctx, b, "in_principle_approval", { api, as: v.name, expect: "reject" });
    const sch = await ctx.call(`${v.name} reads the sheet's set-up`, "GET", `/sheets/schema?view_type=summary_view&event_group_uuid=${b.eventGroupUuid}&event_group_id=${b.eventGroupUuid}`, undefined, { api, as: v.name, expect: "any" });
    const txt = JSON.stringify(sch.data ?? {});
    ctx.check("the vendor's sheet set-up carries no price-recovery figures", !/price_recovery|best_rfq2|approved_value/i.test(txt), /price_recovery|best_rfq2|approved_value/i.test(txt) ? "it carries price-recovery words" : undefined);
    const real = await ctx.call(`${v.name} opens the pop-up's preview on the project`, "GET", `/event_groups/${b.eventGroupUuid}/in_principle_approval/preview`, undefined, { api, as: v.name, expect: "reject", decisive: true });
    const fake = await ctx.call(`${v.name} opens the preview on a project that does not exist`, "GET", `/event_groups/Mjk5OTk5OTk5/in_principle_approval/preview`, undefined, { api, as: v.name, expect: "any" });
    ctx.check("the vendor gets the same answer for the real project and for a made-up one", !real.ok && !fake.ok && real.status === fake.status && (real.code ?? "") === (fake.code ?? ""), `real: ${real.status} code ${real.code ?? "none"}; made-up: ${fake.status} code ${fake.code ?? "none"}`);
  },
});
C.push({
  id: id(), title: "The project's approvals history lists the waiting request, and the approver sees it under Pending on me with the approval value", stage: 3, priority: "P1", kind: "Positive", needs: "ipaMain",
  preconditions: "The same project with its approval waiting on Procol Support.",
  steps: ["Open the project's Approvals tab (In-Principle Approval).", "As the approver, open Approvals → Pending on me."],
  expected: "The history shows exactly this one in-principle request (no award approvals mixed in); Pending on me shows the project's card with its approval value (QA vendor A's ₹5,000 total, or with tax).",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const req: IpaReq | undefined = ctx.state.values.ipaReq ?? (await requestOf(b.egId)) ?? undefined;
    if (!req) throw new PackNotRun("no approval request is waiting on the project");
    const h = await approvalsHistory(ctx, b);
    if (h.reply.ok) {
      ctx.check("the history lists one in-principle request", h.items.length === 1, `${h.items.length} item(s) listed`);
      const t = JSON.stringify(h.items);
      ctx.check("it is this project's waiting request", t.includes(req.uuid) || t.includes(String(req.id)), "the listed request is not the one raised in this run");
      ctx.check("no award (proposal) approval is mixed into the in-principle history", !/"Proposal"/.test(t), "a proposal approval is listed under in-principle");
    }
    const pnd = await pendingApprovals(ctx);
    if (pnd.reply.ok) {
      const card = pnd.tasks.find((x) => JSON.stringify(x).includes(b.ref) || JSON.stringify(x).includes(b.title) || JSON.stringify(x).includes(b.eventGroupUuid));
      ctx.check("the project's card is under Pending on me", !!card, `${pnd.tasks.length} pending task(s), none for ${b.ref}`);
      if (card) { const t = JSON.stringify(card); const v = t.match(/(?:approval_value|approved_value|value_for_approval|amount)"\s*:\s*"?([\d.,]+)/i); ctx.check("the card carries the approval value (₹5,000, or with tax up to ₹5,900)", v ? (Number(v[1].replace(/,/g, "")) === 5000 || (Number(v[1].replace(/,/g, "")) > 5000 && Number(v[1].replace(/,/g, "")) <= 5900)) : null, v ? `it reads ${v[1]}` : "no value field found on the card"); }
    }
  },
});
C.push({
  id: id(), title: "The approver approves: the request completes and RFQ 2 (price recovery) is created as a draft", stage: 3, priority: "P0", kind: "Positive", needs: "ipaMain",
  preconditions: "The same project with its approval waiting on Procol Support.",
  steps: ["As the approver, open the approval page and click Approve with a remark.", "Read the request and the project's stages."],
  expected: "The request reads approved; within 2½ minutes the project has a new stage titled “RFQ 2” in Draft, with RFQ 1's line item.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const req: IpaReq | undefined = ctx.state.values.ipaReq ?? (await requestOf(b.egId)) ?? undefined;
    if (!req) throw new PackNotRun("no approval request is waiting on the project");
    const { r, after } = await resolve(ctx, b, req, "accepted", "Approved for price recovery.");
    if (!r.ok) return;
    ctx.check("the request reads approved", after?.status === 2, `it reads ${statusWord(after?.status)}`);
    ctx.note("Wait for the app to create RFQ 2", "up to 2½ minutes");
    const rfq2 = await rfq2Of(b, 150_000);
    ctx.check("a new stage was created on the project", !!rfq2, rfq2 ? `${rfq2.ref} “${rfq2.title}”` : "no new stage within 2½ minutes");
    if (!rfq2) return;
    ctx.check("the new stage is titled “RFQ 2”", /^RFQ 2\b/i.test(rfq2.title), `its title is “${rfq2.title}”`);
    ctx.check("RFQ 2 is a draft (not published)", rfq2.status === 7, `its status code is ${rfq2.status} (7 = draft)`);
    ctx.state.values.rfq2 = rfq2;
    const li = await ctx.call("Read RFQ 2's line items", "GET", `/trade/${rfq2.uuid}?response_type=template&additional_fields=order_details`, undefined, { expect: "any" });
    const od: any[] = li.data?.order_details ?? [];
    if (li.ok) ctx.check("RFQ 2 carries RFQ 1's one line item (the laptop, 10 units)", od.length === 1 && String(od[0]?.product?.uuid) === LAPTOP.productUuid, `${od.length} line item(s): ${od.map((x) => x.product?.value).join(", ")}`);
  },
});
C.push({
  id: id(), title: "Publish RFQ 2: it goes live to RFQ 1's valid bidders, and RFQ 1 stays locked", stage: 1, priority: "P0", kind: "Positive", needs: "ipaMain",
  preconditions: "The same project with RFQ 2 in Draft.",
  steps: ["Open RFQ 2's draft, set a 20-minute bidding window with a 2-minute evaluation time, and Publish RFQ 2.", "Read the project's stages and RFQ 1's lock."],
  expected: "RFQ 2 is live with both RFQ 1 bidders invited; RFQ 1 still reads locked; Start Awarding on the project stays refused.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const rfq2 = ctx.state.values.rfq2 ?? (await rfq2Of(b));
    if (!rfq2) throw new PackNotRun("no RFQ 2 stage exists on the project");
    const t = await ctx.call("Open RFQ 2's draft (Edit Draft)", "GET", `/trade/${rfq2.uuid}?response_type=template&additional_fields=order_details`, undefined, { expect: "any" });
    const od = t.data?.order_details?.[0];
    if (!t.ok || !od?.product?.uuid) throw new PackNotRun(`RFQ 2's draft could not be opened: ${t.status} ${t.message ?? ""}`);
    const { buildPricingStageBody } = await imp("flows/bodies.ts");
    const bst = nowSec() + 60; const bet = bst + 20 * 60;
    const body: any = buildPricingStageBody({
      eventGroupUuid: b.eventGroupUuid, productUuid: String(od.product.uuid), productQualityUuid: String(od.variant?.uuid ?? ""), locationUuid: String(od.buyer_hub?.uuid ?? ""), lineItemUuid: String(od.product.event_group_line_item_uuid),
      quantityValue: Number(od.creator_quantity?.value ?? 10), quantityUnit: String(od.product.unit_type ?? od.creator_quantity?.configuration?.unit_type ?? "Nos"), pricingTemplateUuid: String(t.data?.template_uuid ?? ""), vendorCompanyUuid: b.vendors[0].companyUuid,
      timing: { bst, bet, ect: bet + 120 }, stageNo: Number(t.data?.stage_no ?? 2), title: "RFQ 2", rfxMode: "rfq",
    });
    body.audience_company_uuids = b.vendors.map((v) => v.companyUuid);
    const u = await ctx.call("Save RFQ 2's draft with a 20-minute bidding window and a 2-minute evaluation time (the create screen's Save)", "PATCH", `/trade/${rfq2.uuid}/template_input?template_name=trade&additional_fields=order_details`, body, { expect: "any" });
    if (!u.ok) throw new PackNotRun(`RFQ 2's draft would not take its bidding window: ${u.status} ${u.message ?? ""} — the automation could not publish it`);
    const { buildPublishBody } = await imp("flows/bodies.ts");
    const pub = { ...buildPublishBody({ title: b.title, technicalTradeUuid: rfq2.uuid, pricingTradeUuid: rfq2.uuid, vendorCompanyUuid: b.vendors[0].companyUuid }), draft_trade_request_uuids: [rfq2.uuid], audience_company_uuids: b.vendors.map((v) => v.companyUuid) };
    const p = await ctx.call("Publish RFQ 2", "PATCH", `/event_groups/${b.eventGroupUuid}`, pub, { decisive: true });
    if (!p.ok) return;
    await sleep(3000);
    const stages: any[] = p.data?.stages ?? [];
    const s2 = stages.find((s) => String(s.uuid) === rfq2.uuid);
    ctx.check("RFQ 2 reads active (live)", s2 ? String(s2.status) === "active" : p.data?.status === "active", s2 ? `RFQ 2 reads ${s2.status}` : `the project reads ${p.data?.status}`);
    const aud = await ctx.call("Read RFQ 2's invited vendors", "GET", `/event_groups/${b.eventGroupUuid}/get_audience`, undefined, { expect: "any" });
    const txt = JSON.stringify(aud.data ?? "");
    ctx.check("both RFQ 1 bidders are invited to RFQ 2", b.vendors.every((v) => txt.includes(v.companyUuid) || txt.includes(v.name)), b.vendors.map((v) => `${v.name}: ${txt.includes(v.companyUuid) || txt.includes(v.name) ? "invited" : "not found"}`).join(", "));
    // Start Awarding on the project now opens a proposal on RFQ 2 (the latest stage), never on the locked RFQ 1
    const { proposalUuid } = await startAwarding(ctx, b, { expect: "accept", title: "Click Start Awarding on the project while RFQ 2 runs (awarding now belongs to RFQ 2)" });
    if (proposalUuid) {
      const pr = await readProposalStages(ctx, b, proposalUuid);
      ctx.check("the proposal that opens is for RFQ 2, not for the locked RFQ 1", pr.includes(rfq2.uuid) && !pr.includes(b.stageUuid), `the proposal's stages: ${pr.map((u) => (u === rfq2.uuid ? "RFQ 2" : u === b.stageUuid ? "RFQ 1" : u)).join(", ") || "none read"}`);
      await ctx.call("Discard the draft proposal (leave RFQ 2 running)", "POST", "/proposal/discard_draft_proposal", { proposal_uuid: proposalUuid }, { expect: "any" });
    }
    ctx.state.values.rfq2Live = { ...rfq2, bst, bet };
  },
});
C.push({
  id: id(), title: "While RFQ 2 runs: each RFQ 1 bidder has exactly one bid carried onto RFQ 2, RFQ 1's line items still cannot be edited, and a second publish of RFQ 2 copies nothing twice", stage: 1, priority: "P1", kind: "Negative", needs: "ipaMain",
  preconditions: "The same project with RFQ 2 live.",
  steps: ["Count each vendor's bids on RFQ 2 (the RFQ 1 quotes carried over).", "Edit RFQ 1's line item quantity; Save.", "Publish RFQ 2 a second time and count the bids again."],
  expected: "One carried bid per RFQ 1 bidder (never two copies); the line item edit is refused (still locked after approval); a second publish of RFQ 2 leaves the carried bids as they are (one each).",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const rfq2 = ctx.state.values.rfq2Live;
    if (!rfq2) throw new PackNotRun("RFQ 2 was not published in this run");
    const rows = await dbQuery(`select b.company_id, count(*)::int as n from bid_trades bt join bids b on b.id = bt.bid_id where bt.trade_request_id = $1 group by b.company_id`, [rfq2.id]);
    ctx.note("Count the bids carried onto RFQ 2 (SELECT)", rows.map((r) => `${b.vendors.find((v) => v.companyId === Number(r.company_id))?.name ?? r.company_id}: ${r.n}`).join(", ") || "none");
    const bidders = b.vendors.filter((v) => v.price !== undefined);
    ctx.check(`${bidders.length} vendor(s) carried onto RFQ 2 — one per RFQ 1 bidder`, rows.length === bidders.length, `${rows.length} vendor(s) have bids on RFQ 2`);
    for (const r of rows) { const nm = b.vendors.find((v) => Number(v.companyId) === Number(r.company_id))?.name ?? `vendor ${r.company_id}`; ctx.check(`${nm} has exactly one bid on RFQ 2 (never two copies)`, Number(r.n) === 1, `${r.n} bid(s)`); }
    await editLineItem(ctx, b, 12, { expect: "reject" });
    const { buildPublishBody } = await imp("flows/bodies.ts");
    const pub = { ...buildPublishBody({ title: b.title, technicalTradeUuid: rfq2.uuid, pricingTradeUuid: rfq2.uuid, vendorCompanyUuid: b.vendors[0].companyUuid }), draft_trade_request_uuids: [rfq2.uuid], audience_company_uuids: b.vendors.map((v) => v.companyUuid) };
    const p2 = await ctx.call("Publish RFQ 2 a second time (the review feared the carried bids would be copied twice)", "PATCH", `/event_groups/${b.eventGroupUuid}`, pub, { expect: "any" });
    ctx.note("What the second publish did", p2.ok ? "the app took it as a plain save of the live project (no refusal)" : `refused: ${p2.message ?? p2.status}`);
    const again = await dbQuery(`select count(*)::int as n from bid_trades bt where bt.trade_request_id = $1`, [rfq2.id]);
    ctx.check("no extra bid copies appeared on RFQ 2 after the second publish", Number(again[0]?.n ?? 0) === rows.reduce((m, r) => m + Number(r.n), 0), `${again[0]?.n} bid(s) now`);
  },
});
C.push({
  id: id(), title: "A vendor quotes lower on RFQ 2 and the screen shows the price recovered against the approved value", stage: 2, priority: "P0", kind: "Positive", needs: "ipaMain",
  preconditions: "The same project with RFQ 2 live.",
  steps: ["QA vendor A signs in to the supplier app, opens RFQ 2 and quotes ₹470 per unit (was ₹500 on RFQ 1).", "As the buyer, read RFQ 2's Master QCS: RFQ 1 Total, RFQ 2 Total and Price recovered."],
  expected: "The quote is accepted; QA vendor A's RFQ 2 total is ₹4,700 against ₹5,000 on RFQ 1 — ₹300 (6%) recovered.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const rfq2 = ctx.state.values.rfq2Live;
    if (!rfq2) throw new PackNotRun("RFQ 2 was not published in this run");
    if (nowSec() < Number(rfq2.bst) + 2) await sleep((Number(rfq2.bst) + 2 - nowSec()) * 1000);
    const v = b.vendors[0];
    const api = await vendorSession(ctx, v);
    const { buildCreateBid, buildBidProductsBody, buildSubmitBidBody } = await imp("flows/bodies.ts");
    const open = await ctx.call(`${v.name} opens RFQ 2 on the supplier app`, "GET", `/trade/${rfq2.uuid}?response_type=template&additional_fields=order_details`, undefined, { api, as: v.name });
    const od = open.data?.order_details?.[0];
    if (!od?.product?.trade_product_uuid) throw new PackNotRun("RFQ 2's line item could not be read as the vendor");
    const p = od.product;
    const tp = { trade_product_uuid: p.trade_product_uuid, trade_product_id: p.trade_product_id, trade_product_category_uuid: p.trade_product_category_uuid, product_id: p.id, product_code: p.product_code };
    const unit = String(p.unit_type ?? "Nos"); const qty = Number(od.creator_quantity?.value ?? 10);
    const base = Number(od.price?.value ?? od.price?.last_valid_price ?? NaN);
    if (Number.isFinite(base)) ctx.check(`${v.name}'s base price on RFQ 2 is their RFQ 1 quote (₹500)`, base === 500, `it reads ₹${base}`);
    const cb = await ctx.call(`${v.name} starts a quote on RFQ 2`, "POST", "/v1/bids", buildCreateBid({ pricingTradeUuid: rfq2.uuid, vendorCompanyUuid: v.companyUuid }), { api, as: v.name });
    const bidUuid = cb.data?.uuid; if (!cb.ok || !bidUuid) return;
    const built = buildBidProductsBody({ pricingTradeUuid: rfq2.uuid, vendorCompanyUuid: v.companyUuid, productUuid: String(p.uuid), productQualityUuid: String(od.variant?.uuid ?? ""), locationUuid: String(od.buyer_hub?.uuid ?? ""), lineItemUuid: String(p.event_group_line_item_uuid), quantityValue: qty, quantityUnit: unit, price: 470, tradeProduct: tp });
    const pr = await ctx.call(`${v.name} prices the line item at ₹470 per ${unit}`, "POST", `/v1/bids/${bidUuid}/create_bid_products`, built.body, { api, as: v.name });
    if (!pr.ok) return;
    const sb = await ctx.call(`${v.name} submits the quote`, "PATCH", `/v1/bids/${bidUuid}`, buildSubmitBidBody({ pricingTradeUuid: rfq2.uuid, vendorCompanyUuid: v.companyUuid, total: built.total }), { api, as: v.name, decisive: true });
    if (!sb.ok) return;
    await sleep(3000);
    const e = await readEvent(ctx, b, "Read the project after the RFQ 2 quote (approved value, best RFQ 2 value, price recovered)");
    const txt = JSON.stringify(e.data ?? {});
    const recovered = txt.match(/"(price_recovered|recovered_amount|total_recovered|price_recovery_amount)"\s*:\s*"?([\d.]+)/i);
    const best = txt.match(/"(best_rfq2_value|rfq2_best_value|best_value)"\s*:\s*"?([\d.]+)/i);
    ctx.check("the project read reports the price recovered", !!recovered, recovered ? `${recovered[1]} = ${recovered[2]}` : "no 'price recovered' field in the project read — it may live on the Master QCS");
    if (recovered) ctx.check("the price recovered is ₹300 (₹5,000 − ₹4,700)", Number(recovered[2]) === 300 || Number(recovered[2]) === 354, `it reads ${recovered[2]}`);
    if (best) ctx.check("the best RFQ 2 value is ₹4,700", Number(best[2]) === 4700 || Number(best[2]) === 5546, `it reads ${best[2]}`);
    const rows = await readRanks(ctx, { ...b, stageUuid: rfq2.uuid, tradeId: rfq2.id } as Built, { title: "Read RFQ 2's Master QCS rows" });
    const a = rows.find((x) => x.name === v.name);
    if (a?.rate !== null && a?.rate !== undefined) ctx.check(`${v.name}'s RFQ 2 rate on Master QCS is ₹470`, a.rate === 470, `it reads ₹${a.rate}`);
  },
});
C.push({
  id: id(), title: "Once RFQ 2's bidding ends, awarding is allowed again (on RFQ 2)", stage: 4, priority: "P1", kind: "Positive", needs: "ipaMain",
  preconditions: "The same project with QA vendor A's RFQ 2 quote in.",
  steps: ["End Submission Time and End Evaluation Time on RFQ 2.", "Click Start Awarding."],
  expected: "An awarding proposal opens on the project (RFQ 2 is the stage to award); the draft is discarded afterwards.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const rfq2 = ctx.state.values.rfq2Live;
    if (!rfq2) throw new PackNotRun("RFQ 2 was not published in this run");
    const b2 = { ...b, stageUuid: rfq2.uuid, tradeId: rfq2.id } as Built;
    const c = await closeRound(ctx, b2);
    ctx.check("bidding and evaluation are over on RFQ 2", c.over, c.over ? undefined : `RFQ 2 is still ${c.current}`);
    const { proposalUuid } = await startAwarding(ctx, b, { title: "Click Start Awarding after RFQ 2 closed" });
    if (proposalUuid) await ctx.call("Discard the draft proposal (leave the project clean)", "POST", "/proposal/discard_draft_proposal", { proposal_uuid: proposalUuid }, { expect: "any" });
  },
});
C.push({
  id: id(), title: "After RFQ 2 ended a fresh In-Principle Approval cannot be raised on the project (one approval per project)", stage: 4, priority: "P2", kind: "Negative", needs: "ipaMain",
  preconditions: "The same project with RFQ 2 ended.",
  steps: ["Open the Submit for In-Principle Approval pop-up again."],
  expected: "The project is not eligible: the approval was already done for it (the dev confirmed this is intended, even after RFQ 2 is over).",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const p = await preview(ctx, b, "Open the pop-up after RFQ 2 ended");
    ctx.check("the project is not eligible for a second approval", !p.eligible, p.eligible ? "it says eligible again" : `reason: ${p.reason}`);
    if (!p.eligible) ctx.check("the reason says the approval was already done", /already|done|complete|exist/i.test(p.reason), `reason reads “${p.reason}”`);
  },
});
C.push({
  id: id(), title: "A vendor cannot open the buyer's approval page, and the project read gives a vendor no In-Principle details", stage: 3, priority: "P1", kind: "Negative", needs: "ipaMain",
  preconditions: "The same project; QA vendor B's supplier-app login.",
  steps: ["As QA vendor B, request the approval page's data.", "As QA vendor B, read the project."],
  expected: "The approval page is refused for a vendor; the project read as a vendor carries no in-principle, approved-value or lock fields.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaMain");
    const req: IpaReq | undefined = ctx.state.values.ipaReq ?? (await requestOf(b.egId)) ?? undefined;
    if (!req) throw new PackNotRun("no approval request exists on the project");
    const v = b.vendors[1];
    const api = await vendorSession(ctx, v);
    await ctx.call(`${v.name} asks for the buyer's approval page`, "GET", `/in_principle_approvals/${req.uuid}`, undefined, { api, as: v.name, expect: "reject", decisive: true });
    const e = await ctx.call(`${v.name} reads the project`, "GET", `/event_groups/${b.eventGroupUuid}`, undefined, { api, as: v.name, expect: "any" });
    const txt = JSON.stringify(e.data ?? {});
    const leaks = ["in_principle", "price_recovery", "approved_value", "locked_by_stage", "approval_value"].filter((k) => txt.includes(k));
    ctx.check("the vendor's project read carries no In-Principle words", leaks.length === 0, leaks.length ? `it carries: ${leaks.join(", ")}` : undefined);
  },
});

// ── Flow 2: eligibility, rejection, a second attempt, recall ────────────────
C.push({
  id: id(), title: "Set-up: a second laptop RFQ with two QA vendors quoting, still live", stage: 1, priority: "P1", kind: "Positive",
  preconditions: "Amity University; its QA_Platform test vendors; the laptop product.",
  steps: ["Create a project with the laptop (10 units) and publish an RFQ to two QA vendors.", "QA vendor A quotes ₹500 per unit, QA vendor B ₹600. Leave bidding open."],
  expected: "The RFQ is live with two quotes.",
  run: async (ctx) => { await buildEvent(ctx, { key: "ipaReject", title: `QA IPA reject ${Date.now().toString(36).slice(-4)}`, vendors: V, prices: [500, 600], quantity: 10, minutes: 20, evalMinutes: 2, ...LAPTOP }); },
});
C.push({
  id: id(), title: "While bidding is open the project is not eligible (bidding has not ended)", stage: 2, priority: "P1", kind: "Negative", needs: "ipaReject",
  preconditions: "The live RFQ of the set-up case before.",
  steps: ["Open the In-Principle Approval pop-up while the RFQ is live."],
  expected: "The pop-up says the project is not eligible because bidding has not ended; nothing can be submitted.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaReject");
    const c = await stageClock(ctx, b);
    if (!c.inSubmission) throw new PackNotRun("the RFQ is no longer in its bidding window");
    const p = await preview(ctx, b, "Open the pop-up while bidding is open");
    ctx.check("the project is not eligible while bidding runs", !p.eligible, p.eligible ? "it says eligible" : `reason: ${p.reason}`);
    ctx.check("the reason is that bidding has not ended", /bidding|not ended|live|running/i.test(p.reason), `reason reads “${p.reason}”`);
  },
});
C.push({
  id: id(), title: "Rejecting with an empty reason is refused; rejecting with a reason records the rejection and keeps the project active", stage: 3, priority: "P0", kind: "Negative", needs: "ipaReject",
  preconditions: "The same RFQ; its bidding ended and an approval raised on it.",
  steps: ["End Submission Time and End Evaluation Time; submit for In-Principle Approval with the IT workflow.", "As the approver, click Reject with no reason.", "Click Reject with the reason “Budget for this category is frozen for the current quarter”.", "Read the request and the project."],
  expected: "The empty rejection is refused (a reason is required); the rejection with a reason is recorded; the request reads rejected, the project stays active, and no RFQ 2 is created.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaReject");
    const c = await closeRound(ctx, b);
    ctx.check("bidding and evaluation are over on the RFQ", c.over, c.over ? undefined : `the round is still ${c.current}`);
    const p = await preview(ctx, b, undefined, { waitEnded: true });
    if (!p.eligible) throw new PackNotRun(`the project is not eligible: ${p.reason}`);
    const f = await safeFlow(ctx, p.flows);
    const { r, req } = await raise(ctx, b, f, "Rejection flow — raised to be rejected.");
    if (!r.ok || !req) return;
    ctx.state.values.rejReq = req;
    const empty = await resolve(ctx, b, req, "not_accepted", "", { expect: "reject" });
    ctx.check("after the empty rejection the request is still waiting", empty.after?.status === 1, `it reads ${statusWord(empty.after?.status)}`);
    const real = await resolve(ctx, b, req, "not_accepted", "Budget for this category is frozen for the current quarter");
    if (!real.r.ok) return;
    ctx.check("the request reads rejected", real.after?.status === 3, `it reads ${statusWord(real.after?.status)}`);
    const e = await readEvent(ctx, b, "Read the project after the rejection");
    ctx.check("the project stays active (a rejection does not end the project)", String(e.data?.status) === "active", `the project reads ${e.data?.status}`);
    await sleep(5000);
    const rfq2 = await rfq2Of(b);
    ctx.check("no RFQ 2 stage was created after a rejection", !rfq2, rfq2 ? `${rfq2.ref} “${rfq2.title}” exists` : undefined);
  },
});
C.push({
  id: id(), title: "After a rejection, Start Awarding on RFQ 1 stays refused until a new approval is raised; splitting it into lots is recorded (product has not decided)", stage: 4, priority: "P1", kind: "Negative", needs: "ipaReject",
  preconditions: "The same project with its approval rejected.",
  steps: ["Click Start Awarding on the project.", "Try to split RFQ 1's line items into lots."],
  expected: "Start Awarding is refused with the message that awarding needs a new in-principle approval after the rejection; what the lots split does is recorded for the product owner (the review asked whether it should be blocked too).",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaReject");
    const { reply, proposalUuid } = await startAwarding(ctx, b, { expect: "reject", title: "Click Start Awarding after the rejection" });
    if (proposalUuid) { ctx.check("no awarding proposal was created after the rejection", false, `a proposal ${proposalUuid} was created`); await ctx.call("Discard the proposal that should not exist (clean-up)", "POST", "/proposal/discard_draft_proposal", { proposal_uuid: proposalUuid }, { expect: "any" }); }
    else if (!reply.ok) ctx.check("the refusal says a new in-principle approval is needed after the rejection", /principle|approval|reject/i.test(reply.message ?? ""), `it said “${reply.message ?? ""}” (code ${reply.code ?? "none"})`);
    const l = await draftLots(ctx, b, { expect: "any" });
    ctx.check("splitting the rejected RFQ 1 into lots (recorded for the product owner: the review asked for it to be blocked)", null, l.ok ? "the app ACCEPTED the lots draft after the rejection" : `refused: ${l.status} “${l.message ?? ""}”`);
  },
});
C.push({
  id: id(), title: "After a rejection a new attempt can be raised, and the initiator can recall it", stage: 3, priority: "P1", kind: "Positive", needs: "ipaReject",
  preconditions: "The same project with its first approval rejected.",
  steps: ["Open the pop-up: the project is eligible again; submit a second attempt.", "As the initiator, Withdraw Approval (recall) with a reason.", "Read the request and the project."],
  expected: "The second request is created and waits; the recall is accepted; the request reads withdrawn and the project stays active with RFQ 1 no longer locked.",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaReject");
    const p = await preview(ctx, b, "Open the pop-up after the rejection");
    ctx.check("the project is eligible again after the rejection", p.eligible, p.eligible ? undefined : `not eligible: ${p.reason}`);
    if (!p.eligible) return;
    const f = await safeFlow(ctx, p.flows);
    const { r, req } = await raise(ctx, b, f, "Second attempt after the rejection.");
    if (!r.ok || !req) return;
    ctx.check("the second request waits on step 1", req.status === 1, `it reads ${statusWord(req.status)}`);
    const first: IpaReq | undefined = ctx.state.values.rejReq;
    if (first) ctx.check("it is a new request, not the rejected one", req.id !== first.id, `request ${req.id} vs the rejected ${first.id}`);
    const w = await ctx.call("The initiator recalls it (Withdraw Approval) with a reason", "POST", `/approval_workflow/approval_requests/${req.uuid}/withdraw_approval`, { remarks: "Recalled — raised by mistake", attachments: [] }, { decisive: true });
    if (!w.ok) return;
    await sleep(2000);
    const after = await requestOf(b.egId);
    ctx.check("the request reads withdrawn after the recall", after?.status === 5, `it reads ${statusWord(after?.status)}`);
    const e = await readEvent(ctx, b, "Read the project after the recall");
    ctx.check("the project stays active", String(e.data?.status) === "active", `the project reads ${e.data?.status}`);
    const fl = ipaFlags(e.data);
    if (fl.lock !== null) ctx.check("RFQ 1 is not locked after the recall", fl.lock === false, `is_locked reads ${fl.lock}`);
  },
});

C.push({
  id: id(), title: "Raising the approval and Start Awarding at the same instant: only one of the two goes through", stage: 3, priority: "P1", kind: "Edge", needs: "ipaReject",
  preconditions: "The same project, its second attempt recalled (nothing waiting, RFQ 1 unlocked).",
  steps: ["At the same moment, submit for In-Principle Approval and click Start Awarding.", "Read the request and the proposals."],
  expected: "Exactly one wins: either the approval waits and no proposal exists, or a proposal exists and the approval was refused — never both (a pending approval on a project that is being awarded).",
  run: async (ctx) => {
    const b = ctx.event<Built>("ipaReject");
    const p = await preview(ctx, b, "Open the pop-up before the race");
    if (!p.eligible) throw new PackNotRun(`the project is not eligible: ${p.reason}`);
    const f = await safeFlow(ctx, p.flows);
    const { buildProposalBody } = await imp("flows/bodies.ts");
    ctx.note("Fire both at once", "Submit for In-Principle Approval and Start Awarding in the same instant");
    const [a, w] = await Promise.all([
      ctx.call("Submit for In-Principle Approval (raced)", "POST", `/event_groups/${b.eventGroupUuid}/in_principle_approval`, { approval_flow_uuid: f.uuid, attachments: [], remarks: "Raced against Start Awarding.", step_uuid_vs_user_uuid: {}, peer_uuid: null }, { expect: "any" }),
      ctx.call("Start Awarding (raced)", "POST", "/proposal", buildProposalBody({ eventGroupUuid: b.eventGroupUuid }), { expect: "any" }),
    ]);
    await sleep(2500);
    const req = await requestOf(b.egId);
    const waiting = !!req && req.status === 1;
    const proposalUuid = w.ok && w.data?.uuid ? String(w.data.uuid) : undefined;
    ctx.check("exactly one of the two went through", (a.ok ? 1 : 0) + (w.ok ? 1 : 0) === 1, `approval ${a.ok ? "accepted" : `refused (${a.message ?? a.status})`}; Start Awarding ${w.ok ? "accepted" : `refused (${w.message ?? w.status})`}`);
    ctx.check("never a waiting approval together with an open proposal", !(waiting && proposalUuid), waiting && proposalUuid ? "both exist on the project" : undefined);
    if (proposalUuid) await ctx.call("Discard the raced proposal (clean-up)", "POST", "/proposal/discard_draft_proposal", { proposal_uuid: proposalUuid }, { expect: "any" });
    if (waiting && req) await ctx.call("Recall the raced approval (clean-up)", "POST", `/approval_workflow/approval_requests/${req.uuid}/withdraw_approval`, { remarks: "Recalled — raced test", attachments: [] }, { expect: "any" });
  },
});

// ── For a person: what the review named that this pack cannot reach by API ────
const person = (title: string, why: string, steps: string[], expected: string, pre: string): FeatureCase => ({ id: id(), title, stage: 3, priority: "P1", kind: "Edge", preconditions: pre, steps, expected, manual: why, run: async () => undefined });
C.push(person("A new version of the project while the approval waits withdraws the old version's request (no RFQ 2 on the old version later)", "the review asked for it and the dev has not answered; making versions leaves drafts on Amity that the pack cannot clean — a person's run",
  ["Raise the approval on a closed RFQ; create a new version of the project.", "Read the old version's request; approve it if it still waits."], "The old version's request is withdrawn when the version is made; approving it later never creates RFQ 2 on the old version.", "Amity University; a closed laptop RFQ."));
C.push(person("Cloning a project that has an RFQ 2 gives a clean draft (RFQ 2 is not copied as a second plain RFQ)", "the review found the clone copies RFQ 2 as a second RFQ and fails on save; cloning leaves drafts the pack cannot clean",
  ["Clone a project whose RFQ 2 exists.", "Open the clone's draft and save it."], "The clone has one RFQ and saves; it carries no approval state from the original.", "Amity University; a project with RFQ 2."));
C.push(person("The pop-up's preview does not reveal the L1 vendor and total while bids are still masked (unlock with OTP first)", "bid masking is a company setting the pack never switches; needs a masked project and the OTP unlock — a person's run",
  ["On a company with bid masking on, close an RFQ and open the pop-up before unlocking the bids."], "The preview hides the L1 vendor and value until the bids are unlocked.", "A company with bid masking on."));
C.push(person("RFQ 2 continued to an auction: the Master QCS and the auction summary still show the approved value, the best RFQ 2 value and the price recovered", "Convert to Auction on RFQ 2 and awarding on the auction run for a long time on Amity; the review found both figures blank — a person's run after the fix",
  ["Convert a live RFQ 2 to an auction; vendors bid; end it; award on the auction.", "Read Master QCS and download the auction summary report."], "Both show the approved value, the best RFQ 2 value and the price recovered; the best RFQ 2 value comes from RFQ 2, not from the auction's bids.", "Amity University; a project with RFQ 2."));
C.push(person("An approver outside the company cannot be put on a step from the pop-up", "trying it would send a real person outside Amity an approval — never by automation",
  ["In the pop-up, pick a workflow with 'approver can be chosen' and choose a user of another company."], "The submit is refused; no one outside the company is asked.", "Amity University; a workflow with a choosable approver step."));
C.push(person("A delegate of the approver can approve the in-principle request", "needs a delegation set up on a real approver's account — the tester's call",
  ["The approver delegates approvals to a QA user; raise the approval; the delegate opens Pending on me and approves."], "The delegate sees the card and can approve; RFQ 2 is created.", "Amity University; a delegation from the approver to a QA user."));
C.push(person("Turning the feature off after a rejection does not leave the project stuck (awarding RFQ 1 is possible again, or the approval can be raised)", "switching the company's feature setting needs the tester's yes and is put back afterwards",
  ["Reject an approval; switch the In-Principle feature off for the company; click Start Awarding; switch it back."], "With the feature off the project is not stuck: Start Awarding works (or the message says what to do).", "Amity University; the feature setting."));
// ── Clean-up ─────────────────────────────────────────────────────────────────
C.push({
  id: id(), title: "Clean-up: the QA IPA projects of this run are withdrawn", stage: 5, priority: "P3", kind: "Positive",
  preconditions: "The projects built by this run (titled QA IPA …).",
  steps: ["Withdraw each project with a remark (the attempt pending on it, if any, is withdrawn with it).", "Read each one back."],
  expected: "Every QA IPA project of this run reads withdrawn (one the app will not withdraw is reported, not forced).",
  run: async (ctx) => {
    const built = Object.values(ctx.state.events) as Built[];
    if (!built.length) { ctx.note("Nothing to clean up", "no project was built in this run"); return; }
    for (const b of built) { const r = await withdrawEvent(ctx, b); ctx.check(`${b.ref} is withdrawn`, r.ok ? true : null, r.ok ? undefined : `the app said ${r.status} ${r.message ?? ""} — left as it is`); }
  },
});

registerPack({
  id: "in-principle",
  label: "In-Principle Approval & price recovery (RFQ 2)",
  what: "Submit a closed RFQ for approval at its L1 value; while it waits RFQ 1 is locked (no awarding, no line item / T&C edits, no extend, no lots, no counter offer, a vendor's revise refused with the supplier's plain message); the history and Pending on me; approve → RFQ 2 created and published (one carried bid per vendor, no second publish), a lower quote and the price recovered; a rejection needs a reason, keeps the project active and blocks awarding until a new attempt; recall; the raise-vs-award race; what a vendor can and cannot see. Edges the API cannot reach are listed for a person.",
  companyId: AMITY,
  companyName: "Amity University",
  minutes: 40,
  cases: C,
});
