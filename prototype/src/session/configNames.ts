/**
 * THE REAL NAME OF A SETTING — and where it lives. No model.
 *
 * A written case names what it needs under "Configs Needed". From a document alone the writer knows the idea
 * ("tie bids must be allowed", "RFQ conversion on") but not Procol's own name, its key, or WHERE it is switched.
 * 1 Dec 2026, the bug-finding run: 3,941 of 4,967 setting mentions in 11,348 written cases carried no usable key
 * ("allow tie bid", "price cap", "(key not provided)"), and the run answered "no setting in Procol's settings
 * catalogue clearly means that" — "Allow tie bid" is a setting of the EVENT TEMPLATE, which spine had never read.
 *
 * knowledge/settings/config-places.json (scripts/config_places.py) lists every setting Procol ships: its name, key,
 * whether it sits on the company or on the event template, whether only Procol staff can switch it, its default.
 *   nameConfig     one phrase → the setting it means (sure / could be), or what else it is (a permission, a workflow)
 *   namedConfigs   a case's "Configs Needed" cell → the same cell with Procol's own name, key and place
 *   configsText    a document's text → the settings it names, for the case writer
 * A phrase is only rewritten when the match is sure: every word of the phrase that carries meaning is in the
 * setting's own name or key, and no other setting matches as well. Anything less is left as the writer wrote it.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, "..", "..", "knowledge", "settings", "config-places.json");

export interface ConfigPlace { key: string; name: string; lives: "Company" | "Template"; staffOnly: boolean; default: string; onOff: boolean; choices?: string[]; does: string; refuses?: boolean; screenWords?: string[] }
export type Named =
  | { kind: "setting"; place: ConfigPlace; sure: boolean; could: ConfigPlace[]; /** the setting says the opposite of the phrase ("Hide …"): On there is Off here */ turned?: boolean; valueIs?: string; means?: string }
  | { kind: "permission" | "workflow" | "event" | "unknown"; why: string; could: ConfigPlace[] };

// ideas checked by hand against the setting's description and the code that reads it (knowledge/settings/config-ideas.json)
interface Idea { key: string; turned: boolean; say: string[]; means: string; valueIs?: string }
let ideasCache: { ideas: Array<Idea & { sets: string[] }>; event: string[] } | null = null;
function ideas() {
  if (!ideasCache) {
    const f = join(here, "..", "..", "knowledge", "settings", "config-ideas.json");
    const j = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : { ideas: [], onTheEvent: { names: [] } };
    ideasCache = { ideas: (j.ideas as Idea[]).map((i) => ({ ...i, sets: i.say.map((x) => [...new Set(configWords(x))].sort().join(" ")) })), event: (j.onTheEvent?.names ?? []).map((x: string) => x.toLowerCase()) };
  }
  return ideasCache;
}
/** "line 1 Price Cap = 100.00": a value typed on the event itself, not a setting */
export function isEventValue(name: string, value: string): boolean {
  const n = name.toLowerCase().replace(/\bline\s*\d+\b|\bitem\s*\d+\b/g, " ").replace(/\s+/g, " ").trim();
  return /\d/.test(value) && ideas().event.some((e) => n === e || n.endsWith(` ${e}`) || n.startsWith(`${e} `));
}

let cache: ConfigPlace[] | null = null;
export function configPlaces(): ConfigPlace[] {
  if (!cache) cache = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as ConfigPlace[]) : [];
  return cache;
}

// words that say "this is a setting" or "it is on", never WHICH setting
const STOP = new Set("a an the of in for to on off with and or is are be must should can may it its this that these any all when while as at by from into per not no yes true false enabled enable enables allow allowed allows allowing setting settings config configs configuration configurations flag feature option company companys companies switched switch turned turn set value key keys test procol demo uat needed need needs required require use used using has have".split(" "));
// one idea, one word — applied to the phrase and to the settings alike
const SAME: Record<string, string> = { ceil: "cap", ceiling: "cap", tied: "tie", convers: "convert", conversion: "convert", converted: "convert", converting: "convert", bidding: "bid", bids: "bid", pos: "po", orders: "order", offers: "offer", auctions: "auction", rfqs: "rfq", vendors: "vendor", sellers: "vendor", seller: "vendor", supplier: "vendor", suppliers: "vendor", participants: "participant", approvals: "approval", awarding: "award", awards: "award", awarded: "award", versioning: "version", versions: "version", amendments: "amendment", masked: "mask", masking: "mask", quantities: "quantity", qty: "quantity", prices: "price", events: "event", envelopes: "envelope", sealed: "closed", remarks: "remark", mandatory: "mandatory", compulsory: "mandatory", extension: "extend", extending: "extend", extended: "extend", increase: "increase", increased: "increase", decrease: "decrease", decreased: "decrease", reduction: "decrease" };
function stem(w: string): string {
  if (SAME[w]) return SAME[w];
  for (const s of ["ing", "ed", "es", "s"]) if (w.length > 4 && w.endsWith(s)) { const b = w.slice(0, -s.length); return SAME[b] ?? b; }
  return w;
}
const PHRASES: Array<[RegExp, string]> = [[/\bpurchase orders?\b/g, "po"], [/\bpurchase requests?\b|\bpurchase requisitions?\b/g, "pr"], [/\bcounter[- ]?offers?\b/g, "counter offer"], [/\bprice[- ]cap\b/g, "price cap"], [/\bceiling price\b|\bceil price\b/g, "price cap"], [/\bbest price\b/g, "best price"]];
export function configWords(t: string): string[] {
  let s = t.toLowerCase().replace(/_/g, " ");
  for (const [re, to] of PHRASES) s = s.replace(re, to);
  return s.split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)).map(stem).filter((w) => !STOP.has(w));
}

interface Doc { p: ConfigPlace; strong: Set<string>; weak: Set<string> }
let docs: Doc[] | null = null;
let idf = new Map<string, number>();
function index(list: ConfigPlace[]): Doc[] {
  if (docs && list === cache) return docs;
  const d = list.map((p) => { const strong = new Set([...configWords(p.name), ...configWords(p.key)]); return { p, strong, weak: new Set(configWords(p.does).filter((w) => !strong.has(w))) }; });
  const df = new Map<string, number>();
  for (const x of d) for (const w of x.strong) df.set(w, (df.get(w) ?? 0) + 1);
  const m = new Map<string, number>();
  for (const [w, n] of df) m.set(w, Math.log((d.length + 1) / n));
  if (list === cache) { docs = d; idf = m; }
  else idf = m;
  return d;
}
const rare = (w: string) => idf.get(w) ?? Math.log(configPlaces().length + 1);

// a setting whose name turns the idea round ("Disallow partial line item awarding"): On there means Off in the writer's words
const TURNS = new Set("disallow disable hide block restrict remove skip lock exclude mask stop prevent dont without".split(" ").map(stem));
/** between a company row and a template row of the same key: the one a company admin can really switch */
function better(a: ConfigPlace, b: ConfigPlace): ConfigPlace { return a.staffOnly !== b.staffOnly ? (a.staffOnly ? b : a) : a.lives === "Company" ? a : b; }

export function nameConfig(phrase: string, list: ConfigPlace[] = configPlaces()): Named {
  const text = phrase.trim();
  // 1. the key itself is written (with or without brackets)
  const byKey = new Map<string, ConfigPlace>();
  for (const p of list) byKey.set(p.key, byKey.has(p.key) ? better(byKey.get(p.key)!, p) : p);
  for (const k of text.toLowerCase().match(/[a-z][a-z0-9]*(?:_[a-z0-9]+)+/g) ?? []) if (byKey.has(k)) return { kind: "setting", place: byKey.get(k)!, sure: true, could: [] };
  const q = [...new Set(configWords(text.replace(/\([^)]*\)/g, " ")))];
  // 2. an idea checked by hand: the phrase is one of its ways of saying it, word for word
  const qset = [...q].sort().join(" ");
  const idea = list === configPlaces() ? ideas().ideas.find((i) => i.sets.includes(qset) && byKey.has(i.key)) : undefined;
  if (idea) return { kind: "setting", place: byKey.get(idea.key)!, sure: true, could: [], turned: idea.turned, valueIs: idea.valueIs, means: idea.means };
  const rawWords = new Set(text.toLowerCase().split(/[^a-z]+/).filter(Boolean).map(stem));
  if (!q.length) return { kind: "unknown", why: "no words that name a setting", could: [] };
  const ds = index(list);
  const scored = ds.map((d) => {
    const hit = q.filter((w) => d.strong.has(w));
    const soft = q.filter((w) => !d.strong.has(w) && d.weak.has(w));
    const cover = hit.length / q.length;
    const tight = hit.length / Math.max(1, d.strong.size);   // how much of the setting's own name the phrase says
    const score = (hit.reduce((n, w) => n + rare(w), 0) + 0.3 * soft.reduce((n, w) => n + rare(w), 0)) * (0.6 + 0.4 * tight);
    return { d, hit, cover, tight, score };
  }).filter((x) => x.hit.length).sort((a, b) => b.score - a.score);
  // one row per key
  const seen = new Set<string>(); const top: typeof scored = [];
  for (const x of scored) { if (seen.has(x.d.p.key)) continue; seen.add(x.d.p.key); top.push({ ...x, d: { ...x.d, p: byKey.get(x.d.p.key)! } }); if (top.length >= 4) break; }
  const could = top.filter((x) => x.cover >= 0.5).slice(0, 3).map((x) => x.d.p);
  const a = top[0], b = top[1];
  const other: "permission" | "workflow" | null = /\b[a-z_]+:[a-z_]+\b/i.test(text) || /\b(permission|role|rights?|access)\b/i.test(text) || /^\s*[a-z]+ (create|read|update|delete|view|edit) record\s*$/i.test(text) ? "permission" : /\b(workflow|approval (flow|chain|matrix|rule|level)s?|approvers?|(award|po|pr|proposal|intake|contract|purchase order|requisition) approvals?)\b/i.test(text) ? "workflow" : null;
  const wholeName = (p: ConfigPlace) => { const n = new Set(configWords(p.name)); return n.size === q.length && q.every((w) => n.has(w)); };
  if (other && !(a && a.cover === 1 && wholeName(a.d.p))) return { kind: other, why: other === "permission" ? "a permission of the person's role, not a setting" : "an approval workflow, not a setting", could };
  if (a && a.cover === 1 && (q.length >= 2 || (rare(q[0]) > Math.log(list.length / 3) && a.d.strong.size <= 3))) {
    // every meaning word of the phrase is in the setting's own name or key; sure only when no other setting says it as well
    // …or when the phrase IS this setting's name, word for word, and is not the other one's
    const isName = (p: ConfigPlace) => { const n = new Set(configWords(p.name)); return n.size === q.length && q.every((w) => n.has(w)); };
    const clear = !b || b.cover < 1 || a.score >= b.score * 1.2 || (isName(a.d.p) && !isName(b.d.p));
    // the phrase must say most of the setting's own name (two words of a five-word name could be any of its neighbours),
    // and a setting that turns the idea round is never taken unless the phrase says the turning word itself
    const turned = [...a.d.strong].some((w) => TURNS.has(w) && !rawWords.has(w));
    return { kind: "setting", place: a.d.p, sure: clear && !turned && (a.tight >= 0.6 || isName(a.d.p)), could: could.filter((p) => p.key !== a.d.p.key) };
  }
  return { kind: "unknown", why: could.length ? "more than one setting could be meant" : "no setting of Procol has this name", could };
}

const JUNK = /\(\s*(?:setting\s+)?key\s+(?:is\s+)?not\s+(?:provided|supplied|specified|given|known|stated|named)[^)]*\)|\(\s*no\s+key[^)]*\)|\(\s*key\s+unknown[^)]*\)/gi;
/** "Allow tie bid = Off" → name, value */
function split(part: string): { name: string; value: string } {
  const p = part.replace(JUNK, " ").replace(/\s+/g, " ").trim();
  const m = p.match(/^(.*?)\s*(?:=|:|→|\bis set to\b|\bset to\b|\bswitched\b|\bturned\b|\bmust be\b|\bis\b(?=\s+(?:on|off|yes|no|true|false|enabled|disabled)\b))\s*(.+)$/i);
  if (!m) { const t = p.match(/^(.*?)\s+(on|off|enabled|disabled|yes|no)$/i); return t ? { name: t[1], value: t[2] } : { name: p, value: "" }; }
  return { name: m[1].trim(), value: m[2].replace(/\([^)]*\)\s*$/, "").trim() };
}
const tidy = (v: string) => (/^(on|true|yes|enabled)$/i.test(v) ? "On" : /^(off|false|no|disabled)$/i.test(v) ? "Off" : v);

export interface NamedCell { text: string; /** values typed on the event itself ("line 1 Price Cap = 100.00"): they belong in Pre-conditions */ onEvent: string[]; parts: Array<{ was: string; now: string; how: "key" | "named" | "kept" | "permission" | "workflow" | "event"; key?: string; lives?: string; staffOnly?: boolean }> }
/** A case's "Configs Needed" cell with Procol's own names. A part that cannot be named for sure is kept as written. */
export function namedConfigs(cell: string, list: ConfigPlace[] = configPlaces()): NamedCell {
  const raw = (cell ?? "").trim();
  if (!raw || /^(none|n\/?a|nil|-|—|no (special )?(setting|config)\w*( needed| required)?\.?)$/i.test(raw)) return { text: raw || "None", onEvent: [], parts: [] };
  const parts: NamedCell["parts"] = [];
  for (const piece of raw.split(/\s*(?:;|\n|•)\s*/).map((x) => x.trim()).filter(Boolean)) {
    // a piece that is only the writer's apology for a missing key says nothing
    if (!piece.replace(JUNK, " ").replace(/\(?\s*(?:setting\s+)?key\s+(?:is\s+)?not\s+\w+[^)]*\)?/gi, " ").replace(/[^a-z0-9]+/gi, "").length) continue;
    // a key in brackets that Procol does not have was made up by the writer ("(allow_tie_bid)"): it is dropped, the name decides
    const real = new Set(list.map((p) => p.key));
    const keys = piece.toLowerCase().match(/[a-z][a-z0-9]*(?:_[a-z0-9]+)+/g) ?? [];
    const hadKey = keys.some((k) => real.has(k));
    const honest = hadKey ? piece : piece.replace(/\(\s*[a-z][a-z0-9]*(?:_[a-z0-9]+)+\s*\)/gi, " ").replace(/\s+/g, " ").trim();
    const { name, value } = split(honest);
    if (!hadKey && isEventValue(name, value)) { parts.push({ was: piece, now: `${name} = ${value}`, how: "event" }); continue; }
    const n = nameConfig(hadKey ? piece : name.replace(/_/g, " "), list);
    if (n.kind === "setting" && n.sure) {
      const p = n.place; let v = tidy(value.split(`(${n.place.key})`).join(" ").replace(/\s+/g, " ").trim());
      // a setting that says the opposite keeps the writer's own words in front, and its value is turned round
      const lead = n.turned && !hadKey ? `${name}${v ? ` ${v}` : ""} → ` : "";
      // (named with no value, the case needs the thing itself: that is the setting Off)
      if (n.turned && !hadKey) v = v === "Off" ? "On" : v === "On" || !v ? "Off" : "";
      if (n.valueIs) v = /^(On|Off)$/.test(v) || !v ? n.valueIs : v;
      const now = `${lead}${p.lives === "Template" ? "Event template setting: " : ""}${p.name}${v ? ` = ${v}` : ""} (${p.key})${p.staffOnly ? " — only Procol staff can switch it" : ""}`;
      parts.push({ was: piece, now, how: hadKey ? "key" : "named", key: p.key, lives: p.lives, staffOnly: p.staffOnly });
    } else if (n.kind === "permission" || n.kind === "workflow") {
      const label = n.kind === "permission" ? "Permission" : "Approval workflow";
      const clean = honest.replace(JUNK, " ").replace(/\s+/g, " ").trim();
      parts.push({ was: piece, now: new RegExp(`^${label}\\b`, "i").test(clean) ? clean : `${label}: ${clean}`, how: n.kind });
    } else parts.push({ was: piece, now: honest.replace(JUNK, " ").replace(/\s+/g, " ").trim() || piece, how: "kept" });
  }
  const kept = parts.filter((p) => p.how !== "event");
  return { text: kept.map((p) => p.now).join("; ") || "None", onEvent: parts.filter((p) => p.how === "event").map((p) => p.now), parts };
}

/** The settings a document names, for the case writer: Procol's own name, key, where it is switched, what it does. */
export function configsText(text: string, now: Record<string, unknown> = {}, max = 10, list: ConfigPlace[] = configPlaces()): string {
  const ds = index(list);
  const low = text.toLowerCase();
  const toks = configWords(text);
  const at = new Map<string, number[]>();
  toks.forEach((w, i) => { if (!at.has(w)) at.set(w, []); at.get(w)!.push(i); });
  const found: Array<{ p: ConfigPlace; score: number }> = [];
  for (const d of ds) {
    const nameWords = [...new Set(configWords(d.p.name))];
    let ok = low.includes(d.p.key);
    const seq = configWords(d.p.name);
    if (!ok && nameWords.length >= 2 && nameWords.every((w) => at.has(w))) {
      // the name stands in the document as a phrase: its words in the same order, next to each other (one word may sit
      // between two of them). Words merely near each other are not a setting — "Publish Event … and Schedule" named
      // "Scheduled Events" and the writer added it to a case that needs no setting (trial of 1 Dec).
      ok = at.get(seq[0])!.some((i) => { let pos = i; for (const w of seq.slice(1)) { const nx = at.get(w)!.find((j) => j > pos && j <= pos + 2); if (nx === undefined) return false; pos = nx; } return true; });
    }
    if (ok) found.push({ p: d.p, score: nameWords.reduce((n, w) => n + rare(w), 0) + (low.includes(d.p.key) ? 50 : 0) });
  }
  // one row per key, and of a key that sits on both the company and the template, the row a company admin can switch
  const rowsOf = new Map<string, ConfigPlace[]>();
  for (const p of list) rowsOf.set(p.key, [...(rowsOf.get(p.key) ?? []), p]);
  const byKey = new Map<string, { p: ConfigPlace; score: number }>();
  for (const f of found) { const cur = byKey.get(f.p.key); byKey.set(f.p.key, { p: rowsOf.get(f.p.key)!.reduce(better), score: Math.max(cur?.score ?? 0, f.score) }); }
  const top = [...byKey.values()].sort((a, b) => b.score - a.score).slice(0, max);
  return top.map(({ p }) => {
    const where = p.lives === "Template" ? "on the event's template (not the company's settings)" : "in the company's settings";
    const who = p.staffOnly ? "only Procol staff can switch it" : p.lives === "Template" ? "the company's admin switches it on the template" : "the company's admin can switch it";
    const cur = p.lives === "Company" && p.key in now ? `; here it is ${typeof now[p.key] === "boolean" ? (now[p.key] ? "On" : "Off") : JSON.stringify(now[p.key]).slice(0, 40)}` : "";
    const idea = ideas().ideas.find((i) => i.key === p.key);
    return `- "${p.name}" (${p.key}) — ${where}; ${who}; Procol's default ${p.default}${cur}.${p.does ? ` ${p.does}` : ""}${idea ? ` ${idea.means}` : ""}`;
  }).join("\n");
}
