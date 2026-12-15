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
import { nowSec } from "./procol.js";
import { awardLine, bidSheet, buildEvent, closeRound, convertToAuction, counterOffer, discardProposal, downloadReport, eventIndicators, expectRanks, extendSubmission, proposalWorkflows, quoteDetails, rankInReport, readProposal, readRanks, readStageRanks, rejectBid, sleep, startAwarding, stageClock, surrogateBid, vendorAnswersCounterOffer, vendorQuote, vendorSession, withdrawEvent, type Built } from "./procol.js";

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


/**
 * THE OTHER PLACES THE SAME RANK SHOWS (8 Dec 2026 — the dev's review of #18139 found most slips here, not on Master
 * QCS): the quote page the approval bar reads ("This is not your L1 vendor"), the bid sheet, the Responses list's
 * indicators and colours, and the vendor's own view, which must keep today's rule. Read in both orders (quote page
 * first, then sheet first) because the two share a cache the review found stale once awarding starts.
 */
function secondPlaces(key: string, title: string, expected: Ranks, when: string, opts: { order: "quote-first" | "sheet-first"; vendorStays: number; stage: 3 | 4 }): FeatureCase {
  const names = Object.keys(expected);
  const want = names.map((nm) => `${nm} ${expected[nm]}`).join(", ");
  return {
    id: id(), title, stage: opts.stage, priority: "P0", kind: "Positive", needs: key,
    preconditions: `The same event ${when}.`,
    steps: [
      opts.order === "quote-first" ? "Open the second tied vendor's quote page (Responses → the quote the approval bar reads), then the first tied vendor's bid sheet." : "Open the first tied vendor's bid sheet, then the second tied vendor's quote page (the other order).",
      "Read the Responses list's ranks and traffic-light colours.",
      "Sign in to the supplier app as the first tied vendor and read their own rank.",
    ],
    expected: `Every buyer place reads ${want}; the vendor still reads their own rank as ${opts.vendorStays} (today's rule); the colours are recorded for the product call on traffic lights.`,
    run: async (ctx) => {
      const b = ctx.event<Built>(key);
      const [v1, v2] = [b.vendors[0], b.vendors[1]];
      const reads: Array<{ place: string; v: typeof v1; rank: number | null; color?: string; best?: boolean; seen: boolean }> = [];
      const q = async () => { const r = await quoteDetails(ctx, b, v2); reads.push({ place: `${v2.name}'s quote page`, v: v2, ...r }); };
      const sh = async () => { const r = await bidSheet(ctx, b, v1); reads.push({ place: `${v1.name}'s bid sheet`, v: v1, ...r }); };
      if (opts.order === "quote-first") { await q(); await sh(); } else { await sh(); await q(); }
      const ind = await eventIndicators(ctx, b);
      for (const row of ind.rows) reads.push({ place: `the Responses list`, v: b.vendors.find((x) => x.name === row.name)!, rank: row.rank, color: row.color, best: row.best, seen: row.seen });
      // DLF's RFQ templates show no rank NUMBER on these places (the Responses list has no Rank column, the quote page's rank
      // box is empty); then the place cannot contradict Master QCS, and the Responses list's "best bidder" mark is checked instead
      const bestWanted = Math.min(...Object.values(expected));
      for (const r of reads) {
        const w = expected[r.v.name];
        if (w === undefined) continue;
        if (r.rank !== null) ctx.check(`${r.v.name} reads rank ${w} on ${r.place} ${when}`, r.rank === w, r.rank === w ? undefined : `it reads ${r.rank}`);
        else ctx.check(`${r.v.name}: ${r.place} ${when} shows no rank number (DLF's RFQ template keeps it empty there) — nothing to contradict Master QCS`, null, r.seen ? "the rank box is empty" : "no rank box on this page");
        if (r.best !== undefined) ctx.check(`${r.v.name} ${w === bestWanted ? "carries" : "does not carry"} the best-bidder mark on ${r.place} ${when}`, r.best === (w === bestWanted), `best bidder reads ${r.best}`);
      }
      const colours = reads.filter((r) => r.color).map((r) => `${r.v.name} ${r.color} (${r.place})`);
      if (colours.length) ctx.check(`traffic-light colours ${when} (recorded — product decides whether a tied L1 gets the L1 colour)`, null, colours.join("; "));
      const vapi = await vendorSession(ctx, v1);
      const mine = await eventIndicators(ctx, b, { api: vapi, as: v1.name });
      const me = mine.rows.find((x) => x.name === v1.name);
      ctx.check(`${v1.name} reads their own rank as ${opts.vendorStays} on the supplier app ${when} (vendors keep today's rule)`, !me || me.rank === null ? null : me.rank === opts.vendorStays, !me || me.rank === null ? "no rank number shown to the vendor (DLF RFQs show vendors no rank)" : me.rank === opts.vendorStays ? undefined : `the vendor reads ${me.rank}`);
      const others = mine.reply.ok ? b.vendors.filter((x) => x.name !== v1.name && JSON.stringify(mine.reply.data ?? {}).includes(x.companyUuid)) : [];
      if (mine.reply.ok) ctx.check(`${v1.name}'s own view carries no other vendor's row`, others.length === 0, others.length ? `it carries ${others.map((x) => x.name).join(", ")}` : undefined);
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
C.push(secondPlaces("tieTop", "Before awarding the quote page, the bid sheet, the Responses list and the vendor's own view all read L2, L2 (quote page first)", rk(D, [2, 2, 3, 3, 4]), "before awarding (bidding over)", { order: "quote-first", vendorStays: 2, stage: 3 }));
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
C.push(secondPlaces("tieTop", "During awarding the quote page, the bid sheet and the Responses list read L1, L1 (sheet first — the cache filled before awarding must not be served); the vendor still reads L2", rk(D, [1, 1, 2, 2, 3]), "during awarding", { order: "sheet-first", vendorStays: 2, stage: 4 }));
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
C.push({
  id: id(), title: "Reopen the round during awarding (Extend Submission Time): the ranks go back to L2, L2 while it is live, and read L1, L1 again once it ends", stage: 4, priority: "P1", kind: "Edge", needs: "tieTop",
  preconditions: "The same event with its awarding draft open (ranks L1, L1, L2, L2, L3).",
  steps: ["From the Settings menu, Extend Submission Time by 3 minutes (the round is live again with the draft still there).", "Open Master QCS and read every vendor's Rank.", "End Submission Time and End Evaluation Time again.", "Read Master QCS again and download the Comparison report (vertical)."],
  expected: "While the reopened round is live the ranks follow the live rule (Demo1 2, Demo2 2, Demo3 3, Demo4 3, Demo6 4 — by design, the draft does not count while bidding runs); once it ends they read L1, L1, L2, L2, L3 again, and a freshly downloaded report says the same (no stale copy from before).",
  run: async (ctx) => {
    const b = ctx.event<Built>("tieTop");
    const r = await extendSubmission(ctx, b, 3, { expect: "any" });
    if (!r.ok) { ctx.check("the round can be reopened by Extend Submission Time", null, `the app said ${r.status} ${r.message ?? ""} — the reopen edge is not reachable on this company`); return; }
    await sleep(4000);
    const live = await readRanks(ctx, b, { title: "Read every vendor's Rank while the reopened round is live" });
    expectRanks(ctx, live, rk(D, [2, 2, 3, 3, 4]), "while the reopened round is live (awarding draft still there)");
    const c = await closeRound(ctx, b);
    ctx.check("the reopened round is over again", c.over, c.over ? undefined : `the round is still ${c.current}`);
    const after = await readRanks(ctx, b, { title: "Read every vendor's Rank after the reopened round ended" });
    expectRanks(ctx, after, rk(D, [1, 1, 2, 2, 3]), "after the reopened round ended, awarding still in progress");
    const rep = await downloadReport(ctx, b, "auction_bids_comparison_report_beta");
    if (rep.ok && rep.rows.length) { const got = rankInReport(rep.rows, D); for (const [nm, want] of Object.entries(rk(D, [1, 1, 2, 2, 3]))) ctx.check(`${nm} reads rank ${want} in the vertical comparison report downloaded after the reopen`, got[nm] === null ? null : got[nm] === want, got[nm] === null ? "no rank cell found" : got[nm] === want ? undefined : `the file says ${got[nm]} (a stale copy?)`); }
  },
});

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
    const rows = await readRanks(ctx, b, { title: "Read every vendor's Rank on Master QCS after the rejection", mayBeEmpty: ["Demo1"] });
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
  id: id(), title: "Control company (setting OFF): the tie reads L2, L2, L3 before awarding, in both comparison reports", stage: 3, priority: "P0", kind: "Positive", needs: "control",
  preconditions: "The PROCOL DEMO event of the case before (the setting “Use Stage Based Tie Ranking” is OFF there).",
  steps: ["Wait for the 3-minute bidding window and the evaluation time to pass (PROCOL DEMO does not allow End Submission Time).", "Download the Comparison report (vertical) and the Comparison report (horizontal) and read every vendor's rank (PROCOL DEMO's Master QCS has no Rank column; the reports must match the screen)."],
  expected: "Today's rule: the two tied vendors read rank 2, the third 3, in both reports.",
  run: async (ctx) => {
    const b = ctx.event<Built>("control");
    const c = await closeRound(ctx, b);
    ctx.check("bidding and evaluation are over on the round", c.over, c.over ? undefined : `the round is still ${c.current}`);
    await controlRanks(ctx, b, [2, 2, 3], "on the control company, before awarding", "before");
  },
});
C.push({
  id: id(), title: "Control company (setting OFF): Start Awarding changes nothing — both reports read exactly as before awarding", stage: 4, priority: "P0", kind: "Positive", needs: "control",
  preconditions: "The same PROCOL DEMO event, bidding over.",
  steps: ["Click Start Awarding.", "Download both comparison reports again and compare every vendor's rank with the files downloaded before awarding."],
  expected: "Nothing changes with the setting OFF: 2, 2, 3 during awarding as well, and every rank cell is the same as before awarding (a company without the setting must see no change from this feature).",
  run: async (ctx) => {
    const b = ctx.event<Built>("control");
    const { proposalUuid } = await startAwarding(ctx, b);
    if (!proposalUuid) return;
    await controlRanks(ctx, b, [2, 2, 3], "on the control company, during awarding", "during");
  },
});

/** the control company's ranks, from both comparison reports (its Master QCS carries no Rank column); the "during" read must equal the "before" read */
async function controlRanks(ctx: PackCtx, b: Built, ranks: number[], what: string, phase: "before" | "during"): Promise<void> {
  const names = b.vendors.map((v) => v.name);
  for (const cat of ["auction_bids_comparison_report_beta", "auction_bids_comparison_report"]) {
    const label = cat.endsWith("beta") ? "vertical" : "horizontal";
    const r = await downloadReport(ctx, b, cat);
    if (!r.ok || !r.rows.length) continue;
    const got = rankInReport(r.rows, names);
    names.forEach((nm, i) => ctx.check(`${nm} reads rank ${ranks[i]} in the ${label} report ${what}`, got[nm] === null ? null : got[nm] === ranks[i], got[nm] === null ? "no rank cell found for this vendor in the report" : got[nm] === ranks[i] ? undefined : `the report says ${got[nm]}`));
    const key = `control:${label}:before`;
    if (phase === "before") ctx.state.values[key] = got;
    else if (ctx.state.values[key]) { const was = ctx.state.values[key] as Record<string, number | null>; const same = names.every((nm) => was[nm] === got[nm]); ctx.check(`the ${label} report during awarding is the same as before awarding (setting OFF: no change)`, same, same ? undefined : names.map((nm) => `${nm} ${was[nm] ?? "–"} → ${got[nm] ?? "–"}`).join(", ")); }
  }
}

// ── Flow I: quotes entered in a mixed order (not cheapest first) ─────────────
const MIX = [1100, 1000, 1300, 1000, 1100];
const MIX_BEFORE: Ranks = { Demo2: 2, Demo4: 2, Demo1: 3, Demo6: 3, Demo3: 4 };
const MIX_DURING: Ranks = { Demo2: 1, Demo4: 1, Demo1: 2, Demo6: 2, Demo3: 3 };
C.push(build("mixed", "quotes entered in a mixed order — Demo1 ₹1,100, Demo2 ₹1,000, Demo3 ₹1,300, Demo4 ₹1,000, Demo6 ₹1,100 (the tie is not the first two quotes)", D, MIX));
C.push(beforeAwarding("mixed", "Mixed order: the tied best vendors (the 2nd and 4th to quote) read L2, L2 before awarding", MIX_BEFORE, { close: true, why: "The order the quotes came in must not matter." }));
C.push(duringAwarding("mixed", "Mixed order: Start Awarding reads L1, L1 for the 2nd and 4th vendors to quote", MIX_DURING));
C.push({
  id: id(), title: "Mixed order: the horizontal comparison report's L1 columns are the tied vendors, not the first two quotes", stage: 4, priority: "P1", kind: "Edge", needs: "mixed",
  preconditions: "The same event with its awarding draft open.",
  steps: ["Download the Comparison report (horizontal) with every column ticked.", "Read each vendor's rank in the file."],
  expected: "Demo2 and Demo4 read rank 1, Demo1 and Demo6 rank 2, Demo3 rank 3 — the report sorts by price, not by the order the quotes came in.",
  run: async (ctx) => {
    const b = ctx.event<Built>("mixed");
    const r = await downloadReport(ctx, b, "auction_bids_comparison_report");
    if (!r.ok || !r.rows.length) return;
    const got = rankInReport(r.rows, D);
    for (const [nm, want] of Object.entries(MIX_DURING)) ctx.check(`${nm} reads rank ${want} in the horizontal comparison report during awarding`, got[nm] === null ? null : got[nm] === want, got[nm] === null ? "no rank cell found for this vendor in the file" : got[nm] === want ? undefined : `the file says ${got[nm]}`);
  },
});

// ── Flow J: RFQ awarding started, then converted to an auction (the draft carried over) ─
C.push(build("toAuction", "two vendors tied at ₹1,000 and a third at ₹1,100, to be converted to an auction after awarding started", D3, [1000, 1000, 1100]));
C.push({
  id: id(), title: "Start Awarding on the RFQ, then Convert to Auction: the vendors quote the same tie on the auction", stage: 4, priority: "P1", kind: "Edge", needs: "toAuction",
  preconditions: "The event of the set-up case before, bidding open.",
  steps: ["End Submission Time and End Evaluation Time; click Start Awarding (ranks L1, L1, L2).", "Convert the round to an auction with a 3-minute window for the vendors who quoted.", "Demo1, Demo2 and Demo3 sign in to the supplier app and bid ₹1,000, ₹1,000 and ₹1,100 on the auction (one rupee less each if the auction wants a lower first bid)."],
  expected: "The RFQ's draft is open; the auction is live as a new round with the three bids on it (the same tie at the top).",
  run: async (ctx) => {
    const b = ctx.event<Built>("toAuction");
    const c = await closeRound(ctx, b);
    ctx.check("bidding and evaluation are over on the RFQ", c.over, c.over ? undefined : `the round is still ${c.current}`);
    const { proposalUuid } = await startAwarding(ctx, b);
    if (!proposalUuid) return;
    expectRanks(ctx, await readRanks(ctx, b, { title: "Read the RFQ's ranks with the draft open" }), { Demo1: 1, Demo2: 1, Demo3: 2 }, "on the RFQ during awarding");
    const { auction } = await convertToAuction(ctx, b, 3, 1);
    if (!auction) return;
    ctx.state.values.auctionKey = auction.key;
    if (nowSec() < auction.bidEnd - 3 * 60 + 5) await sleep((auction.bidEnd - 3 * 60 + 5 - nowSec()) * 1000);
    const prices = [1000, 1000, 1100];
    let drop = 0;
    for (const [i, v] of auction.vendors.entries()) {
      let q = await vendorQuote(ctx, auction, v, prices[i] - drop, { stageUuid: auction.stageUuid, expect: "reject", what: "the auction" });
      if (!q.ok && /lower|less|decrement|minimum|below/i.test(q.refusedBy?.message ?? "") && drop === 0) { drop = 1; ctx.note("The auction wants a lower first bid — every vendor bids one rupee less (the tie stays)", q.refusedBy?.message ?? ""); q = await vendorQuote(ctx, auction, v, prices[i] - drop, { stageUuid: auction.stageUuid, expect: "reject", what: "the auction" }); }
      ctx.check(`${v.name}'s auction bid of ₹${prices[i] - drop} is accepted`, q.ok, q.ok ? undefined : `${q.refusedBy?.status ?? ""} ${q.refusedBy?.message ?? "refused"}`);
    }
  },
});
C.push({
  id: id(), title: "When the auction ends, its ranks read L2, L2, L3: the RFQ-time draft does not count for the new round until its own awarding starts", stage: 4, priority: "P0", kind: "Edge", needs: "toAuction",
  preconditions: "The same project with the RFQ's draft open and the auction live with three bids.",
  steps: ["Wait for the auction's window and evaluation to end (or end them from the Settings menu).", "Open the auction's Master QCS and read every vendor's Rank."],
  expected: "Demo1 2, Demo2 2, Demo3 3 — a draft that holds only the RFQ's responses must not switch the auction to awarding ranks.",
  run: async (ctx) => {
    const a = ctx.event<Built>(ctx.state.values.auctionKey ?? "toAuction:auction");
    const c = await closeRound(ctx, a);
    ctx.check("the auction's bidding and evaluation are over", c.over, c.over ? undefined : `the auction is still ${c.current}`);
    expectRanks(ctx, await readStageRanks(ctx, a, "Read the auction's own ranks before its own awarding"), { Demo1: 2, Demo2: 2, Demo3: 3 }, "on the ended auction, before its own awarding");
  },
});
C.push({
  id: id(), title: "Start Awarding on the auction: its tied best vendors read L1, L1 (the carried draft now holds the auction's responses)", stage: 4, priority: "P0", kind: "Edge", needs: "toAuction",
  preconditions: "The same project, auction ended, the RFQ-time draft still open.",
  steps: ["Click Start Awarding on the project (it reopens the carried draft).", "Open the auction's Master QCS and read every vendor's Rank.", "If still L2, L2: award the line item to Demo1 on the draft and read again."],
  expected: "Demo1 1, Demo2 1, Demo3 2 on the auction once awarding on it starts (the draft counts for the auction as soon as it awards the auction's bids).",
  run: async (ctx) => {
    const a = ctx.event<Built>(ctx.state.values.auctionKey ?? "toAuction:auction");
    const { proposalUuid } = await startAwarding(ctx, a, { title: "Click Start Awarding on the project after the auction ended" });
    if (!proposalUuid) return;
    let rows = await readStageRanks(ctx, a, "Read the auction's own ranks after Start Awarding");
    const want = { Demo1: 1, Demo2: 1, Demo3: 2 };
    const ok = Object.entries(want).every(([nm, w]) => rows.find((r) => r.name === nm)?.rank === w);
    if (!ok) { await awardLine(ctx, a, proposalUuid, a.vendors[0], 10); rows = await readStageRanks(ctx, a, "Read the auction's own ranks after a line was awarded on the carried draft"); }
    expectRanks(ctx, rows, want, ok ? "on the auction during awarding" : "on the auction after a line was awarded on the carried draft (Start Awarding alone left the RFQ-time ranks)");
  },
});

// ── For a person: the edges the review named that this pack cannot reach by API ─
const person = (title: string, why: string, steps: string[], expected: string, pre: string): FeatureCase => ({ id: id(), title, stage: 4, priority: "P1", kind: "Edge", preconditions: pre, steps, expected, manual: why, run: async () => undefined });
C.push(person("Two lots: only the lot whose awarding started reads L1, L1; the other lot keeps L2, L2", "splitting a round into lots makes every vendor re-confirm each lot on the supplier portal before it can be awarded (seen 7 Dec 2026) — a person's run",
  ["Build a two-line-item RFQ with Demo1 and Demo2 tied on both; end bidding; split the line items into two lots.", "Each vendor re-confirms both lots on the supplier portal.", "Start Awarding on Lot 1 only; read both lots' Master QCS."], "Lot 1 reads Demo1 1, Demo2 1; Lot 2 still reads Demo1 2, Demo2 2.", "DLF Hospitality; a two-line-item RFQ to Demo1 and Demo2."));
C.push(person("A buyer company invited as a vendor sees the vendor's ranks (today's rule), never the buyer's L1, L1", "needs a company that is a buyer on Procol to be on DLF's vendor list and to quote — the pack never invites anyone but the Demo test vendors",
  ["Invite a buyer company (one that owns events of its own) as a vendor on a DLF RFQ, with Demo1 tied at the same price.", "End bidding; Start Awarding on DLF's side.", "Sign in as that buyer company and open the event's Responses."], "The invited buyer company reads ranks by today's rule (L2, L2), because it is a vendor on this event; DLF's buyer reads L1, L1.", "DLF Hospitality with a buyer company on its vendor list."));
C.push(person("Forward auction (sell): a vendor with no score is not ranked L1", "the dev deferred this fix to a follow-up change, and a forward auction needs its own template on DLF — check once that change is on UAT",
  ["Create a forward (sell) auction; two vendors bid, a third is invited and never bids.", "End the auction; Start Awarding; read Master QCS."], "The vendor without a bid holds no rank; the highest bid is L1.", "DLF Hospitality with a forward auction template."));
C.push(person("Closing a tied best vendor's bid during awarding does not raise the lower-rank approval, and the approver's pending task card reads L1", "DLF's bid-close approval rule goes to a real approver; a QA rule needs the tester's yes and is removed afterwards (7 Dec 2026)",
  ["With a rank-based bid-close approval rule on DLF, end bidding on a tied RFQ and Start Awarding.", "Reject (close) the bid of one tied best vendor.", "As the approver, open Approvals → Pending on me."], "No 'lower rank' approval is raised for the tied L1 vendor; if a request appears, its card reads rank L1, the same as Master QCS.", "DLF Hospitality with a rank-based bid-close approval workflow whose approver is a QA user."));
C.push(person("The bid-accept PDF and the rank-change email a vendor gets during awarding still say L2 (vendors keep today's rule)", "mail, not the API — read the vendor's inbox (Mailpit on UAT) after awarding starts",
  ["With awarding started on a tied RFQ, accept Demo1's bid so the bid-accept PDF is mailed to Demo1.", "Open the PDF and any rank-change email in Demo1's inbox."], "Demo1's PDF and emails show L2 (today's rule), never the buyer's L1.", "DLF Hospitality; Demo1's inbox."));
C.push(person("Two line items: the totals tie but the line items differ — Overall Ranking changes to L1, L1 while each line item keeps its own rank", "the pack builds one line item per event; the two-line-item build is a person's run",
  ["Build an RFQ with two line items; Demo1 quotes ₹100 and ₹200, Demo2 ₹200 and ₹100 (equal totals), Demo3 ₹150 and ₹200.", "End bidding; Start Awarding; read Master QCS."], "Overall Ranking: Demo1 1, Demo2 1, Demo3 2. Line item 1 Rank: Demo1 1, Demo3 2, Demo2 3; line item 2: Demo2 1, Demo1 2, Demo3 2.", "DLF Hospitality; a two-line-item RFQ."));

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
  what: "Tied best vendors read L2, L2 before awarding and L1, L1 once awarding starts (setting ON, bidding over): Master QCS, the quote page, the bid sheet, the Responses list, the proposal's L1 value and the reports; counter offers, surrogate bids, a rejection midway, quotes in a mixed order, a reopened round, RFQ → auction with the draft carried over, the vendor's own view, and a control company with the setting OFF (reports unchanged). Edges the API cannot reach are listed for a person.",
  companyId: DLF,
  companyName: "DLF Hospitality",
  alsoCompany: { companyId: DEMO, companyName: "PROCOL DEMO" },
  minutes: 70,
  cases: C,
});
