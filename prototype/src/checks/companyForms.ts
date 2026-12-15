/**
 * THE COMPANY'S OWN FORMS — what its templates make required, read in the Where step.
 *
 * A PRD says what a feature does; the company's templates decide what a person must fill on that screen for THIS
 * client: the bid sheet's columns, the intake form's fields (Department, Category and Total cost drive the budget
 * check: knowledge/product/budget-check-on-intake.md), the PR and PO forms. A case that leaves a required field
 * empty must be refused; every positive case must fill it. Read-only (SELECT only) from Procol's `templates` table:
 * active templates of the company, our own QA_Platform test templates left out.
 */
import pg from "pg";
import "../executor.js"; // loads the API suite's .env (DATABASE_URL), as every other reader of Procol's database does

let pool: pg.Pool | null = null;
async function read<T = any>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (!/^\s*(select|with)\b/i.test(sql)) throw new Error("read-only: only SELECT / WITH");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set — the company's forms cannot be read");
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false }, max: 1, statement_timeout: 20000 });
  return (await pool.query(sql, params)).rows as T[];
}

/** Procol's template kinds (type_identifier) in the words on its screens */
const KINDS: Array<[RegExp, string, RegExp]> = [
  [/t-boq/, "BOQ event bid sheet", /\bboq\b|bill of quantit/i],
  [/t-trade/, "Event (RFQ / auction) bid sheet", /\b(rfq|rfx|auction|bid|event|quote)/i],
  [/t-vendor_onboarding/, "Vendor onboarding form", /onboard|registration|vendor form/i],
  [/t-intake/, "Intake request form", /\bintake\b|request form/i],
  [/t-rfi/, "RFI / technical form", /\brfi\b|\brfp\b|technical/i],
  [/t-purchase_requests|t-purchase_requisition|t-pr_line_item/, "Purchase request form", /\bpr\b|purchase request|requisition/i],
  [/t-p2p_purchase_order|t-p2p_po_line_item|t-p2p_service|t-po\b/, "Purchase order form", /\bpo\b|purchase order/i],
  [/t-p2p_invoice/, "Invoice form", /invoice/i],
  [/t-p2p_grn/, "GRN form", /\bgrn\b|goods receipt|received/i],
  [/t-product/, "Product form", /\bproduct/i],
];
export interface FormKind { kind: string; forms: number; required: Array<{ name: string; on: number }>; budgetCheck: number; about: RegExp }

/** every field object in a template's widgets: something with a name and an input type or key */
function fields(w: unknown): Array<{ name: string; key: string; required: boolean }> {
  const out: Array<{ name: string; key: string; required: boolean }> = [];
  const walk = (o: any) => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== "object") return;
    if (typeof o.name === "string" && ("input_type" in o || "key_attribute" in o)) out.push({ name: o.name.trim(), key: String(o.key_attribute ?? ""), required: o.configuration?.is_required === true || o.is_required === true });
    for (const v of Object.values(o)) if (v && typeof v === "object") walk(v);
  };
  walk(w);
  return out;
}

export async function companyForms(companyId: number): Promise<FormKind[]> {
  const rows = await read<{ name: string; t: string; widgets: unknown }>(
    `SELECT name, array_to_string(type_identifier, ',') AS t, widgets FROM templates
      WHERE company_id = $1 AND status = 1 AND name NOT ILIKE 'QA\\_Platform%' ORDER BY updated_at DESC LIMIT 400`, [companyId]);
  const by = new Map<string, { kind: string; about: RegExp; n: number; req: Map<string, number>; budget: number }>();
  for (const r of rows) {
    const k = KINDS.find(([re]) => re.test(r.t ?? ""));
    if (!k) continue;
    const e = by.get(k[1]) ?? { kind: k[1], about: k[2], n: 0, req: new Map(), budget: 0 };
    e.n++;
    const fs = fields(r.widgets);
    for (const name of new Set(fs.filter((f) => f.required).map((f) => f.name))) e.req.set(name, (e.req.get(name) ?? 0) + 1);
    const keys = new Set(fs.map((f) => f.key));
    if (keys.has("department") && keys.has("category") && keys.has("total_cost")) e.budget++;
    by.set(k[1], e);
  }
  return [...by.values()].sort((a, b) => b.n - a.n).map((e) => ({
    kind: e.kind, forms: e.n, about: e.about, budgetCheck: e.budget,
    // the fields most of the company's forms of this kind require (a field one odd form requires is not "the company's")
    required: [...e.req].filter(([, on]) => on >= Math.max(1, Math.ceil(e.n / 2))).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, on]) => ({ name, on })),
  }));
}

/** The lines for a prompt: only the kinds of form a requirement is about. */
export function formsText(kinds: Array<Omit<FormKind, "about">> | undefined, text: string): string {
  if (!kinds?.length) return "";
  const pick = kinds.filter((k) => KINDS.find(([, name]) => name === k.kind)?.[2].test(text));
  if (!pick.length) return "";
  return pick.map((k) => `- ${k.kind} (${k.forms} of the company's own): ${k.required.length ? `required on most — ${k.required.map((r) => `${r.name} (${r.on}/${k.forms})`).join(", ")}` : "no field is marked required"}${k.budgetCheck ? `; ${k.budgetCheck} carry the budget check (Department, Category and Total cost → "Under budget" / "Over budget", which can change the approval route)` : ""}.`).join("\n");
}
