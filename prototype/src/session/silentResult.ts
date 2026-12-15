/**
 * WHEN THE DOCUMENT IS SILENT — the expected result a tester would still write. No model.
 *
 * Measured on 1 Dec 2026 (scripts/style_profile.py): of the 11,348 cases spine wrote for the bug-finding run, 3,585
 * (1 in 3) ended in "Record what happens — the document does not say"; 3,132 of them said nothing else. A case like
 * that can never fail. The team's own sheets (the "Test cases creation" chat: 1,645 cases in 11 sheets) do it in 0.5 %
 * of cases. Where they are not sure, they still write what a tester would accept and what must never happen:
 *   "Either the app stops it ("Some events are currently live, you cannot start awarding!") or, if it lets you start,
 *    the ranks stay … Ranks must not change to L1, L1 while vendors can still bid."
 * 786 of spine's silent cases even carried the result in their own title ("Vendor cannot see another vendor's
 * private price sheet" → "Record what happens").
 *
 * settleExpected gives a silent expected result a floor, never a guess about the product:
 *   · the title already says what must hold  → that sentence is the expected result;
 *   · otherwise                              → "Note what happens … Whatever happens, it must not <one thing that
 *     is wrong on any screen of Procol for this kind of action>".
 * The floors are what is always a bug whatever the document says: another vendor's data shown, a different value
 * saved than typed, something created twice, the file and the screen disagreeing, a record left half done, an error
 * page. An expected result that already says something checkable is left exactly as written.
 */
const SILENT = /record what happens|(the )?document does(?: not|n't) (say|give|state|specify|define|mention|describe)|not (specified|stated|defined) in the document/i;
const RECORD_ONLY = /^\s*(?:record|note|observe)\b[^.]*?(?:[-–—:]\s*)?(?:the )?document does(?: not|n't)[^.]*\.?\s*$|^\s*record what happens\.?\s*$/i;
/** the title states an outcome (not a question, not "handling of …") */
const ASSERTS = /\b(cannot|can not|can't|is refused|are refused|is blocked|are blocked|is not|are not|does not|do not|never|is hidden|are hidden|is disabled|is greyed out|is shown|are shown|shows?|stays?|remains?|keeps?|is rejected|is saved|is created|is sent|still|no longer|only)\b/i;
const ASKS = /^(record|how|what|whether|handling|behaviou?r|observe|result of|outcome of|effect of)\b|\bhandling of\b|\bwhat happens\b|\bwith and without\b|\bon and off\b|\bcan or cannot\b|\bor not\b|\b(is|are) recorded\b|\bunless the document\b|\bwhether\b|\bif any\b|\bor (is|are|does|do)\b/i;

export function isSilent(expected: string): boolean { return SILENT.test(expected ?? ""); }
export function isRecordOnly(expected: string): boolean {
  const e = (expected ?? "").trim();
  if (!SILENT.test(e)) return false;
  if (RECORD_ONLY.test(e)) return true;
  // "Record how … - the document does not say whether …" with nothing a tester could compare before it
  return /^\s*(record|note|observe)\b/i.test(e) && !/\bmust (not|never)\b|["“][^"”]{3,}["”]|\beither\b/i.test(e);
}

/** what is wrong on any Procol screen for this kind of action — one line, in the words of a bug report */
const FLOORS: Array<[RegExp, string]> = [
  [/\b(another|other|different|second|rival) (vendor|supplier|participant|company|buyer|team)|\b(vendor|supplier)s?('s)? (own|private)\b|\bprivate\b|\bmasked\b|\bhidden (name|price|vendor)/i, "it must not show one vendor's or one company's prices, names or files to another"],
  [/\b(simultaneous\w*|same time|at once|together|concurrent\w*|both (buyers|users|vendors|people)|while (another|the other))\b/i, "the record must end in one state, the same on the list, on its own page and for each person, and nothing may be counted twice"],
  [/\b(twice|again|duplicate|double|second (click|attempt|time)|re-?submit|retry|repeat)/i, "nothing may be created, counted or sent twice"],
  [/\b(e-?mail|mail|notification|reminder|inbox)\b/i, "no email may go to someone the case does not name, or carry a wrong name, number or link"],
  [/\b(download|export|report|pdf|excel|xlsx|csv|sheet upload|bulk upload)\b/i, "the file and the screen must show the same numbers"],
  [/\b(type|enter|fill|value|amount|quantity|qty|price|rate|gst|tax|date|percent|%|limit|characters?|decimal|negative|zero|number)\b/i, "a value must not be saved differently from what was typed, and a refusal must come with a message that names the field"],
  [/\b(approv|reject|award|publish|submit|withdraw|close|cancel|amend|convert|extend|extension|reopen|delete|remove)/i, "the record must not be left half done: its status must read the same on the list, on its own page and for the other person"],
];
const DEFAULT_FLOOR = "it must not end on an error page or a blank screen, and nothing else on the record may change";
export function floorFor(title: string, steps = ""): string {
  for (const [re, line] of FLOORS) if (re.test(title)) return line;
  // the value floor is left out for steps: nearly every case types something on the way
  for (const [re, line] of FLOORS) if (!line.startsWith("a value") && re.test(steps)) return line;
  return DEFAULT_FLOOR;
}

const sentence = (t: string) => { const s = t.trim().replace(/^(check|verify|confirm|ensure|validate) (that )?/i, "").replace(/\s+/g, " "); const u = s.charAt(0).toUpperCase() + s.slice(1); return /[.!?]$/.test(u) ? u : `${u}.`; };

export interface Settled { expected: string; how: "kept" | "from-title" | "floor" }
/** A silent expected result gets a floor; anything else is returned as written. */
export function settleExpected(c: { title: string; expected: string; steps?: string[] | string; type?: string }): Settled {
  const e = (c.expected ?? "").trim();
  if (!isRecordOnly(e)) return { expected: e, how: "kept" };
  const title = (c.title ?? "").trim();
  if (title && ASSERTS.test(title) && !ASKS.test(title)) return { expected: `${sentence(title)} The document does not say this in so many words; if the app does otherwise, report it.`, how: "from-title" };
  // keep what the writer said the document leaves open ("… whether draft downloads are available")
  const open = e.match(/document does(?: not|n't) (?:say|give|state|specify|define|mention|describe)\s+(.+?)\.?\s*$/i)?.[1]?.trim();
  const steps = Array.isArray(c.steps) ? c.steps.join(" ") : c.steps ?? "";
  return { expected: `Note what happens${open ? ` — the document does not say ${open}` : " — the document does not say"}. Whatever happens, ${floorFor(title, steps)}.`, how: "floor" };
}
