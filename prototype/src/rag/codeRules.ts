/**
 * THE DOCUMENT'S RULES ↔ PROCOL'S CODE — for each rule spine read from the document, the check in Procol's own code
 * that enforces it and the exact words it answers with (so a case can assert that message, not only "it is refused"),
 * and the checks the code makes on these screens that the document never states. No model: weighted shared words.
 *
 * Sources (all read from the code, cited to a file and line where they came from):
 *   data/rules/events-rules.json         3,713 statements of the events digests (condition → code "message")
 *   knowledge/product/required-fields.json  what a person must fill in, screen and server (scripts/required_checks.py)
 *
 * NOT WIRED INTO THE WRITER YET (30 Nov 2026): rare shared words alone tie only 2–3 of ~25 document rules to a check,
 * about half of them wrongly (tried on the F05 / F11 metric sessions' rules). It needs the meaning vectors (gateway
 * embedder) over the 3,713 checks — after the metric, since those calls share the gateway with the measured runs.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
type CodeRule = { id: string; kind: string; area: string; when: string; message: string; endpoint?: string; words: Set<string> };

const STOP = new Set(("the and for are not but can any all with from this that have has will when only more than into what which their there been after before same other use used " +
  "should must may also each per its it's his her they them then than such via its http code status error message messages app controller rb api").split(" "));
const stem = (w: string) => w.replace(/(ies)$/, "y").replace(/(ing|ed|es|s)$/, "");
export function contentWords(x: string): string[] {
  return (x.toLowerCase().replace(/[_-]/g, " ").match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w)).map(stem).filter((w) => w.length >= 3);
}
/** "RFQ id not an active stage → 95 "Trade Request not found" (HTTP 422) — app/…" → condition and message, no code words */
function split(statement: string): { when: string; message: string } {
  const s = statement.replace(/\s+—\s+(app|lib|src|config)\/.*$/, "").replace(/\s*\(HTTP \d{3}\)/g, "");
  const m = s.match(/^(.*?)\s*(?:→|->)\s*(?:\d{1,4}\s*)?["“](.+?)["”](.*)$/);
  if (m) return { when: m[1].trim(), message: m[2].trim() };
  return { when: s.trim(), message: "" };
}

let RULES: CodeRule[] | null = null;
let IDF: Map<string, number> = new Map();
function load(): CodeRule[] {
  if (RULES) return RULES;
  const out: CodeRule[] = [];
  const ev = join(ROOT, "data", "rules", "events-rules.json");
  if (existsSync(ev)) {
    for (const r of (JSON.parse(readFileSync(ev, "utf8")).rules ?? []) as any[]) {
      const { when, message } = split(String(r.statement ?? ""));
      const msg = message || (Array.isArray(r.messages) && r.messages[0]) || "";
      if (!msg || !when) continue; // only checks that answer with words a person sees
      if (/^[a-z0-9_.]+$/.test(msg) || (msg.split(/\s+/).length < 3 && r.kind !== "validation")) continue; // a key or a bare label, not a sentence
      out.push({ id: r.id, kind: r.kind, area: r.area, when, message: msg, endpoint: r.endpoint, words: new Set(contentWords(`${when} ${msg} ${r.section ?? ""}`)) });
    }
  }
  const rf = join(ROOT, "knowledge", "product", "required-fields.json");
  if (existsSync(rf)) {
    for (const [i, r] of (JSON.parse(readFileSync(rf, "utf8")) as any[]).entries()) {
      const when = r.side === "screen" ? `${r.field ? `${r.field} left empty` : "a needed value missing"} on the ${r.where}` : (r.when ? `${r.when}` : "a needed value missing");
      out.push({ id: `REQ-${i + 1}`, kind: "validation", area: r.module, when, message: r.message, words: new Set(contentWords(`${when} ${r.message} ${r.module}`)) });
    }
  }
  const df = new Map<string, number>();
  for (const r of out) for (const w of r.words) df.set(w, (df.get(w) ?? 0) + 1);
  IDF = new Map([...df].map(([w, n]) => [w, Math.log(1 + out.length / n)]));
  RARE = Math.log(1 + 50);
  RULES = out;
  return out;
}

let RARE = 0; // a word in fewer than ~2% of the checks says what the rule is about; vendor / event / bid do not
function score(q: Set<string>, r: CodeRule): { s: number; shared: number } {
  let s = 0, shared = 0;
  for (const w of q) if (r.words.has(w)) { const i = IDF.get(w) ?? 0; s += i; if (i >= RARE) shared++; }
  return { s: s / Math.sqrt(Math.max(4, r.words.size)), shared };
}

export interface RuleMatch { docRule: string; code: Array<{ id: string; when: string; message: string; score: number }> }
/** Each document rule → the code checks that state the same thing (≥ 2 rare shared words, best first). */
export function matchDocRules(docRules: string[], opts: { perRule?: number; min?: number } = {}): RuleMatch[] {
  const rules = load(); const per = opts.perRule ?? 2; const min = opts.min ?? 2.8;
  return docRules.map((d) => {
    const q = new Set(contentWords(d));
    const best = rules.map((r) => ({ r, ...score(q, r) })).filter((x) => x.shared >= 2 && x.s >= min).sort((a, b) => b.s - a.s);
    const seen = new Set<string>(); const code: RuleMatch["code"] = [];
    for (const x of best) { if (seen.has(x.r.message)) continue; seen.add(x.r.message); code.push({ id: x.r.id, when: x.r.when, message: x.r.message, score: +x.s.toFixed(2) }); if (code.length >= per) break; }
    return { docRule: d, code };
  });
}
/** Checks the code makes in this feature that no document rule matched — what is additionally required. */
export function extraCodeChecks(featureText: string, matched: RuleMatch[], max = 8, min = 2.6): Array<{ id: string; when: string; message: string }> {
  const rules = load(); const used = new Set(matched.flatMap((m) => m.code.map((c) => c.id)));
  const q = new Set(contentWords(featureText));
  return rules.filter((r) => !used.has(r.id)).map((r) => ({ r, ...score(q, r) })).filter((x) => x.shared >= 3 && x.s >= min)
    .sort((a, b) => b.s - a.s).filter((x, i, a) => a.findIndex((y) => y.r.message === x.r.message) === i).slice(0, max)
    .map((x) => ({ id: x.r.id, when: x.r.when, message: x.r.message }));
}
/** The block for the case writer's prompt ("" when nothing matched). */
export function docCodeText(docRules: string[], featureText: string): string {
  const m = matchDocRules(docRules).filter((x) => x.code.length);
  const extra = extraCodeChecks(featureText, m);
  const lines: string[] = [];
  if (m.length) {
    lines.push("THE DOCUMENT'S RULES AND THE CHECK IN PROCOL'S CODE THAT ENFORCES EACH (matched by words — use one only when it is the same rule):");
    for (const x of m.slice(0, 14)) lines.push(`- "${x.docRule}" → ${x.code.map((c) => `when ${c.when}: "${c.message}"`).join(" | ")}`);
    lines.push("Where a rule has its code check, the Negative case breaks that rule and its Expected Result is that exact message.");
  }
  if (extra.length) {
    lines.push("THE CODE ALSO CHECKS ON THESE SCREENS (the document does not say it — a case may test it, and must not trip it by accident):");
    for (const x of extra) lines.push(`- when ${x.when}: "${x.message}"`);
  }
  return lines.join("\n");
}
