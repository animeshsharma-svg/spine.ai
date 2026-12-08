// Email-approvals run (DLF Hospitality UAT, Nov 2026): builds one PR-based event per test case and takes it to
// Bid Proposal approval the way the dashboard does (draft project on a PR line → RFQ stage on template 6686 →
// publish → surrogate Demo10 quote → proposal → PO form → General Details → Submit Proposal with the QA workflow).
// Each event keeps its own state file so many can be built; nothing here sends an action email.
//   npx tsx scripts/ema-build.ts --name EMA-APR-009 --step all|create|bid|proposal|gd|submit|status [--line 204719] [--flow <uuid>] [--window 420]
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { api, errOf, uuidOf, idOf } from "./aw-lib";

export const OUT_EMA = "/Users/animesh/Desktop/procol/prototype/data/evidence/email-approvals";
mkdirSync(`${OUT_EMA}/events`, { recursive: true });
const arg = (k: string, d?: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const name = arg("--name"); if (!name) { console.log("--name <case id> is required"); process.exit(1); }
const step = arg("--step", "status")!;
const STATE = `${OUT_EMA}/events/${name.replace(/[^\w.-]+/g, "_")}.json`;
const S: any = JSON.parse(existsSync(STATE) ? readFileSync(STATE, "utf8") : "{}");
const save = () => writeFileSync(STATE, JSON.stringify(S, null, 1));
const W = JSON.parse(readFileSync(`${OUT_EMA}/widgets-6686-pr.json`, "utf8"));

// PR 369 (id 31081) lines with open quantity on 9 Nov 2026 (read from GET purchase_requests/<uuid>); 10 units per event
const PR369 = { uuid: uuidOf(31081), no: "369" };
const LINES: Record<string, { PR: any; HUB: any }> = {
  "204719": { PR: { ...PR369, lineUuid: "WlhRTlpw", lineNo: "17", productUuid: "Y1pEa1pwWg==", productId: idOf("Y1pEa1pwWg=="), productName: "POWDER MEAT MASALA 500GM MDH", productCode: "90030583", variantUuid: "UWdYZ1pwWg==", unit: "Pkt", qty: 10 }, HUB: { uuid: "ZGNrZHA=", id: idOf("ZGNrZHA="), name: "National Clubs Panchkula", code: "DLF-023" } },
  "204716": { PR: { ...PR369, lineUuid: "WlhnTlpw", lineNo: "16", productUuid: "Y1pEZ1pwWg==", productId: idOf("Y1pEZ1pwWg=="), productName: "POWDER KITCHEN KING 100GM MDH", productCode: "90030582", variantUuid: "UWdOWFpwWg==", unit: "Pkt", qty: 10 }, HUB: { uuid: "WFFrZHA=", id: idOf("WFFrZHA="), name: "National Clubs - Lucknow", code: "DLF-022" } },
  "204718": { PR: { ...PR369, lineUuid: "WlhOTlpw", lineNo: "20", productUuid: "Y2NnUVpwWg==", productId: idOf("Y2NnUVpwWg=="), productName: "GARAM MASALA 500GM MDH", productCode: "90030607", variantUuid: "UVprTlpwWg==", unit: "Pkt", qty: 10 }, HUB: { uuid: "ZGRrZHA=", id: idOf("ZGRrZHA="), name: "The Aralias", code: "DLF-026" } },
};
const lineArg = arg("--line", S.line || "204719")!;
const WINDOW = Number(arg("--window", "420"));
const { PR, HUB } = LINES[lineArg];
const DEMO10 = uuidOf(44124);
const TPL = uuidOf(6686);
const UNIT = PR.unit, QTY = PR.qty, PRICE = 100;
const title = S.title || arg("--title") || `QA Email Approval - ${name}`;
const want = (s: string) => step === "all" || step === s;

if (want("create") && !S.eventGroupUuid) {
  S.line = lineArg; S.title = title;
  const g = await api("POST", "/event_groups", { status: "draft", title, purchase_request_uuid: PR.uuid, line_items: [{ product_uuid: PR.productUuid, product_quality_uuid: PR.variantUuid, quantity: { unitSymbol: UNIT, value: QTY }, serial_number: 1, pr_line_item_uuid: PR.lineUuid }] });
  console.log("event_groups", g.status, errOf(g), JSON.stringify(g.json).slice(0, 200));
  if (!g.json?.uuid) process.exit(1);
  S.eventGroupUuid = g.json.uuid; S.eventGroupId = idOf(g.json.uuid); S.lineItemUuid = g.json.event_group_line_item_ids?.[0]; save();
}
if (want("create") && S.eventGroupUuid && !S.tradeUuid) {
  const now = Math.floor(Date.now() / 1000); const bst = now, bet = now + WINDOW, ect = now + WINDOW + 300;
  const row: any = {
    action: { key: "action", value: null, configuration: { mode_type: "hidden" } }, status: { key: "status", value: null, label: null }, serial_number: { key: "serial_number", value: 1 },
    product: { key: "product", value: PR.productName, uuid: PR.productUuid, id: PR.productId, product_code: PR.productCode, pr_line_item_uuid: PR.lineUuid, event_group_line_item_uuid: S.lineItemUuid, unit_type: UNIT, is_rate_only: false, meta: { qualityParams: [] }, configuration: {} },
    specification_custom: { key: "specification_custom", value: "QA spec" }, location_name_custom: { key: "location_name_custom", value: HUB.name },
    buyer_hub: { key: "buyer_hub", value: HUB.name, uuid: HUB.uuid, id: HUB.id, location_code: HUB.code, configuration: {} },
    creator_quantity: { key: "creator_quantity", value: QTY, postfix: UNIT, configuration: { unit_type: UNIT, suffix: UNIT } },
    last_rate_custom: { key: "last_rate_custom", value: 100, configuration: { prefix: "₹" } }, last_amount_custom: { key: "last_amount_custom", value: 1000, configuration: { prefix: "₹" } },
    vendor_specification_custom: { key: "vendor_specification_custom" }, price: { key: "price", prefix: "₹", postfix: "/" + UNIT, configuration: { prefix: "₹", suffix: "/" + UNIT, unit_type: UNIT } },
    total_amount: { key: "total_amount", prefix: "₹", configuration: { prefix: "₹" } }, creator_attachment: { key: "creator_attachment", value: [] },
    variant: { key: "variant", uuid: PR.variantUuid, value: "Variant 1", quality_params: [], configuration: {} },
    pr_number: { key: "pr_number", value: PR.no, uuid: PR.uuid }, material_code: { key: "material_code", value: PR.productCode }, item_no: { key: "item_no", value: PR.lineNo },
    baseline_cost_adjustment: { key: "baseline_cost_adjustment", value: null, configuration: { unit_type: UNIT, prefix: "₹", suffix: "/" + UNIT } }, order: 1,
  };
  const body = { widgets: W, data: [row], configurations: { stage_no: 1, event_group_uuid: S.eventGroupUuid, is_tnc_mandatory: false, currency_configuration: null, is_english_auction_enabled: false, is_alternate_bidding_allowed: false, order_type: "buy", rfx_mode: "rfq", auction_closing_mode: "line_item_based", rfp_evaluation_mode: "lot_based", pickup_schedules: false, bid_start_time: bst, bid_end_time: bet, extra_closing_time: ect, title: "RFQ", terms_and_conditions: [], attachments: [{ type: "t_and_c", value: [] }], template_uuid: TPL, savings_configuration: null, bulk_price: null, time_extension_value: null, last_n_minutes_for_time_extension: null, rank_limit_for_time_extension: null, dynamic_closing_time_strategy: "price_based", price_difference: null, time_difference: null, end_price: 0, is_auction_on_base_price: false, closing_mode: "single", is_basket_auction: false }, tabs: [], status: "draft", audience_company_uuids: [DEMO10], creation_flow_type: "quick_flow", use_rfq_quotes_as_bids: false };
  const t = await api("POST", "/trade/template_input?template_name=trade&additional_fields=order_details", body);
  console.log("trade create", t.status, errOf(t), JSON.stringify(t.json).slice(0, 200));
  if (!t.json?.uuid) process.exit(1);
  S.tradeUuid = t.json.uuid; S.tradeId = idOf(t.json.uuid); S.bidEnd = bet; save();
}
if (want("create") && S.tradeUuid && !S.published) {
  const p = await api("PATCH", `/event_groups/${S.eventGroupUuid}`, { attachments: [], title, status: "active", draft_trade_request_uuids: [S.tradeUuid], audience_company_uuids: [DEMO10], line_items: [], terms_and_conditions: { clauses: [], attachments: [] }, show_under_open_events: false, delete_draft_stage_uuids: [], amendment_remarks: { remarks: "" } });
  console.log("publish", p.status, errOf(p), JSON.stringify({ status: p.json?.status, ref: p.json?.ref_uuid }));
  S.refId = p.json?.ref_uuid; S.published = p.status === 200 && p.json?.status === "active"; save();
}

if (want("bid") && S.tradeUuid && !S.bidPlaced) {
  const tr = await api("GET", `/trade/${S.tradeUuid}?response_type=template&additional_fields=order_details`);
  const p = tr.json?.order_details?.[0]?.product;
  const row: any = {
    action: { key: "action", value: null, configuration: { mode_type: "hidden" } }, status: { key: "status", value: null, label: null, type: "checkbox" }, serial_number: { key: "serial_number", value: 1 },
    creator_quantity: { key: "creator_quantity", value: String(QTY), postfix: UNIT, configuration: { unit_type: UNIT, suffix: UNIT } },
    participant_quantity: { key: "participant_quantity", value: String(QTY), validations: [], postfix: UNIT, configuration: { unit_type: UNIT, suffix: UNIT } },
    price: { key: "price", value: PRICE, precision: 2, validations: [], prefix: "₹", postfix: "/" + UNIT, configuration: { unit_type: UNIT, prefix: "₹", suffix: "/" + UNIT } },
    total_amount: { key: "total_amount", value: PRICE * QTY, precision: 2, prefix: "₹", configuration: { prefix: "₹" } },
    vendor_specification_custom: { key: "vendor_specification_custom", value: "QA vendor spec", validations: null },
    specification_custom: { value: "QA spec" }, location_name_custom: { value: HUB.name }, last_rate_custom: { value: 100 }, last_amount_custom: { value: 1000 }, pr_number: { value: PR.no, uuid: PR.uuid }, material_code: { value: PR.productCode }, item_no: { value: PR.lineNo },
    product: { key: "product", value: PR.productName, id: p?.id ?? PR.productId, uuid: p?.uuid ?? PR.productUuid, trade_product_id: p?.trade_product_id, trade_product_uuid: p?.trade_product_uuid, trade_product_category_uuid: p?.trade_product_category_uuid, pr_line_item_uuid: p?.pr_line_item_uuid ?? PR.lineUuid, unit_type: UNIT, product_code: PR.productCode, event_group_line_item_uuid: p?.event_group_line_item_uuid ?? S.lineItemUuid, is_rate_only: false, event_group_line_item_status: "active", qualities: [] },
    variant: { key: "variant", uuid: PR.variantUuid, value: "Variant 1", quality_params: [], status: "active", attachments: null },
    buyer_hub: { key: "buyer_hub", value: HUB.name, uuid: HUB.uuid, id: HUB.id, location_code: HUB.code },
  };
  const gd: any = { loading_factor: { value: "0" } };
  for (const k of ["gst_charges_custom", "payment_terms_custom", "brand_custom", "warranty_custom", "installation_charges_custom", "delivery_timeline_custom", "insurance_custom", "freight_charges_custom", "unloading_charges_custom"]) gd[k] = { value: k === "gst_charges_custom" ? "18%" : k === "payment_terms_custom" ? "30 days" : "QA " + k.replace(/_custom$/, "").replace(/_/g, " ") };
  const b = await api("POST", "/bids/template_input", { company_uuid: DEMO10, currency_preference: null, sheets: { global_price_components: { global_data: { [DEMO10]: gd } }, inline_components: { data: { [DEMO10]: [row] } } }, trade_request_uuid: S.tradeUuid, surrogate_remarks: { remarks: "QA surrogate quote", attachments: [] } });
  console.log("surrogate bid", b.status, errOf(b), JSON.stringify(b.json).slice(0, 200));
  S.bidPlaced = b.status === 200; save();
}

if (want("proposal") && S.bidPlaced && !S.proposalUuid) {
  const pr = await api("POST", "/proposal", { event_group_uuid: S.eventGroupUuid });
  console.log("proposal", pr.status, errOf(pr), JSON.stringify(pr.json).slice(0, 200));
  if (!pr.json?.uuid) process.exit(1);
  S.proposalUuid = pr.json.uuid; S.proposalId = idOf(pr.json.uuid); save();
  const r = await api("POST", `/proposal/${S.proposalUuid}/add_response?lot_no=`, { responses: { [DEMO10]: { action: "add", egli_data: { [S.lineItemUuid]: { awarded_quantity: QTY } } } } });
  const f = await api("POST", `/proposal/${S.proposalUuid}/create_po_form`, {});
  console.log("add_response", r.status, errOf(r), "create_po_form", f.status, errOf(f));
  S.poForm = f.status === 200; save();
}

if ((want("proposal") || step === "poform") && S.proposalUuid && !S.poForm) {
  // the quote is sometimes not visible yet right after it is placed: add the response again, then the PO form
  for (let i = 0; i < 4 && !S.poForm; i++) {
    const r = await api("POST", `/proposal/${S.proposalUuid}/add_response?lot_no=`, { responses: { [DEMO10]: { action: "add", egli_data: { [S.lineItemUuid]: { awarded_quantity: QTY } } } } });
    const f = await api("POST", `/proposal/${S.proposalUuid}/create_po_form`, {});
    console.log("retry add_response", r.status, errOf(r), "create_po_form", f.status, errOf(f));
    S.poForm = f.status === 200; save();
    if (!S.poForm) await new Promise((res) => setTimeout(res, 5000));
  }
}

if (want("gd") && S.proposalUuid && !S.gdSaved) {
  const P = S.proposalUuid;
  const opt = async (field: string) => { const o = (await api("GET", `/proposal/${P}/general_details/${field}/options?search_query=&page_number=1`)).json; const list = (o?.options || o?.data || (Array.isArray(o) ? o : [])) as any[]; return list.map((x) => x.value ?? x.label ?? x.name); };
  const legal = await opt("legal_entity"); const dept = await opt("department"); const nature = await opt("nature_of_expense");
  const values = { form_type: "6686", unit_name: String(HUB.id), legal_entity: legal[0] || "DLF LIMITED", department: dept.includes("IT") ? "IT" : dept[0], nature_of_expense: nature.find((n: string) => /Budgeted with 3/.test(n)) || nature[0] };
  const s = await api("POST", `/proposal/${P}/general_details`, { values });
  const names = ((await api("GET", `/proposal/${P}/approval_workflows`)).json || []).map((f: any) => `${f.name} (${f.uuid})`);
  console.log("general_details", s.status, errOf(s), JSON.stringify(values), "\nworkflows offered:", names.join(" | "));
  S.gd = values; S.gdSaved = s.status === 200; S.offered = names; save();
}

if (step === "submit") {
  const flow = arg("--flow", S.flowUuid);
  if (!flow) { console.log("--flow <workflow uuid> required"); process.exit(1); }
  // someone saving the team's workflow page re-saves our workflow too (seen 9 Nov: approvers became "shivlok procol")
  const U = JSON.parse(readFileSync(`${OUT_EMA}/users.json`, "utf8"));
  const wf = (await api("GET", `/approval_workflow/approval_flows/${flow}`)).json;
  const got = (wf?.steps || []).sort((a: any, b: any) => a.order - b.order).map((s: any) => (s.approvers || []).map((a: any) => a.uuid).join("+"));
  const mainFlow = JSON.parse(readFileSync(`${OUT_EMA}/flow.json`, "utf8")).uuid;
  if (flow === mainFlow && got.join(",") !== `${U.asha.uuid},${U.bikram.uuid}`) { console.log("workflow approvers changed — run scripts/ema-flow-fix.ts first:", JSON.stringify(wf?.steps?.map((s: any) => s.approvers.map((a: any) => a.name)))); process.exit(3); }
  const r = await api("POST", `/proposal/${S.proposalUuid}/submit`, { approval_flow_uuid: flow, attachments: [], remarks: { remarks: `QA email approval test ${name}` }, step_uuid_vs_user_uuid: {} });
  console.log("submit", r.status, errOf(r), JSON.stringify(r.json).slice(0, 200));
  if (r.status === 200) { S.flowUuid = flow; S.submittedAt = new Date().toISOString(); }
  for (let i = 0; i < 5 && !S.requestUuid; i++) {
    const reqs = (await api("GET", "/approval_workflow/approval_requests?view_type=initiator&page=1")).json;
    const q = (reqs?.approvals?.data || []).find((x: any) => x.ref_uuid === S.refId && x.status === "pending");
    if (q) { S.requestUuid = q.uuid; S.requestId = idOf(q.uuid); S.requestFlow = q.approval_flow_name; }
    else await new Promise((res) => setTimeout(res, 2000));
  }
  console.log("request", S.requestUuid, S.requestId, S.requestFlow, "proposal uuid", S.proposalUuid, "(the id in the email subject)");
  save();
}

if (step === "status" || step === "all") {
  const g = S.eventGroupUuid ? await api("GET", `/event_groups/${S.eventGroupUuid}`) : null;
  const p = S.proposalUuid ? await api("GET", `/proposal/${S.proposalUuid}`) : null;
  console.log(JSON.stringify({ name, title: S.title, ref: S.refId, event: g?.json?.status, proposal: p?.json?.status, proposalUuid: S.proposalUuid, request: S.requestUuid, gd: S.gdSaved, offered: S.offered }, null, 1));
}
