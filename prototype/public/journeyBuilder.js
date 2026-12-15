/**
 * JOURNEY BUILDER — the questions between a typed prompt and the run (Aanya, 5 Nov: "after prompt is
 * given, a form type structure must open, like claude code gives options … choose any random/default
 * value … make it so better that the user enjoys making a journey").
 *
 * "create an rfq event with 2 line items, invite vendors and publish it" opens, on the session screen:
 *   1. How the event is made — single stage from scratch, an eRFX project, or from a purchase request.
 *   2. The kind of event the way fits (RFQ, reverse auction, RFP, technical + RFQ…).
 *   3. Defaults or your own values. Your own opens one form: title, template, line items with
 *      quantities, vendors to invite, how far to go (publish, bids, award).
 *   4. Your journey — the numbered steps the run will walk, then Run it.
 * Every answer is a click, or typed in the card's own box. Numbers 1-9 pick an option from the keyboard.
 *
 * What the prompt already said is the default: journeyAsk() in app.js reads the type, the counts and
 * how far; the builder shows those as the pre-picked option. The result goes back to app.js
 * runInstruction(mode, built): `built.ask` drives the API journey (/api/features-run) and
 * `built.sentence` is what the browser compiles (/api/plan-run) — one plain sentence with every value.
 *
 * Loaded after session.js (it posts cards through window.spineSession.card / said).
 */
(function () {
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const q$ = (s, el = document) => el.querySelector(s);

  // Plain words for someone new to Procol (Aanya, 5 Nov: "new user wont understand the question and the options").
  const WAYS = [
    { id: "single", label: "The simple Create Event screen", hint: "One event with one round of pricing. The quickest way." },
    { id: "erfx", label: "The eRFX project screen", hint: "Can add a technical questionnaire before pricing. Also makes a plain RFQ or auction." },
    { id: "pr", label: "From a purchase request", hint: "Start from an approved PR. Its lines become the event's items." },
  ];
  // feature = the API journey (app.js JOURNEY_TYPES); words = how the browser sentence names it.
  const TYPES = {
    rfq: { label: "RFQ", hint: "Vendors send their quotes. You compare them.", feature: "events.rfq_only", words: "RFQ" },
    auction: { label: "Reverse auction", hint: "Vendors bid live against each other and the price goes down.", feature: "events.auction_only", words: "reverse auction" },
    rfp: { label: "RFP (technical only)", hint: "Vendors answer a questionnaire. No prices yet.", feature: "events.rfp_only", words: "RFP" },
    trfq: { label: "Technical + RFQ", hint: "A questionnaire first, then quotes from the vendors who pass.", feature: "events.rfp_rfq", words: "eRFX project with a technical round and an RFQ round" },
    tauc: { label: "Technical + Auction", hint: "A questionnaire first, then a live auction for the vendors who pass.", feature: "events.rfp_auction", words: "eRFX project with a technical round and a reverse auction" },
  };
  // The eRFX project screen makes every kind — an RFQ-only event too (Aanya, 5 Nov: "single rfq can also
  // be made from erfx"); the single-stage screen makes the one-round kinds.
  const TYPES_FOR = { single: ["rfq", "auction", "rfp"], erfx: ["rfq", "auction", "rfp", "trfq", "tauc"], pr: ["rfq", "auction", "rfp", "trfq", "tauc"] };
  const ONE_ROUND = new Set(["rfq", "auction", "rfp"]);
  const FEATURE_TO_TYPE = Object.fromEntries(Object.entries(TYPES).map(([k, v]) => [v.feature, k]));
  const DEFAULT_TPL = "Procol's default for this type";

  /**
   * The client's own products and templates (/api/journey-defaults), one read per client.
   * Made-up items ("Office chair") matched nothing in Procol's product search and the run stalled at
   * "Please add line items to proceed" (Aanya, 5 Nov) — so every default item is a product this client
   * really has, and the pickers list the client's own products and templates.
   */
  const catalog = { byClient: {}, loading: {} };
  const clientNow = () => { try { return Number(currentClient) || null; } catch { return null; } };
  const clientName = () => { try { return currentClientName || "this client"; } catch { return "this client"; } };
  const catalogNow = () => catalog.byClient[clientNow()] || null;
  function loadCatalog() {
    const c = clientNow();
    if (!c) return Promise.resolve(null);
    if (catalog.byClient[c]) return Promise.resolve(catalog.byClient[c]);
    if (!catalog.loading[c]) {
      catalog.loading[c] = fetch(`/api/journey-defaults?c=${c}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => { if (j && Array.isArray(j.products)) catalog.byClient[c] = j; return catalog.byClient[c] || null; })
        .catch(() => null)
        .finally(() => { delete catalog.loading[c]; });
    }
    return catalog.loading[c];
  }
  /** Product names to offer: the ones with a unit first (they can be ordered as they are), then the rest. */
  function productNames(cat) {
    const list = cat?.products || [];
    return [...list.filter((p) => p.units?.length), ...list.filter((p) => !p.units?.length)].map((p) => p.name);
  }
  function templateNames(cat, type) {
    const t = cat?.templates || {};
    return (type === "rfp" ? t.rfp : type === "auction" || type === "tauc" ? t.auction : t.rfq) || [];
  }
  /** n items from the client's list — or unnamed rows, which the run fills from Procol's own search. */
  const defaultItems = (n, qty, cat) => { const names = productNames(cat); return Array.from({ length: n }, (_, i) => { const name = names.length ? names[i % names.length] : ""; return { name, qty, unit: unitOf(name) }; }); };
  /** Where the names on screen came from, in one line. */
  function sourceLine() {
    const cat = catalogNow();
    const who = h(cat?.client?.name || clientName());
    if (!cat) return catalog.loading[clientNow()] ? `Reading ${who}'s products and templates…` : "The product list could not be read. The run picks products from Procol's own search.";
    if (cat.from === "live") return `Products and templates are ${who}'s own, read from Procol just now.`;
    if (cat.from === "model") return `Products and templates are from ${who}'s saved product model (${h(String(cat.at).slice(0, 10))}). Procol could not be read live.`;
    return "The product list could not be read. The run picks products from Procol's own search.";
  }
  /** Named items as "AAC BLOCKS (quantity 10)"; unnamed ones as how many the run picks from the product list. */
  function itemsPhrase(b) {
    const named = b.items.filter((i) => i.name);
    const rest = b.items.filter((i) => !i.name);
    const parts = named.map((i) => `${i.name} (quantity ${i.qty}${i.unit ? ` ${i.unit}` : ""})`);
    if (rest.length) {
      const qs = [...new Set(rest.map((i) => i.qty))];
      parts.push(`${named.length ? `${rest.length} more` : rest.length} picked from the company's product list (quantity ${qs.length === 1 ? `${qs[0]}${rest.length > 1 ? " each" : ""}` : qs.join(", ")})`);
    }
    return parts.join(", ");
  }
  const itemShort = (i) => `${i.name || "any product"} × ${i.qty}${i.unit ? ` ${i.unit}` : ""}`;

  /** Does this prompt deserve the builder? A creation ask, not a negative case or a list. */
  function applies(text) {
    const t = String(text || "");
    if (t.split(/\n/).filter((l) => l.trim()).length > 2) return false;
    if (/\b(without|invalid|negative|refus\w*|reject\w*|fail\w*|error\w*|empty|blank|missing|wrong|duplicate\w*|exceed\w*|more than|limit\w*)\b/i.test(t)) return false;
    return /\b(create|creates|make|set ?up|float|launch|raise|publish|start|build|new|generate|run)\b/i.test(t) && /\b(rfq|rfp|rfx|erfx|auction|event|project|sourcing)\b/i.test(t);
  }

  /** The builder's state: every answer so far, with the prompt's own values as defaults. */
  function fromGuess(text, guess) {
    const t = String(text || "").toLowerCase();
    const type = (guess && FEATURE_TO_TYPE[guess.features?.[0]]) || (/\bauction\b/.test(t) ? "auction" : /\b(rfp|technical)\b/.test(t) ? "trfq" : "rfq");
    const mem = remembered();
    const said = /\b(purchase request|\bpr\b|from a pr|from pr)\b/.test(t) ? "pr" : /\b(erfx|rfx|project|technical)\b/.test(t) || type === "trfq" || type === "tauc" ? "erfx" : "";
    const way = said || (TYPES_FOR[mem.way]?.includes(type) ? mem.way : "single");
    const n = Math.max(1, Math.min(10, guess?.lineItems || 2));
    const qty = guess?.qty ? String(guess.qty) : "10";
    return {
      text, way, type: TYPES_FOR[way].includes(type) ? type : TYPES_FOR[way][0],
      title: "", template: typeof mem.template === "string" && mem.template ? mem.template : DEFAULT_TPL, touched: false,
      items: defaultItems(n, qty, catalogNow()),
      invite: guess?.vendorsNamed ? String(guess.vendors) : "all",
      publish: !/\b(draft|don'?t publish|do not publish|without publishing)\b/.test(t),
      bidders: guess?.features?.some((f) => f.startsWith("bids.")) ? Math.max(1, guess.bidders || 1) : /\b(bid|bids|quote|quotes)\b/.test(t) ? 1 : 0,
      award: !!guess?.features?.includes("award.proposal") || /\b(award|awarding|awarded)\b/.test(t),
      // "… generate po" — the PO for the awarded vendor (Aanya, 13 Dec: PR → event → bid → award → PO).
      po: /\b(po|purchase order)\b/.test(t),
    };
  }
  // A PO needs an award, an award needs a bid, and a bid needs a published event — whatever the prompt left out.
  const consistent = (b) => {
    if (b.po && !b.award) b.award = true;
    if (b.award && !b.bidders) b.bidders = 1;
    if (b.bidders && !b.publish) b.publish = true;
    if (b.invite !== "all" && b.bidders > Number(b.invite)) b.bidders = Number(b.invite);
    return b;
  };
  /** The way and template chosen last time on this client — what a prompt rarely says — come back as defaults. */
  const MEM = () => `spine.jb.${clientNow() || 0}`;
  const remembered = () => { try { return JSON.parse(localStorage.getItem(MEM()) || "{}") || {}; } catch { return {}; } };
  const remember = (b) => { try { localStorage.setItem(MEM(), JSON.stringify({ way: b.way, template: b.template })); } catch {} };

  // ── cards ──────────────────────────────────────────────────────────────
  let open = null; // { b, step, cards: [], onRun }
  const S = () => window.spineSession;

  function card(html) {
    const n = S()?.card?.(`<div class="ss-askcard jb-card">${html}</div>`);
    if (n) open?.cards.push(n);
    return n;
  }
  function headRow(step, title) {
    return `<div class="ss-askcard-h"><span class="jb-step">${step} of 4</span><span>${h(title)}</span></div>`;
  }
  function answered(node, text, onChange) {
    node.classList.add("answered");
    node.querySelectorAll("button, input, select, textarea").forEach((x) => (x.disabled = true));
    const said = document.createElement("div");
    said.className = "ss-askcard-said jb-said";
    said.innerHTML = `<span>${h(text)}</span>${onChange ? `<button type="button" class="jb-change">Change</button>` : ""}`;
    node.append(said);
    q$(".jb-change", said)?.addEventListener("click", () => { said.remove(); node.classList.remove("answered"); node.querySelectorAll("button, input, select, textarea").forEach((x) => (x.disabled = false)); onChange(); });
    S()?.said?.(text);
  }
  function options(node, list, picked, onPick) {
    const box = q$(".ss-askcard-opts", node);
    box.innerHTML = list
      .map((o, i) => `<button type="button" class="ss-opt${o.id === picked ? " jb-pre" : ""}" data-opt="${h(o.id)}"><span class="ss-opt-k">${i + 1}</span><span class="ss-opt-l">${h(o.label)}${o.rec ? ` <em class="jb-rec">Recommended</em>` : ""}${o.hint ? `<small>${h(o.hint)}</small>` : ""}</span></button>`)
      .join("");
    box.querySelectorAll(".ss-opt").forEach((b) => b.addEventListener("click", () => onPick(b.dataset.opt)));
    const keys = (e) => {
      if (!open || node.classList.contains("answered") || /input|textarea|select/i.test(e.target.tagName)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= list.length) { e.preventDefault(); onPick(list[n - 1].id); }
    };
    document.addEventListener("keydown", keys);
    node._keys = keys;
  }
  const dropKeys = (node) => node?._keys && document.removeEventListener("keydown", node._keys);

  // 0 ─ take spine.ai's plan as it is, or choose each part (Aanya, 13 Dec: "if user wants to go with what
  // the platform suggests then he will not need to choose options one by one").
  function askStart() {
    const b = open.b;
    const n = card(
      `<div class="ss-askcard-h"><span>How do you want to set it up?</span></div>` +
        `<div class="ss-askcard-q">Here is the setup spine.ai suggests from what you typed.</div>` +
        `<div class="jb-defaults"><span class="jb-defaults-k">spine.ai suggests</span>${h(WAYS.find((w) => w.id === b.way)?.label || "")}: ${defaultsLine(b)}<small class="jb-source">${sourceLine()}</small></div><div class="ss-askcard-opts"></div>`,
    );
    n.dataset.kind = "start";
    const list = [
      { id: "suggested", label: "Use the suggested setup", rec: true, hint: "Skip the questions. Check the steps, then run." },
      { id: "choose", label: "Set it up myself", hint: "Pick where to start, the event type, the items and the vendors." },
    ];
    options(n, list, "suggested", (id) => {
      dropKeys(n);
      answered(n, list.find((o) => o.id === id).label, () => { trim(n); askStart(); });
      if (id === "suggested") summary();
      else askWay();
    });
  }
  // 1 ─ how the event is made
  function askWay() {
    const b = open.b;
    const n = card(headRow(1, "Where should the event be created?") + `<div class="ss-askcard-q">Procol has three ways to start an event. Pick one, or press its number.</div><div class="ss-askcard-opts"></div>`);
    options(n, WAYS.map((w) => ({ ...w, rec: w.id === b.way })), b.way, (id) => {
      dropKeys(n);
      b.way = id;
      if (!TYPES_FOR[id].includes(b.type)) b.type = TYPES_FOR[id][0];
      answered(n, WAYS.find((w) => w.id === id).label, () => { trim(n); askWay(); });
      askType();
    });
  }
  // 2 ─ the kind of event
  function askType() {
    const b = open.b;
    const list = TYPES_FOR[b.way].map((k) => ({ id: k, label: TYPES[k].label, hint: TYPES[k].hint, rec: k === b.type }));
    const n = card(headRow(2, "What type of event?") + `<div class="ss-askcard-q">${b.way === "pr" ? "The PR's lines go into whichever type you pick." : b.way === "erfx" ? "The project screen can make any of these." : "The simple screen makes one of these."}</div><div class="ss-askcard-opts"></div>`);
    options(n, list, b.type, (id) => {
      dropKeys(n);
      b.type = id;
      answered(n, TYPES[id].label, () => { trim(n); askType(); });
      askValues();
    });
  }
  // 3 ─ defaults or your own values
  function askValues() {
    const b = open.b;
    const n = card(
      headRow(3, "What goes in the event?") +
        `<div class="ss-askcard-q">spine.ai can fill in the items, quantities and vendors for you, or you can type them.</div>` +
        `<div class="jb-defaults"><span class="jb-defaults-k">If spine.ai fills it in</span>${defaultsLine(b)}<small class="jb-source">${sourceLine()}</small></div><div class="ss-askcard-opts"></div>`,
    );
    n.dataset.kind = "values";
    options(n, [
      { id: "defaults", label: "Fill it in for me", rec: true, hint: "Uses what is shown above. You can still edit it before anything runs." },
      { id: "mine", label: "I'll type the details", hint: "A short form: event name, template, items and quantities, vendors, and how far to go." },
    ], "defaults", (id) => {
      dropKeys(n);
      answered(n, id === "defaults" ? "Fill it in for me" : "I'll type the details", () => { trim(n); askValues(); });
      if (id === "mine") form();
      else summary();
    });
  }
  function defaultsLine(b) {
    const items = b.items.map(itemShort).join(", ");
    const lines = b.way === "pr" ? "the purchase request's lines" : `${b.items.length} item${b.items.length === 1 ? "" : "s"} (${h(items)})`;
    return `An <b>${h(TYPES[b.type].label)}</b> with ${lines}, sent to ${b.invite === "all" ? "the QA test vendors" : `${h(b.invite)} QA vendor${b.invite === "1" ? "" : "s"}`}, ${b.publish ? "then published" : "saved as a draft"}${b.bidders ? `. ${b.bidders} vendor${b.bidders === 1 ? " places a bid" : "s place bids"}` : ""}${b.award ? ". The best bid is awarded" : ""}${b.po ? ". The PO is generated" : ""}.`;
  }
  // 3b ─ the form
  /** A row of pills that works like a radio group: name, the choices, the one picked. */
  const pills = (name, choices, picked) => `<div class="jb-pills" role="radiogroup">${choices.map((c) => `<label class="jb-pill${c.off ? " off" : ""}"><input type="radio" name="${h(name)}" value="${h(c.value)}" ${String(c.value) === String(picked) ? "checked" : ""} ${c.off ? "disabled" : ""}><span>${h(c.label)}</span></label>`).join("")}</div>`;
  /** The unit a product is ordered in, from the client's list ("M3", "KG"); blank when unknown. */
  const unitsOf = (name) => (catalogNow()?.products || []).find((p) => p.name === name)?.units || [];
  const unitOf = (name) => unitsOf(name)[0] || "";
  /** Every unit the client's catalogue uses, for a product whose own units are unknown. */
  const allUnits = () => [...new Set((catalogNow()?.products || []).flatMap((p) => p.units || []))];
  /** "QA RFQ · 6 Nov 14:05": a name that finds the event again in Procol's list. */
  const testName = (b) => `QA ${TYPES[b.type].label} · ${new Date().toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(",", "")}`;
  /**
   * What is wrong with the form, in the tester's words. Blocking problems stop "Show me the steps";
   * warnings only say what the run will do about it. A product that is not on the client's list is a
   * warning, not a block: the list is a page of the catalogue, and the run searches Procol for the name.
   */
  function problems(b) {
    const bad = [], warn = [];
    const names = new Set(productNames(catalogNow()));
    b.items.forEach((it, k) => {
      if (!/^\d+(\.\d+)?$/.test(it.qty) || Number(it.qty) <= 0) bad.push({ row: k, field: "qty", text: `Item ${k + 1}: the quantity must be a number above 0.` });
      const dup = b.items.findIndex((o, m) => m < k && o.name && o.name.toLowerCase() === it.name.toLowerCase());
      if (dup >= 0) bad.push({ row: k, field: "name", text: `Items ${dup + 1} and ${k + 1} are the same product. Pick a different one or remove the row.` });
      if (it.unit && it.name && names.has(it.name) && unitsOf(it.name).length && !unitsOf(it.name).includes(it.unit)) warn.push(`Procol orders “${it.name}” in ${unitsOf(it.name).join(" or ")}, and the run cannot change a product's unit on the create screen yet, so it keeps ${unitOf(it.name)} rather than ${it.unit}.`);
      if (it.name && names.size && !names.has(it.name)) warn.push(`“${it.name}” is not on ${catalogNow()?.client?.name || "the client"}'s list here, so the run types it into Procol's product search and takes the first match.`);
    });
    if (b.invite !== "all" && b.bidders > Number(b.invite)) bad.push({ field: "bidders", text: `Only ${b.invite} vendor${b.invite === "1" ? " is" : "s are"} invited, so at most ${b.invite} can bid.` });
    return { bad, warn };
  }
  /** The catalogue arrived while the form was being typed in: its lists, units, empty items and source line, in place. */
  /**
   * The suggestion list under a product or template box. The browser's own datalist popup takes the
   * operating system's colours (black on a dark Mac, Aanya, 6 Nov) and cannot be styled, so this one
   * is drawn by the page: up to eight matches, arrow keys and Enter pick, Escape closes.
   */
  function combo(input) {
    const wrap = input.closest(".jb-combo");
    if (!wrap) return;
    const menu = document.createElement("ul");
    menu.className = "jb-menu"; menu.setAttribute("role", "listbox"); menu.hidden = true;
    wrap.appendChild(menu);
    let at = -1, items = [];
    const close = () => { menu.hidden = true; at = -1; };
    let quiet = false;
    const pick = (v) => { input.value = v; quiet = true; input.dispatchEvent(new Event("input", { bubbles: true })); quiet = false; close(); };
    const show = () => {
      if (quiet) return;
      const all = typeof input.listFn === "function" ? input.listFn() : open?.lists?.[input.dataset.list] || [];
      const q = input.value.trim().toLowerCase();
      items = (q ? all.filter((v) => v.toLowerCase().includes(q)) : all).slice(0, 8);
      if (!items.length || (items.length === 1 && items[0] === input.value.trim())) return close();
      at = -1;
      menu.innerHTML = items.map((v) => `<li role="option">${h(v)}</li>`).join("");
      menu.hidden = false;
    };
    const mark = () => menu.querySelectorAll("li").forEach((li, i) => li.classList.toggle("on", i === at));
    input.addEventListener("focus", show);
    input.addEventListener("input", show);
    input.addEventListener("blur", () => setTimeout(close, 120));
    input.addEventListener("keydown", (e) => {
      if (menu.hidden) { if (e.key === "ArrowDown") show(); return; }
      if (e.key === "ArrowDown") { at = (at + 1) % items.length; mark(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { at = (at - 1 + items.length) % items.length; mark(); e.preventDefault(); }
      else if (e.key === "Enter") { if (at >= 0) { pick(items[at]); e.preventDefault(); } else close(); }
      else if (e.key === "Escape") { close(); e.stopPropagation(); }
    });
    menu.addEventListener("mousedown", (e) => { const li = e.target.closest("li"); if (li) { e.preventDefault(); pick(li.textContent); } });
  }
  function refreshForm(node, cat) {
    const b = open.b;
    const products = productNames(cat);
    open.lists = { products, templates: templateNames(cat, b.type) };
    const used = new Set([...node.querySelectorAll('[data-f="name"]')].map((i) => i.value.trim()));
    node.querySelectorAll("tbody tr").forEach((tr) => {
      const name = q$('[data-f="name"]', tr);
      if (name && !name.value.trim() && name !== document.activeElement) { name.value = products.find((p) => !used.has(p)) || ""; used.add(name.value); }
      const unit = q$('[data-f="unit"]', tr); if (unit && name && !unit.value.trim() && unit !== document.activeElement) unit.value = unitOf(name.value.trim());
      if (name && products.length) name.placeholder = `Pick one of ${cat.client?.name || clientName()}'s products`;
    });
    node.querySelectorAll(".jb-source").forEach((el) => { el.textContent = sourceLine(); });
  }
  function form(showProblems = false) {
    const b = open.b;
    const cat = catalogNow();
    const who = cat?.client?.name || clientName();
    const products = productNames(cat);
    const tpls = templateNames(cat, b.type);
    const { bad, warn } = showProblems ? problems(b) : { bad: [], warn: [] };
    const badAt = (row, field) => (bad.some((p) => p.row === row && p.field === field) ? " jb-bad" : "");
    const namePh = products.length ? `Pick one of ${who}'s products` : "Leave empty and the run picks a product";
    const rows = (items) => items.map((it, i) => `<tr>
      <td><span class="jb-n">${i + 1}</span></td>
      <td><span class="jb-combo"><input class="jb-in${badAt(i, "name")}" data-f="name" data-i="${i}" value="${h(it.name)}" data-list="products" autocomplete="off" placeholder="${h(namePh)}"></span></td>
      <td><input class="jb-in jb-qty${badAt(i, "qty")}" data-f="qty" data-i="${i}" value="${h(it.qty)}" inputmode="decimal" placeholder="Qty"></td>
      <td class="jb-unit"><span class="jb-combo"><input class="jb-in jb-unit-in" data-f="unit" data-i="${i}" value="${h(it.unit || unitOf(it.name))}" data-list="units" autocomplete="off" placeholder="Unit" title="The unit this product is ordered in"></span></td>
      <td><button type="button" class="jb-del" data-act="del" data-i="${i}" title="Remove this item" aria-label="Remove item ${i + 1}" ${items.length <= 1 ? "disabled" : ""}>×</button></td></tr>`).join("");
    const useDefaultTpl = b.template === DEFAULT_TPL;
    const inviteN = b.invite === "all" ? Infinity : Number(b.invite);
    const tplPick = tpls.length ? `One of ${who}'s ${tpls.length} template${tpls.length === 1 ? "" : "s"}` : "Name a template";
    const tplPh = tpls.length ? "Type to search the templates, exactly as Procol names them" : "Type the template's name as Procol shows it";
    const n = card(
      headRow(3, "Type the details") +
        `<form class="jb-form" novalidate>
          <div class="jb-field"><span>Event name</span>
            <div class="jb-inline"><input class="jb-in" name="title" value="${h(b.title)}" placeholder="Leave empty and Procol names it after the first item"><button type="button" class="jb-mini" data-act="name" title="A name with the time in it, easy to find in Procol's event list">Use a test name</button></div>
          </div>
          <div class="jb-field"><span>Template</span>
            ${pills("tplMode", [{ value: "default", label: "Procol's default" }, { value: "pick", label: tplPick }], useDefaultTpl ? "default" : "pick")}
            <span class="jb-combo" ${useDefaultTpl ? "hidden" : ""}><input class="jb-in jb-other" name="template" value="${useDefaultTpl ? "" : h(b.template)}" data-list="templates" autocomplete="off" placeholder="${h(tplPh)}"></span>
          </div>
          <div class="jb-field"><span>Items to buy <small>(${b.items.length})</small></span>
            <table class="jb-items"><thead><tr><th></th><th>Item</th><th>Quantity</th><th>Unit</th><th></th></tr></thead><tbody>${rows(b.items)}</tbody></table>
            <div class="jb-row-btns"><button type="button" class="jb-mini" data-act="add" ${b.items.length >= 10 ? "disabled" : ""}>+ Add an item</button><small class="jb-source">${sourceLine()}</small></div>
          </div>
          <div class="jb-field"><span>Which vendors get the event?</span>
            ${pills("invite", [{ value: "all", label: "All QA test vendors" }, ...[1, 2, 3, 5, 10].map((v) => ({ value: String(v), label: `${v} QA vendor${v === 1 ? "" : "s"}` }))], b.invite)}
          </div>
          <fieldset class="jb-field jb-far"><span>How far should spine.ai go?</span>
            <label><input type="checkbox" name="publish" ${b.publish ? "checked" : ""}> Publish the event so vendors can see it</label>
            <label><input type="checkbox" name="bids" ${b.bidders ? "checked" : ""}> Sign in as vendors and place bids</label>
            <div class="jb-sub" ${b.bidders ? "" : "hidden"}><span>How many vendors bid?</span>${pills("bidders", [1, 2, 3, 4].map((v) => ({ value: String(v), label: String(v), off: v > inviteN })), String(Math.min(b.bidders || 1, inviteN)))}</div>
            <label><input type="checkbox" name="award" ${b.award ? "checked" : ""}> Award the best bid</label>
            <label><input type="checkbox" name="po" ${b.po ? "checked" : ""}> Generate the PO for the awarded vendor</label>
          </fieldset>
          ${bad.length ? `<ul class="jb-problems">${bad.map((p) => `<li>${h(p.text)}</li>`).join("")}</ul>` : ""}
          ${warn.length ? `<ul class="jb-warnings">${warn.map((w) => `<li>${h(w)}</li>`).join("")}</ul>` : ""}
          <div class="jb-actions"><button type="submit" class="jb-go">Show me the steps →</button></div>
        </form>`,
    );
    n.dataset.kind = "form";
    open.lists = { products, templates: tpls };
    const f = q$("form", n);
    // A unit box suggests its own product's units, or every unit the catalogue uses when the product has none.
    f.querySelectorAll('[data-f="unit"]').forEach((u) => { u.listFn = () => { const name = q$('[data-f="name"]', u.closest("tr"))?.value.trim(); const own = unitsOf(name); return own.length ? own : allUnits(); }; });
    f.querySelectorAll("input[data-list]").forEach(combo);
    f.addEventListener("input", (e) => {
      if (!e.target.dataset?.f) return;
      b.touched = true;
      // The unit follows the product as it is typed.
      if (e.target.dataset.f === "unit") e.target.dataset.edited = "1";
      // The unit follows the product unless the tester typed one herself.
      if (e.target.dataset.f === "name") { const unit = e.target.closest("tr")?.querySelector('[data-f="unit"]'); const next = unitOf(e.target.value.trim()); if (unit && !unit.dataset.edited && next) unit.value = next; }
    });
    const read = () => {
      const fd = new FormData(f);
      b.title = String(fd.get("title") || "").trim();
      b.template = fd.get("tplMode") === "pick" ? String(fd.get("template") || "").trim() || DEFAULT_TPL : DEFAULT_TPL;
      b.items = [...f.querySelectorAll("tbody tr")].map((tr) => ({ name: q$('[data-f="name"]', tr).value.trim(), qty: q$('[data-f="qty"]', tr).value.trim(), unit: q$('[data-f="unit"]', tr).value.trim() }));
      b.invite = String(fd.get("invite") || "all");
      b.publish = fd.has("publish");
      b.bidders = fd.has("bids") ? Number(fd.get("bidders")) || 1 : 0;
      b.award = fd.has("award");
      b.po = fd.has("po");
      consistent(b);
    };
    const redraw = (show = false) => { trim(n); form(show); return q$("form", open.cards[open.cards.length - 1]); };
    const repaint = () => { read(); redraw(); };
    f.querySelectorAll('[name="tplMode"]').forEach((r) => r.addEventListener("change", () => { const other = q$('[name="template"]', f); other.closest(".jb-combo").hidden = r.value !== "pick"; if (r.value === "pick") other.focus(); }));
    // Fewer vendors invited than bidding: the bidder pills beyond the invited count switch off.
    f.querySelectorAll('[name="invite"]').forEach((r) => r.addEventListener("change", repaint));
    q$('[name="bids"]', f).addEventListener("change", (e) => { q$(".jb-sub", f).hidden = !e.target.checked; });
    q$('[name="award"]', f).addEventListener("change", (e) => { if (e.target.checked) { q$('[name="bids"]', f).checked = true; q$(".jb-sub", f).hidden = false; } else q$('[name="po"]', f).checked = false; });
    q$('[name="po"]', f).addEventListener("change", (e) => { if (e.target.checked) { q$('[name="award"]', f).checked = true; q$('[name="bids"]', f).checked = true; q$(".jb-sub", f).hidden = false; } });
    f.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn || btn.type === "submit") return;
      read();
      if (btn.dataset.act === "name") { b.title = testName(b); q$('[name="title"]', redraw())?.select(); return; }
      if (btn.dataset.act === "add" && b.items.length < 10) { const used = new Set(b.items.map((i) => i.name)); const name = products.find((p) => !used.has(p)) || ""; b.items.push({ name, qty: b.items[b.items.length - 1]?.qty || "10", unit: unitOf(name) }); b.touched = true; }
      if (btn.dataset.act === "del" && b.items.length > 1) { b.items.splice(Number(btn.dataset.i), 1); b.touched = true; }
      redraw();
    });
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      read();
      if (problems(b).bad.length) { q$(".jb-bad", redraw(true))?.focus(); return; }
      remember(b);
      answered(n, `Set: ${b.items.length} item${b.items.length === 1 ? "" : "s"}, ${b.invite === "all" ? "all QA test vendors" : `${b.invite} QA vendor${b.invite === "1" ? "" : "s"}`}${b.title ? `, named "${b.title}"` : ""}`, repaint);
      summary(problems(b).warn);
    });
    if (showProblems) return;
    q$('[name="title"]', f)?.focus();
  }
  // 4 ─ the journey, then Run it
  function summary(warnings = []) {
    const b = open.b;
    const steps = journeySteps(b);
    const n = card(
      headRow(4, "Here is what spine.ai will do") +
        `<div class="ss-askcard-q">Happy with these steps? Press Run it and watch them happen.</div>` +
        `<ol class="jb-steps">${steps.map((s) => `<li>${h(s)}</li>`).join("")}</ol>` +
        `<div class="jb-sentence"><span>In one sentence</span>${h(sentence(b))}</div>` +
        (b.way === "pr" && open.mode !== "ui" ? `<div class="jb-note">Starting from a purchase request only works in the browser for now, so the API part is skipped.</div>` : "") +
        warnings.map((w) => `<div class="jb-note">${h(w)}</div>`).join("") +
        `<div class="jb-actions"><button type="button" class="jb-go jb-run">Run it →</button><button type="button" class="jb-mini" data-act="edit">Edit the details</button></div>`,
    );
    q$(".jb-run", n).addEventListener("click", () => {
      answered(n, "Run it");
      remember(b);
      const built = { text: b.text, sentence: sentence(b), ask: askFor(b), way: b.way, label: TYPES[b.type].label };
      const done = open.onRun;
      finish();
      done(built);
    });
    q$('[data-act="edit"]', n).addEventListener("click", () => { trim(n); form(); });
  }
  function journeySteps(b) {
    const t = TYPES[b.type];
    const out = ["Sign in as the buyer"];
    if (b.way === "pr") out.push("Open an open purchase request and start the event from its lines");
    out.push(`Create ${/^[aeiou]|^RF/i.test(t.label) ? "an" : "a"} ${t.label} event${b.way === "erfx" ? (ONE_ROUND.has(b.type) ? " from the eRFX project screen, no technical round" : " as an eRFX project") : b.way === "single" ? " (single stage)" : ""}${b.template !== DEFAULT_TPL ? ` with the "${b.template}" template` : ""}${b.title ? ` titled "${b.title}"` : ""}`);
    if (b.way !== "pr") out.push(`Add ${b.items.length} line item${b.items.length === 1 ? "" : "s"}: ${b.items.map(itemShort).join(", ")}`);
    if (b.type === "trfq" || b.type === "tauc" || b.type === "rfp") out.push("Set up the technical round");
    if (b.type !== "rfp") out.push(`Set up the ${b.type === "auction" || b.type === "tauc" ? "auction" : "pricing"} round`);
    out.push(b.invite === "all" ? "Invite the QA test vendors" : `Invite ${b.invite} QA vendor${b.invite === "1" ? "" : "s"}`);
    out.push(b.publish ? "Publish the event and read it back" : "Save it as a draft and read it back");
    if (b.bidders) out.push(b.bidders === 1 ? "1 vendor signs in and places a bid" : `${b.bidders} vendors sign in and place bids`);
    if (b.award) out.push("Award the best bid");
    if (b.po) out.push("Generate the PO for the awarded vendor");
    return out;
  }
  /** One plain sentence with every value — what the browser compiles into steps. */
  function sentence(b) {
    const t = TYPES[b.type];
    const items = itemsPhrase(b);
    return (
      `Create ${/^[aeiou]|^RF/i.test(t.words) ? "an" : "a"} ${t.words}` +
      (b.way === "pr" ? " from an open purchase request" : b.way === "single" ? " as a single-stage event" : ONE_ROUND.has(b.type) ? ` from the eRFX project screen (${TYPES[b.type].label} only, no technical round)` : "") +
      (b.template !== DEFAULT_TPL ? ` using the template "${b.template}"` : "") +
      (b.title ? ` titled "${b.title}"` : "") +
      (b.way === "pr" ? "" : ` with ${b.items.length} line item${b.items.length === 1 ? "" : "s"}: ${items}`) +
      `; invite ${b.invite === "all" ? "the QA test vendors" : `${b.invite} QA vendor${b.invite === "1" ? "" : "s"}`}` +
      (b.publish ? " and publish it" : " and keep it as a draft") +
      (b.bidders ? `; ${b.bidders} vendor${b.bidders === 1 ? " places a bid" : "s place bids"}` : "") +
      (b.award ? "; award the best bid" : "") +
      (b.po ? "; generate the PO for the awarded vendor" : "") +
      "."
    );
  }
  /** The API journey's ask (app.js runSelectedFeatures), or null when the API cannot do it (from a PR). */
  function askFor(b) {
    if (b.way === "pr") return null;
    const t = TYPES[b.type];
    const features = [t.feature];
    if (b.bidders) features.push("bids.place");
    if (b.award) features.push("award.proposal");
    const qty = b.items.map((i) => i.qty).join(",");
    return { features, label: t.label, lineItems: b.items.length, vendors: b.invite === "all" ? Math.max(1, b.bidders) : Math.max(Number(b.invite), b.bidders), vendorsNamed: b.invite !== "all", bidders: Math.max(1, b.bidders), qty, publish: b.publish };
  }

  /** Drop this card and every card after it (the reader went back). */
  function trim(node) {
    if (!open) return;
    const at = open.cards.indexOf(node);
    if (at < 0) return;
    for (const c of open.cards.splice(at)) { dropKeys(c); c.remove(); }
  }
  function finish() {
    if (!open) return;
    open.cards.forEach(dropKeys);
    open = null;
    S()?.repaint?.();
  }

  window.spineBuilder = {
    applies,
    /** Start the questions on the session screen; onRun(built) runs the journey. */
    open({ text, mode, guess, onRun }) {
      finish();
      open = { b: consistent(fromGuess(text, guess)), mode, cards: [], onRun };
      askStart();
      S()?.repaint?.();
      const mine = open;
      loadCatalog().then((cat) => {
        if (!cat || open !== mine) return;
        const b = mine.b;
        // Items the tester has not touched take the client's own products.
        if (!b.touched) { const names = productNames(cat); if (names.length) b.items = b.items.map((it, i) => { const name = names[i % names.length]; return { ...it, name, unit: it.unit || unitOf(name) }; }); }
        // The card on screen shows them: redraw it — or, when the tester is already typing in the
        // form, fill in what the catalogue adds without taking the form from under them.
        const last = mine.cards[mine.cards.length - 1];
        if (!last || last.classList.contains("answered")) return;
        if (last.dataset.kind === "form" && last.contains(document.activeElement)) return refreshForm(last, cat);
        if (last.dataset.kind === "start") { trim(last); askStart(); }
        else if (last.dataset.kind === "values") { trim(last); askValues(); }
        else if (last.dataset.kind === "form") { trim(last); form(); }
      });
    },
    cancel: finish,
    get active() { return !!open; },
  };
})();
