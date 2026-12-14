/**
 * JINDAL REDESIGN — THE PO → GRN API SUITE (10 Dec 2026, Aanya: "run both api+ui automations … show the demo of
 * spine doing testing of redesign and logging bugs when found").
 *
 * The API planner only knows event calls, so a typed case on Jindal Redesign (config/tokenClients.ts, suite
 * "jindal-po-grn") runs this instead: the redesign's own form API (/p2p/data, /p2p/record_action, /p2p/options,
 * /p2p/vendor_details), one check per request, in the order a buyer works:
 *   create a PO with every field → read it back → totals → submit → GRN before release (must be refused) → release →
 *   GRN from the released PO → partial receipt → the PO shows what was received → over-receipt (must be refused) →
 *   another GRN after everything is received (must be refused) → the vendor's address comes with the vendor →
 *   the rules a submitted PO must keep (quantity 0, negative %, unknown currency, past delivery date, duplicate number,
 *   validity before document date).
 * Every record is made fresh in one burst (the sandbox login is shared and a slow draft gets taken over by another
 * tester) and named so it can be told apart: PO numbers "QA-SPINE-…".
 */
import type { TokenClient } from "../../config/tokenClients.js";
import { resolveToken } from "../tokenMint.js";

export interface SuiteCheck {
  id: string;
  title: string;
  flowId: "po" | "p2p.grn";
  expected: "accept" | "reject";
  pass: boolean;
  inconclusive?: boolean;
  method: string;
  path: string;
  body?: unknown;
  status: number | null;
  message: string;
  ms: number;
  /** the row on Aanya's Jindal bug sheet this check reproduces */
  bug?: string;
  priority: "P0" | "P1" | "P2";
}

const PO_FORM = "tpl_po_create_v1";
const PO_VIEW = "tpl_po_default";
const GRN_FORM = "tpl_grn_create_v1";
const RELEASE_PO = "UXBrY1g=";
const CREATE_GRN = "Z0RrY2Q=";

export async function runJindalPoGrn(client: TokenClient, onCheck: (c: SuiteCheck) => void, say: (line: string) => void): Promise<SuiteCheck[]> {
  const base = client.apiBaseUrl.replace(/\/$/, "");
  const { token } = await Promise.race([resolveToken(client), new Promise<never>((_, no) => setTimeout(() => no(new Error("signing in to the sandbox took over 45 s")), 45_000))]);
  const H = { "content-type": "application/json", "access-token": token, "app-version": client.appVersion };
  const out: SuiteCheck[] = [];
  let lost = false;
  let unanswered = 0;
  const call = async (method: string, path: string, body?: unknown): Promise<{ status: number; json: any; text: string; ms: number }> => {
    const first = await callOnce(method, path, body);
    if (first.status !== 0) { unanswered = 0; return first; }
    if (lost) return first;
    say(`[jindal] ${method} ${path.split("?")[0]} got no answer in 30 s — trying once more`);
    const again = await callOnce(method, path, body);
    unanswered = again.status === 0 ? unanswered + 1 : 0;
    if (unanswered >= 2) lost = true;
    return again;
  };
  const callOnce = async (method: string, path: string, body?: unknown) => {
    // once the sandbox stopped answering, the rest of the suite is not tested — no more calls
    if (lost) return { status: 0, json: undefined as any, text: "skipped after the sandbox stopped answering", ms: 0 };
    const t = Date.now();
    try {
      const r = await fetch(base + path, { method, headers: H, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
      const text = await r.text();
      let json: any; try { json = JSON.parse(text); } catch { json = undefined; }
      return { status: r.status, json, text, ms: Date.now() - t };
    } catch (e) {
      return { status: 0, json: undefined, text: String((e as Error).message), ms: Date.now() - t };
    }
  };
  const said = (r: { json: any; text: string }) => String(r.json?.error?.message ?? r.text ?? "").replace(/\s+/g, " ").slice(0, 220);
  // A call that got no answer (status 0: the network dropped, or 30 s passed) is NOT a result — never a pass, never
  // a bug. 10 Dec: an outage made "Submit the PO" pass with no answer and three later checks fail for the wrong reason.
  const check = (c: Omit<SuiteCheck, "ms"> & { ms?: number }) => {
    const row: SuiteCheck = { ms: 0, ...c };
    if (lost || row.status === 0) {
      Object.assign(row, { pass: false, inconclusive: true, message: `not tested — the sandbox did not answer (network or a 30 s timeout): ${row.message}` });
    }
    out.push(row);
    onCheck(row);
    return row;
  };
  const stamp = Date.now().toString(36).toUpperCase();

  // ── the form's own option lists, by label ────────────────────────────────
  const fresh = await call("POST", `/p2p/data?id=${PO_FORM}`, { status: "DRAFT", custom: {} });
  const rec: string | undefined = fresh.json?.id;
  check({ id: "JR-API-01", title: "New PO draft is created", flowId: "po", expected: "accept", pass: fresh.status < 300 && !!rec, method: "POST", path: `/p2p/data?id=${PO_FORM}`, body: { status: "DRAFT", custom: {} }, status: fresh.status, message: rec ? `draft ${rec}` : said(fresh), ms: fresh.ms, priority: "P0" });
  if (!rec) return out;
  const tpl = await call("GET", `/p2p/template?id=Z1pYWmM%3D&record_id=${encodeURIComponent(rec)}`);
  const apis: Record<string, { url: string }> = tpl.json?.template?.apis ?? {};
  const options = async (key: string, search = ""): Promise<Array<{ value: string; label: string }>> => {
    const a = apis[`customOptions_${key}`] ?? apis[`customLineOptions_${key}`];
    if (!a) return [];
    const url = a.url.replace("{{documentId}}", encodeURIComponent(rec)).replace("{{params.value}}", "");
    const r = await call("GET", `${url}${url.includes("?") ? "&" : "?"}search=${encodeURIComponent(search)}`);
    const l = Array.isArray(r.json) ? r.json : r.json?.values ?? r.json?.options ?? [];
    return Array.isArray(l) ? l : [];
  };
  const pick = async (key: string, label: string) => (await options(key, label.slice(0, 20))).find((o) => o.label.startsWith(label))?.value ?? (await options(key)).find((o) => o.label.startsWith(label))?.value ?? null;
  let staticDeduction: string | null = null;
  (function walk(o: any) { if (Array.isArray(o)) return o.forEach(walk); if (o && typeof o === "object") { if (o.key === "deduction_for_deviation_in_specification" && o.optionsSource?.options?.[0]) staticDeduction = o.optionsSource.options[0].value; for (const k in o) walk(o[k]); } })(tpl.json?.template);

  const vendor = await pick("vendor_name", "Internal Vendor Procol");
  const custom: Record<string, unknown> = {
    po_number: `QA-SPINE-${stamp}`, po_validity: "2027-03-31", currency: "INR", payment_terms: "Net 45 days from GRN", incoterms: "FOR", incoterms_location_1: "Raigarh, Chhattisgarh",
    vendor_name: vendor, supplier: "Internal Vendor Procol", street_house_number: "Plot 14, Sector 32", postal_code_city: "122001", city: "Gurugram", country_region: "India", telephone: vendor, fax: "0124-4567890",
    header_note: "spine API suite — Jindal Redesign PO → GRN", company_code: "JSPL", purchasing_organization: "JPO1", purchasing_group: "P01",
    payment_method: await pick("payment_method", "Bank Transfer From HDFC"), retention_indicator: await pick("retention_indicator", "Applicable (Header"), dp_category: await pick("dp_category", "V - Voluntary"),
    retention_percentage: 5, vfs_payment: await pick("vfs_payment", "As per original"), down_payment: 100000, down_payment_percentage: 10, down_payment_due_date: "2026-12-31",
    mode_of_dispatch: await pick("mode_of_dispatch", "Multimode Road & Rail"), road_permit_clause: await pick("road_permit_clause", "Inter-State"), packing_clause: await pick("packing_clause", "Domestic Vendor"),
    detention_charges: await pick("detention_charges", "Vendor Scope"), inspection_clause: "True", insurance: "Yes", insurance_clause: await pick("insurance_clause", "Domestic (Shall be under"),
    test_certificate_check: await pick("test_certificate_check", "Applicable"), conformance_to_quality: "As per IS 1786:2008", rejection: await pick("rejection", "Applicable"), deduction_for_deviation_in_specification: staticDeduction,
    weight_to_be_considered_for_deduction: await pick("weight_to_be_considered_for_deduction", "Government"), lab_report_to_be_considered_for_deduction: await pick("lab_report_to_be_considered_for_deduction", "Company Scope"),
    adherence_to_scheduled_time: "Strict", ld_for_delay_in_supply: await pick("ld_for_delay_in_supply", "0.5/5 Basic"), ceiling: 5, punitive_charges: await pick("punitive_charges", "Vendor Scope"),
    warranty: await pick("warranty", "PO-12/18"), guarantee: await pick("guarantee", "Applicable"), termination: await pick("termination", "Applicable"), arbitration_and_applicable_law: await pick("arbitration_and_applicable_law", "Domestic"),
    assignment_and_subletting: "Not permitted", order_acknowledgement: await pick("order_acknowledgement", "Applicable"), origin_credit_point: 10,
    commercial_invoice: "Required", excise_invoice: "Required", import_invoice: "Not applicable", bill_of_lading: "Required", bill_of_entry: "Not applicable", air_way_bill: "Not applicable", royalty_certificate: "Required",
    header_text: "Supply of TMT bars and binding wire for Raigarh plant", terms_of_delivery: "FOR Raigarh plant gate", terms_of_payment: "45 days from GRN",
  };
  const mat = (await options("material")).slice(0, 2);
  const line = (no: number, m: string | undefined, text: string, qty: number, unit: string, price: number, dd: string) => ({
    id: null, custom: { item_no: no, material: m, short_text: text, material_group: "STEEL", item_category: "Standard", po_quantity: qty, order_unit: unit, po_qty_in_sku: qty, unit_price: price, net_price: qty * price, total_amount: qty * price, delivery_date: dd, plant: "RGH1", storage_location: "SL01", account_assignment_category: "K", und_center: "To Be Configured" },
  });
  const lines = [line(10, mat[0]?.value, "TMT Bar 12mm Fe500D", 100, "MT", 52000, "2026-12-24"), line(20, mat[1]?.value ?? mat[0]?.value, "Binding wire 18 SWG", 50, "NOS", 1200, "2026-12-28")];
  // The form changes under us (10 Dec: Conformance to Quality became a dropdown mid-day): read every select and
  // required field off the live template, and give each one a value the form accepts.
  const fields: Array<{ key: string; line: boolean; select: boolean; required: boolean; staticOpts?: string[]; api?: string; type?: string }> = [];
  (function walk(o: any, inLines: boolean) {
    if (Array.isArray(o)) return o.forEach((x) => walk(x, inLines));
    if (!o || typeof o !== "object") return;
    if (typeof o.binding === "string" && o.binding.startsWith("custom.") && o.key && o.amendPolicy !== "readOnly" && !o.derived) {
      fields.push({ key: o.key, line: inLines || /^cc_/.test(String(o.id ?? "")), select: o.valueType === "select", required: !!o.required, staticOpts: o.optionsSource?.options?.map((x: any) => String(x.value)), api: o.optionsSource?.api, type: o.valueType });
    }
    for (const k in o) walk(o[k], inLines || k === "columns");
  })(tpl.json?.template, false);
  const valid = async (f: (typeof fields)[number]): Promise<string[]> => f.staticOpts?.length ? f.staticOpts : f.api ? (await options(f.api.replace(/^custom(Line)?Options_/, ""))).map((o) => o.value) : [];
  const filler = (f: (typeof fields)[number]) => f.type === "number" || f.type === "currency" ? 1 : f.type === "date" ? "2026-12-31" : "QA spine";
  for (const f of fields) {
    const target = f.line ? lines.map((l) => l.custom as Record<string, unknown>) : [custom];
    for (const t of target) {
      const has = t[f.key] != null && t[f.key] !== "";
      if (f.select) {
        const ok = await valid(f);
        if (ok.length && (!has || !ok.includes(String(t[f.key])))) { if (has || f.required) t[f.key] = ok[0]; }
        else if (!ok.length && has && f.staticOpts) delete t[f.key];
      } else if (!has && f.required) t[f.key] = filler(f);
    }
  }
  say(`[jindal] PO draft ${rec}: filling ${Object.keys(custom).length} header fields and 2 lines (100 MT × ₹52,000, 50 NOS × ₹1,200)`);

  const save = await call("POST", `/p2p/data?id=${PO_FORM}&record_id=${encodeURIComponent(rec)}`, { status: "DRAFT", custom, lineItems: lines, removedLineIds: [] });
  check({ id: "JR-API-02", title: "PO with every field is saved as a draft", flowId: "po", expected: "accept", pass: save.status < 300, method: "POST", path: `/p2p/data?id=${PO_FORM}&record_id=${rec}`, body: { status: "DRAFT", custom: "…every header field…", lineItems: "2 lines" }, status: save.status, message: save.status < 300 ? "Draft saved" : said(save), ms: save.ms, priority: "P0" });
  const back = await call("GET", `/p2p/data?id=${PO_FORM}&record_id=${encodeURIComponent(rec)}`);
  const miss = Object.entries(custom).filter(([k, v]) => v != null && String(back.json?.custom?.[k]) !== String(v)).map(([k]) => k);
  check({ id: "JR-API-03", title: "Every PO value reads back as it was saved", flowId: "po", expected: "accept", pass: back.status < 300 && !miss.length, method: "GET", path: `/p2p/data?id=${PO_FORM}&record_id=${rec}`, status: back.status, message: miss.length ? `changed on save: ${miss.join(", ")}` : "all values read back unchanged", ms: back.ms, priority: "P1" });
  const saved: any[] = back.json?.lineItems ?? [];
  const total = Number(back.json?.custom?.total_amount);
  check({ id: "JR-API-04", title: "PO total = quantity × unit price (₹52,60,000)", flowId: "po", expected: "accept", pass: total === 5260000, method: "GET", path: `/p2p/data?id=${PO_FORM}&record_id=${rec}`, status: back.status, message: `total_amount ${total}`, ms: 0, priority: "P0" });
  const sub = await call("POST", `/p2p/data?id=${PO_FORM}&record_id=${encodeURIComponent(rec)}`, { status: "SUBMITTED", custom, lineItems: saved.map((l) => ({ id: l.id, custom: l.custom })), removedLineIds: [] });
  check({ id: "JR-API-05", title: "Submit the PO", flowId: "po", expected: "accept", pass: sub.status < 300, method: "POST", path: `/p2p/data?id=${PO_FORM}&record_id=${rec}`, body: { status: "SUBMITTED" }, status: sub.status, message: sub.status < 300 ? `${custom.po_number} submitted` : said(sub), ms: sub.ms, priority: "P0" });
  if (sub.status >= 300) return out;
  const view = async () => (await call("GET", `/p2p/data?id=${PO_VIEW}&record_id=${encodeURIComponent(rec)}`)).json;
  const button = async (buttonId: string) => {
    const v = await view();
    const body = { documentId: rec, number: v?.document?.number, operation: "button", buttonId, version: v?.document?.version, remark: "", lineIds: [] };
    return { r: await call("POST", `/p2p/record_action?id=${PO_VIEW}&record_id=${encodeURIComponent(rec)}`, body), body };
  };

  const early = await button(CREATE_GRN);
  check({ id: "JR-API-06", title: "A GRN cannot be made before the PO is released", flowId: "p2p.grn", expected: "reject", pass: early.r.status >= 400, method: "POST", path: `/p2p/record_action?id=${PO_VIEW}&record_id=${rec}`, body: early.body, status: early.r.status, message: early.r.status >= 400 ? said(early.r) : `accepted — made ${early.r.json?.recordNumber ?? "a GRN"} from a PO that is only Submitted`, ms: early.r.ms, bug: "R_107", priority: "P0" });
  const rel = await button(RELEASE_PO);
  check({ id: "JR-API-07", title: "Release the PO", flowId: "po", expected: "accept", pass: rel.r.status < 300 && /RELEASED/.test(rel.r.text), method: "POST", path: `/p2p/record_action?id=${PO_VIEW}&record_id=${rec}`, body: rel.body, status: rel.r.status, message: rel.r.status < 300 ? "PO released" : said(rel.r), ms: rel.r.ms, priority: "P0" });
  const g = await button(CREATE_GRN);
  const grn: string | undefined = g.r.json?.recordId;
  check({ id: "JR-API-08", title: "Create a GRN from the released PO", flowId: "p2p.grn", expected: "accept", pass: g.r.status < 300 && !!grn, method: "POST", path: `/p2p/record_action?id=${PO_VIEW}&record_id=${rec}`, body: g.body, status: g.r.status, message: grn ? `${g.r.json?.recordNumber} created` : said(g.r), ms: g.r.ms, priority: "P0" });
  if (!grn) return out;
  const grnData = (await call("GET", `/p2p/data?id=${GRN_FORM}&record_id=${encodeURIComponent(grn)}`)).json;
  const glines = (grnData?.lineItems ?? []).map((l: any) => ({ id: l.id, custom: { ...l.custom } }));
  if (glines[0]) { glines[0].custom.order_quantity = 60; glines[0].custom.still_to_be_delivered_qty = 40; }
  if (glines[1]) { glines[1].custom.order_quantity = 50; glines[1].custom.still_to_be_delivered_qty = 0; }
  const recv = await call("POST", `/p2p/data?id=${GRN_FORM}&record_id=${encodeURIComponent(grn)}`, { status: "SUBMITTED", custom: grnData?.custom ?? {}, lineItems: glines, removedLineIds: [] });
  check({ id: "JR-API-09", title: "Receive 60 of 100 MT and 50 of 50 NOS on the GRN", flowId: "p2p.grn", expected: "accept", pass: recv.status < 300, method: "POST", path: `/p2p/data?id=${GRN_FORM}&record_id=${grn}`, body: { status: "SUBMITTED", lineItems: "60 MT, 50 NOS" }, status: recv.status, message: recv.status < 300 ? "GRN submitted" : said(recv), ms: recv.ms, priority: "P0" });
  const after = await view();
  const gr = after?.custom?.total_gr_quantity, open = after?.custom?.grn_open_quantity;
  check({ id: "JR-API-10", title: "The PO shows what was received (Total GR Quantity, GRN Open Quantity)", flowId: "p2p.grn", expected: "accept", pass: gr != null && open != null, method: "GET", path: `/p2p/data?id=${PO_VIEW}&record_id=${rec}`, status: 200, message: `total_gr_quantity ${gr}, grn_open_quantity ${open}, grn_consumption_status ${after?.custom?.grn_consumption_status}`, ms: 0, bug: "R_063", priority: "P0" });
  const g2 = await button(CREATE_GRN);
  const grn2: string | undefined = g2.r.json?.recordId;
  if (grn2) {
    const d2 = (await call("GET", `/p2p/data?id=${GRN_FORM}&record_id=${encodeURIComponent(grn2)}`)).json;
    const l2 = (d2?.lineItems ?? []).map((l: any) => ({ id: l.id, custom: { ...l.custom } }));
    if (l2[0]) { l2[0].custom.order_quantity = 150; l2[0].custom.still_to_be_delivered_qty = -50; }
    const over = await call("POST", `/p2p/data?id=${GRN_FORM}&record_id=${encodeURIComponent(grn2)}`, { status: "SUBMITTED", custom: d2?.custom ?? {}, lineItems: l2, removedLineIds: [] });
    check({ id: "JR-API-11", title: "Receiving 150 MT on a 100 MT line (60 already received) is refused", flowId: "p2p.grn", expected: "reject", pass: over.status >= 400, method: "POST", path: `/p2p/data?id=${GRN_FORM}&record_id=${grn2}`, body: { status: "SUBMITTED", lineItems: [{ order_quantity: 150, still_to_be_delivered_qty: -50 }] }, status: over.status, message: over.status >= 400 ? said(over) : "accepted — 210 MT received on a 100 MT line", ms: over.ms, bug: "R_027", priority: "P0" });
  }
  const g3 = await button(CREATE_GRN);
  check({ id: "JR-API-12", title: "No further GRN once the line is fully received", flowId: "p2p.grn", expected: "reject", pass: g3.r.status >= 400, method: "POST", path: `/p2p/record_action?id=${PO_VIEW}&record_id=${rec}`, body: g3.body, status: g3.r.status, message: g3.r.status >= 400 ? said(g3.r) : `accepted — made ${g3.r.json?.recordNumber ?? "another GRN"}`, ms: g3.r.ms, bug: "R_108", priority: "P0" });
  const vd = await call("GET", `/p2p/vendor_details?id=${PO_FORM}&vendor_id=${encodeURIComponent(String(await pick("vendor_name", "360 DEGREE MEDIA")))}`);
  const hasAddr = /street|address|city|postal/i.test(Object.keys(vd.json ?? {}).join(" "));
  check({ id: "JR-API-13", title: "Picking a vendor returns its address to fill the PO", flowId: "po", expected: "accept", pass: vd.status < 300 && hasAddr, method: "GET", path: `/p2p/vendor_details?id=${PO_FORM}&vendor_id=…`, status: vd.status, message: `returns ${Object.keys(vd.json ?? {}).join(", ") || "nothing"} — ${hasAddr ? "has an address" : "no address, supplier or phone to fill from"}`, ms: vd.ms, bug: "R_112", priority: "P1" });

  // ── rules a submitted PO must keep: each on its own fresh draft ──────────
  const rule = async (id: string, title: string, mut: (c: Record<string, unknown>, l: any[]) => void, bug?: string, priority: SuiteCheck["priority"] = "P1") => {
    const d = await call("POST", `/p2p/data?id=${PO_FORM}`, { status: "DRAFT", custom: {} });
    const r2 = d.json?.id;
    if (!r2) { check({ id, title, flowId: "po", expected: "reject", pass: false, inconclusive: true, method: "POST", path: `/p2p/data?id=${PO_FORM}`, status: d.status, message: `could not make a fresh draft for it (${said(d) || "no answer"})`, ms: d.ms, bug, priority }); return; }
    const c = { ...custom, po_number: `QA-SPINE-${id.slice(-2)}-${stamp}` };
    const l = JSON.parse(JSON.stringify(lines));
    mut(c, l);
    const r = await call("POST", `/p2p/data?id=${PO_FORM}&record_id=${encodeURIComponent(r2)}`, { status: "SUBMITTED", custom: c, lineItems: l, removedLineIds: [] });
    check({ id, title, flowId: "po", expected: "reject", pass: r.status >= 400, method: "POST", path: `/p2p/data?id=${PO_FORM}&record_id=${r2}`, body: { status: "SUBMITTED", note: title }, status: r.status, message: r.status >= 400 ? said(r) : `accepted — submitted as ${c.po_number}`, ms: r.ms, bug, priority });
  };
  await rule("JR-API-14", "A line with quantity 0 cannot be submitted", (_c, l) => { l[0].custom.po_quantity = 0; l[0].custom.net_price = 0; l[0].custom.total_amount = 0; }, "R_090");
  await rule("JR-API-15", "A negative quantity cannot be submitted", (_c, l) => { l[0].custom.po_quantity = -5; });
  await rule("JR-API-16", "Retention % −5 cannot be submitted", (c) => { c.retention_percentage = -5; }, "R_114", "P2");
  await rule("JR-API-17", "A currency not in the list (XYZ) cannot be submitted", (c) => { c.currency = "XYZ"; }, "R_111");
  await rule("JR-API-18", "A delivery date in the past cannot be submitted", (_c, l) => { l[0].custom.delivery_date = "2026-11-01"; }, "R_117", "P2");
  await rule("JR-API-19", "PO Validity before the Document Date cannot be submitted", (c) => { c.po_validity = "2026-12-01"; });
  await rule("JR-API-20", "A PO number already in use cannot be submitted", (c) => { c.po_number = String(custom.po_number); });
  return out;
}
