/**
 * THE INPUTS NOBODY TRIED — added to the plan before the cases are written. No model.
 *
 * The bug-finding run (30 Nov – 1 Dec 2026): for 12 of the 63 known bugs spine wrote a case on the right screen and
 * the right field, with a value that does not trigger the bug — "an input variant was not tried (boundary, zero,
 * over 100 %, capital letters, spaces, a hyphen, the default left untouched)". Counted over the 96 sheets: where a
 * module is about a number a person types, zero is tried in 30 % of them, a negative number in 19 %, a value just
 * over what is allowed in 22 %, the field left as it opens in 5 %; a search with different capital letters in 3 %.
 *
 * A tester has a fixed list in their head for each kind of field. This file is that list:
 *   fieldsOf     the fields a module's scenarios type into (by the label the scenarios themselves use)
 *   missingFor   which of the list's inputs no scenario of the module tries
 *   addVariants  adds the most telling missing ones to the plan (a few per field, capped per module and per sheet)
 * Nothing is invented about the product: a variant is a situation ("Award Quantity" typed as 0); what must happen
 * is written by the case writer from the document, the code's own words, or the either / or / must-not form.
 */
export interface Scenario { tag: string; title: string; type: string; priority: string }
export interface ModuleLike { name: string; scenarios: Scenario[] }
export type FieldKind = "number" | "percent" | "date" | "text" | "file";

const KIND_WORD: Record<FieldKind, RegExp> = {
  percent: /(%|\bpercent(age)?\b|\bshare\b|\btolerance\b|\bdiscount\b)/i,
  number: /\b(quantity|qty|price|rate|amount|value|cost|fee|cap|decrement|tick size|count|limit)\b/i,
  date: /\b(date|deadline|expiry|start time|end time|closing time|schedule)\b/i,
  text: /\b(search|name|title|remarks?|comment|code|reason|message|note)\b/i,
  file: /\b(upload|file|attachment|proof|sheet upload)\b/i,
};
/** the scenario is about putting a value in: a verb of typing, a number, or what the app did with the value */
const TYPED = /\b(typ(e|ed|ing)|enter(ed|s|ing)?|fill(ed|s)?|set to|is set|changed? to|edit(ed|s)?|search(es|ed|ing)?( for)?|upload(ed|s|ing)?|attach(ed|es)?|refused|rejected|accepted|allowed|saved|blank|empty|zero|negative|fractional|decimal)\b|(?<![A-Za-z])-?\d[\d,.]*\s?%?/i;
/** a label as the scenarios write it: in quotes, or capitalised words ending on the field word */
const LABEL = /["“]([^"”]{3,40})["”]|\b((?:[A-Z][A-Za-z&]+ ){0,4}(?:Quantity|Qty|Price|Rate|Amount|Value|Cost|Fee|Cap|Decrement|Tick Size|Percentage|Share|Tolerance|Discount|Date|Deadline|Time|Name|Title|Remarks?|Reason|Code|Comment))\b/g;
/** words a title starts a label with that are not part of it ("Zero Counter Quantity is refused", "Record Price Cap precision") */
const LEAD = /^(?:(?:zero|negative|fractional|decimal|empty|blank|missing|text|letters|record|type|typed|enter|entered|set|edit|edited|change|changed|new|a|an|the|saved|same|different|valid|invalid|large|largest|duplicate|check|open|update|updated|first|second|higher|lower|request|pay|send|submit|add|remove|line \d+|vendor \d+)\s+)+/i;
/** one word is a label only when it could be nothing else */
const ALONE = /^(Decrement|Tolerance|Discount|Deadline|Remarks)$/;
/** the label is what the value is held against, not what is typed: "a bid above the Price Cap" */
const HELD_AGAINST = (label: string) => new RegExp(`\\b(above|below|over|under|equal to|than|exceeds?|within|against|at|reaches|beyond|up to)\\s+(?:(?:the|its|their|a|an|each|line \\d+|vendor \\d+(?:'s)?)\\s+)*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");

export interface Variant { key: string; has: RegExp; title: (label: string) => string; type: "Negative" | "Edge"; priority: "High" | "Medium"; /** only for a label like this (a box whose text is matched against saved ones) */ only?: RegExp }
/** in the order a tester would try them: the ones that most often find a bug first */
export const VARIANTS: Record<FieldKind, Variant[]> = {
  number: [
    { key: "zero", has: /\bzero\b|(?<![\d.])0(?![\d.,])/i, title: (l) => `"${l}" is typed as 0`, type: "Edge", priority: "High" },
    { key: "negative", has: /negative|(?<![\w])-\d|below zero|less than 0/i, title: (l) => `"${l}" is typed as a negative number (-1)`, type: "Negative", priority: "High" },
    { key: "over", has: /above|exceed|more than|greater than|\bover\b|beyond|higher than|too (high|large|many)/i, title: (l) => `"${l}" is typed just above what is allowed`, type: "Negative", priority: "High" },
    { key: "default", has: /default|untouched|as it opens|without (typing|changing|editing)|unchanged|pre-?filled/i, title: (l) => `"${l}" is left as it opens, without typing anything`, type: "Edge", priority: "Medium" },
    { key: "decimal", has: /decimal|\d\.\d+|fraction|precision/i, title: (l) => `"${l}" is typed with three decimal places (10.555)`, type: "Edge", priority: "Medium" },
    { key: "empty", has: /empty|blank|missing|cleared|without (a |an )?(price|quantity|amount|value)/i, title: (l) => `"${l}" is cleared and left empty`, type: "Negative", priority: "Medium" },
    { key: "letters", has: /letters|text in|alphabet|non-?num(eric|ber)|characters in|\babc\b/i, title: (l) => `Letters are typed in "${l}" (abc)`, type: "Negative", priority: "Medium" },
    { key: "large", has: /very large|largest|huge|\d{9,}|maximum digits/i, title: (l) => `A very large number is typed in "${l}" (999999999999)`, type: "Edge", priority: "Medium" },
  ],
  percent: [
    { key: "over100", has: /1[0-9][1-9]\s?%|above 100|over 100|more than 100|exceed/i, title: (l) => `"${l}" is typed as 101 %`, type: "Negative", priority: "High" },
    { key: "zero", has: /(?<![\d.])0\s?%|\bzero\b/i, title: (l) => `"${l}" is typed as 0 %`, type: "Edge", priority: "High" },
    { key: "hundred", has: /(?<!\d)100\s?%|\bfull\b/i, title: (l) => `"${l}" is typed as exactly 100 %`, type: "Edge", priority: "Medium" },
    { key: "negative", has: /negative|(?<![\w])-\d/i, title: (l) => `"${l}" is typed as a negative percentage (-5 %)`, type: "Negative", priority: "Medium" },
  ],
  date: [
    { key: "past", has: /\bpast\b|already (ended|passed)|earlier than (today|now)|before (today|now)|yesterday/i, title: (l) => `"${l}" is set to a time that has already passed`, type: "Negative", priority: "High" },
    { key: "order", has: /before the start|end\w* .*before|earlier than the start|start\w* after the end/i, title: (l) => `"${l}" is set so that the end comes before the start`, type: "Negative", priority: "High" },
    { key: "same", has: /same (time|date|day|moment)|equal to the start/i, title: (l) => `"${l}" is set so that the start and the end are the same moment`, type: "Edge", priority: "Medium" },
  ],
  text: [
    { key: "capitals", has: /capital|upper ?case|lower ?case|different case|case[- ]?insensitive/i, title: (l) => `"${l}" is typed in different capital letters from the saved one`, type: "Edge", priority: "High", only: /search|name|code|title/i },
    { key: "spaces", has: /\bspaces?\b/i, title: (l) => `"${l}" is typed with a space before and after`, type: "Edge", priority: "High", only: /search|name|code|title/i },
    { key: "special", has: /special|symbol|hyphen|slash|emoji|<|&/i, title: (l) => `"${l}" is typed with a hyphen and special characters (A-1/2 & Co.)`, type: "Edge", priority: "Medium" },
    { key: "duplicate", has: /duplicate|same name|already exists|typed again|twice/i, title: (l) => `A value that already exists is typed again in "${l}"`, type: "Negative", priority: "Medium", only: /search|name|code|title/i },
    { key: "long", has: /\blong\b|maximum length|\d+ characters|character limit/i, title: (l) => `A very long text is typed in "${l}" (300 characters)`, type: "Edge", priority: "Medium" },
  ],
  file: [
    { key: "wrong", has: /wrong (type|format)|unsupported|invalid (file|format)|\.exe|not (a |an )?(pdf|xlsx|csv)/i, title: (l) => `A file of the wrong type is chosen for "${l}"`, type: "Negative", priority: "High" },
    { key: "empty", has: /empty|blank|no rows|0 ?kb/i, title: (l) => `An empty file is chosen for "${l}"`, type: "Negative", priority: "Medium" },
    { key: "twice", has: /twice|again|duplicate|re-?upload|same file/i, title: (l) => `The same file is uploaded twice for "${l}"`, type: "Edge", priority: "Medium" },
  ],
};

const kindOf = (label: string): FieldKind | null => (["percent", "number", "date", "file", "text"] as FieldKind[]).find((k) => KIND_WORD[k].test(label)) ?? null;
const NOT_A_FIELD = /^(the|a|an|this|that|qa|procol|vendor \d|line \d|rfq|rfp|po|pr)\b|^(company|test|sample|demo)\s+(name|title|code)$/i;

export interface FieldUse { label: string; kind: FieldKind; /** every scenario of the module that names the field */ titles: string[]; typed: number }
/** The fields a module's scenarios put values into, by the label they use — only a label at least two scenarios type into. */
export function fieldsOf(m: ModuleLike): FieldUse[] {
  const by = new Map<string, FieldUse>();
  for (const s of m.scenarios) {
    const seen = new Set<string>();
    for (const x of s.title.matchAll(LABEL)) {
      const label = (x[1] ?? (x[2] ?? "").replace(LEAD, "")).trim().replace(/\s+/g, " ");
      const kind = label ? kindOf(label) : null;
      if (!kind || NOT_A_FIELD.test(label) || label.split(" ").length > 4 || (!x[1] && !label.includes(" ") && !ALONE.test(label))) continue;
      const k = label.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      const f = by.get(k) ?? { label, kind, titles: [], typed: 0 };
      f.titles.push(`${s.tag}: ${s.title}`);   // the tag often carries the kind of input ("Fractional quantity")
      if (TYPED.test(s.title.replace(label, " ")) && !HELD_AGAINST(label).test(s.title)) f.typed++;
      by.set(k, f);
    }
  }
  return [...by.values()].filter((f) => f.typed >= 2).sort((a, b) => b.typed - a.typed);
}

/** The list's inputs no scenario tries. "Just above what is allowed" is asked only where the scenarios speak of a limit. */
export function missingFor(f: FieldUse): Variant[] {
  const miss = VARIANTS[f.kind].filter((v) => (!v.only || v.only.test(f.label)) && !f.titles.some((t) => v.has.test(t.replace(f.label, " "))));
  const limit = f.titles.some((t) => /\b(maximum|max|limit|allowed|available|requested|remaining|balance|up to|at most|cap)\b/i.test(t.replace(f.label, " ")));
  return limit ? miss : miss.filter((v) => v.key !== "over");
}

export interface Added { module: string; field: string; kind: FieldKind; scenario: Scenario }
/** Adds the missing inputs to the plan itself. A few per field, two fields per module, a cap for the sheet. */
export function addVariants(modules: ModuleLike[], opts: { perField?: number; fieldsPerModule?: number; perSheet?: number } = {}): Added[] {
  const perField = opts.perField ?? 3, fieldsPerModule = opts.fieldsPerModule ?? 2, perSheet = opts.perSheet ?? 14;
  const added: Added[] = [];
  for (const m of modules) {
    if (/set-?up/i.test(m.name)) continue;
    for (const f of fieldsOf(m).slice(0, fieldsPerModule)) {
      for (const v of missingFor(f).slice(0, perField)) {
        if (added.length >= perSheet) return added;
        const title = v.title(f.label);
        if (m.scenarios.some((s) => s.title.toLowerCase() === title.toLowerCase())) continue;
        const scenario: Scenario = { tag: "Input not tried", title, type: v.type, priority: v.priority };
        m.scenarios.push(scenario);
        added.push({ module: m.name, field: f.label, kind: f.kind, scenario });
      }
    }
  }
  return added;
}
