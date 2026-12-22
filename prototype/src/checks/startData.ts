/**
 * START DATA — FIND FIRST (19 Dec 2026, Aanya: "before a case, the platform creates and checks the records it needs …
 * a missing record is never the reason a case can't run").
 *
 * The P2P documents of a company are Procol flexi records (fx_responses of a datasource named "Purchase Order",
 * "Invoice", "Goods Receipt Note", "ASN", "Contract" …; a select field such as Status keeps the option's INDEX and
 * the labels sit in fx_datasource_fields.field_type.options). Before a browser case:
 *   1. needsOf — the model reads the case ONCE (cached by its words) against the company's own document types and
 *      their status labels, and names the records the case starts from: [{doc, where:{field: label}, why, changes}].
 *   2. findRecords — a read-only lookup of the newest records that fit every condition.
 *   3. found → their numbers go into the case's Test Data, so the run opens them instead of hunting (DM_002 spent most
 *      of its first try finding an invoice);
 *      none, and the lookup understood every condition → the case is "Not run — needs set-up" with exactly what to
 *      make, before any browser starts (listed under "Needs you" in the run summary);
 *      anything unclear (no such document type, a field it cannot read) → the case runs as before. Never a guess
 *      that skips a runnable case.
 * Building P2P records (raising / releasing a PO, uploading an invoice) is NOT done here yet: it changes the client's
 * data and needs the tester's yes per client (Event start states are built as before, uiSetup.buildUiState).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chat } from "../ai/llm.js";
import { dbQuery } from "../packs/procol.js";
import type { SheetCase } from "./sheetCases.js";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "start-data");
const CACHE = join(DIR, "needs-cache.json");

export interface DocField { id: number; name: string; options?: string[] }
export interface DocType { ids: number[]; name: string; records: number; fields: DocField[] }
export interface Need { doc: string; where: Record<string, string>; why: string; changes: boolean; /** the document number the case names, when it names one */ number?: string }
export interface Found { need: Need; records: Array<{ id: number; number: string; status?: string }>; understood: boolean; note?: string; /** the record the case names, read now: does it still fit? */ named?: { number: string; fits: boolean; status?: string; exists: boolean } }

const clean = (s: string) => String(s ?? "").replace(/\s+/g, " ").trim();
const key = (s: string) => clean(s).toLowerCase();

// ── the company's document types (10 minutes) ───────────────────────────────────────────────────────────────────────
const typesCache = new Map<number, { at: number; types: DocType[] }>();
export async function docTypes(companyId: number): Promise<DocType[]> {
  const hit = typesCache.get(companyId);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.types;
  const ds = await dbQuery(
    `select d.id, d.name, (select count(*) from fx_responses r where r.fx_datasource_id = d.id) as n
       from fx_datasources d where d.tenant_id = $1 and d.name !~* 'line item'`, [companyId]);
  const byName = new Map<string, DocType>();
  for (const d of ds) {
    const name = clean(d.name);
    const t = byName.get(key(name)) ?? { ids: [], name, records: 0, fields: [] };
    t.ids.push(Number(d.id));
    t.records += Number(d.n) || 0;
    byName.set(key(name), t);
  }
  const types = [...byName.values()].filter((t) => t.records > 0);
  if (types.length) {
    const fields = await dbQuery(
      `select id, fx_datasource_id as ds, name, field_type from fx_datasource_fields
        where fx_datasource_id = any($1::bigint[]) and (data_type in (0, 4) or field_type->>'type' = 'select')`, [types.flatMap((t) => t.ids)]);
    for (const f of fields) {
      const t = types.find((x) => x.ids.includes(Number(f.ds)));
      if (!t) continue;
      const options = Array.isArray(f.field_type?.options) ? f.field_type.options.map((o: unknown) => clean(String(o))) : undefined;
      if (!t.fields.some((x) => key(x.name) === key(f.name))) t.fields.push({ id: Number(f.id), name: clean(f.name), ...(options?.length ? { options } : {}) });
    }
  }
  typesCache.set(companyId, { at: Date.now(), types });
  return types;
}

// ── what the case starts from (the model, once per case wording) ───────────────────────────────────────────────────
function cacheGet(): Record<string, Need[]> { try { return existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {}; } catch { return {}; } }
function cachePut(k: string, v: Need[]): void { const all = cacheGet(); all[k] = v; mkdirSync(DIR, { recursive: true }); writeFileSync(CACHE, JSON.stringify(all, null, 1)); }

export async function needsOf(c: SheetCase, types: DocType[]): Promise<Need[]> {
  const words = [c.title, c.preconditions, c.testData, ...(Array.isArray(c.steps) ? c.steps : [String(c.steps ?? "")]), c.expected].map((x) => clean(String(x ?? ""))).filter(Boolean).join("\n");
  const k = `v2:${c.id}:${createHash("sha1").update(words).digest("hex").slice(0, 12)}`;
  const cached = cacheGet()[k];
  if (cached) return cached;
  // status fields first: a long list must never cut off the one the case is about (19 Dec: GMMCO PO "Released" missed)
  const catalog = types.map((t) => `- ${t.name}: ${[...t.fields.filter((f) => f.options && /status/i.test(f.name)), ...t.fields.filter((f) => f.options && !/status/i.test(f.name))].slice(0, 10).map((f) => `${f.name} ∈ {${f.options!.slice(0, 20).join(" | ")}}`).join("; ") || "(no status fields)"}`).join("\n");
  const raw = await chat([
    { role: "system", content: `You read ONE Procol test case and say which EXISTING documents it must start from (before its first step), using only the company's document types and option labels below. Not documents the case itself creates. Only conditions the case states or clearly implies (e.g. "a released PO" → Status = Released). Use the exact type names and labels from the list. "changes" = true when the case's steps change that document (approve, amend, edit, cancel, acknowledge…). "number" = the document number when the case names one (e.g. "PO 6600000117" → "6600000117"), else omit. JSON only: {"needs":[{"doc":"…","where":{"<field>":"<label>"},"why":"<≤12 words>","changes":false,"number":"…"}]}. No need → {"needs":[]}.\n\nDocument types of this company:\n${catalog}` },
    { role: "user", content: words.slice(0, 4000) },
  ], { tier: "fast", temperature: 0, maxTokens: 500, timeoutMs: 45_000 });
  const j = (() => { try { return JSON.parse(String(raw).match(/\{[\s\S]*\}/)?.[0] ?? "{}"); } catch { return {}; } })();
  const needs: Need[] = (Array.isArray(j.needs) ? j.needs : []).slice(0, 4).map((n: any) => ({
    ...(n?.number ? { number: clean(String(n.number)) } : {}), doc: clean(n?.doc), where: Object.fromEntries(Object.entries(n?.where ?? {}).map(([a, b]) => [clean(a), clean(String(b))]).filter(([a, b]) => a && b)), why: clean(n?.why).slice(0, 120), changes: !!n?.changes,
  })).filter((n: Need) => n.doc);
  if (raw) cachePut(k, needs); // a model that did not answer is asked again next time
  return needs;
}

// ── the newest records that fit (read-only) ─────────────────────────────────────────────────────────────────────────
export async function findRecords(types: DocType[], need: Need): Promise<Found> {
  const t = types.find((x) => key(x.name) === key(need.doc));
  if (!t) return { need, records: [], understood: false, note: `no "${need.doc}" here` };
  const conds: string[] = [];
  const params: unknown[] = [t.ids];
  let statusField: DocField | undefined;
  for (const [fname, want] of Object.entries(need.where)) {
    const f = t.fields.find((x) => key(x.name) === key(fname));
    if (!f) return { need, records: [], understood: false, note: `no field "${fname}" on ${t.name}` };
    let v = want;
    if (f.options) {
      const i = f.options.findIndex((o) => key(o) === key(want));
      if (i < 0) return { need, records: [], understood: false, note: `"${want}" is not a ${f.name} of ${t.name}` };
      v = String(i);
      if (/status/i.test(f.name) && !statusField) statusField = f;
    }
    params.push(f.id, v);
    conds.push(`exists (select 1 from fx_field_responses fr where fr.fx_response_id = r.id and fr.fx_datasource_field_id = $${params.length - 1} and trim(both '"' from fr.value::text) = $${params.length})`);
  }
  statusField ??= t.fields.find((x) => /^status$/i.test(x.name) && x.options) ?? t.fields.find((x) => /status$/i.test(x.name) && x.options);
  let named: Found["named"];
  if (need.number) {
    const pin = await dbQuery(`select r.id from fx_responses r where r.fx_datasource_id = any($1::bigint[]) and r.status = 1 and r.title = $${params.length + 1} ${conds.map((x) => `and ${x}`).join(" ")} order by r.id desc limit 1`, [...params, need.number]);
    let st: string | undefined;
    const any = await dbQuery(`select r.id${statusField ? `, (select trim(both '"' from fr.value::text) from fx_field_responses fr where fr.fx_response_id = r.id and fr.fx_datasource_field_id = ${statusField.id} limit 1) as st` : ""} from fx_responses r where r.fx_datasource_id = any($1::bigint[]) and r.status = 1 and r.title = $2 order by r.id desc limit 1`, [t.ids, need.number]);
    if (any[0]?.st != null && statusField?.options) st = statusField.options[Number(any[0].st)];
    named = { number: need.number, fits: pin.length > 0, exists: any.length > 0, ...(st ? { status: st } : {}) };
  }
  const rows = await dbQuery(
    `select r.id, r.title${statusField ? `, (select trim(both '"' from fr.value::text) from fx_field_responses fr where fr.fx_response_id = r.id and fr.fx_datasource_field_id = ${statusField.id} limit 1) as st` : ""}
       from fx_responses r where r.fx_datasource_id = any($1::bigint[]) and r.status = 1 ${conds.map((x) => `and ${x}`).join(" ")}
      order by r.id desc limit 15`, params);
  // a record keeps a row per version under one number: the newest row per number, three numbers
  const seen = new Set<string>();
  const records = rows.map((x: any) => ({ id: Number(x.id), number: clean(x.title), ...(statusField && x.st != null ? { status: statusField.options![Number(x.st)] } : {}) }))
    .filter((r: { number: string }) => r.number && !seen.has(r.number) && !!seen.add(r.number)).slice(0, 3);
  return { need, understood: true, records, ...(named ? { named } : {}) };
}

const words = (n: Need) => `${/^[aeiou]/i.test(n.doc) ? "an" : "a"} ${n.doc}${Object.keys(n.where).length ? ` with ${Object.entries(n.where).map(([a, b]) => `${a} ${b}`).join(", ")}` : ""}`;

/**
 * Before a browser case: what it starts from, found. `note` goes into the case's Test Data; `missing` (set only when
 * the lookup understood the need and found nothing) makes the case "Not run — needs set-up" without a browser.
 */
export async function startData(c: SheetCase, companyId: number, line: (l: string) => void): Promise<{ note?: string; missing?: string; found: Found[] } | null> {
  const types = await docTypes(companyId);
  if (!types.length) return null;
  // cheap first: a case that names none of the company's document types needs no model call
  const text = key([c.title, c.preconditions, c.testData, ...(Array.isArray(c.steps) ? c.steps : [String(c.steps ?? "")])].join(" "));
  const named = types.some((t) => text.includes(key(t.name)) || (/^purchase order$/i.test(t.name) && /\bpo\b/.test(text)) || (/goods receipt/i.test(t.name) && /\bgrn\b/.test(text)));
  if (!named) return null;
  const needs = await needsOf(c, types);
  if (!needs.length) return null;
  const found: Found[] = [];
  for (const n of needs) found.push(await findRecords(types, n).catch((e) => ({ need: n, records: [], understood: false, note: (e as Error).message.slice(0, 80) })));
  for (const f of found.filter((x) => x.named)) {
    const n = f.named!;
    if (n.fits) { f.records = [{ id: 0, number: n.number, ...(n.status ? { status: n.status } : {}) }]; line(`Start data: ${n.number}, the ${f.need.doc} the case names, is still as it needs (${Object.values(f.need.where).join(", ") || "it exists"}).`); }
    else line(`Start data: ${n.number}, the ${f.need.doc} the case names, ${n.exists ? `is ${n.status ?? "in another state"} now, not ${Object.values(f.need.where).join(", ")}` : "is not on this company"}${f.records.length ? ` — use ${f.records[0].number} instead` : ""}.`);
  }
  const have = found.filter((f) => f.records.length);
  const none = found.filter((f) => f.understood && !f.records.length);
  for (const f of have) line(`Start data: ${words(f.need)} — found ${f.records.map((r) => r.number).join(", ")}.`);
  for (const f of none) line(`Start data: no ${words(f.need).replace(/^an? /, "")} on this company.`);
  const note = have.length
    ? `Records that fit, found by spine before the run (newest first; use one of these, do not hunt): ${have.map((f) => `${words(f.need)} → ${f.named && !f.named.fits ? `${f.named.number} (the one the case names) is ${f.named.exists ? f.named.status ?? "in another state" : "not here"} now, so use one of: ` : ""}${f.records.map((r) => `${r.number}${r.status ? ` (${r.status})` : ""}`).join(", ")}${f.need.changes ? " — the case changes it" : ""}`).join("; ")}.`
    : undefined;
  const missing = none.length
    ? `Needs set-up: the case starts from ${none.map((f) => words(f.need)).join(" and ")}, and this company has none right now (looked up before the run, so no browser time was spent). Make one — or tell me I may build it — and run the case again.`
    : undefined;
  return { note, missing, found };
}
