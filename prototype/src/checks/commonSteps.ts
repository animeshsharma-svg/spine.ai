/**
 * A CLIENT'S COMMON STEPS (22 Dec 2026) — "these are common steps to be followed for gmmco for these testcases".
 *
 * A tester's cases for one client often share set-up blocks with a code ("S-PO: create a test PO", "S-IR: raise an
 * IR for qty X") and the cases name them ("S-PO.", "Vendor: S-IR with qty 6."). The blocks are pasted once per
 * client and kept in data/workflows/common-steps/<company>.json (git-ignored with the other client documents).
 * The agent gets every block a case names, spelled out, next to the case's own steps.
 *
 * The same paste can also hold the cases themselves ("CT-2: Over-offering is blocked … Expected: … Pass: …"):
 * those are kept as written (no AI rewrite), one sheet row each, so the codes and the mid-case checks survive.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { recordingFor } from "../claude/recordings.js";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "workflows", "common-steps");

export interface CommonBlock { code: string; title: string; body: string[] }
/** the fastest exact way a block was done (22 Dec: "it takes way too much time to make a single po … learn this") */
export interface FastWay { lines: string[]; at: string; source: string }
export interface CommonSteps { company: number; blocks: CommonBlock[]; text: string; updatedAt: string; fast?: Record<string, FastWay> }

/** a block header: "S-PO: create a test PO" */
const BLOCK = /^\s*(S-[A-Z0-9]+(?:-[A-Z0-9]+)*)\s*:\s*(.*)$/;
/** a case header: "CT-2: Over-offering is blocked", "TC-14. Something" */
const CASE = /^\s*([A-Z]{1,6}-\d+[A-Za-z]?)\s*[:.–—-]\s*(\S.*)$/;
/** a code named inside a case ("S-PO.", "S-IR with qty 6") */
const CODE = /\bS-[A-Z0-9]+(?:-[A-Z0-9]+)*\b/g;

const lines = (t: string) => t.replace(/\r/g, "").split("\n").map((l) => l.trim());

export function parseCommonSteps(text: string): CommonBlock[] {
  const out: CommonBlock[] = [];
  let cur: CommonBlock | null = null;
  for (const l of lines(text)) {
    if (!l || /^common steps:?$/i.test(l)) continue;
    const m = l.match(BLOCK);
    if (m) { cur = { code: m[1].toUpperCase(), title: m[2].trim(), body: [] }; out.push(cur); continue; }
    if (cur) cur.body.push(l);
  }
  return out.filter((b) => b.body.length || b.title);
}

const file = (company: number) => join(DIR, `${company}.json`);

export function commonStepsFor(company: number): CommonSteps | null {
  try { return existsSync(file(company)) ? JSON.parse(readFileSync(file(company), "utf8")) : null; } catch { return null; }
}

/** Saves the blocks for the company. Blocks already saved and not in this paste are kept; the same code is replaced. */
export function saveCommonSteps(company: number, text: string): CommonSteps {
  const fresh = parseCommonSteps(text);
  const old = commonStepsFor(company);
  const byCode = new Map((old?.blocks ?? []).map((b) => [b.code, b]));
  for (const b of fresh) byCode.set(b.code, b);
  const rec: CommonSteps = { company, blocks: [...byCode.values()], text: [old?.text, text].filter(Boolean).join("\n\n").slice(-40000), updatedAt: new Date().toISOString(), fast: old?.fast };
  mkdirSync(DIR, { recursive: true });
  writeFileSync(file(company), JSON.stringify(rec, null, 1));
  return rec;
}

/**
 * Keeps the fastest way a block was done. A run's "learned" lines replace the block's fast way only when the block
 * worked in that run (the agent says so by sending them); the tester's own lines ("tester") are never overwritten by a run.
 */
export function saveFastWay(company: number, code: string, lines: string[], source: string): boolean {
  const rec = commonStepsFor(company);
  const key = code.toUpperCase().trim();
  const clean = lines.map((l) => String(l).trim()).filter(Boolean).slice(0, 40);
  if (!rec || !clean.length || !rec.blocks.some((b) => b.code === key)) return false;
  rec.fast ??= {};
  if (rec.fast[key]?.source === "tester" && source !== "tester") return false;
  rec.fast[key] = { lines: clean, at: new Date().toISOString(), source };
  writeFileSync(file(company), JSON.stringify(rec, null, 1));
  return true;
}

/** The codes a text names, in order of first mention. */
export function codesIn(text: string): string[] {
  return [...new Set((text.match(CODE) ?? []).map((c) => c.toUpperCase()))];
}

/** The blocks a case needs (with the codes those blocks name in turn) and the codes nobody has written down. */
export function blocksFor(company: number, text: string): { blocks: CommonBlock[]; missing: string[] } {
  const saved = new Map((commonStepsFor(company)?.blocks ?? []).map((b) => [b.code, b]));
  const want = codesIn(text);
  const blocks: CommonBlock[] = [];
  const missing: string[] = [];
  for (let i = 0; i < want.length; i++) {
    const b = saved.get(want[i]);
    if (!b) { missing.push(want[i]); continue; }
    if (blocks.includes(b)) continue;
    blocks.push(b);
    for (const c of codesIn(b.body.join(" "))) if (!want.includes(c)) want.push(c);
  }
  return { blocks, missing };
}

/** The words the agent gets beside the case: every block the case names, spelled out. */
export function commonStepsPrompt(company: number, caseWords: string): string {
  const found = blocksFor(company, caseWords);
  const missing = found.missing;
  // 22 Dec ("restart now"): a case that says the same thing in its own words ("create a PO … Release it") still gets
  // the client's blocks, so the SAP fallback and the right vendor come with it
  const all = commonStepsFor(company)?.blocks ?? [];
  const named = found.blocks.length > 0;
  const blocks = named ? found.blocks : all;
  if (!blocks.length && !missing.length) return "";
  if (!named) return `\n${FAST_RULE}\nTHE CLIENT'S COMMON STEPS — how this client's tester does these things. The case does not name them by code, but where a step of the case does what a block does (e.g. "create a PO … Release it" = S-PO), do it the block's way: its vendor, its checks, and its fallback when something fails. The case's own values win. These are the client's own instructions for test records, so creating, submitting, approving and releasing a PO, raising and releasing IRs, QANs and ASNs, acknowledging them, and running the automation a block names are all allowed — on records this run makes, never on someone else's.\n${blocks.map((b) => blockText(company, b)).join("\n")}\n`;
  const body = blocks.map((b) => blockText(company, b)).join("\n");
  return `\n${FAST_RULE}\nTHE CLIENT'S COMMON STEPS — the case names these by code. A code means: do every step of that block, in order, on the portal it names, with the case's own values ("S-IR with qty 6" = the S-IR block with X = 6); a line in the case after the code changes only what it says. Put the block's steps in your plan one by one, not the bare code. These are the client's own instructions for test records, so creating, submitting, approving and releasing a PO, raising and releasing IRs, QANs and ASNs, acknowledging them, and running the automation a block names are all allowed — on records this run makes, never on someone else's.\n${body}\n${missing.length ? `Not written down for this client: ${missing.join(", ")} — do the nearest sensible thing, say what in "actual", and ask for the block in "questions".\n` : ""}`;
}

const FAST_RULE = `COMMON STEPS ARE SET-UP, DONE EVERY RUN — do them FAST. A block with a FAST WAY below: follow it as written, with no look-ups and no snapshots between fields (fill each form with ONE browser_fill_form, pick dropdowns by the code given, dismiss the cookie banner first); only when a line of it fails, work that one line out. Target: under a minute of screen time for S-PO. Wrap every block you do in procol block_mark start / end (end with ok:true only when the whole block worked) — spine records it and the next run replays it without you. At the end put the fastest exact way each block worked in "learned" (block + one line per action, codes not names), so the next run is faster still.`;

function blockText(company: number, b: CommonBlock): string {
  const fast = commonStepsFor(company)?.fast?.[b.code];
  const rec = recordingFor(company, b.code);
  if (rec?.steps?.length) return `${b.code}: ${b.title}\n${b.body.map((l) => `  - ${l}`).join("\n")}\n  RECORDED (${rec.steps.length} steps, ${rec.source}${rec.lastReplay ? `; last replay ${rec.lastReplay.ok ? "worked" : `stopped at step ${rec.lastReplay.done + 1}`}` : ""}) — do it with: procol block_mark {block:"${b.code}", phase:"start"}, then procol fast_replay {block:"${b.code}", company:${company}}. ok → one snapshot to confirm, then block_mark end ok:true. Stopped → carry on by hand from the step it names, then block_mark end.${fast ? `\n  If you carry on by hand, the FAST WAY:\n${fast.lines.map((l) => `    · ${l}`).join("\n")}` : ""}`;
  return `${b.code}: ${b.title}\n${b.body.map((l) => `  - ${l}`).join("\n")}${fast ? `\n  FAST WAY (${fast.source === "tester" ? "from the tester" : `learned ${fast.at.slice(0, 10)}`}) — do exactly this:\n${fast.lines.map((l) => `    · ${l}`).join("\n")}` : ""}`;
}

/** One step that is only a code ("S-PO.") shown as the block's title on the preview card. */
export function previewSteps(company: number, steps: string[]): string[] {
  const saved = new Map((commonStepsFor(company)?.blocks ?? []).map((b) => [b.code, b]));
  return steps.map((s) => {
    const codes = codesIn(s);
    const named = codes.map((c) => saved.get(c)).filter(Boolean) as CommonBlock[];
    return named.length ? `${s} (${named.map((b) => `${b.code} = ${b.title}, ${b.body.length} steps`).join("; ")})` : s;
  });
}

export interface PastedCaseRow {
  id: string; title: string; scenario: string; steps: string[]; expected: string; role: string; portal: string; preconditions: string; testData: string;
}

/**
 * Splits a paste into its common-step blocks (everything before the first case header that has a block header)
 * and its cases. `cases` is empty when the paste has no case header, `common` is null when it has no block.
 */
export function splitPaste(text: string): { common: string | null; cases: PastedCaseRow[] } {
  const ls = text.replace(/\r/g, "").split("\n");
  const first = ls.findIndex((l) => CASE.test(l) && !BLOCK.test(l));
  const head = (first < 0 ? ls : ls.slice(0, first)).join("\n");
  const common = parseCommonSteps(head).length ? head : null;
  const cases: PastedCaseRow[] = [];
  if (first < 0) return { common, cases };
  let cur: { id: string; title: string; body: string[] } | null = null;
  for (const raw of ls.slice(first)) {
    const l = raw.trim();
    const m = !BLOCK.test(l) ? l.match(CASE) : null;
    if (m) { cur = { id: m[1].toUpperCase(), title: m[2].trim(), body: [] }; cases.push(toRow(cur)); continue; }
    if (cur && l) { cur.body.push(l); cases[cases.length - 1] = toRow(cur); }
  }
  return { common, cases: cases.filter((c) => c.steps.length) };
}

/** a looser test for the screen and the route: does this read as a client's cases / common steps rather than a PRD */
export function looksLikeClientCases(text: string): boolean {
  return text.split("\n").some((l) => BLOCK.test(l)) || (text.split("\n").some((l) => CASE.test(l)) && /\b(expected|pass)\s*:/i.test(text));
}

function toRow(c: { id: string; title: string; body: string[] }): PastedCaseRow {
  const notes = c.body.filter((l) => /^(total|note|scope)\s*:/i.test(l));
  const pass = c.body.filter((l) => /^pass\s*:/i.test(l)).map((l) => l.replace(/^pass\s*:\s*/i, ""));
  const steps = c.body.filter((l) => !notes.includes(l) && !/^pass\s*:/i.test(l));
  // each mid-case check names the step it follows ("After step 4: blocked, for example …"), so the checks list reads in order
  const clean = (t: string) => t.replace(/\be\.g\.\s*/gi, "for example ").replace(/\s+/g, " ").trim().replace(/\.?$/, ".");
  const mid = steps.map((l, i) => (/^(expected|check)\s*:/i.test(l) ? `After step ${i}: ${clean(l.replace(/^(expected|check)\s*:\s*/i, ""))}` : "")).filter(Boolean);
  const words = c.body.join(" ");
  const buyer = /\bbuyer\b|S-PO|S-WAIVE|S-QAN/i.test(words);
  const vendor = /\bvendor\b|S-IR|S-ASN/i.test(words);
  return {
    id: c.id, title: c.title, scenario: notes.join(" ") || c.title, steps,
    expected: [...mid, ...pass.map((p) => `Pass: ${clean(p)}`)].join(" ") || "Every Expected line in the steps holds.",
    role: buyer && vendor ? "Buyer + Vendor" : vendor ? "Vendor" : "Buyer",
    portal: buyer && vendor ? "Buyer + Vendor portal" : vendor ? "Vendor portal" : "Buyer portal",
    preconditions: codesIn(words).length ? `The steps build their own records with the client's common steps (${codesIn(words).join(", ")}).` : "-",
    testData: "-",
  };
}
