/**
 * FEATURE PACK — Stage-based tie ranking (backend #18139, company setting "Use Stage Based Tie Ranking").
 *
 * The rule under test: when vendors tie on the best price, the buyer sees L2, L2, L3 today (everyone moves down
 * one). With the setting ON, once awarding has started on a round whose bidding has ended, the tied best vendors
 * read L1, L1, L2 — on the buyer's screens, the Master QCS, the awarding proposal and the reports. Before awarding,
 * and on a company with the setting OFF, nothing changes. Vendors always see today's rule.
 *
 * Runs on DLF Hospitality (UAT 43386, the only company with the setting ON) as its named QA buyer, with DLF's shared
 * test vendors Demo1/2/3/4/6 quoting the prices each case names; the control cases run on PROCOL DEMO (198678,
 * setting OFF) with its QA_Platform vendors. Every event the pack makes is titled "QA TIE …" and withdrawn at the end.
 */
import { registerPack, type FeatureCase, type PackCtx } from "./core.js";
import { awardLine, buildEvent, closeRound, counterOffer, discardProposal, downloadReport, expectRanks, proposalWorkflows, rankInReport, readProposal, readRanks, rejectBid, startAwarding, stageClock, surrogateBid, vendorAnswersCounterOffer, withdrawEvent, type Built } from "./procol.js";

const DLF = 43386;
const DEMO = 198678;
const D = ["Demo1", "Demo2", "Demo3", "Demo4", "Demo6"];

type Ranks = Record<string, number>;
const rk = (names: string[], ranks: number[]): Ranks => Object.fromEntries(names.map((n, i) => [n, ranks[i]]));
const quotes = (names: string[], prices: number[]) => names.map((n, i) => `${n} ₹${prices[i]}`).join(", ");

let n = 0;
const id = () => `TIE-API-${String(++n).padStart(3, "0")}`;

function build(key: string, title: string, vendors: string[], prices: Array<number | undefined>, extra: { companyId?: number; what?: string; sell?: boolean } = {}): FeatureCase {
  const onDemo = extra.companyId === DEMO;
  return {
    id: id(), title: `Set-up: ${title}`, stage: 1, priority: "P1", kind: "Positive", needs: undefined,
    preconditions: onDemo ? "PROCOL DEMO (the setting “Use Stage Based Tie Ranking” is OFF there) with its QA_Platform test vendors." : "DLF Hospitality with the setting “Use Stage Based Tie Ranking” ON, and its shared test vendors Demo1, Demo2, Demo3, Demo4, Demo6.",
    steps: [
      `Create an RFQ with one line item (10 units) and invite only ${vendors.join(", ")}.`,
      `Publish it with a 20-minute bidding window and a 2-minute evaluation time.`,
      ...(prices.some((p) => p !== undefined) ? [`Each vendor signs in to the supplier app and quotes its price: ${quotes(vendors.filter((_, i) => prices[i] !== undefined), prices.filter((p) => p !== undefined) as number[])}.`] : ["No vendor quotes yet."]),
    ],
    expected: `The event is live with ${vendors.length} vendors invited and ${prices.filter((p) => p !== undefined).length} quotes on the round${extra.what ? ` — ${extra.what}` : ""}.`,
    run: async (ctx) => { await buildEvent(ctx, { key, title: `QA TIE ${key} ${Date.now().toString(36).slice(-4)}`, vendors, prices: prices as number[], minutes: onDemo ? 3 : 20, evalMinutes: onDemo ? 1 : 2, companyId: extra.companyId, sell: extra.sell }); if (extra.companyId) (ctx.state.events[key] as any).companyId = extra.companyId; },
  };
}

function beforeAwarding(key: string, title: string, expected: Ranks, opts: { close?: boolean; why?: string } = {}): FeatureCase {
  const names = Object.keys(expected);
  const want = names.map((nm) => `${nm} ${expected[nm]}`).join(", ");
  return {
    id: id(), title, stage: 3, priority: "P0", kind: "Positive", needs: key,
    preconditions: `The event of the set-up case before, with its quotes placed.`,
    steps: opts.close ? ["End Submission Time from the Settings menu, then End Evaluation Time (bidding is over, awarding has not started).", "Open Master QCS and read every vendor's Rank."] : ["While bidding is still open, open Master QCS and read every vendor's Rank."],
    expected: `${opts.why ? `${opts.why} ` : ""}The ranks read ${want}.`,
    run: async (ctx) => {
      const b = ctx.event<Built>(key);
      if (opts.close) { const c = await closeRound(ctx, b); ctx.check("bidding and evaluation are over on the round", c.over, c.over ? undefined : `the round is still ${c.current} (ends ${c.extra - c.now} s from now)`); }
      const rows = await readRanks(ctx, b, { title: "Read every vendor's Rank on Master QCS" });
      expectRanks(ctx, rows, expected, opts.close ? "before awarding (bidding over)" : "while bidding is open");
    },
  };
}

function duringAwarding(key: string, title: string, expected: Ranks, opts: { why?: string; keep?: boolean } = {}): FeatureCase {
  const want = Object.keys(expected).map((nm) => `${nm} ${expected[nm]}`).join(", ");
  return {
    id: id(), title, stage: 4, priority: "P0", kind: "Positive", needs: key,
    preconditions: "The same event, bidding and evaluation over, no awarding started.",
    steps: ["Click Start Awarding (an awarding proposal opens as a draft).", "Open Master QCS and read every vendor's Rank."],
    expected: `${opts.why ? `${opts.why} ` : ""}The ranks read ${want}.`,
    run: async (ctx) => {
      const b = ctx.event<Built>(key);
      const c = await stageClock(ctx, b);
      if (!c.over) throw new (await import("./core.js")).PackNotRun(`bidding on ${b.ref} is not over yet (${c.current}); the case before should have ended it`);
      const { proposalUuid } = await startAwarding(ctx, b);
      if (!proposalUuid) return;
      const rows = await readRanks(ctx, b, { title: "Read every vendor's Rank on Master QCS, awarding started" });
      expectRanks(ctx, rows, expected, "during awarding");
    },
  };
}

const C: FeatureCase[] = [];

// ── Flow A: five vendors, a tie at the top ───────────────────────────────────
const A = [1000, 1000, 1100, 1100, 1300];
C.push(build("tieTop", "five vendors, two tied at the best price (₹1,000, ₹1,000, ₹1,100, ₹1,100, ₹1,300)", D, A));
C.push(beforeAwarding("tieTop", "While bidding is open the tied best vendors read L2, L2 (today's rule, no L1)", rk(D, [2, 2, 3, 3, 4]), { why: "Before awarding nothing changes: the tie pushes everyone down one." }));
C.push(beforeAwarding("tieTop", "After End Submission Time and End Evaluation Time the ranks still read L2, L2, L3, L3, L4", rk(D, [2, 2, 3, 3, 4]), { close: true, why: "Bidding over but awarding not started is still 'before awarding'." }));
C.push({
  id: id(), title: "Reports before awarding show the tied best vendors as rank 2 (comparison reports match the screen)", stage: 3, priority: "P1", kind: "Positive", needs: "tieTop",
  preconditions: "The same event, bidding over, awarding not started.",
  steps: ["Download the Comparison report (horizontal) and the Comparison report (vertical) from Download Reports with every column ticked.", "Read each vendor's rank in the files."],
  expected: "Both reports show Demo1 and Demo2 as rank 2, Demo3 and Demo4 as 3, Demo6 as 4 — the same as the screen.",
  run: async (ctx) => {
    const b = ctx.event<Built>("tieTop");
    for (const cat of ["auction_bids_comparison_report", "auction_bids_comparison_report_beta"]) {
      const r = await downloadReport(ctx, b, cat);
      if (!r.ok || !r.rows.length) continue;
      const got = rankInReport(r.rows, D);
      for (const [nm, want] of Object.entries(rk(D, [2, 2, 3, 3, 4]))) ctx.check(`${nm} reads rank ${want} in the ${cat.includes("beta") ? "vertical" : "horizontal"} comparison report`, got[nm] === null ? null : got[nm] === want, got[nm] === null ? "no rank cell found for this vendor in the file" : got[nm] === want ? undefined : `the file says ${got[nm]}`);
    }
  },
});
C.push(duringAwarding("tieTop", "Start Awarding: the tied best vendors become L1, L1 and the rest move up (L1, L1, L2, L2, L3)", rk(D, [1, 1, 2, 2, 3]), { why: "With the setting ON and bidding over, awarding in progress uses dense ranks from 1." }));
C.push({
  id: id(), title: "The awarding proposal counts the second tied vendor's award as L1 value, not non-L1", stage: 4, priority: "P1", kind: "Positive", needs: "tieTop",
  preconditions: "The same event with its awarding proposal open as a draft (ranks L1, L1, L2, L2, L3).",
  steps: ["On the proposal, award the whole quantity (10 units) to Demo2 — the second of the two tied best vendors.", "Read the proposal's Total L1 Value and Total Non L1 Value."],
  expected: "Total L1 Value is ₹10,000 and Total Non L1 Value is ₹0: both tied vendors are L1 during awarding.",
  run: async (ctx) => {
    const b = ctx.event<Built>("tieTop");
    const p = ctx.state.values["proposal:tieTop"];
    if (!p) throw new (await import("./core.js")).PackNotRun("no awarding proposal is open from the case before");
    await awardLine(ctx, b, p, b.vendors[1], 10);
    const r = await readProposal(ctx, b, p);
    const pv = r.data?.proposal_values ?? {};
    const num = (s: unknown) => Number(String(s ?? "").replace(/[^\d.]/g, ""));
    ctx.check("Total L1 Value is ₹10,000", num(pv.total_l1_proposal) === 10000, `it reads ${pv.total_l1_proposal ?? "nothing"}`);
    ctx.check("Total Non L1 Value is ₹0", num(pv.total_non_l1_proposal) === 0, `it reads ${pv.total_non_l1_proposal ?? "nothing"}`);
    ctx.check("the proposal does not flag 'L1 not awarded'", pv.l1_not_awarded === false, `l1_not_awarded reads ${JSON.stringify(pv.l1_not_awarded)}`);
  },
});
C.push({
  id: id(), title: "Reports during awarding show the tied best vendors as rank 1 (reports follow the stage at download time)", stage: 4, priority: "P1", kind: "Positive", needs: "tieTop",
  preconditions: "The same event with its awarding proposal open as a draft.",
  steps: ["Download the Comparison report (horizontal) and the Comparison report (vertical) again.", "Read each vendor's rank in the files."],
  expected: "Both reports now show Demo1 and Demo2 as rank 1, Demo3 and Demo4 as 2, Demo6 as 3 — the same as the screen during awarding.",
  run: async (ctx) => {
    const b = ctx.event<Built>("tieTop");
    for (const cat of ["auction_bids_comparison_report", "auction_bids_comparison_report_beta"]) {
      const r = await downloadReport(ctx, b, cat);
      if (!r.ok || !r.rows.length) continue;
      const got = rankInReport(r.rows, D);
      for (const [nm, want] of Object.entries(rk(D, [1, 1, 2, 2, 3]))) ctx.check(`${nm} reads rank ${want} in the ${cat.includes("beta") ? "vertical" : "horizontal"} comparison report during awarding`, got[nm] === null ? null : got[nm] === want, got[nm] === null ? "no rank cell found for this vendor in the file" : got[nm] === want ? undefined : `the file says ${got[nm]}`);
    }
  },
});
C.push({
  id: id(), title: "Which approval would take the award: the tied L1 vendor is not sent as a non-L1 award", stage: 4, priority: "P2", kind: "Positive", needs: "tieTop",
  preconditions: "The same event with Demo2 awarded on the draft proposal.",
  steps: ["Read the approval workflows the app would route this proposal to (nothing is submitted)."],
  expected: "The app answers with the workflow list (or none) without an error; no rule meant for a non-L1 award is triggered by the tied L1 vendor.",
  run: async (ctx) => {
    const b = ctx.event<Built>("tieTop");
    const p = ctx.state.values["proposal:tieTop"];
    if (!p) throw new (await import("./core.js")).PackNotRun("no awarding proposal is open from the case before");
    const { flows } = await proposalWorkflows(ctx, b, p);
    ctx.check(`the app lists the workflows that apply (${flows.length})`, true, flows.map((f) => f.name).join(", ") || "none applies");
    const nonL1 = flows.filter((f) => /non[\s-]?l1/i.test(JSON.stringify(f.conditions ?? f)));
    ctx.check("no non-L1 award rule is triggered for the tied L1 vendor", nonL1.length === 0, nonL1.length ? `${nonL1.map((f) => f.name).join(", ")} would apply` : undefined);
  },
});
C.push({
  id: id(), title: "Cancel awarding: the ranks go back to L2, L2, L3, L3, L4", stage: 4, priority: "P0", kind: "Positive", needs: "tieTop",
  preconditions: "The same event with its draft awarding proposal.",
  steps: ["Discard the draft awarding proposal (Cancel awarding).", "Open Master QCS and read every vendor's Rank."],
  expected: "With no awarding in progress the before-awarding rule applies again: Demo1 2, Demo2 2, Demo3 3, Demo4 3, Demo6 4.",
  run: async (ctx) => {
    const b = ctx.event<Built>("tieTop");
    const p = ctx.state.values["proposal:tieTop"];
    if (!p) throw new (await import("./core.js")).PackNotRun("no awarding proposal is open from the case before");
    const r = await discardProposal(ctx, b, p);
    if (!r.ok) return;
    const rows = await readRanks(ctx, b, { title: "Read every vendor's Rank on Master QCS after awarding was cancelled" });
    expectRanks(ctx, rows, rk(D, [2, 2, 3, 3, 4]), "after awarding was cancelled");
  },
});
C.push(duringAwarding("tieTop", "Start Awarding again: the ranks read L1, L1, L2, L2, L3 once more", rk(D, [1, 1, 2, 2, 3]), { why: "A new draft proposal puts the round back in awarding." }));

// ── Flow B: a tie below L1 — nothing changes ─────────────────────────────────
const B4 = D.slice(0, 4);
C.push(build("tieBelow", "a tie below the best price (₹100, ₹105, ₹105, ₹110)", B4, [100, 105, 105, 110]));
C.push(beforeAwarding("tieBelow", "A tie below L1 reads L1, L2, L2, L3 before awarding (no bump: the best price is not tied)", rk(B4, [1, 2, 2, 3]), { close: true }));
C.push(duringAwarding("tieBelow", "A tie below L1 still reads L1, L2, L2, L3 during awarding (unchanged)", rk(B4, [1, 2, 2, 3])));

// ── Flow C: a three-way tie at the top ───────────────────────────────────────
C.push(build("threeWay", "a three-way tie at the best price (₹100, ₹100, ₹100, ₹105)", B4, [100, 100, 100, 105]));
C.push(beforeAwarding("threeWay", "Three vendors tied at the top read L2, L2, L2, L3 before awarding", rk(B4, [2, 2, 2, 3]), { close: true }));
C.push(duringAwarding("threeWay", "Three vendors tied at the top read L1, L1, L1, L2 during awarding", rk(B4, [1, 1, 1, 2])));

// ── Flow D: no tie — nothing changes ─────────────────────────────────────────
const D3 = D.slice(0, 3);
C.push(build("noTie", "no tie (₹100, ₹102, ₹105)", D3, [100, 102, 105]));
C.push(beforeAwarding("noTie", "With no tie the ranks read L1, L2, L3 before awarding", rk(D3, [1, 2, 3]), { close: true }));
C.push(duringAwarding("noTie", "With no tie the ranks read L1, L2, L3 during awarding (unchanged)", rk(D3, [1, 2, 3])));

// ── Flow E: a counter offer breaks the tie ───────────────────────────────────
C.push(build("counter", "two vendors tied at ₹1,000 and a third at ₹1,100, for a counter offer", D3, [1000, 1000, 1100]));
C.push({
  id: id(), title: "A counter offer accepted by one tied vendor breaks the tie: the ranks read L1, L2, L3 before awarding", stage: 2, priority: "P1", kind: "Positive", needs: "counter",
  preconditions: "The event of the set-up case before, bidding open, Demo1 and Demo2 tied at ₹1,000.",
  steps: ["Send Demo2 a counter offer of ₹950 per unit.", "Demo2 signs in to the supplier app and accepts it.", "End Submission Time and End Evaluation Time.", "Open Master QCS and read every vendor's Rank."],
  expected: "Demo2 is now the lone best price: Demo2 1, Demo1 2, Demo3 3.",
  run: async (ctx) => {
    const b = ctx.event<Built>("counter");
    const { reply, requestUuid } = await counterOffer(ctx, b, b.vendors[1], 950);
    if (!reply.ok) return;
    if (!requestUuid) { ctx.check("the counter offer is recorded on Demo2's bid", false, "no counter offer request was found on the bid — the vendor cannot answer it"); return; }
    ctx.check("the counter offer is recorded on Demo2's bid", true);
    await vendorAnswersCounterOffer(ctx, b, b.vendors[1], requestUuid, "accepted");
    const c = await closeRound(ctx, b);
    ctx.check("bidding and evaluation are over on the round", c.over, c.over ? undefined : `the round is still ${c.current}`);
    const rows = await readRanks(ctx, b, { title: "Read every vendor's Rank on Master QCS after the counter offer" });
    expectRanks(ctx, rows, { Demo2: 1, Demo1: 2, Demo3: 2 + 1 }, "after the accepted counter offer, before awarding");
  },
});
C.push(duringAwarding("counter", "After the counter offer the ranks read L1, L2, L3 during awarding too", { Demo2: 1, Demo1: 2, Demo3: 3 }));

// ── Flow F: a surrogate bid makes the tie ────────────────────────────────────
C.push(build("surrogate", "Demo1 ₹1,000 and Demo2 ₹1,100, Demo3 invited without a quote (a surrogate bid follows)", D3, [1000, 1100, undefined]));
C.push({
  id: id(), title: "A surrogate bid at the best price makes a tie: L2, L3, L2 before awarding", stage: 2, priority: "P1", kind: "Positive", needs: "surrogate",
  preconditions: "The event of the set-up case before, bidding open, Demo3 invited with no quote.",
  steps: ["Enter a surrogate bid of ₹1,000 per unit on behalf of Demo3.", "End Submission Time and End Evaluation Time.", "Open Master QCS and read every vendor's Rank."],
  expected: "Demo1 and Demo3 tie at the top: Demo1 2, Demo3 2, Demo2 3 (today's rule before awarding).",
  run: async (ctx) => {
    const b = ctx.event<Built>("surrogate");
    const r = await surrogateBid(ctx, b, b.vendors[2], 1000);
    if (!r.ok) return;
    const c = await closeRound(ctx, b);
    ctx.check("bidding and evaluation are over on the round", c.over, c.over ? undefined : `the round is still ${c.current}`);
    const rows = await readRanks(ctx, b, { title: "Read every vendor's Rank on Master QCS after the surrogate bid" });
    expectRanks(ctx, rows, { Demo1: 2, Demo3: 2, Demo2: 3 }, "with the surrogate bid, before awarding");
  },
});
C.push(duringAwarding("surrogate", "With the surrogate tie, Start Awarding reads L1, L1, L2", { Demo1: 1, Demo3: 1, Demo2: 2 }));

// ── Flow G: a tied vendor is rejected midway ─────────────────────────────────
C.push(build("reject", "two vendors tied at ₹1,000 and a third at ₹1,100, for a rejection midway", D3, [1000, 1000, 1100]));
C.push({
  id: id(), title: "Rejecting one tied vendor's bid midway removes the tie: the ranks read L1, L2 before awarding", stage: 3, priority: "P1", kind: "Edge", needs: "reject",
  preconditions: "The event of the set-up case before, Demo1 and Demo2 tied at ₹1,000.",
  steps: ["End Submission Time and End Evaluation Time.", "Reject Demo1's bid with a remark (Reject Bid).", "Open Master QCS and read every vendor's Rank."],
  expected: "Demo2 1, Demo3 2; the rejected Demo1 holds no rank and no longer moves the others.",
  run: async (ctx) => {
    const b = ctx.event<Built>("reject");
    const c = await closeRound(ctx, b);
    ctx.check("bidding and evaluation are over on the round", c.over, c.over ? undefined : `the round is still ${c.current}`);
    const r = await rejectBid(ctx, b, b.vendors[0]);
    if (!r.ok) return;
    const rows = await readRanks(ctx, b, { title: "Read every vendor's Rank on Master QCS after the rejection" });
    expectRanks(ctx, rows, { Demo2: 1, Demo3: 2 }, "after Demo1's rejection, before awarding");
    const d1 = rows.find((x) => x.name === "Demo1");
    ctx.check("Demo1, rejected, holds no rank any more", !!d1 && d1.rank === null, `Demo1 reads rank ${d1?.rank ?? "–"}`);
  },
});
C.push(duringAwarding("reject", "After the rejection, Start Awarding reads L1, L2 (no tie left)", { Demo2: 1, Demo3: 2 }));

// ── Flow H: the control company (setting OFF) ────────────────────────────────
const Q = ["QA vendor 1", "QA vendor 2", "QA vendor 3"];
C.push({
  ...build("control", "the control company PROCOL DEMO (setting OFF): three QA vendors, two tied at ₹100", Q, [100, 100, 110], { companyId: DEMO }),
  steps: ["On PROCOL DEMO, create an RFQ with one line item and invite three QA_Platform test vendors.", "Publish it; two vendors quote ₹100 and the third ₹110."],
});
C.push({
  id: id(), title: "Control company (setting OFF): the tie reads L2, L2, L3 before awarding", stage: 3, priority: "P0", kind: "Positive", needs: "control",
  preconditions: "The PROCOL DEMO event of the case before (the setting “Use Stage Based Tie Ranking” is OFF there).",
  steps: ["Wait for the 3-minute bidding window and the evaluation time to pass (PROCOL DEMO does not allow End Submission Time).", "Download the Comparison report (vertical) and read every vendor's rank (PROCOL DEMO's Master QCS has no Rank column; the report must match the screen)."],
  expected: "Today's rule: the two tied vendors read rank 2, the third 3.",
  run: async (ctx) => {
    const b = ctx.event<Built>("control");
    const c = await closeRound(ctx, b);
    ctx.check("bidding and evaluation are over on the round", c.over, c.over ? undefined : `the round is still ${c.current}`);
    await controlRanks(ctx, b, [2, 2, 3], "on the control company, before awarding");
  },
});
C.push({
  id: id(), title: "Control company (setting OFF): Start Awarding leaves the tie at L2, L2, L3", stage: 4, priority: "P0", kind: "Positive", needs: "control",
  preconditions: "The same PROCOL DEMO event, bidding over.",
  steps: ["Click Start Awarding.", "Download the Comparison report (vertical) again and read every vendor's rank."],
  expected: "Nothing changes with the setting OFF: 2, 2, 3 during awarding as well.",
  run: async (ctx) => {
    const b = ctx.event<Built>("control");
    const { proposalUuid } = await startAwarding(ctx, b);
    if (!proposalUuid) return;
    await controlRanks(ctx, b, [2, 2, 3], "on the control company, during awarding");
  },
});

/** the control company's ranks, from the vertical comparison report (its Master QCS carries no Rank column) */
async function controlRanks(ctx: PackCtx, b: Built, ranks: number[], what: string): Promise<void> {
  const names = b.vendors.map((v) => v.name);
  const r = await downloadReport(ctx, b, "auction_bids_comparison_report_beta");
  if (!r.ok || !r.rows.length) return;
  const got = rankInReport(r.rows, names);
  names.forEach((nm, i) => ctx.check(`${nm} reads rank ${ranks[i]} ${what}`, got[nm] === null ? null : got[nm] === ranks[i], got[nm] === null ? "no rank cell found for this vendor in the report" : got[nm] === ranks[i] ? undefined : `the report says ${got[nm]}`));
}

// ── Clean-up ─────────────────────────────────────────────────────────────────
C.push({
  id: id(), title: "Clean-up: every event this run made is withdrawn", stage: 5, priority: "P3", kind: "Positive",
  preconditions: "The events built by this run (titled QA TIE …).",
  steps: ["Withdraw each event the run built, with a remark.", "Read each one back."],
  expected: "Every QA TIE event of this run reads withdrawn (a closed event the app will not withdraw is reported, not forced).",
  run: async (ctx) => {
    const built = Object.values(ctx.state.events) as Built[];
    if (!built.length) { ctx.note("Nothing to clean up", "no event was built in this run"); return; }
    for (const b of built) { const r = await withdrawEvent(ctx, b); ctx.check(`${b.ref} is withdrawn`, r.ok ? true : null, r.ok ? undefined : `the app said ${r.status} ${r.message ?? ""} — left as it is`); }
  },
});

registerPack({
  id: "tie-ranking",
  label: "Tie bid — stage-based tie ranking",
  what: "Tied best vendors read L2, L2 before awarding and L1, L1 once awarding starts (setting ON, bidding over): Master QCS, the proposal's L1 value and the reports, with counter offers, surrogate bids, a rejection midway and a control company with the setting OFF.",
  companyId: DLF,
  companyName: "DLF Hospitality",
  alsoCompany: { companyId: DEMO, companyName: "PROCOL DEMO" },
  minutes: 45,
  cases: C,
});
