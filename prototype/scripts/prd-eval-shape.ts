/**
 * THE SHAPE OF A GENERATED SUITE (15 Dec 2026, GEMSL benchmark): checks counted in code, no AI call, so they run on
 * any saved eval report too (`prd-eval.ts --fixture <name> --shape <report.json>`).
 *
 *   runnable recall      golden cases fully covered by at least one case QA can run alone (no dev harness, not blocked)
 *   harness share        cases tagged "[needs dev harness]" / with a harness, of all cases
 *   harness twins        a harness case that re-checks a plain case of the same scenario (same title once the tag and
 *                        the DB words are gone) — the DB check belongs inside the plain case as "Dev check (optional)"
 *   placeholders         expected results holding "<…>", "(to confirm)", TBD or TODO
 *   capped groups        scenario groups that stop at exactly the writer's per-group cap (10): the tail was cut
 *   variant gaps         for "for each" variants (tabs, request types…): a check one variant has and another lacks
 *   sort cases as Edge   plain number / date / text sorting labelled Edge (it is Positive)
 *   priority inversions  a scenario group whose edge / negative case outranks its core happy-path case
 *   max variants         the most variants one case runs (auction 15: at most 5)
 *   E2E per flow         an "End-to-end: …" case for each main flow (fixture flows.json / --flows; auction 16)
 *   invented names       Client / Tenant / Org lines in test data the PRD does not name (auction 18)
 *   floor at P0          isolation / access and concurrency cases at P0 (auction 21: 100%); all floor kinds too
 */
import { variantCount, isE2E, dropInventedOrgs, floorWhy } from "../src/prd/caseText.js";

export const HARNESS_TAG = "[needs dev harness]";
const RANK: Record<string, number> = { P0: 0, P1: 1, P2: 2 };
const rank = (p?: string) => RANK[p ?? ""] ?? 3;

export interface ShapeCase {
  id: string;
  scenario: string;
  scenarioId?: string;
  steps?: string[];
  testData?: string;
  expected?: string;
  priority?: string;
  type?: string;
  harness?: string;
  status?: string;
  preconditions?: string;
}
export interface ShapeMatch {
  gold: string;
  verdict: string;
  ids: string[];
}

export const isHarness = (c: ShapeCase) => !!c.harness || (c.scenario ?? "").startsWith(HARNESS_TAG);
export const isBlocked = (c: ShapeCase) => /^blocked\b/i.test(c.status ?? "") || /\bBLOCKED\b/.test(c.scenario ?? "");

const STOP = new Set(["the", "a", "an", "and", "or", "of", "on", "in", "to", "for", "with", "is", "are", "be", "it", "its", "each", "every", "all", "tab", "tabs", "page", "list", "grid", "view"]);
const toks = (t: string) => (t.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !STOP.has(w));
const jaccard = (a: string[], b: string[]) => {
  const A = new Set(a), B = new Set(b);
  const inter = [...A].filter((x) => B.has(x)).length;
  return inter / (new Set([...A, ...B]).size || 1);
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const title = (c: ShapeCase) => (c.scenario ?? "").replace(/^\s*\[needs dev harness\]\s*/i, "");
const groupOf = (c: ShapeCase) => c.scenarioId || c.id.replace(/\.\d+$/, "");

/** Words that make a harness case a database re-check of a screen case: dropped before titles are compared. */
const DB_WORDS = /\b(?:db|database|records?|rows?|stored|persisted|backend|query|queries|sql|api|server|data ?source|matches|match|agree|agrees|against|confirm(?:s|ed)?|verif(?:y|ies|ied)|check(?:s|ed)?)\b/gi;

export const PLACEHOLDER = /<[^<>\n]{2,80}>|\(to confirm\)|\bTBD\b|\bTODO\b|[•●]{2,}|[■\u25A0\uFFFD]/i;
const SORTING = /\bsort(?:s|ed|ing)?\b|\bascending\b|\bdescending\b|\border(?:ed)? by\b/i;
/** Sorting that IS an edge: blanks, ties, mixed or odd values, many pages, races. */
const SORT_EDGE = /\b(?:blank|empty|null|missing|tie|ties|equal|same value|duplicate|mixed|special char|unicode|negative|zero|decimal|leading zero|pagination|next page|across pages|race|while loading|stale|time ?zone)\b/i;
const EDGEISH = new Set(["Edge", "Boundary", "Negative", "Security"]);

/**
 * The variants a "for each" list names: every "Repeat for each: A, B, C" line in the cases, plus any given by the
 * fixture (variants.json) or --variants.
 */
export function variantsIn(cases: ShapeCase[], given: string[] = []): string[] {
  const out = new Set(given.map((v) => v.trim()).filter(Boolean));
  for (const c of cases) {
    const m = (c.testData ?? "").match(/Repeat for each(?: [a-z ]+)?:\s*([^\n]+)/i);
    if (m) for (const v of m[1].split(/,|\/|;|\band\b/)) if (v.trim().length > 1 && v.trim().length < 40) out.add(v.trim().replace(/\.$/, ""));
  }
  return [...out];
}

/**
 * Per variant, the checks it gets: a case names the variant in its title (or its testData names it alone), or its
 * "Repeat for each" list includes it. A check one variant has and another lacks is a gap. Checks are compared on the
 * title without the variant's name (Jaccard ≥ 0.7), within the same scenario group or across groups.
 */
export function variantGaps(cases: ShapeCase[], variants: string[]): Array<{ variant: string; missing: string; seenOn: string[]; example: string }> {
  if (variants.length < 2) return [];
  const re = (v: string) => new RegExp(`\\b${esc(v).replace(/\s+/g, "\\s+")}\\b`, "i");
  const strip = (t: string) => variants.reduce((s, v) => s.replace(new RegExp(re(v).source, "gi"), " "), t);
  type Check = { key: string[]; label: string; id: string };
  const per = new Map<string, Check[]>(variants.map((v) => [v, []]));
  for (const c of cases) {
    const t = title(c);
    const repeat = (c.testData ?? "").match(/Repeat for each(?: [a-z ]+)?:\s*([^\n]+)/i)?.[1] ?? "";
    const named = variants.filter((v) => re(v).test(t) || re(v).test(repeat));
    const generic = /\b(?:each|every|all) (?:tab|tabs|variant|view|list)s?\b/i.test(`${t} ${repeat}`);
    const hits = named.length ? named : generic ? variants : [];
    const key = toks(strip(t));
    if (!key.length) continue;
    for (const v of hits) per.get(v)!.push({ key, label: strip(t).replace(/\s{2,}/g, " ").trim(), id: c.id });
  }
  // every distinct check any variant has
  const all: Check[] = [];
  for (const list of per.values()) for (const ch of list) if (!all.some((x) => jaccard(x.key, ch.key) >= 0.7)) all.push(ch);
  const out: Array<{ variant: string; missing: string; seenOn: string[]; example: string }> = [];
  for (const ch of all) {
    const has = variants.filter((v) => per.get(v)!.some((x) => jaccard(x.key, ch.key) >= 0.7));
    if (!has.length || has.length === variants.length) continue;
    // a check only ONE variant has is likely that variant's own behaviour, not a gap
    if (has.length === 1 && variants.length > 2) continue;
    for (const v of variants.filter((x) => !has.includes(x))) out.push({ variant: v, missing: ch.label, seenOn: has, example: ch.id });
  }
  return out;
}

export function shapeOf(cases: ShapeCase[], matches: ShapeMatch[], opts: { variants?: string[]; cap?: number; flows?: string[]; prdText?: string } = {}) {
  const n = cases.length;
  const byId = new Map(cases.map((c) => [c.id, c]));
  const runnableCase = (id: string) => {
    const c = byId.get(id);
    return !!c && !isHarness(c) && !isBlocked(c);
  };
  const full = matches.filter((m) => m.verdict === "full");
  const onlyHarness = full.filter((m) => !m.ids.some(runnableCase));
  const harness = cases.filter(isHarness);

  // harness twins: same group, title the same once the tag and the database words are gone
  const plainCases = cases.filter((c) => !isHarness(c));
  const twins: Array<{ id: string; twinOf: string }> = [];
  for (const h of harness) {
    const hk = toks(title(h).replace(DB_WORDS, " "));
    const twin = plainCases
      .filter((p) => groupOf(p) === groupOf(h))
      .map((p) => ({ p, s: jaccard(hk, toks(title(p).replace(DB_WORDS, " "))) }))
      .sort((a, b) => b.s - a.s)[0];
    if (twin && twin.s >= 0.6) twins.push({ id: h.id, twinOf: twin.p.id });
  }

  const placeholders = cases.filter((c) => PLACEHOLDER.test(c.expected ?? "")).map((c) => ({ id: c.id, found: (c.expected ?? "").match(new RegExp(PLACEHOLDER.source, "gi"))?.join(", ") ?? "" }));

  const cap = opts.cap ?? 10;
  const groups = new Map<string, ShapeCase[]>();
  for (const c of cases) groups.set(groupOf(c), [...(groups.get(groupOf(c)) ?? []), c]);
  // a group whose last case number is exactly the cap (TC-03.10) is the cap's fingerprint, even after merges
  const capped = [...groups].filter(([, cs]) => Math.max(...cs.map((c) => Number(c.id.match(/\.(\d+)$/)?.[1] ?? 0))) === cap).map(([g]) => g);

  // the fixture's own variants when it names them; read from the cases only when that list is short — a "Repeat for
  // each" line that carries fixtures ("FR-22: VA 1,000.00; …") is not a list of tabs (auction: 147 "variants")
  const derived = variantsIn(cases);
  const variants = opts.variants?.length ? variantsIn([], opts.variants) : derived.length <= 8 ? derived : [];
  const gaps = variantGaps(cases, variants);

  const sortAsEdge = cases.filter((c) => c.type === "Edge" && SORTING.test(`${title(c)} ${(c.steps ?? []).join(" ")}`) && !SORT_EDGE.test(`${title(c)} ${c.expected ?? ""}`)).map((c) => c.id);

  // priority inversions: in a group, an edge / negative case ranked above the best core Positive case
  const inversions: Array<{ group: string; core: string; corePriority: string; edge: string; edgePriority: string }> = [];
  for (const [g, cs] of groups) {
    const core = cs.filter((c) => c.type === "Positive" && !isHarness(c)).sort((a, b) => rank(a.priority) - rank(b.priority))[0];
    if (!core) continue;
    const edge = cs.filter((c) => EDGEISH.has(c.type ?? "") && rank(c.priority) < rank(core.priority)).sort((a, b) => rank(a.priority) - rank(b.priority))[0];
    if (edge) inversions.push({ group: g, core: core.id, corePriority: core.priority ?? "?", edge: edge.id, edgePriority: edge.priority ?? "?" });
  }

  // 15. the most variants one case runs
  const variantRuns = cases.map((c) => ({ id: c.id, n: variantCount(c.testData) })).sort((a, b) => b.n - a.n);
  const overCap = variantRuns.filter((v) => v.n > 5);
  // 16. an end-to-end case per main flow: its title names every word of the flow
  const e2e = cases.filter((c) => isE2E(c));
  const flows = (opts.flows ?? []).map((f) => ({ flow: f, ids: e2e.filter((c) => toks(f).every((w) => toks(title(c)).includes(w))).map((c) => c.id) }));
  // 18. client / tenant / org names the PRD does not give
  const invented = opts.prdText ? dropInventedOrgs(cases.map((c) => ({ id: c.id, testData: c.testData ?? "", preconditions: c.preconditions })), opts.prdText).log : [];
  // 21. the floor: isolation / access and races at P0 (the target), and every floor kind
  const floor = cases.map((c) => ({ c, why: floorWhy({ scenario: title(c), expected: c.expected, type: c.type }) })).filter((x) => x.why);
  const secConc = floor.filter((x) => /isolation|concurrency/.test(x.why));
  const share = (xs: typeof floor) => (xs.length ? xs.filter((x) => x.c.priority === "P0").length / xs.length : 1);

  return {
    metrics: {
      maxVariants: variantRuns[0]?.n ?? 0,
      casesOver5Variants: overCap.length,
      e2eCases: e2e.length,
      e2eFlowsMissing: flows.filter((f) => !f.ids.length).length,
      inventedNames: invented.length,
      secConcAtP0: share(secConc),
      floorAtP0: share(floor),
      runnableRecall: matches.length ? (full.length - onlyHarness.length) / matches.length : 0,
      onlyHarnessGolden: onlyHarness.length,
      harnessShare: n ? harness.length / n : 0,
      harnessTwins: twins.length,
      placeholders: placeholders.length,
      cappedGroups: capped.length,
      variants: variants.length,
      variantGaps: gaps.length,
      sortAsEdge: sortAsEdge.length,
      edgeShare: n ? cases.filter((c) => c.type === "Edge").length / n : 0,
      priorityInversions: inversions.length,
    },
    lists: {
      overCap,
      e2eFlows: flows,
      inventedNames: invented,
      floorNotP0: floor.filter((x) => x.c.priority !== "P0").map((x) => ({ id: x.c.id, priority: x.c.priority, why: x.why })),
      onlyHarnessGolden: onlyHarness.map((m) => ({ gold: m.gold, ids: m.ids })),
      harnessTwins: twins,
      placeholders,
      cappedGroups: capped,
      variants,
      variantGaps: gaps,
      sortAsEdge,
      priorityInversions: inversions,
    },
  };
}
