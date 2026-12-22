// FILL AND SUBMIT A VENDOR'S ONBOARDING FORM THROUGH THE VENDOR APP'S OWN REQUESTS (no clicking): every required field
// gets a test value — text, numbers, dates, static and dynamic dropdowns (a dropdown that depends on another, e.g. state
// after country, is filled in order), attachments. Sign the QA vendor in first with vendor.ts (h-<who>.txt).
//   tsx vfill.ts <who> <trade uuid> <vendor company uuid> <response uuid> opts|fill|submit
//   opts   = list what each required dynamic dropdown offers      fill = save every page      submit = send the form
// Settings: VFILL_EXTRA='["Field name", …]' also fills those optional fields (vfill-loop.sh does this by itself);
// VFILL_VALUES=<json file> {"STR":{key:value},"NUM":{…},"PICK":{key:"option text"}} overrides the test values;
// ATTACH_JSON=<json file> {"url","public_url"} of a file uploaded once (attachment fields are skipped without it).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { W, call as callAs } from "../_lib.mjs";

const [who, TRADE, COMPANY, RESP, mode] = process.argv.slice(2);
if (!who || !TRADE || !COMPANY || !RESP || !/^(opts|fill|submit)$/.test(mode ?? "")) { console.log("usage: tsx vfill.ts <who> <trade uuid> <vendor company uuid> <response uuid> opts|fill|submit"); process.exit(1); }
const call = (m: string, p: string, body?: any) => callAs(who, m, p, body);
const order = (await call("GET", `trade/${encodeURIComponent(TRADE)}?response_type=template&additional_fields=order_details`)).data;
const forms = (order?.sheets?.forms ?? []) as any[];
if (!forms.length) { console.log("no forms on this event (is the vendor signed in and invited?)"); process.exit(2); }
const chosen: Record<string, any> = {};
const dyn = async (h: any) => {
  const url = String(h.configuration.dropdown_data).replace(/\{\{(\w+)\}\}/g, (_: string, k: string) => encodeURIComponent(chosen[k]?.value ?? ""));
  const sep = url.includes("?") ? "&" : "?";
  return call("GET", `${url}${sep}company_uuid=${encodeURIComponent(COMPANY)}&page_number=1&search_query=`);
};
if (mode === "opts") {
  const out: any = {};
  for (const f of forms) for (const h of f.page_response_headers) if (h.configuration?.is_required && h.configuration?.dropdown_data) {
    const r = await dyn(h); out[h.key_attribute] = { status: r.status, sample: JSON.stringify(r.data).slice(0, 400) };
    if (h.key_attribute === "country_name") chosen.country_name = { value: "India" };
  }
  console.log(JSON.stringify(out, null, 1));
  process.exit(0);
}
const EXTRA: string[] = JSON.parse(process.env.VFILL_EXTRA ?? "[]");
const OVR = process.env.VFILL_VALUES && existsSync(process.env.VFILL_VALUES) ? JSON.parse(readFileSync(process.env.VFILL_VALUES, "utf8")) : {};
const STR: Record<string, string> = { contact_person_name: "QA Contact", ifsc: "HDFC0000001", account_holder_name: "QA Holder", ...(OVR.STR ?? {}) };
const NUM: Record<string, number> = { contact_person_number: 9876543210, bank_account_no: 123456789012, ...(OVR.NUM ?? {}) };
const PICK: Record<string, string> = { country_name: "India", gst_party_type: "Unregistered", ...(OVR.PICK ?? {}) };
const ATTACH = process.env.ATTACH_JSON && existsSync(process.env.ATTACH_JSON) ? JSON.parse(readFileSync(process.env.ATTACH_JSON, "utf8")) : null;
const log: string[] = [];
for (const f of forms) {
  const page = f.page_uuids[0]; const rows: any[] = [];
  for (const h of f.page_response_headers) {
    if (!h.configuration?.is_required && !EXTRA.includes(h.name)) continue;
    const k = h.key_attribute; let v: any;
    if (h.input_type === "string") v = STR[k] ?? (/email/i.test(k) ? "qa_vendor@example.com" : "QA Vendor");
    else if (h.input_type === "number") v = NUM[k] ?? 1000;
    else if (h.input_type === "multiline_text") v = "QA Street 8, Noida";
    else if (h.input_type === "date") v = Math.floor(Date.now() / 1000) - 86400 * 400;
    else if (h.input_type === "attachment") { if (!ATTACH) { log.push(`skip attachment ${k} (no ATTACH_JSON)`); continue; } v = [{ url: ATTACH.url, label: `QA_${k}.pdf`, public_url: ATTACH.public_url }]; }
    else if (h.configuration?.dropdown_data) {
      const r = await dyn(h); const opts: any[] = Array.isArray(r.data) ? r.data : [];
      const want = PICK[k]; const o = opts.find((x) => want && String(x.display_value).toLowerCase() === String(want).toLowerCase()) ?? opts.find((x) => /^no$/i.test(x.display_value)) ?? opts[0];
      if (!o) { log.push(`no options for ${k}`); continue; }
      v = h.input_type === "multi_select" ? [{ value: o.value, display_value: o.display_value }] : { value: o.value, display_value: o.display_value };
      chosen[k] = v;
    } else {
      const opts: any[] = h.configuration?.cell_options ?? [];
      const want = PICK[k]; const o = opts.find((x) => x.value === want) ?? opts.find((x) => /^no$/i.test(x.value)) ?? opts[0];
      if (!o) { log.push(`no static options for ${k}`); continue; }
      v = h.input_type === "multi_select" ? [{ value: o.value, option_key: o.id }] : { value: o.value, option_key: o.id };
      chosen[k] = v;
    }
    rows.push({ key_attribute: k, value: v });
  }
  if (mode === "fill" && rows.length) {
    const body = { form_uuid: f.uuid, item_type: "TradeRequest", item_uuid: TRADE, page_responses: { [page]: rows }, page_uuids: [page] };
    writeFileSync(join(W, `vfill-${f.uuid}.json`), JSON.stringify(body));
    const r = await call("PUT", `template_responses/${encodeURIComponent(RESP)}/create_page_responses`, body);
    log.push(`save ${String(f.name).slice(0, 22)} (${rows.length} fields) -> ${r.status} ${r.errorCode ?? ""} ${r.errorMessage ?? ""}`);
  }
}
if (mode === "submit") {
  const r = await call("PATCH", `template_responses/${encodeURIComponent(RESP)}`, { company_uuid: COMPANY, item_type: "TradeRequest", item_uuid: TRADE, status: "active" });
  log.push(`submit -> ${r.status} ${r.errorCode ?? ""} ${r.errorMessage ?? ""}`);
}
console.log(log.join("\n"));
process.exit(0);
