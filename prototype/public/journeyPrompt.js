/**
 * THE REGRESSION PAGE'S PROMPT BOX — a journey typed in plain words, read into the "Build your own flow" setup
 * (Aanya, 15 Dec: "user types make an event from PR → these many line items → vendor places bid … and award, so
 * the platform itself defines the journey, ticks the needed steps on the regression suite page, then asks the user
 * to run the journey").
 *
 * No model: the words are read by rules, so the same sentence always gives the same journey, at once and free.
 * What the sentence does not say takes the builder's default and is listed under "I assumed", never hidden.
 * QA vendors only bid (Animesh, 3 Dec); at most two bid for now (the start-state builder makes one or two).
 *
 * parseJourney(text) → { journey: boolean, f: {way, lines, qty, award, po, prNo, bids:[{i, price}], invite:[i]}, notes: [] }
 * `journey` is false when the words name none of PR / event / bid / award / PO — the page then searches the suite.
 */
(function (root) {
  "use strict";
  const NUM = { one: 1, a: 1, an: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const LETTER = { a: 0, b: 1, c: 2, d: 3 };
  const toNum = (w) => (w == null ? NaN : /^\d+$/.test(w) ? Number(w) : NUM[String(w).toLowerCase()] ?? NaN);
  const MAX_BIDDERS = 2;

  /** "vendor 1", "Vendor B", "QA_Platform Vendor 2", "vendor two" → 0-based index, or -1 */
  function vendorIndex(tok) {
    const t = String(tok).toLowerCase();
    if (/^\d$/.test(t)) return Number(t) - 1;
    if (t in LETTER) return LETTER[t];
    if (NUM[t] && NUM[t] <= 4 && !["a", "an", "single"].includes(t)) return NUM[t] - 1;
    return -1;
  }

  function parseJourney(text) {
    const raw = String(text || "").replace(/\s+/g, " ").trim();
    const t = raw.toLowerCase();
    const notes = [];
    const f = { way: "pr", lines: 2, qty: "10", award: false, po: false, prNo: "", bids: [], invite: [] };

    const saysPr = /\b(pr|prs|purchase req[a-z]*|requisition)\b/.test(t);
    const saysEvent = /\b(event|rfq|rfx|tender|sourcing)\b/.test(t);
    const saysBid = /\b(bid|bids|bidding|quote|quotes|quoted|quoting|price|prices)\b/.test(t);
    const saysAward = /\b(award|awards|awarded|awarding|l1|lowest)\b/.test(t);
    const saysPo = /\b(po|pos|purchase order|purchase orders)\b/.test(t);
    // a journey bids, awards or orders — or makes an event (from a PR or new). Words that act on an existing event
    // ("withdraw an event", "extend the RFQ", "filter PRs") are a single check: the page searches the suite for them.
    const other = /\b(withdraw|extend|reschedul|cancel|delete|edit|renam|duplicat|clone|recreat|filter|sort|search|export|download|upload|approv|reject|amend|reopen|setting|permission|role|template|questionnaire|report)\w*/.test(t);
    const makes = /\b(make|makes|create|creates|start|starts|build|new|raise|from|convert|turn)\b/.test(t);
    const journey = saysBid || saysAward || saysPo || ((saysPr || saysEvent) && makes && !other);
    if (!journey) return { journey: false, f, notes };

    // where it starts
    if (/\b(without (a |any )?(pr|purchase req[a-z]*)|no (pr|purchase req[a-z]*)|from scratch|new event|blank event|create (a |an )?(new )?(rfq|event) (with|from) (products|items|scratch))\b/.test(t)) f.way = "create";
    else if (saysPr) f.way = "pr";
    else { f.way = "pr"; notes.push("Starts from an open purchase request (say “without a PR” for a new event)."); }
    const prNo = raw.match(/\bPR\s*(?:no\.?|number|#)?\s*:?\s*(\d{6,})/i);
    if (prNo) f.prNo = prNo[1];

    // line items
    const lines = t.match(/\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|a|an|single)\s+(?:open\s+)?(?:pr\s+)?(?:line[\s-]?items?|lines?|items?|products?)\b/);
    if (lines && toNum(lines[1]) >= 1) f.lines = toNum(lines[1]);
    else notes.push("2 line items (the sentence does not say how many).");
    if (f.lines > 10) { notes.push(`${f.lines} line items is more than the 10 a flow takes — using 10.`); f.lines = 10; }

    // quantity (new events only; a PR brings its own)
    const qty = t.match(/\b(?:quantity|qty)\s*(?:of\s*)?(\d+(?:\.\d+)?)\b/) || t.match(/\b(\d+(?:\.\d+)?)\s*(?:units?|pcs|pieces|nos|kg|each)\b/);
    if (qty) f.qty = qty[1];
    if (f.way === "create" && !qty) notes.push("Quantity 10 on each line.");
    if (f.way === "pr" && qty) notes.push("Quantities come from the purchase request's lines, so the quantity in the sentence is not used.");

    // vendors and prices: "vendor 1 bids 100", "Vendor B quoted 90", "QA_Platform Vendor 2 at 90", "vendor two places a bid of 95"
    const V = /(?:qa[_ ]?platform\s+)?vendor\s+(\d|[a-d]|one|two|three|four)\b([^.;]*?)(?=(?:,?\s*(?:and\s+)?(?:qa[_ ]?platform\s+)?vendor\s+(?:\d|[a-d]|one|two|three|four)\b)|[.;]|$)/gi;
    const seen = new Map();
    let m;
    while ((m = V.exec(raw))) {
      const i = vendorIndex(m[1]);
      if (i < 0 || i > 3) continue;
      const tail = m[2] || "";
      const price = tail.match(/(?:bids?|quotes?|quoted|quoting|bidding|places?\s+(?:a\s+)?bid(?:\s+of)?|at|for|of|price(?:\s+of)?|₹|rs\.?|inr)\s*:?\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)/i);
      const v = seen.get(i) || { i, price: "", bid: false };
      if (price) { v.price = price[1]; v.bid = true; }
      else if (/\b(bid|bids|quote|quotes|quoted|places)\b/i.test(tail)) v.bid = true;
      seen.set(i, v);
    }
    // "two vendors bid 100 and 90" / "vendors quote 100, 90"
    if (!seen.size) {
      const many = t.match(/\b(\d|one|two|three|four)?\s*vendors?\s+(?:bid|bids|quote|quotes|quoted|place bids?)\s*(?:of|at)?\s*([\d.,\s]+(?:and\s+[\d.]+)?)/);
      if (many) {
        const prices = (many[2].match(/\d+(?:\.\d+)?/g) || []).slice(0, 4);
        prices.forEach((p, i) => seen.set(i, { i, price: p, bid: true }));
      } else if (/\b(\d|one|two|three|four)\s+vendors?\b/.test(t)) {
        const n = Math.min(4, toNum(t.match(/\b(\d|one|two|three|four)\s+vendors?\b/)[1]));
        for (let i = 0; i < n; i++) seen.set(i, { i, price: "", bid: saysBid });
      }
    }
    if (!seen.size && saysBid) {
      seen.set(0, { i: 0, price: "100", bid: true }); seen.set(1, { i: 1, price: "90", bid: true });
      notes.push("QA_Platform Vendor 1 bids 100 and Vendor 2 bids 90 (the sentence names no vendor or price).");
    } else if (!seen.size) {
      seen.set(0, { i: 0, price: "", bid: false }); seen.set(1, { i: 1, price: "", bid: false });
      notes.push("Invites QA_Platform Vendor 1 and Vendor 2; nobody bids (say who bids and at what price).");
    }
    const DEFAULT_PRICE = ["100", "90", "95", "105"];
    for (const v of seen.values()) if (v.bid && !v.price) { v.price = DEFAULT_PRICE[v.i]; notes.push(`QA_Platform Vendor ${v.i + 1} bids ${v.price} (no price given).`); }
    let bidders = [...seen.values()].filter((v) => v.bid).sort((a, b) => a.i - b.i);
    if (bidders.length > MAX_BIDDERS) {
      const drop = bidders.slice(MAX_BIDDERS);
      notes.push(`Only ${MAX_BIDDERS} vendors can bid in a flow for now — ${drop.map((v) => `Vendor ${v.i + 1}`).join(", ")} ${drop.length === 1 ? "is" : "are"} invited without a bid.`);
      for (const v of drop) v.bid = false;
      bidders = bidders.slice(0, MAX_BIDDERS);
    }
    f.invite = [...seen.keys()].sort((a, b) => a - b);
    f.bids = bidders.map((v) => ({ i: v.i, price: v.price }));
    // a real supplier named as a bidder: only QA vendors take part
    if (/\b(?:from|by)\s+(?!qa[_ ]?platform|vendor\b|the\b|this\b|a\b|an\b)[a-z][a-z&.\- ]{2,40}\s+(?:bids?|quotes?)\b/i.test(raw)) notes.push("Only QA_Platform vendors bid in a test flow, never a real supplier.");

    // after the bids
    const noAward = /\b(no award|don'?t award|do not award|without (an )?award|skip (the )?award)\b/.test(t);
    const noPo = /\b(no po|don'?t (generate|create|make|raise) (a |the )?po|do not (generate|create|make|raise) (a |the )?po|without (a |the )?po|skip (the )?po)\b/.test(t);
    f.award = saysAward && !noAward;
    f.po = saysPo && !noPo;
    if (f.po && !f.award && !noAward) { f.award = true; notes.push("Awards L1 first (a PO needs the award)."); }
    if (f.po && noAward) { f.po = false; notes.push("No PO: a PO needs the award, and the sentence says not to award."); }
    if ((f.award || f.po) && !f.bids.length) { f.award = false; f.po = false; notes.push("No award or PO: nobody bids, so there is nothing to award."); }
    if (!f.award && !f.po && f.bids.length && !noAward) notes.push("Stops after the bids (say “award L1” or “make the PO” to go on).");
    return { journey: true, f, notes };
  }

  const api = { parseJourney, MAX_BIDDERS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.spineJourneyPrompt = api;
})(typeof window !== "undefined" ? window : globalThis);
