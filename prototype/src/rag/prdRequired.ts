/**
 * THE DOCUMENT'S MANDATORY FIELDS AGAINST PROCOL'S CODE — for each field the document calls required, the check the
 * code makes on a field of that name (the exact words a person sees), or that none was found by that name. A field
 * the document requires and the code never checks is where a case is most likely to fail. No model: the field's own
 * label is matched (all its real words) against knowledge/product/required-fields.json.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Req = { side: "screen" | "server"; module: string; where: string; field: string; message: string; when?: string };
let LIST: Req[] | null = null;
function list(): Req[] {
  if (LIST) return LIST;
  const f = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "knowledge", "product", "required-fields.json");
  LIST = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : [];
  // the events code rules' validation messages too (data/rules/events-rules.json: "condition → "message"")
  const ev = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "rules", "events-rules.json");
  if (existsSync(ev)) for (const r of (JSON.parse(readFileSync(ev, "utf8")).rules ?? []) as any[])
    if (r.kind === "validation" && Array.isArray(r.messages) && r.messages[0] && /\s/.test(r.messages[0]))
      LIST!.push({ side: "server", module: r.area, where: "server", field: "", message: String(r.messages[0]) });
  return LIST!;
}
const clean = (x: string) => x.replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim();
const STOP = new Set("the a an of to and or for in on is are be by with its it this that per each any all".split(" "));
const words = (x: string) => (x.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []).filter((w) => !STOP.has(w)).map((w) => w.replace(/(ies)$/, "y").replace(/s$/, ""));

/** The labels the document calls required: table rows "| Label | Required… |", "**Label** (required)",
 *  "a required **Label**", "**Label** is mandatory / required". "A / B" and "A, B" give each. */
export function documentRequired(doc: string): Array<{ label: string; said: string }> {
  const out: Array<{ label: string; said: string }> = [];
  const add = (labels: string, said: string) => {
    for (const l of clean(labels).split(/\s*(?:\/|,|\band\b)\s*/)) {
      const t = l.replace(/\(s\)/g, "").replace(/[.:;]+$/, "").trim();
      if (t.length >= 2 && t.length <= 40 && /[A-Za-z]/.test(t) && !out.some((o) => o.label.toLowerCase() === t.toLowerCase())) out.push({ label: t, said: clean(said).slice(0, 200) });
    }
  };
  for (const line of doc.split(/\n/)) {
    const row = line.match(/^\s*\|\s*([^|]{2,60}?)\s*\|\s*(Required|Mandatory)\b([^|]*)\|/i);
    if (row) { add(row[1], `${row[1]}: ${row[2]}${row[3]}`); continue; }
    for (const m of line.matchAll(/\*\*([^*]{2,50})\*\*\s*\((?:required|mandatory)\)/gi)) add(m[1], line);
    for (const m of line.matchAll(/\b(?:a |an |the )?(?:required|mandatory)\s+\*\*([^*]{2,50})\*\*/gi)) add(m[1], line);
    for (const m of line.matchAll(/\*\*([^*]{2,50})\*\*\s+(?:is|are)\s+(?:required|mandatory)/gi)) add(m[1], line);
  }
  return out;
}

/** Each required label → the code's checks on a field of that name (every real word of the label in the entry). */
export function requiredAgainstCode(doc: string): Array<{ label: string; said: string; code: Req[] }> {
  const L = list();
  const docWords = new Set(words(doc));
  return documentRequired(doc).map(({ label, said }) => {
    const lw = words(label);
    if (!lw.length) return { label, said, code: [] };
    // the label as one phrase (its words side by side) in the field's name or the message; a one-word label must BE
    // the field, or open the message ("Quantity is required"), or "Quantity" alone would match every quantity message
    const phrase = ` ${lw.join(" ")} `;
    const hit = L.filter((r) => {
      const f = ` ${words(r.field).join(" ")} `, m = ` ${words(r.message).join(" ")} `;
      const named = lw.length === 1 ? f.trim() === lw[0] || new RegExp(`^ ${lw[0]} (is|are|must|should|cannot|can t) `).test(m) : f.includes(phrase) || m.includes(phrase);
      // and the screen it is on belongs to this document: a word of the screen's or module's name is in the document
      return named && (r.side === "server" || words(`${r.where} ${r.module}`).filter((w) => !/^(screen|shared|part|server|other|management|module)$/.test(w)).some((w) => docWords.has(w)));
    });
    const seen = new Set<string>();
    return { label, said, code: hit.filter((r) => !seen.has(r.message) && seen.add(r.message)).slice(0, 3) };
  });
}

/** The block for the case writer ("" when the document names no required field). */
export function requiredAgainstCodeText(doc: string): string {
  const rows = requiredAgainstCode(doc);
  if (!rows.length) return "";
  return ["THE DOCUMENT CALLS THESE FIELDS REQUIRED — WHAT PROCOL'S CODE DOES WITH A FIELD OF THAT NAME:",
    ...rows.map((r) => r.code.length
      ? `- ${r.label}: the code checks it — ${r.code.map((c) => c.side === "screen" ? `${c.where} says "${c.message}"` : `the server refuses with "${c.message}"`).join("; ")}`
      : `- ${r.label}: no check by this exact name was found in Procol's code (it may be checked under another name) — the Negative case that leaves it empty expects what the document says (refused / cannot go on).`),
    "Write a Negative case for each: leave that one field empty, everything else right; expect the code's exact words where it has them."].join("\n");
}
