/**
 * THE STARTING SITUATION AS A RECIPE (execution brief, cause A — 10 of the 33 bug-case runs on 1 Dec).
 *
 * A case's pre-conditions ("QA Counter Offer RFQ is live, Vendor 1 has a submitted bid, Line 1 current price is
 * INR 100 and quantity is 6") are a recipe to build, not a title to look up. This reads the numbers the case
 * gives — each vendor's price and quantity per line, the line's quantity — and the parts on top that the builder
 * cannot make yet (a pending counter offer, a declined invitation…). Only what the words say; nothing is guessed.
 *
 * The runner then builds the event with these numbers (uiSetup's shape), reads it back from Procol's records
 * (SELECT only) and, when they differ, stops before step 1 with "Set-up did not work: wanted …, the event shows …".
 * sheetCases.sheetPrep (the writer's side) still names the state; this only adds what it does not read.
 */
import type { StateShape, UiState } from "./uiSetup.js";

export interface RecipeLine {
  /** 1-based line number */
  line: number;
  price?: number;
  /** the quantity the vendor quotes on that line, when the case says it differs from the line's */
  qty?: number;
}
export interface RecipeVendor {
  /** 1-based bidding order: Vendor 1 / Vendor A is the first QA vendor, Vendor 2 / B the second */
  n: number;
  lines: RecipeLine[];
  /** a whole-bid total the case gives instead of a unit price (checked only when the quantity is known) */
  total?: number;
}
export interface StateRecipe {
  vendors: RecipeVendor[];
  /** each line's requested quantity, by line number */
  lineQty: Record<number, number>;
  /** parts of the starting situation the builder cannot make yet — the case stops before step 1 with these */
  cannot: string[];
  /** event titles the pre-conditions quote — names nobody has created; the run builds the event instead */
  namedTitles: string[];
}

const num = (s: string) => Number(String(s).replace(/,/g, ""));
const LETTER: Record<string, number> = { a: 1, b: 2, c: 3, d: 4 };
const vendorNo = (tok: string) => (/^\d$/.test(tok) ? Number(tok) : LETTER[tok.toLowerCase()] ?? 0);
// "Vendor 1", "Vendor A", "QA_Platform Vendor 2 1790821112465"
const V = String.raw`(?:QA_Platform\s+)?Vendor\s+([A-D1-9])\b(?:\s+\d{10,})?`;
const P = String.raw`(?:INR|Rs\.?|₹)?\s*(\d[\d,]*(?:\.\d+)?)`;
const UNIT = String.raw`(?:pieces?|pcs|each|units?|nos|kg|kgs|boxes|box|packs?)`;

/** The parts of a starting situation no builder step makes yet (the case stops, named, before step 1). */
const CANNOT: Array<[RegExp, string]> = [
  [/\b(?:a|has a|with a|one) pending counter offer\b|\bcounter offer (?:is )?(?:still )?pending for\b/i, "a pending counter offer on the vendor's bid"],
  [/\bhas accepted (?:INR|Rs\.?|₹)?\s*\d|\baccepted (?:the )?counter offer\b/i, "a counter offer the vendor has already accepted"],
  [/\bdeclined the invitation\b|\bhas declined\b/i, "a vendor that has declined the invitation"],
  [/\bin round 2\b|\bround 1 and round 2\b|\bsecond round\b/i, "a second round with saved quotes"],
  [/\brequest (?:best price|cost breakdown)\b[^.]{0,40}\bwindow\b/i, "a Request Best Price / Cost Breakdown window for some vendors"],
  [/\b(?:bid|quote) has been rejected\b|\bremoved with "?reject participant"?/i, "a rejected bid or a participant removed with Reject Participant"],
  [/\bpurchase was made\b[^.]{0,60}\bat \d|\blast purchase (?:price|was)\b[^.]{0,30}\bmade\b/i, "an earlier purchase that sets the Last Purchase Price"],
];

/** Read the recipe from a case's pre-conditions and test data. */
export function recipeFrom(c: { preconditions: string; testData?: string }): StateRecipe {
  const pre = String(c.preconditions ?? "");
  const data = c.testData && c.testData !== "-" ? String(c.testData) : "";
  const text = `${pre}\n${data}`.replace(/\s+/g, " ");
  const vendors = new Map<number, RecipeVendor>();
  const put = (n: number, line: number, price?: number, qty?: number) => {
    if (!n || !line || (price === undefined && qty === undefined)) return;
    const v = vendors.get(n) ?? { n, lines: [] };
    const have = v.lines.find((l) => l.line === line);
    if (have) { if (price !== undefined && have.price === undefined) have.price = price; if (qty !== undefined && have.qty === undefined) have.qty = qty; }
    else v.lines.push({ line, ...(price !== undefined ? { price } : {}), ...(qty !== undefined ? { qty } : {}) });
    vendors.set(n, v);
  };
  let m: RegExpExecArray | null;
  // "Vendor 1 has submitted a bid of INR 100 for 6 pieces on Line 1" / "Vendor 1 has a live line 1 bid of 100.00"
  const bidOf = new RegExp(String.raw`${V}[^.;]{0,40}?\b(?:line\s+(\d)\s+)?(?:bid|quote)\s+of\s+${P}(?:\s+for\s+(\d+)\s+${UNIT})?(?:\s+on\s+line\s+(\d))?`, "gi");
  while ((m = bidOf.exec(text))) put(vendorNo(m[1]), Number(m[2] ?? m[5] ?? 1), num(m[3]), m[4] ? num(m[4]) : undefined);
  // "Vendor 1 quoted quantity 8 at INR 100 each"
  const quotedQty = new RegExp(String.raw`${V}\s+quoted\s+quantity\s+(\d+)\s+at\s+${P}`, "gi");
  while ((m = quotedQty.exec(text))) put(vendorNo(m[1]), 1, num(m[3]), num(m[2]));
  // "QA_Platform Vendor 2 quote 3 each at INR 90"
  const quoteEach = new RegExp(String.raw`${V}\s+quotes?\s+(\d+)\s+${UNIT}\s+at\s+${P}`, "gi");
  while ((m = quoteEach.exec(text))) put(vendorNo(m[1]), 1, num(m[3]), num(m[2]));
  // "Vendor 1 at 90 per kg" / "Vendor 1 - 90 per kg" / "QA_Platform Vendor 1 carried-over line 1 quote 100.00"
  const atPer = new RegExp(String.raw`${V}\s*(?:-|at|:)\s*${P}\s+per\s+${UNIT}`, "gi");
  while ((m = atPer.exec(text))) put(vendorNo(m[1]), 1, num(m[2]));
  const carried = new RegExp(String.raw`${V}\s+carried-over\s+line\s+(\d)\s+quote\s+${P}`, "gi");
  while ((m = carried.exec(text))) put(vendorNo(m[1]), Number(m[2]), num(m[3]));
  // "Line 1 current price is INR 100 and quantity is 6" — the one vendor the case names
  const named = [...text.matchAll(new RegExp(V, "gi"))].map((x) => vendorNo(x[1])).filter(Boolean);
  const only = new Set(named).size === 1 ? named[0] : 0;
  const current = /\bline\s+(\d)\s+current price is\s+(?:INR|Rs\.?|₹)?\s*(\d[\d,]*(?:\.\d+)?)(?:\s+and quantity is\s+(\d+))?/gi;
  while ((m = current.exec(text))) if (only) put(only, Number(m[1]), num(m[2]), m[3] ? num(m[3]) : undefined);
  // a whole-bid total: "Vendor 1 bid total INR 1,200"
  const total = new RegExp(String.raw`${V}\s+bid\s+total\s+${P}`, "gi");
  while ((m = total.exec(text))) { const v = vendors.get(vendorNo(m[1])) ?? { n: vendorNo(m[1]), lines: [] }; v.total = num(m[2]); if (v.n) vendors.set(v.n, v); }
  // the line's requested quantity: "Line 1 requested quantity 10", "requested quantity for line 1 is 10 pieces"
  const lineQty: Record<number, number> = {};
  for (const x of text.matchAll(/\bline\s+(\d)\s*:?\s+(?:requested quantity|quantity requested)\s+(\d+)\b/gi)) lineQty[Number(x[1])] = num(x[2]);
  for (const x of text.matchAll(/\brequested quantity for line\s+(\d)\s+is\s+(\d+)\b/gi)) lineQty[Number(x[1])] ??= num(x[2]);
  // "Line 1 current price is INR 100 and quantity is 6": the bid covers the whole line
  for (const x of text.matchAll(/\bline\s+(\d)\s+current price is[^.;]*?\band quantity is\s+(\d+)/gi)) lineQty[Number(x[1])] ??= num(x[2]);
  const cannot = CANNOT.filter(([re]) => re.test(pre)).map(([, part]) => part);
  // a negation never counts: "no counter offer is pending"
  if (/\bno counter offer is pending\b/i.test(pre)) {
    const i = cannot.indexOf("a pending counter offer on the vendor's bid");
    if (i >= 0) cannot.splice(i, 1);
  }
  const namedTitles = [...pre.matchAll(/[“"]([^”"]{4,80})[”"]/g)].map((x) => x[1].trim()).filter((t) => /\b(rfq|rfp|auction|event|project|test)\b/i.test(t));
  const list = [...vendors.values()].filter((v) => v.n).sort((a, b) => a.n - b.n);
  for (const v of list) v.lines.sort((a, b) => a.line - b.line);
  return { vendors: list, lineQty, cannot, namedTitles };
}

/** The builder makes at most two bidders (uiSetup TWO_BIDDERS); a case that names more cannot start as written. */
export function builderLimits(r: StateRecipe): string[] {
  const bidders = r.vendors.filter((v) => v.lines.some((l) => l.price !== undefined) || v.total !== undefined).map((v) => v.n);
  if (bidders.length > 2) return [`${bidders.length} vendors with bids (the builder makes at most two)`];
  // the builder bids in order (the first QA vendor, then the second): "only Vendor 2 has bid" cannot be made as such
  const gap = bidders.find((n, i) => n !== i + 1);
  return gap ? [`a bid from Vendor ${gap} without one from Vendor ${gap - 1} (the builder bids in order, first vendor first)`] : [];
}

/** True when the recipe gives any number the build must carry. */
export const hasNumbers = (r: StateRecipe) => r.vendors.some((v) => v.lines.some((l) => l.price !== undefined || l.qty !== undefined) || v.total !== undefined) || Object.keys(r.lineQty).length > 0;

/** The builder's shape for the recipe's numbers (prices per bidder in bidding order; per line when there are several). */
export function shapeFrom(r: StateRecipe): StateShape {
  const shape: StateShape = {};
  const lines = Math.max(1, ...r.vendors.flatMap((v) => v.lines.map((l) => l.line)), ...Object.keys(r.lineQty).map(Number));
  if (lines > 1) shape.lines = lines;
  // a bid the case gives only as a total ("Vendor 1 bid total INR 1,200"): built so the total holds — the line's own
  // quantity when the case names it, else 10 when the total divides by 10, else 1 — and the run says so (totalSplit)
  for (const v of r.vendors) {
    if (v.total === undefined || v.lines.some((l) => l.price !== undefined)) continue;
    const qty = r.lineQty[1] ?? (v.total % 10 === 0 ? 10 : 1);
    v.lines = [{ line: 1, price: Math.round((v.total / qty) * 100) / 100 }];
    r.lineQty[1] ??= qty;
  }
  const bidders = r.vendors.filter((v) => v.lines.some((l) => l.price !== undefined));
  // bidders in order 1, 2, … — a gap (Vendor 2 only) cannot be built as such, so the read-back will say so
  if (bidders.length) {
    if (lines > 1) shape.linePrices = bidders.map((v) => Array.from({ length: lines }, (_, i) => v.lines.find((l) => l.line === i + 1)?.price ?? 0));
    else shape.prices = bidders.map((v) => v.lines.find((l) => l.line === 1)?.price ?? 0);
  }
  const q = r.lineQty[1] ?? r.vendors.flatMap((v) => v.lines).find((l) => l.line === 1 && l.qty !== undefined)?.qty;
  if (q) shape.quantity = q;
  return shape;
}

/** The state the numbers imply on top of the writer's: a live event with a vendor's price has that bid in; two bidders need a two-bid state. */
export function stateFor(state: UiState, r: StateRecipe): UiState {
  const bidders = r.vendors.filter((v) => v.lines.some((l) => l.price !== undefined) || v.total !== undefined).length;
  if (bidders >= 2) return state === "closed" ? "closed_two_bids" : state === "live" || state === "bid" ? "two_bids" : state;
  if (bidders === 1 && state === "live") return "bid";
  return state;
}

/** One vendor-line as the event's records show it. */
export interface ReadBackRow { vendorName: string; line: number; price: number; qty: number; lineQty: number }

/**
 * Compare the recipe with what the event really holds. Vendors are matched by bidding order, using the names the
 * build reported (1 → the first bidder, 2 → the second); a vendor with no row is "no bid". Returns the differences
 * in words ("wanted Vendor 1 at 100 on line 1, the event shows 139"), or [] when everything the case names holds.
 */
export function readBackDiff(r: StateRecipe, rows: ReadBackRow[], order: string[]): string[] {
  const out: string[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 0.005;
  for (const v of r.vendors) {
    const name = order[v.n - 1];
    const mine = name ? rows.filter((x) => x.vendorName === name) : [];
    const who = `Vendor ${v.n}${name ? ` (${name})` : ""}`;
    if (!name || !mine.length) {
      if (v.lines.some((l) => l.price !== undefined) || v.total !== undefined) out.push(`wanted a bid from ${who}, the event has none`);
      continue;
    }
    for (const l of v.lines) {
      const row = mine.find((x) => x.line === l.line);
      if (!row) { out.push(`wanted ${who} to quote line ${l.line}, the event has no price there`); continue; }
      if (l.price !== undefined && !near(row.price, l.price)) out.push(`wanted ${who} at ${l.price} on line ${l.line}, the event shows ${row.price}`);
      if (l.qty !== undefined && !near(row.qty, l.qty)) out.push(`wanted ${who} to quote ${l.qty} on line ${l.line}, the event shows ${row.qty}`);
    }
    if (v.total !== undefined && !v.lines.some((l) => l.price !== undefined)) {
      const sum = mine.reduce((s, x) => s + x.price * x.qty, 0);
      if (!near(sum, v.total)) out.push(`wanted ${who}'s bid to total ${v.total}, the event's adds up to ${sum}`);
    }
  }
  for (const [line, q] of Object.entries(r.lineQty)) {
    const row = rows.find((x) => x.line === Number(line));
    if (row && !near(row.lineQty, q)) out.push(`wanted line ${line} to ask for ${q}, the event asks for ${row.lineQty}`);
  }
  return out;
}
