/**
 * THE WORDS A CASE MAY QUOTE, THE PEOPLE A RUN HAS, AND WHERE A CASE STARTS.
 *
 * 3 Dec 2026, the Direct PO sheet on GMMCO: 26 expected results quoted screen words the document never gives
 * ("You are not authorized to perform this action", "Material Codification"), 95 of 133 cases leaned on a "supplied"
 * person or fixture nobody has (QA_Read Only, QA_Procol Developer), and 114 began with a sign-in line. The tester's
 * own sheet quotes only the document's words, writes for the people the company has, and starts each case where the
 * one before it ended. These three checks are deterministic: the writer is told the rules, and the rows are fixed
 * afterwards whatever it wrote.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { getScreen, listScreens } from "../agents/screenModel.js";
import { knowledgeFor, knowledgeText } from "./skill.js";

const here = dirname(fileURLToPath(import.meta.url));
const DATA = join(here, "..", "..", "data");
const CONFIG = join(here, "..", "..", "config");

/** The photographed screens of this company (any company when none is named): label, path and control names. */
export function screensOf(companyId?: number | null, max = 10): Array<{ label: string; path: string; controls: string[]; headings: string[] }> {
  const out: Array<{ label: string; path: string; controls: string[]; headings: string[] }> = [];
  for (const s of listScreens()) {
    const r = getScreen(s.id);
    if (!r) continue;
    if (companyId && (r as any).companyId && Number((r as any).companyId) !== Number(companyId)) continue;
    out.push({ label: r.label, path: r.path, controls: (r.controls ?? []).map((c: any) => String(c.name ?? "")).filter((n) => n.length >= 2), headings: [...(r.headings ?? []), ...((r as any).messages ?? [])].map(String).filter((t) => t.length >= 2) });
  }
  // the newest first (a screen walked today over one from October)
  return out.slice(-max);
}

/** A prompt block: the company's photographed screens, by the names on them. */
export function screensText(companyId?: number | null): string {
  const list = screensOf(companyId, 8);
  if (!list.length) return "";
  return list.map((s) => `- ${s.label} (${s.path}): ${s.controls.slice(0, 30).join(" · ")}${s.headings.length ? ` — headings: ${s.headings.slice(0, 10).join(" · ")}` : ""}`).join("\n");
}

/** Everything a case may quote, lower-cased: the document, the matching knowledge notes, the screens' own words. */
export function knownWords(prd: string, companyId?: number | null, extra = ""): string {
  const notes = (() => { try { return knowledgeText(knowledgeFor(prd.slice(0, 6000))); } catch { return ""; } })();
  const screens = screensOf(companyId, 40).flatMap((s) => [s.label, ...s.controls, ...s.headings]).join("\n");
  return `${prd}\n${notes}\n${screens}\n${extra}`.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ");
}

const QUOTED = /"([^"\n]{4,120})"|“([^”\n]{4,120})”/g;
/** A placeholder inside a quote (the tester's "<Bearing's code>") is not a word to find. */
const strip = (q: string) => q.replace(/<[^>]*>/g, " ").replace(/\.{3}|…/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

/**
 * Quotes around words that stand nowhere (not in the document, the notes, the screens) are dropped — the words stay, so
 * the case still says what it means, but the runner no longer checks them letter for letter. A quote whose words
 * the document carries (even with a placeholder in it) is kept.
 */
export function unquoteUnknown(text: string, known: string): { text: string; dropped: string[] } {
  const dropped: string[] = [];
  const out = String(text ?? "").replace(QUOTED, (whole, a, b) => {
    const q = String(a ?? b ?? "");
    const core = strip(q);
    // short labels (one or two words) are screen words far more often than invented messages: keep them
    if (core.split(" ").length <= 2) return whole;
    const parts = core.split(/[<>]/).map((p) => p.trim()).filter((p) => p.length >= 4);
    let found = parts.length ? parts.every((p) => known.includes(p)) : known.includes(core);
    // the document's message with a value where its placeholder stood ("… not allowed for: QA-DPE-M01"): the words up
    // to the colon, or the first four words, are the message
    if (!found) {
      const head = core.includes(":") ? core.slice(0, core.indexOf(":") + 1).trim() : core.split(" ").slice(0, 4).join(" ");
      found = head.split(" ").length >= 3 && known.includes(head);
    }
    if (found) return whole;
    dropped.push(q);
    return q;
  });
  return { text: out, dropped };
}

export interface Person { who: string; plays: string[] }

/** The people a run can sign in as on this company: the named buyer, and the QA identities made for it. */
export function peopleOf(companyId?: number | null): Person[] {
  const out: Person[] = [];
  try {
    const j = JSON.parse(readFileSync(join(CONFIG, "qa-workspaces.json"), "utf8"));
    const a = (j.approved ?? []).find((x: any) => Number(x.companyId) === Number(companyId));
    if (a?.buyerUserId) out.push({ who: `the buyer (${String(a.buyerNote ?? "").split(/[—(]/)[0].trim() || "the company's QA buyer"})`, plays: ["buyer", "product admin", "event owner", "purchaser"] });
  } catch { /* no list */ }
  if (!out.length) out.push({ who: "the buyer", plays: ["buyer", "product admin", "event owner", "purchaser"] });
  const f = join(DATA, "qa-identities.json");
  if (existsSync(f)) {
    try {
      for (const p of JSON.parse(readFileSync(f, "utf8"))) if (Number(p.companyId) === Number(companyId) && p.status === "active") out.push({ who: String(p.name ?? p.key), plays: (p.plays ?? []).map(String) });
    } catch { /* skip */ }
  }
  return out;
}

export function peopleText(companyId?: number | null): string {
  const p = peopleOf(companyId);
  return p.map((x) => `- ${x.who}${x.plays.length ? ` (as: ${x.plays.slice(0, 5).join(", ")})` : ""}`).join("\n");
}

// a vendor is not a person the run lacks: the runner's QA vendor bids, and on a PO form the buyer only picks the vendor
const OTHER = /\b(approver|second|another|other|read[- ]?only|view[- ]?only|reviewer|developer|dev|procol (team|staff)|business|auditor|finance|cfo|manager|admin of another|other[- ]company)\b/i;
/** The role names someone the company does not have for a run. */
export function needsAnotherPerson(role: string, companyId?: number | null): string | null {
  const r = String(role ?? "").toLowerCase().replace(/\bqa[_ ]/g, "").replace(/_/g, " ");
  if (!r) return null;
  const people = peopleOf(companyId);
  const names = r.split(/[;,+&]|\band\b|\bthen\b/).map((x) => x.trim()).filter(Boolean);
  for (const n of names) {
    const covered = people.some((p) => p.plays.some((pl) => n.includes(pl.toLowerCase())) || n.includes(p.who.toLowerCase().split(" ")[0]));
    if (covered && !/second|another|other|approver|read[- ]?only|view[- ]?only|developer|dev\b|reviewer/.test(n)) continue;
    const m = n.match(OTHER);
    if (m) {
      const has = people.some((p) => p.plays.some((pl) => pl.toLowerCase().includes(m[0].toLowerCase())));
      if (!has) return n.replace(/^qa[_ ]?/i, "").trim();
    }
  }
  return null;
}

export const SIGN_IN = /^\s*(\d+[.)]\s*)?(log|sign)\s?(in|into|on)\b/i;
/** A case that starts from an earlier case begins on that case's screen: its own sign-in line goes. */
export function dropSignIn(steps: string[], startsFromEarlier: boolean): string[] {
  if (!startsFromEarlier || steps.length < 2) return steps;
  return SIGN_IN.test(steps[0]) ? steps.slice(1) : steps;
}

export const FOR_A_PERSON_PREFIX = "For a person to check";
/** Pre-conditions of a case that needs a person the run does not have. */
export function forPerson(pre: string, who: string): string {
  if (new RegExp(`^\\s*${FOR_A_PERSON_PREFIX}`, "i").test(pre)) return pre;
  return `${FOR_A_PERSON_PREFIX}: needs ${who}, who is not set up on this company. ${pre === "-" ? "" : pre}`.trim();
}
