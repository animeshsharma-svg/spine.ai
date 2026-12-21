/**
 * REGRESSION SUITE (#/regression) — every test case the platform holds, module by module in the order a buyer
 * walks the product, each in plain words, each connected to the event it starts from.
 *
 *   The left card is the suite: modules → features → cases (UI and API side by side), with a search and filters.
 *   The right card is your run: what is ticked, where on the flow (Draft → Publish → Bid → Evaluate → Award → PO)
 *   it sits, the set-up events it rests on, what cannot run yet, a time estimate, and the Run button. A run goes
 *   through the sheet runner (one browser; each case builds its own start state), and ends with the tally, the
 *   report and the Bugs page for that run, with every bug in plain words.
 *
 *   TICKING FOLLOWS THE FLOW. A case rests on a start state (a live RFQ, two bids, a closed event…); the set-up
 *   nodes for those states form a chain. Ticking a case ticks its chain and nothing else — a case that does not
 *   depend on it is never pulled in. Unticking a set-up node unticks everything resting on it. A set-up node left
 *   with nothing resting on it drops out by itself.
 *
 * Data: GET /api/regression (the suite), GET /api/regression/case?key=, POST /api/regression/run (SSE),
 *       POST /api/regression/rebuild, GET /api/findings (the run's bugs, plain). Loaded after app.js.
 */
(function () {
  "use strict";
  const q = (s, el = document) => el.querySelector(s);
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const fmt = (n) => Number(n || 0).toLocaleString("en-US");
  const root = () => q("#rg-root");
  const plural = (n, w) => `${fmt(n)} ${w}${n === 1 ? "" : "s"}`;

  const PRI_WORD = { P0: "Critical", P1: "High", P2: "Medium", P3: "Low" };
  const RUN = {
    now: ["Runs now", "ok", "The automation has every step; it runs as written."],
    partly: ["Runs, part checked", "warn", "It runs; one part of the case has no step yet, so it comes back “Partly checked”."],
    compile: ["Compiles at run time", "", "No stored plan yet: the run turns the steps into browser actions first (20–60 s)."],
    "needs-step": ["Needs a step", "warn", "A step of this case has no automation yet; it comes back “Not run”."],
    later: ["Automate later", "", "Written to be automated later; it comes back “Not run”."],
    manual: ["Manual", "", "Written for a person to do; it comes back “Not run”."],
    spec: ["Not in the product yet", "", "A specification for a roadmap feature; nothing to run against."],
  };
  const CANT = new Set(["needs-step", "later", "manual", "spec"]);
  const MIN = { ui: 4, api: 0.5 };

  const S = {
    suite: null, cases: [], byKey: new Map(), byModule: new Map(), byFeature: new Map(), setup: new Map(),
    picked: new Set(), pinned: new Set(), open: new Set(), openF: new Set(),
    q: "", f: { layer: "", pri: "", run: "", stage: "" }, depth: "all",
    mode: (() => { try { const m = localStorage.getItem("rg.mode"); return ["both", "api", "ui"].includes(m) ? m : "both"; } catch { return "both"; } })(),
    run: null, drawer: null, err: null, loading: false, rebuilding: false,
    flow: null, flowNote: "",
    chat: null, chatDraft: "",
    // the feature packs (API automations): the one picked runs on its own company
    packs: [], pack: null,
  };

  const clientId = () => { const n = Number(q("#client")?.value); return n > 0 ? n : 198678; };

  // ── load ─────────────────────────────────────────────────────────────────
  async function load(force) {
    if (!root()) return;
    if (S.suite && !force) { render(); rejoin(); return; }
    S.loading = true; S.err = null; render();
    try {
      const r = await fetch("/api/regression", { cache: "no-store" });
      if (!r.ok) throw new Error(`the suite did not load (${r.status})`);
      const j = await r.json();
      const cols = j.columns;
      S.cases = j.rows.map((row) => { const o = {}; cols.forEach((k, i) => { o[k] = row[i]; }); return o; });
      S.byKey = new Map(S.cases.map((c) => [c.key, c]));
      S.byModule = new Map(); S.byFeature = new Map();
      for (const c of S.cases) {
        if (!S.byModule.has(c.module)) S.byModule.set(c.module, []);
        S.byModule.get(c.module).push(c);
        const fk = `${c.module}|${c.feature}`;
        if (!S.byFeature.has(fk)) S.byFeature.set(fk, []);
        S.byFeature.get(fk).push(c);
      }
      S.setup = new Map(j.setup.map((n) => [n.id, n]));
      S.packs = j.packs || [];
      if (S.pack) S.pack = S.packs.find((p) => p.id === S.pack.id) || null;
      S.suite = j;
      // keep yesterday's ticks on this computer
      try { const kept = JSON.parse(localStorage.getItem("rg.picked") || "[]"); for (const k of kept) if (S.byKey.has(k) || S.setup.has(k)) S.picked.add(k); } catch {}
      // the pack picked yesterday stays picked (its run goes to its own company)
      try { const pk = localStorage.getItem("rg.pack"); if (pk && !S.pack) S.pack = S.packs.find((p) => p.id === pk) || null; } catch {}
      sweep();
    } catch (e) { S.err = e.message; }
    S.loading = false;
    render();
    rejoin();
  }

  /**
   * A RUN STILL GOING WHEN THE PAGE OPENS (13 Dec): a reload used to lose the live view. The server keeps the run's
   * events (GET /api/regression/live); they are read back through the same onRunEvent, then followed every 1.5 s.
   */
  let following = false;
  async function rejoin() {
    if (following || (S.run && !S.run.done)) return;
    let j;
    try { const r = await fetch("/api/regression/live", { cache: "no-store" }); if (!r.ok) return; j = await r.json(); } catch { return; }
    if (!j.active || j.done) return;
    following = true;
    S.run = { lines: [], results: [], tally: {}, current: "", total: 0, doneCount: 0, done: false, error: null, bugs: [], plainBugs: [], block: "", blocks: [], asks: [], cases: [], rejoined: true, keys: Array.isArray(j.keys) ? j.keys : [], since: Date.now() };
    S.runView = true;
    let seen = 0;
    const take = (k) => { for (const e of k.events || []) onRunEvent(e.type || "line", e); seen = k.total ?? seen; if (k.frame) onRunEvent("frame", { frame: k.frame }); if (k.side?.frame || k.side?.label) onRunEvent("frame", { pane: "side", ...k.side }); };
    take(j);
    render();
    while (following) {
      await new Promise((res) => setTimeout(res, 1500));
      try {
        const r = await fetch(`/api/regression/live?since=${seen}`, { cache: "no-store" });
        const k = await r.json();
        take(k);
        if (!k.active || k.done) { S.run.done = true; S.run.current = ""; following = false; render(); }
      } catch { /* the server is restarting: try again */ }
    }
  }

  // ── the chain ────────────────────────────────────────────────────────────
  const chain = (needs) => { const out = []; let n = needs; while (n && S.setup.has(n) && !out.includes(n)) { out.push(n); n = S.setup.get(n).needs; } return out; };
  function tick(key) {
    let c = S.byKey.get(key);
    while (c) { S.picked.add(c.key); for (const n of chain(c.needs)) S.picked.add(n); c = c.prev ? S.byKey.get(c.prev) : null; }
  }
  function untick(key) {
    S.picked.delete(key);
    // the parts that continue from it cannot stand without it
    for (let grew = true; grew;) { grew = false; for (const k of [...S.picked]) { const c = S.byKey.get(k); if (c?.prev && !S.picked.has(c.prev)) { S.picked.delete(k); grew = true; } } }
    sweep();
  }
  function tickSetup(id) { S.pinned.add(id); S.picked.add(id); for (const n of chain(S.setup.get(id)?.needs)) S.picked.add(n); }
  function untickSetup(id) {
    // the node and every node built from it; then every case resting on any of them
    const under = new Set([id]);
    let grew = true;
    while (grew) { grew = false; for (const n of S.setup.values()) if (n.needs && under.has(n.needs) && !under.has(n.id)) { under.add(n.id); grew = true; } }
    for (const k of [...S.picked]) {
      if (under.has(k)) { S.picked.delete(k); S.pinned.delete(k); continue; }
      const c = S.byKey.get(k);
      if (c && chain(c.needs).some((n) => under.has(n))) S.picked.delete(k);
    }
    sweep();
  }
  /** a set-up node stays while something ticked rests on it, or it was ticked itself */
  function sweep() {
    const need = new Set();
    for (const p of S.pinned) { need.add(p); for (const n of chain(S.setup.get(p)?.needs)) need.add(n); }
    for (const k of S.picked) { const c = S.byKey.get(k); if (c) for (const n of chain(c.needs)) need.add(n); }
    for (const k of [...S.picked]) if (k.startsWith("SETUP:") && !need.has(k)) S.picked.delete(k);
    try { localStorage.setItem("rg.picked", JSON.stringify([...S.picked])); } catch {}
  }
  const pickedCases = () => [...S.picked].filter((k) => !k.startsWith("SETUP:")).map((k) => S.byKey.get(k)).filter(Boolean);
  const pickedSetup = () => [...S.picked].filter((k) => k.startsWith("SETUP:")).map((k) => S.setup.get(k)).filter(Boolean);
  /** the set-up events a run builds through the screens: the ones ticked by hand and the ones a ticked case rests on
   *  DIRECTLY (the rest of the chain is the flow, shown, not run: the runner builds each case's own start state by API) */
  const runSetup = () => { const direct = new Set(S.pinned); for (const c of pickedCases()) if (c.needs) direct.add(c.needs); return [...direct].map((k) => S.setup.get(k)).filter((n) => n && n.caseId); };

  // ── filters ──────────────────────────────────────────────────────────────
  function matches(c) {
    const f = S.f;
    if (f.layer && c.layer !== f.layer) return false;
    if (f.pri && c.priority !== f.pri) return false;
    if (f.run && (f.run === "cant" ? !CANT.has(c.runnable) : c.runnable !== f.run)) return false;
    if (f.stage !== "" && String(c.stage) !== f.stage) return false;
    if (S.q) { const t = S.q.toLowerCase(); if (!(c.title.toLowerCase().includes(t) || c.id.toLowerCase().includes(t) || (c.state || "").includes(t))) return false; }
    return true;
  }
  const depthOk = (c) => S.depth === "all" || (S.depth === "p0p1" ? /^P[01]$/.test(c.priority) : c.priority === "P0");
  const stageWord = (i) => (i < 0 ? "no event" : S.suite.stages[i]);

  // ── render ───────────────────────────────────────────────────────────────
  function render() {
    const el = root();
    if (!el) return;
    if (S.loading && !S.suite) { el.innerHTML = `<div class="pl-card pl-list"><p class="pl-msg">Reading the suite…</p></div>`; return; }
    if (S.err && !S.suite) { el.innerHTML = `<div class="pl-card pl-list"><p class="pl-msg">${h(S.err)} · <button type="button" data-act="retry">Retry</button></p></div>`; wire(el); return; }
    const picked = pickedCases();
    // THE RUN, SIDE BY SIDE (Aanya, 13 Dec): steps on the left, the browser on the right — like a Home session
    if (S.run && S.runView) { el.classList.add("rg-running"); el.innerHTML = runViewHtml(S.run); wireRunView(el); return; }
    el.classList.remove("rg-running");
    el.innerHTML = `${listHtml()}${panelHtml(picked)}${S.drawer ? drawerHtml() : ""}${S.flow ? flowHtml() : ""}`;
    const ctx = q("#rg-ctx");
    if (ctx) ctx.innerHTML = `<span class="rg-ctx">The regression suite: ${fmt(S.suite.counts.total)} cases · ${fmt(S.suite.counts.ui)} UI · ${fmt(S.suite.counts.api)} API${S.suite.counts.split ? ` · ${fmt(S.suite.counts.split)} long flows cut into one case per stage` : ""} · <button type="button" class="pl-link" data-act="rebuild"${S.rebuilding ? " disabled" : ""}>${S.rebuilding ? "Reading the stores…" : "Read the stores again"}</button></span>`;
    wire(el);
  }

  function listHtml() {
    const s = S.suite;
    const searching = !!S.q;
    const parts = [];
    // the feature packs: one click ticks everything the feature needs; it runs on the pack's own company
    if (S.packs.length) parts.push(
      `<div class="rg-packs"><p class="rg-packs-t">Feature packs <span class="rg-muted">— API automations of one feature, end to end; click one and press Run</span></p><div class="rg-packrow">${S.packs.map((p) => `<button type="button" class="rg-packbtn${S.pack && S.pack.id === p.id ? " is-on" : ""}" data-pack="${h(p.id)}" title="${h(p.what)}"><b>${h(p.label)}</b><span>${fmt(p.keys.length)} automations · ${h(p.companyName)}${p.also ? ` + ${h(p.also)}` : ""} · about ${fmt(p.minutes)} min</span></button>`).join("")}</div>${S.pack ? `<p class="rg-packwhat">${h(S.pack.what)}</p>` : ""}</div>`,
    );
    if (S.pack && S.run) parts.push(liveHtml());
    // the set-up chain, first: what the other cases start from
    const nodes = [...S.setup.values()].filter((n) => n.count > 0 || n.caseId);
    const onSet = nodes.filter((n) => S.picked.has(n.id)).length;
    const openSet = S.open.has("SETUP");
    parts.push(
      `<div class="pl-group rg-setup${openSet ? " open" : ""}" data-group="SETUP">` +
        `<div class="pl-ghead" data-toggle="SETUP"><span class="pl-gnum">00</span><span class="pl-gname">Set-up events the other cases start from <span class="rg-muted">— the chain Draft → Live → Bid → Closed → Awarded</span></span>` +
        `<span class="pl-gcount${onSet ? " some" : ""}">${onSet}/${nodes.length}</span><button type="button" class="pl-gtoggle" data-toggle="SETUP" aria-expanded="${openSet}">${icon("chevron-down")}</button></div>` +
        (openSet ? `<div class="pl-frows">${nodes.map((n) => `<div class="pl-frow rg-node"><label class="pl-flabel"><input type="checkbox" class="pl-cb" data-setup="${h(n.id)}"${S.picked.has(n.id) ? " checked" : ""} /><span class="pl-fname">${h(n.label)}</span></label><span class="rg-needs">${n.needs ? `← needs: ${h(S.setup.get(n.needs)?.label || n.needs)}` : "starts from nothing"}</span><span class="pl-tag">${h(stageWord(n.stage))}</span>${n.caseId ? `<span class="pl-tag cov" title="Built through the screens by this case">${h(n.caseId)}</span>` : `<span class="pl-tag" title="Built by API before each case that rests on it">built by API</span>`}<span class="pl-fn">${fmt(n.count)} rest on it</span></div>`).join("")}</div>` : "") +
      `</div>`,
    );
    for (const m of s.modules) {
      const all = S.byModule.get(m.id) || [];
      const vis = all.filter(matches);
      if (searching && !vis.length) continue;
      const on = vis.filter((c) => S.picked.has(c.key)).length;
      const open = searching ? true : S.open.has(m.id);
      const rows = open ? m.features.map((f) => {
        const fall = S.byFeature.get(`${m.id}|${f.id}`) || [];
        const fvis = fall.filter(matches);
        if (searching && !fvis.length) return "";
        const fon = fvis.filter((c) => S.picked.has(c.key)).length;
        const fopen = searching ? true : S.openF.has(`${m.id}|${f.id}`);
        const cases = fopen ? fvis.slice(0, 400).map(caseHtml).join("") + (fvis.length > 400 ? `<p class="pl-msg">${fmt(fvis.length - 400)} more — narrow the search to see them.</p>` : "") : "";
        return `<div class="rg-feat${fopen ? " open" : ""}"><div class="pl-frow${fvis.length ? "" : " is-off"}"><label class="pl-flabel"><input type="checkbox" class="pl-cb" data-feat="${h(m.id)}|${h(f.id)}"${fon && fon === fvis.filter(depthOk).length ? " checked" : ""}${fvis.length ? "" : " disabled"} /></label>` +
          `<button type="button" class="rg-fname" data-ftoggle="${h(m.id)}|${h(f.id)}" title="${h(f.what || f.label)}">${h(f.label)}${icon("chevron-down")}</button>` +
          `<span class="pl-gcount${fon ? " some" : ""}">${fon}/${fvis.length}</span></div>${cases ? `<div class="rg-cases">${cases}</div>` : ""}</div>`;
      }).join("") : "";
      parts.push(
        `<div class="pl-group${open ? " open" : ""}" data-group="${h(m.id)}">` +
          `<div class="pl-ghead" data-toggle="${h(m.id)}"><input type="checkbox" class="pl-cb pl-gcb" data-mod="${h(m.id)}"${on && on === vis.filter(depthOk).length ? " checked" : ""}${vis.length ? "" : " disabled"} aria-label="Select every case in ${h(m.label)}" />` +
          `<span class="pl-gnum">${m.step ? String(m.step).padStart(2, "0") : "–"}</span><span class="pl-gname">${h(m.label)}</span>` +
          `<span class="pl-gcount${on ? " some" : ""}">${on}/${fmt(vis.length)}</span><button type="button" class="pl-gtoggle" data-toggle="${h(m.id)}" aria-expanded="${open}">${icon("chevron-down")}</button></div>` +
          (open ? `<div class="pl-frows">${rows}</div>` : "") +
        `</div>`,
      );
    }
    const f = S.f;
    const seg = (name, opts) => `<span class="pl-seg rg-seg">${opts.map(([v, l]) => `<label><input type="radio" name="rg-${name}" value="${h(v)}"${f[name] === v ? " checked" : ""} /><span>${h(l)}</span></label>`).join("")}</span>`;
    return (
      `<div class="pl-card pl-list rg-list">` +
        chatHtml() +
        `<div class="rg-buildbar"><button type="button" class="pl-run rg-build" data-act="flow">+ Build your own flow</button><span class="rg-muted">PR → event → bids → award → PO, with your own numbers</span></div>` +
        (S.flowNote ? `<p class="rg-flownote">${h(S.flowNote)}</p>` : "") +
        `<div class="pl-search">${icon("search")}<label class="sr-only" for="rg-q">Search cases</label><input type="search" id="rg-q" placeholder="Search ${fmt(s.counts.total)} cases by words or id" autocomplete="off" spellcheck="false" value="${h(S.q)}" /></div>` +
        `<div class="rg-filters">${seg("layer", [["", "UI + API"], ["ui", "UI"], ["api", "API"]])}${seg("pri", [["", "Any priority"], ["P0", "Critical"], ["P1", "High"], ["P2", "Medium"], ["P3", "Low"]])}${seg("run", [["", "Any"], ["now", "Runs now"], ["partly", "Part checked"], ["compile", "Compiles"], ["cant", "Can't run yet"]])}</div>` +
        `<div class="pl-groups">${parts.join("")}</div>` +
      `</div>`
    );
  }

  function caseHtml(c) {
    const [label, cls, why] = RUN[c.runnable] || RUN.compile;
    const from = c.prev ? `continues from part ${c.part.n - 1} (${h(S.byKey.get(c.prev)?.part?.what || "")})` : c.needs && S.setup.get(c.needs) ? S.setup.get(c.needs).label : "";
    return (
      `<div class="rg-case${S.picked.has(c.key) ? " is-on" : ""}${c.part ? ` rg-part${c.part.n === 1 ? " rg-part-first" : ""}${c.part.n === c.part.of ? " rg-part-last" : ""}` : ""}">` +
        `<input type="checkbox" class="pl-cb" data-key="${h(c.key)}"${S.picked.has(c.key) ? " checked" : ""} aria-label="Tick ${h(c.id)}" />` +
        `<code class="rg-id">${h(c.id)}</code>${c.part ? `<span class="rg-partn" title="One stage of a longer flow: the parts run in order, each continuing from the one before">${c.part.n} of ${c.part.of}</span>` : ""}` +
        `<button type="button" class="rg-title" data-open="${h(c.key)}">${h(c.title)}</button>` +
        `<span class="rg-pills"><span class="rg-pill ${c.layer}">${c.layer.toUpperCase()}</span><span class="rg-pill p${c.priority.slice(1)}" title="${h(PRI_WORD[c.priority])}">${h(c.priority)}</span>${c.kind !== "Positive" ? `<span class="rg-pill kind">${h(c.kind)}</span>` : ""}<span class="rg-pill stage">${h(stageWord(c.stage))}</span><span class="pl-tag ${cls}" title="${h(why)}">${h(label)}</span></span>` +
        (from ? `<span class="rg-from" title="${c.prev ? "Ticking this part ticks the parts before it" : "The event this case starts from; ticking the case ticks it too"}">${c.prev ? from : `starts from: ${h(from)}`}</span>` : "") +
      `</div>`
    );
  }

  /** the stages a built flow (FLOW-…) goes through in its one browser: it is one case, so the track shows its span */
  function flowSpan(c) {
    if (!/^FLOW-/i.test(c.id)) return [];
    const t = `${c.title}`.toLowerCase(), out = [0, 1];
    if (/\bbids?\b/.test(t) && !/\b0 bids\b/.test(t)) out.push(2);
    if (/award/.test(t)) out.push(3, 4);
    if (/\bpo\b/.test(t)) out.push(5);
    return out;
  }
  /** minutes a case takes: a built flow waits for bidding (10 min) and evaluation (10 min) to close before it awards */
  function caseMins(c) {
    if (c.layer === "api") return MIN.api;
    const sp = flowSpan(c);
    return sp.length ? 6 + (sp.includes(2) ? 4 : 0) + (sp.includes(4) ? 20 : 0) + (sp.includes(5) ? 4 : 0) : MIN.ui;
  }
  /** A pack run, live: every automation of the pack in the flow's order, its verdict, and its steps in words. */
  function liveHtml() {
    const R = S.run;
    const by = R.byId || {};
    const rows = S.pack.keys.map((k) => {
      const c = S.byKey.get(k);
      const r = by[k];
      const running = !r && R.current && R.current.includes(k);
      const st = r ? r.status : running ? "Running" : "Waiting";
      const open = R.openSteps && R.openSteps.has(k);
      const steps = r && r.steps && r.steps.length ? `<ol class="rg-lsteps">${r.steps.map((s) => `<li><b>${h(s.title)}</b><span class="rg-lsent">${h(s.sent)}</span><span class="rg-lback">Came back: ${h(s.cameBack)}${s.appSaid ? ` ${h(s.appSaid)}` : ""}</span>${s.checks && s.checks.length ? `<ul class="rg-lchecks">${s.checks.map((k2) => `<li class="${k2.ok === false ? "bad" : k2.ok ? "ok" : "na"}">${k2.ok === false ? "✗" : k2.ok ? "✓" : "?"} ${h(k2.text)}${k2.actual ? ` <i>— ${h(k2.actual)}</i>` : ""}</li>`).join("")}</ul>` : ""}</li>`).join("")}</ol>` : "";
      return `<li class="rg-lrow st-${st.replace(/[^a-z]/gi, "").toLowerCase()}${open ? " open" : ""}"><span class="rg-pill t-${st.replace(/[^a-z]/gi, "").toLowerCase()}">${h(st)}</span><code class="rg-id">${h(k)}</code><button type="button" class="rg-ltitle" data-lsteps="${h(k)}"${r ? "" : " disabled"}>${h(c ? c.title : k)}</button>${r ? `<span class="rg-lwhy">${h(r.why)}</span>` : ""}${open ? steps : ""}</li>`;
    }).join("");
    const t = R.tally || {};
    const pills = ["Pass", "Fail", "Partly checked", "Couldn't tell", "Not run"].filter((k) => t[k]).map((k) => `<span class="rg-pill t-${k.replace(/[^a-z]/gi, "").toLowerCase()}">${t[k]} ${h(k)}</span>`).join("");
    return `<div class="rg-live rg-pack-live"><div class="rg-lhead"><b>${R.done ? "Last run" : "Running"} — ${h(S.pack.label)}</b> <span class="rg-muted">on ${h(S.pack.companyName)}${S.pack.also ? ` (control on ${h(S.pack.also)})` : ""}</span>${pills ? `<span class="rg-tally">${pills}</span>` : ""}${R.done && R.run ? `<a class="pl-link" href="${h(R.bugsLink)}">${icon("bug")} Bugs (${(R.bugs || []).length})</a><a class="pl-link" href="${h(R.report)}" target="_blank" rel="noopener">${icon("file-text")} Report</a>` : ""}</div>${R.current && !R.done ? `<p class="rg-cur">${icon("loader")} ${h(R.current)}</p>` : ""}${R.lines.length && !R.done ? `<ul class="rg-lines">${R.lines.slice(-3).map((l) => `<li>${h(l)}</li>`).join("")}</ul>` : ""}<ol class="rg-lrows">${rows}</ol>${R.plainBugs && R.plainBugs.length ? `<p class="pl-t rg-t2">Bugs, in plain words</p><ul class="rg-bugs">${R.plainBugs.map((b) => `<li><b>${h(b.title)}</b><span>${h(b.summary)}</span></li>`).join("")}</ul>` : ""}</div>`;
  }

  function pickPack(id) {
    const p = S.packs.find((x) => x.id === id);
    if (!p || (S.pack && S.pack.id === id)) { S.pack = null; S.picked.clear(); S.pinned.clear(); try { localStorage.removeItem("rg.pack"); } catch {} sweep(); return; }
    S.pack = p; S.picked.clear(); S.pinned.clear();
    try { localStorage.setItem("rg.pack", p.id); } catch {}
    for (const k of p.keys) if (S.byKey.has(k)) S.picked.add(k);
    S.open.add("packs"); S.openF.add(`packs|packs.${p.id}`);
    const sel = q("#client");
    if (sel && [...sel.options].some((o) => String(o.value) === String(p.companyId))) { sel.value = String(p.companyId); sel.dispatchEvent(new Event("change")); }
    sweep();
  }

  function panelHtml(picked) {
    const s = S.suite;
    const mods = new Set(picked.map((c) => c.module));
    const byStage = s.stages.map((_, i) => picked.filter((c) => c.stage === i).length);
    const span = new Set(picked.flatMap(flowSpan));
    const noEvent = picked.filter((c) => c.stage < 0).length;
    const ui = picked.filter((c) => c.layer === "ui").length, api = picked.length - ui;
    const cant = picked.filter((c) => CANT.has(c.runnable));
    const setups = pickedSetup();
    const setupCases = runSetup().length;
    const mins = picked.reduce((m, c) => m + caseMins(c), 0) + setupCases * MIN.ui;
    const est = mins < 60 ? `about ${Math.max(1, Math.round(mins))} min` : `about ${Math.floor(mins / 60)} h ${Math.round(mins % 60)} min`;
    const R = S.run;
    const far = byStage.reduce((m, n, i) => (n || span.has(i) ? i : m), -1);
    return (
      `<aside class="pl-card pl-panel rg-panel" aria-labelledby="rg-run-title">` +
        `<section class="pl-sec pl-summary"><div class="pl-panel-head"><h2 class="pl-k" id="rg-run-title">Your run</h2><span class="pl-head-acts">${picked.length ? `<button type="button" class="pl-link" data-act="clear">Clear</button>` : ""}</span></div>` +
          `<div class="pl-big"><span class="pl-big-n">${fmt(picked.length)}</span><span class="pl-big-c">${S.pack ? `automations of “${h(S.pack.label)}” — runs on ${h(S.pack.companyName)}${S.pack.also ? ` and ${h(S.pack.also)}` : ""}, whatever client is picked above` : `cases from ${plural(mods.size, "module")}${setups.length ? ` · ${plural(setups.length, "set-up event")} pulled in` : ""}`}</span></div>` +
          `<ol class="pl-track">${s.stages.map((st, i) => `<li class="${byStage[i] || span.has(i) ? "is-done" : ""}${i === far ? " is-far" : ""}"><span class="pl-dot"></span><span class="pl-stop">${h(st)}</span><span class="rg-stopn">${byStage[i] ? fmt(byStage[i]) : ""}</span></li>`).join("")}</ol>` +
          (noEvent ? `<p class="pl-aside rg-aside">${fmt(noEvent)} of them need no event (set-up and admin work).</p>` : "") +
          (span.size ? `<p class="pl-aside rg-aside">A built journey is one case: it goes ${[...span].sort().map((i) => s.stages[i]).join(" → ")} in one browser, on the same event.</p>` : "") +
        `</section>` +
        `<section class="pl-sec"><p class="pl-t">What is in it</p><div class="rg-kv"><span>UI cases</span><b>${fmt(ui)}</b><span>API cases</span><b>${fmt(api)}</b><span>Time to run</span><b>${picked.length ? est : "—"}</b></div>` +
          (setups.length ? `<p class="pl-t rg-t2">Set-up events it rests on</p><ul class="rg-setups">${setups.map((n) => `<li><span>${h(n.label)}</span>${n.caseId ? `<code>${h(n.caseId)}</code>` : `<span class="rg-muted">built by API</span>`}<button type="button" class="pl-link" data-unsetup="${h(n.id)}" title="Untick it and everything resting on it">untick</button></li>`).join("")}</ul>` : "") +
          (cant.length ? `<p class="pl-aside rg-aside">${fmt(cant.length)} of the ticked cases cannot run yet (${Object.entries(cant.reduce((o, c) => ((o[c.runnable] = (o[c.runnable] || 0) + 1), o), {})).map(([k, n]) => `${n} ${RUN[k][0].toLowerCase()}`).join(", ")}); they come back “Not run” with the reason.</p>` : "") +
        `</section>` +
        `<section class="pl-sec"><p class="pl-t">Tick helpers use</p><span class="pl-seg">${[["all", "Every case"], ["p0p1", "Critical + High"], ["p0", "Critical only"]].map(([v, l]) => `<label><input type="radio" name="rg-depth" value="${v}"${S.depth === v ? " checked" : ""} /><span>${h(l)}</span></label>`).join("")}</span><p class="pl-aside rg-aside">Ticking a module or a feature ticks its cases of this depth; a ticked case always brings the set-up events it rests on, and never a case it does not depend on.</p></section>` +
        (R ? runHtml(R) : "") +
        // RUN API, BROWSER OR BOTH (Aanya, 14 Dec: "regression suite must be able to run api automation, ui automation, and both")
        `<div class="pl-foot rg-foot"><span class="pl-seg rg-mode" role="radiogroup" aria-label="What to run">${[["both", `Both (${fmt(picked.length)})`], ["api", `API only (${fmt(api)})`], ["ui", `Browser only (${fmt(ui)})`]].map(([v, l]) => `<label><input type="radio" name="rg-mode" value="${v}"${(S.mode || "both") === v ? " checked" : ""}${R && !R.done ? " disabled" : ""}><span>${l}</span></label>`).join("")}</span>` +
          `<button type="button" class="pl-run" data-act="run"${!modePicked(picked).length || (R && !R.done) ? " disabled" : ""}>${R && !R.done ? "Running…" : S.pack ? `Run “${h(S.pack.label)}” (${fmt(picked.length)})` : `Run ${fmt(modePicked(picked).length)} ${S.mode === "api" ? "API " : S.mode === "ui" ? "browser " : ""}case${modePicked(picked).length === 1 ? "" : "s"}${setupCases && S.mode !== "api" ? ` + ${setupCases} set-up` : ""}`}</button></div>` +
        // EXPORT FOR CI/CD (16 Dec): the picked API cases as a Postman collection + environment
        `<div class="rg-extra"><button type="button" class="rg-xbtn" data-act="export-postman"${api ? "" : " disabled"} title="The picked API cases as a Postman collection and its environment, for Newman in CI/CD">Export API collection (Postman) · ${fmt(api)}</button>` +
          `</div>` +
        (S.extraNote ? `<p class="rg-xnote">${S.extraNote}</p>` : "") +
      `</aside>`
    );
  }



  /** EXPORT THIS API RUN (Aanya, 15 Dec: "give export button here as well"): a saved run → Postman collection +
   *  environment from its record (GET /api/postman-export, as the session's Requests tab); still running → the requests so far, as JSON */
  function runExportBtn(R) {
    const saved = (R.apiRunIds || []).length > 0;
    const n = (R.reqs || []).length;
    return `<button type="button" class="rg-xbtn rg-rv-export" data-act="export-run"${saved || n ? "" : " disabled"} title="${saved ? "This run's requests as a Postman collection and its environment" : "The requests made so far, as JSON (Postman export once the run is saved)"}">${icon("download")} ${saved ? "Export to Postman" : "Export requests"}</button>`;
  }
  async function exportRun() {
    const R = S.run; if (!R) return;
    const day = new Date().toISOString().slice(0, 10);
    const save = (obj, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
    const ids = [...new Set(R.apiRunIds || [])];
    if (!ids.length) {
      const reqs = R.reqs || [];
      if (!reqs.length) return;
      save({ exportedAt: new Date().toISOString(), run: R.run || null, finished: !!R.done, requests: reqs }, `spine-api-run-${day}.json`);
      R.exportNote = `Saved ${fmt(reqs.length)} request${reqs.length === 1 ? "" : "s"} as JSON${R.done ? "" : " (the run is still going — the Postman export comes once it is saved)"}.`;
      render(); return;
    }
    R.exportNote = "Building the Postman collection…"; render();
    const done = [];
    for (const id of ids) {
      const r = await fetch(`/api/postman-export?run=${encodeURIComponent(id)}`, { cache: "no-store" });
      const d = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
      if (!r.ok || !d.collection) { R.exportNote = `The export did not work: ${d.error || `HTTP ${r.status}`}`; render(); return; }
      save(d.collection, `${d.slug}.postman_collection.json`);
      await new Promise((ok) => setTimeout(ok, 400));
      save(d.environment, `${d.slug}.postman_environment.json`);
      done.push(d.name);
    }
    R.exportNote = `Saved ${done.length === 1 ? `"${done[0]}"` : `${done.length} runs`} as a Postman collection + environment, in your downloads. Fill the environment's keys, phone and codes, then Run collection.`;
    render();
  }
  /** EXPORT API COLLECTION: the picked API cases → a Postman collection + environment file (the developers' CI runs these with Newman) */
  async function exportPostman() {
    const api = pickedCases().filter((c) => c.layer === "api");
    if (!api.length) return;
    S.extraNote = `Building the Postman collection for ${fmt(api.length)} API case${api.length === 1 ? "" : "s"}…`; render();
    const titles = Object.fromEntries(api.map((c) => [c.id, c.title]));
    const r = await fetch("/api/export/postman", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: api.map((c) => c.id), titles }) }).then((x) => x.json()).catch(() => null);
    if (!r || !r.collection) { S.extraNote = "The export did not come back — is the spine server still running?"; render(); return; }
    const day = new Date().toISOString().slice(0, 10);
    const save = (obj, name) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); };
    save(r.collection, `spine-api-${day}.postman_collection.json`);
    setTimeout(() => save(r.environment, `spine-api-${day}.postman_environment.json`), 400);
    const sk = r.skipped || [];
    S.extraNote = `Saved 2 files: the collection (${fmt(r.exported)} API case${r.exported === 1 ? "" : "s"}, each with its checks) and the environment (${fmt((r.variables || []).length)} start-state variables to fill; phone and OTP stay empty for CI's secret store).` +
      (sk.length ? ` ${fmt(sk.length)} picked case${sk.length === 1 ? "" : "s"} could not be exported yet: ${h(sk.slice(0, 3).map((x) => x.id).join(", "))}${sk.length > 3 ? "…" : ""} — ${h(sk[0].why)}.` : "");
    render();
  }



  /** The run's question, one at a time: a choice or the tester's own words. The run goes on while it is open. */
  function askHtml(a, n) {
    return (
      `<div class="rg-ask" role="group" aria-label="A question from the run"><p class="rg-q">${h(a.text)}</p><p class="rg-muted">${h(a.why)}</p>` +
        (a.free ? `<form class="rg-askform" data-askform="${h(a.id)}"><input type="text" placeholder="${h(a.free)}" aria-label="Your answer" autocomplete="off"><button type="submit" class="pl-run rg-small">Answer</button></form>` : "") +
        `<div class="rg-acts">${a.options.map((o) => `<button type="button" class="${o.value === "out" ? "pl-link" : "pl-run rg-small"}" data-ask="${h(a.id)}" data-v="${h(o.value)}">${h(o.label)}</button>`).join("")}${n > 1 ? `<span class="rg-muted">${n - 1} more after this</span>` : ""}</div>` +
      `</div>`
    );
  }
  async function answerAsk(id, value) {
    const R = S.run; if (!R) return;
    const a = R.asks.find((x) => x.id === id);
    R.asks = R.asks.filter((x) => x.id !== id);
    render();
    // a browser step's own question (do_on_screen it cannot do): answered to the run's explorer — a button is an
    // option, typed words are the tester's steps
    if (a && a.tester) {
      const isOption = a.options.some((o) => o.value === value);
      await fetch("/api/explore/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ runId: a.runId, n: a.n, ...(isOption ? { option: value } : { text: value }) }) }).catch(() => {});
      return;
    }
    await fetch("/api/regression/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ask: id, value }) }).catch(() => {});
  }
  // WHAT THE RUN IS DOING AND WHY IT TAKES LONG (Aanya, 15 Dec: "show a loading spinner and a valid reason"):
  // the server's browser slot says "logging in", "step 3/9 — publish event"…; busy.js turns that into words + a reason.
  let srvNow = null;
  /** One request row: method, path, status, time, and the step it belongs to. */
  function reqRow(q) {
    const ok = q.pass === true || (q.pass == null && q.status >= 200 && q.status < 300);
    const bad = q.pass === false || (q.status != null && q.status >= 400);
    return `<li class="rg-req${bad ? " bad" : ok ? " ok" : ""}"><span class="rg-req-dot" aria-hidden="true"></span><span class="rg-req-m">${h(q.method || "")}</span><span class="rg-req-p" title="${h(q.path || "")}">${h(q.path || "")}</span><span class="rg-req-s">${q.status == null ? "—" : h(String(q.status))}</span><span class="rg-req-ms">${q.ms == null ? "" : q.ms >= 1000 ? `${(q.ms / 1000).toFixed(1)}s` : `${q.ms}ms`}</span><span class="rg-req-t">${h(`${q.n}. ${q.title || ""}`)}</span></li>`;
  }
  /** The requests list of an API run, in the place of the browser. */
  function reqPane(R) {
    const reqs = R.reqs || [];
    if (!reqs.length) return `<div class="rg-rv-empty">${R.done ? "This API run made no requests." : "An API run — no browser opens. Its requests show here as they are made."}</div>`;
    return `<ol class="rg-reqs" id="rg-reqs">${reqs.map(reqRow).join("")}</ol>`;
  }
  /** Every case of the run is an API case (API only, 15 Dec: "I ran API automation, it still shows browser"). */
  function apiRun(R) {
    const keys = (R && R.keys) || [];
    return keys.length > 0 && keys.every((k) => (S.byKey.get(k) || {}).layer === "api");
  }
  function phaseCard(R) {
    if (!R || R.done) return "";
    if (R.asks && R.asks.length) return window.Busy ? Busy.html({ what: "Waiting for your answer", why: "The question is on the left. The other cases keep going meanwhile.", small: true }) : "";
    const cur = R.cases[R.cases.length - 1];
    const fresh = cur && !cur.status && !cur.steps.length;
    // an own flow through the API (FLOW-…-API) writes no test: its steps are API calls from the first second (15 Dec)
    const flowApi = cur && /^FLOW-.+-API$/i.test(cur.id || "");
    let o;
    if (flowApi && fresh) o = { what: "Signing in and setting up the event", why: "The flow runs as API calls straight away (no test to write): buyer sign-in, the PR's lines, the vendors you named.", since: R.caseSince || R.since };
    else if (flowApi) o = { what: R.step || "Running the flow's API steps", why: /waiting for the bidding/i.test(R.step || "") ? "Procol only lets the buyer award once bidding has closed. The window is kept short (about a minute)." : "Each step is one Procol API call. No browser opens." };
    else if (srvNow && srvNow.since && !/preparing case/.test(srvNow.what)) o = apiRun(R) && /browser|compil|turning .* into|click/i.test(`${srvNow.what} ${srvNow.why || ""}`) ? { what: "Writing the API test", why: "The AI turns the case into Procol API requests and checks. No browser opens.", since: srvNow.since } : { what: srvNow.what, why: srvNow.why, since: srvNow.since };
    else if ((fresh || !R.cases.length) && apiRun(R)) o = { what: "Writing the API test", why: "The AI turns the case into Procol API requests and checks — 20–60 s the first time, instant when it was saved before. No browser opens.", since: R.caseSince || R.since };
    else if (fresh || !R.cases.length) o = { what: "Turning the case into browser steps", why: "The AI reads the case and writes each click — 20–60 s the first time, instant when it was saved before. Then the browser signs in (about a minute).", since: R.caseSince || R.since };
    else o = { what: R.step || "Running the steps", why: window.Busy ? Busy.explain(R.step || "").why : "" };
    return window.Busy ? Busy.html(o) : `<p class="rg-muted">${h(o.what)}</p>`;
  }
  function paintPhase() {
    const R = S.run;
    root().querySelectorAll(".rg-phase").forEach((n) => {
      const next = phaseCard(R);
      if (n.dataset.sig !== next.replace(/data-busy-since="\d+">[^<]*</, "")) { n.dataset.sig = next.replace(/data-busy-since="\d+">[^<]*</, ""); n.innerHTML = next; }
    });
  }
  if (window.Busy) Busy.onServer((srv) => { srvNow = srv; if (S.run && !S.run.done) paintPhase(); });
  const stepWords = (name) => { const t = String(name || "").replace(/_/g, " ").trim(); return t ? t[0].toUpperCase() + t.slice(1) : ""; };
  const MARK = { ok: "✓", bad: "✗", skip: "–", run: "…", wait: "" };
  function runViewHtml(R) {
    const tally = R.tally || {};
    const pills = ["Pass", "Fail", "Partly checked", "Couldn't tell", "Not run"].filter((k) => tally[k]).map((k) => `<span class="rg-pill t-${k.replace(/[^a-z]/gi, "").toLowerCase()}">${tally[k]} ${h(k)}</span>`).join("");
    const caseHtml = (c) =>
      `<li class="rg-rv-case${c.status ? "" : " now"}"><div class="rg-rv-ch"><span class="rg-rv-n">${c.index || ""}</span><b>${h(c.title || c.id)}</b>${c.status ? `<span class="rg-pill t-${c.status.replace(/[^a-z]/gi, "").toLowerCase()}">${h(c.status)}</span>` : `<span class="rg-pill t-running">Running</span>`}</div>` +
        (c.steps.length ? `<ol class="rg-rv-steps">${c.steps.map((st) => `<li class="s-${st.state}"><span class="rg-rv-m">${MARK[st.state] || ""}</span><span>${h(stepWords(st.name))}${st.read ? `<small>${h(st.read)}</small>` : ""}</span></li>`).join("")}</ol>` : (c.status ? "" : `<div class="rg-phase rg-rv-wait">${phaseCard(R)}</div>`)) +
        (c.status && c.why ? `<p class="rg-rv-why">${h(c.why)}</p>` : "") +
      `</li>`;
    const left =
      `<div class="rg-rv-left pl-card">` +
        `<div class="rg-rv-top"><button type="button" class="pl-link" data-act="runview-back">← Back to the list</button><span class="rg-rv-title">${R.done ? (R.error && !R.cases.length ? "The run did not start" : "Run finished") : "Running"}${R.total ? ` · ${R.doneCount}/${R.total} cases` : ""}</span>${!R.done ? `<button type="button" class="pl-link rg-stop" data-act="stop"${R.stopping ? " disabled" : ""}>${R.stopping ? "Stopping…" : "Stop the run"}</button>` : ""}</div>` +
        (R.error ? `<p class="pl-msg rg-bad">${h(R.error)}</p>` : "") +
        (R.asks && R.asks.length && !R.done ? askHtml(R.asks[0], R.asks.length) : "") +
        (R.block && !R.done ? `<p class="rg-block">${icon("pause")} ${h(R.block)}</p>` : "") +
        (pills ? `<div class="rg-tally">${pills}</div>` : "") +
        (R.cases.length ? `<ol class="rg-rv-cases">${R.cases.map(caseHtml).join("")}</ol>` : `<div class="rg-phase">${phaseCard(R)}</div>${R.lines.length ? `<p class="rg-muted">${h(R.lines[R.lines.length - 1])}</p>` : ""}`) +
        (R.done && R.blocks && R.blocks.length ? `<p class="pl-t rg-t2">Why some did not run</p><ul class="rg-bugs">${R.blocks.map((b) => `<li><b>${h(b.count)} · ${h(b.title)}</b><span>${h(b.fix)}</span></li>`).join("")}</ul>` : "") +
        (R.done && R.run ? `<div class="rg-acts"><a class="pl-link" href="${h(R.bugsLink)}">${icon("bug")} Bugs (${R.bugs.length})</a><a class="pl-link" href="${h(R.report)}" target="_blank" rel="noopener">${icon("file-text")} Report</a><a class="pl-link" href="${h(R.workbook)}">${icon("download")} Workbook</a></div>` : "") +
      `</div>`;
    const right =
      `<div class="rg-rv-right pl-card"><div class="rg-rv-bar"><span class="rg-rv-live${R.done ? " off" : ""}">${apiRun(R) ? (R.done ? "API RUN · DONE" : "API RUN") : R.done ? "LAST SCREEN" : "LIVE"}</span><span class="rg-muted">${h(R.current || "")}</span>${apiRun(R) ? runExportBtn(R) : ""}</div>` +
        (R.exportNote ? `<p class="rg-xnote">${h(R.exportNote)}</p>` : "") +
        (R.frame ? `<img id="rg-frame" src="data:image/jpeg;base64,${R.frame}" alt="The browser the run is driving">` : (apiRun(R) ? reqPane(R) : `<div class="rg-rv-empty">${R.done ? "No picture from this run." : "The browser appears here as soon as the case opens it."}</div>`)) +
        (!R.done ? `<div class="rg-phase rg-phase-pane">${phaseCard(R)}</div>` : "") +
        (R.step ? `<p class="rg-step">${h(R.step)}</p>` : "") +
        (R.sideFrame ? `<div class="rg-rv-side"><div class="rg-rv-bar"><span class="rg-rv-live${R.sideState === "done" || R.done ? " off" : ""}">${R.sideState === "done" || R.done ? "DONE" : "LIVE"}</span><span class="rg-muted">${h(R.sideLabel || "Supplier portal")}</span></div><img id="rg-frame-side" src="data:image/jpeg;base64,${R.sideFrame}" alt="The supplier portal the run is driving"></div>` : "") +
      `</div>`;
    return `<div class="rg-rv">${left}${right}</div>`;
  }
  /** Stop the run (POST /api/sheets/stop stops the one run going); the case in hand ends "Not run — stopped" */
  async function stopRun() {
    if (!S.run || S.run.done) return;
    S.run.stopping = true; render();
    try { await fetch("/api/sheets/stop", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); } catch {}
    // STUCK ON "Stopping…" (15 Dec): the run ended on the server but this page missed its "finished" message — ask
    // the server until it says the run is over (up to a minute), then show it finished
    const R = S.run;
    for (let i = 0; i < 30 && R && !R.done; i++) {
      await new Promise((ok) => setTimeout(ok, 2000));
      const live = await fetch("/api/regression/live", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (live && (live.done || !live.active)) { if (!R.done) { R.done = true; R.stopping = false; R.current = ""; render(); } break; }
    }
  }
  function wireStop(el) { el.querySelectorAll("[data-act=stop]").forEach((b) => b.addEventListener("click", () => stopRun())); }
  function wireRunView(el) {
    el.querySelectorAll("[data-act=export-run]").forEach((b) => b.addEventListener("click", () => exportRun()));
    wireStop(el);
    el.querySelector("[data-act=runview-back]")?.addEventListener("click", () => { S.runView = false; render(); });
    el.querySelectorAll("[data-ask]").forEach((b) => b.addEventListener("click", () => answerAsk(b.dataset.ask, b.dataset.v)));
    el.querySelector("[data-askform]")?.addEventListener("submit", (e) => { e.preventDefault(); const v = e.target.querySelector("input").value.trim(); if (v) answerAsk(e.target.dataset.askform, v); });
  }
  function runHtml(R) {
    const tally = R.tally || {};
    const pills = ["Pass", "Fail", "Partly checked", "Couldn't tell", "Not run"].filter((k) => tally[k]).map((k) => `<span class="rg-pill t-${k.replace(/[^a-z]/gi, "").toLowerCase()}">${tally[k]} ${h(k)}</span>`).join("");
    return (
      `<section class="pl-sec rg-run"><p class="pl-t">${R.done ? "Last run" : "Running"}${R.total ? ` · ${R.doneCount}/${R.total}` : ""} <button type="button" class="pl-link" data-act="runview-open">${R.done ? "Open the run" : "Watch it"}</button> ${!R.done ? `<button type="button" class="pl-link rg-stop" data-act="stop"${R.stopping ? " disabled" : ""}>${R.stopping ? "Stopping…" : "Stop the run"}</button>` : ""}</p>` +
        (R.error ? `<p class="pl-msg rg-bad">${h(R.error)}</p>` : "") +
        (R.asks && R.asks.length && !R.done ? askHtml(R.asks[0], R.asks.length) : "") +
        (R.block && !R.done ? `<p class="rg-block">${icon("pause")} ${h(R.block)}</p>` : "") +
        (R.current ? `<p class="rg-cur">${icon("loader")} ${h(R.current)}</p>` : "") +
        (!R.done ? `<div class="rg-live">${R.frame ? `<img id="rg-frame" src="data:image/jpeg;base64,${R.frame}" alt="The browser the run is driving">` : `<div class="rg-phase">${phaseCard(R)}</div>`}${R.step ? `<p class="rg-step">${h(R.step)}</p>` : ""}</div>` : "") +
        (R.lines.length ? `<ul class="rg-lines">${R.lines.slice(-4).map((l) => `<li>${h(l)}</li>`).join("")}</ul>` : "") +
        (pills ? `<div class="rg-tally">${pills}</div>` : "") +
        (R.results.length ? `<ol class="rg-results">${R.results.slice(-12).map((r) => `<li><span class="rg-pill t-${r.status.replace(/[^a-z]/gi, "").toLowerCase()}">${h(r.status)}</span><code>${h(r.id)}</code><span>${h(r.why)}</span></li>`).join("")}</ol>` : "") +
        (R.done && R.blocks && R.blocks.length ? `<p class="pl-t rg-t2">Why some did not run</p><ul class="rg-bugs">${R.blocks.map((b) => `<li><b>${h(b.count)} · ${h(b.title)}</b><span>${h(b.fix)}</span></li>`).join("")}</ul>` : "") +
        (R.done && R.run ? `<div class="rg-acts"><a class="pl-link" href="${h(R.bugsLink)}">${icon("bug")} Bugs (${R.bugs.length})</a><a class="pl-link" href="${h(R.report)}" target="_blank" rel="noopener">${icon("file-text")} Report</a><a class="pl-link" href="${h(R.workbook)}">${icon("download")} Workbook</a></div>` : "") +
        (R.plainBugs && R.plainBugs.length ? `<p class="pl-t rg-t2">Bugs, in plain words</p><ul class="rg-bugs">${R.plainBugs.map((b) => `<li><b>${h(b.title)}</b><span>${h(b.summary)}</span></li>`).join("")}</ul>` : "") +
      `</section>`
    );
  }

  function drawerHtml() {
    const d = S.drawer;
    if (d.loading) return `<div class="rg-drawer"><div class="rg-dhead"><b>${h(d.key)}</b><button type="button" class="pl-link" data-act="close">Close</button></div><p class="pl-msg">Reading…</p></div>`;
    const c = d.case;
    const [label, cls, why] = RUN[c.runnable] || RUN.compile;
    const mod = S.suite.modules.find((m) => m.id === c.module);
    const feat = mod?.features.find((f) => f.id === c.feature);
    return (
      `<div class="rg-drawer" role="dialog" aria-label="Test case ${h(c.id)}"><div class="rg-dhead"><code class="rg-id">${h(c.id)}</code><span class="rg-pills"><span class="rg-pill ${c.layer}">${c.layer.toUpperCase()}</span><span class="rg-pill p${c.priority.slice(1)}">${h(PRI_WORD[c.priority])}</span><span class="rg-pill kind">${h(c.kind)}</span><span class="pl-tag ${cls}" title="${h(why)}">${h(label)}</span></span><button type="button" class="pl-link" data-act="close">Close</button></div>` +
        `<h3 class="rg-dtitle">${h(c.title)}</h3>` +
        `<p class="rg-muted">${h(mod?.label || c.module)} › ${h(feat?.label || c.feature)} · ${h(stageWord(c.stage))} · ${h(c.role)}${c.source === "sheet" ? ` · from sheet “${h(c.from)}”` : c.source === "api" ? " · API case library" : ` · catalog ${h(c.from)}`}</p>` +
        `<dl class="rg-dl"><dt>Starts from</dt><dd>${h(d.startsFrom)}</dd><dt>Pre-conditions</dt><dd>${h(c.preconditions)}</dd>${c.configs && c.configs !== "None" ? `<dt>Settings needed</dt><dd>${h(c.configs)}</dd>` : ""}${c.testData && c.testData !== "-" ? `<dt>Test data</dt><dd>${h(c.testData)}</dd>` : ""}</dl>` +
        `<p class="pl-t">Steps</p><ol class="rg-steps">${c.steps.map((s) => `<li>${h(s)}</li>`).join("")}</ol>` +
        `<p class="pl-t">Expected result</p><p class="rg-exp">${h(c.expected)}</p>` +
        (c.why ? `<p class="pl-t">Why this case</p><p class="rg-muted">${h(c.why)}</p>` : "") +
        `<div class="rg-acts"><button type="button" class="pl-run rg-small" data-tick="${h(c.key)}">${S.picked.has(c.key) ? "Untick this case" : "Tick this case"}</button></div>` +
      `</div>`
    );
  }

  // ── build your own flow ──────────────────────────────────────────────────
  // Aanya, 13 Dec: a new user wants PR → event → vendors bid → award → PO with their own numbers (line items,
  // vendors invited, who bids and at what price) on this page — with a first choice to take the suggested
  // setup instead of answering each question. The flow is saved as a case (POST /api/sheets/add, sheet
  // "your-own-flows"), the suite is read again (POST /api/regression/rebuild) and the case is ticked.
  // REAL VENDORS (Aanya, 15 Dec: "now i want real vendors not qa vendors"): the vendors are the client's own — for a
  // chosen PR the ones Procol maps to its products, otherwise the ones someone can sign in as (GET /api/flow/vendors).
  // Only a vendor the run can sign in as can bid. Added by name, never "Invite Vendor"; at most REAL_MAX per flow,
  // checked again on the server when the flow is saved.
  const MAX_BIDDERS = 2; // the start-state builder makes one or two bidding vendors for now
  const REAL_MAX = 5;
  const INVITES = 3; // runs invite the named vendors topped up to about 3 (CreateEventPage.REAL_INVITES)
  const DEFAULT_PRICES = ["100", "90"];
  const flowDefaults = () => ({ way: "pr", lines: 2, qty: "10", award: true, po: true, name: "", pr: "", autoPr: true, vendors: [], vendorsFor: "" });
  const bidders = (f) => f.vendors.map((v, i) => ({ ...v, i })).filter((v) => v.on && v.bid);
  const invited = (f) => f.vendors.map((v, i) => ({ ...v, i })).filter((v) => v.on);
  const names = (list) => list.map((v) => v.name);
  const num = (s) => /^\d+(\.\d+)?$/.test(String(s).trim()) && Number(s) > 0;
  // the dropdown's label carries tags after a "·" ("Amity (55379) · added") — the name is what comes before them
  const companyName = () => (q("#client")?.selectedOptions?.[0]?.textContent || "").split(" · ")[0].trim() || `company ${clientId()}`;

  const flowPrs = { state: "idle", prs: [], why: "", c: 0 };
  const flowVendors = {}; // "<company>|pr:<id>" or "<company>|any" → { state, vendors, why }
  async function loadFlowPrs() {
    // the list belongs to one company: switching company reads it again
    if (flowPrs.c !== clientId()) { flowPrs.state = "idle"; flowPrs.prs = []; flowPrs.c = clientId(); }
    if (flowPrs.state !== "idle") return;
    flowPrs.state = "loading";
    try {
      const r = await fetch(`/api/flow/prs?c=${encodeURIComponent(clientId())}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.why || (r.status === 404 ? "The server has not loaded this part yet — restart the server once (no run going)." : `status ${r.status}`));
      flowPrs.prs = j.prs || []; flowPrs.state = "ok";
    } catch (e) { flowPrs.state = "error"; flowPrs.why = e.message; }
    if (S.flow || S.chat) render();
  }
  const prOf = (f) => (f.way === "pr" && f.pr ? flowPrs.prs.find((p) => String(p.id) === String(f.pr)) : null);
  const vendorKey = (f) => `${clientId()}|${prOf(f) ? `pr:${f.pr}` : "any"}`;
  async function loadFlowVendors(key) {
    if (flowVendors[key]) return;
    flowVendors[key] = { state: "loading", vendors: [] };
    const [c, which] = key.split("|");
    try {
      const r = await fetch(`/api/flow/vendors?c=${encodeURIComponent(c)}${which.startsWith("pr:") ? `&pr=${encodeURIComponent(which.slice(3))}` : ""}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.why || (r.status === 400 ? "The server is still on the old vendor list — restart it once (no run going)." : `status ${r.status}`));
      flowVendors[key] = { state: "ok", vendors: (j.vendors || []).map((v) => ({ name: v.name, code: v.code, canSignIn: v.canSignIn !== false })) };
    } catch (e) { flowVendors[key] = { state: "error", vendors: [], why: e.message }; }
    if (S.flow || S.chat) render();
  }
  /** an open PR with enough lines and at least two vendors who can bid — picked for the user, said in the form */
  function autoPickPr(f) {
    if (f.way !== "pr" || f.pr || !f.autoPr || flowPrs.state !== "ok") return;
    const fit = flowPrs.prs.find((p) => p.openLines >= f.lines && (p.bidders ?? 0) >= MAX_BIDDERS) || flowPrs.prs.find((p) => (p.bidders ?? 0) >= 1);
    if (fit) f.pr = String(fit.id);
  }
  /** fill f.vendors from the list for its PR (or company), keeping what the user ticked by name; first time: the
   *  first two who can sign in bid 100 and 90, and one more is invited, as runs do (about 3 in all) */
  function syncVendors(f) {
    autoPickPr(f);
    const key = vendorKey(f), list = flowVendors[key];
    if (!list) { loadFlowVendors(key); return false; }
    if (list.state !== "ok" || f.vendorsFor === key) return list.state === "ok";
    const was = new Map(f.vendors.map((v) => [v.name, v]));
    f.vendors = list.vendors.map((v) => { const o = was.get(v.name); return { ...v, on: !!o?.on, bid: !!(o?.bid && v.canSignIn), price: o?.price || "" }; });
    // NO BIDDER SURVIVED THE NEW LIST (15 Dec, Amity PR-179: the company-wide list ticked two bidders + "ads"; the PR's
    // own list then kept only "ads", invited but not bidding — "No bids. Generate the PO." and the suggestion was
    // refused by its own check "An award needs at least one bid"). The first vendors who can sign in bid again.
    const fresh = !invited(f).length;
    if (fresh || (!bidders(f).length && f.award)) {
      const signers = [...f.vendors.filter((v) => v.canSignIn && v.on), ...f.vendors.filter((v) => v.canSignIn && !v.on)];
      signers.slice(0, MAX_BIDDERS).forEach((v, k) => { v.on = true; v.bid = true; v.price = v.price || DEFAULT_PRICES[k]; });
      for (const v of [...signers.slice(MAX_BIDDERS), ...f.vendors.filter((x) => !x.canSignIn)]) { if (invited(f).length >= INVITES) break; v.on = true; }
    }
    f.vendorsFor = key;
    return true;
  }
  function flowProblems(f) {
    const out = [];
    if (!(Number.isInteger(Number(f.lines)) && f.lines >= 1 && f.lines <= 10)) out.push("Line items: a whole number from 1 to 10.");
    if (f.way === "create" && !num(f.qty)) out.push("Quantity: a number above 0.");
    if (!invited(f).length) out.push("Invite at least one vendor.");
    if (invited(f).length > REAL_MAX) out.push(`At most ${REAL_MAX} vendors per flow — ${invited(f).length} are ticked.`);
    const b = bidders(f);
    if (b.length > MAX_BIDDERS) out.push(`At most ${MAX_BIDDERS} vendors can bid for now.`);
    for (const v of b) { if (!num(v.price)) out.push(`${v.name}: type a price above 0.`); if (!v.canSignIn) out.push(`${v.name} has nobody the run can sign in as, so it cannot bid.`); }
    if (f.award && !b.length) out.push("An award needs at least one bid.");
    if (f.po && !f.award) out.push("A PO needs the award first.");
    const pr = prOf(f);
    if (pr && f.lines > pr.openLines) out.push(`PR ${pr.prNo} has ${pr.openLines} open line${pr.openLines === 1 ? "" : "s"} — pick ${pr.openLines} or fewer.`);
    return out;
  }
  /** The lowest price wins; a tie names both (the case then checks what Procol does on a tie). */
  function l1(f) {
    const b = bidders(f);
    if (!b.length) return null;
    const low = Math.min(...b.map((v) => Number(v.price)));
    return { low, who: b.filter((v) => Number(v.price) === low) };
  }
  function flowLine(f) {
    const b = bidders(f), w = l1(f);
    const items = f.way === "pr" ? `${f.lines} of its line${f.lines === 1 ? "" : "s"}` : `${f.lines} line item${f.lines === 1 ? "" : "s"}, quantity ${f.qty} each`;
    const pr = prOf(f);
    return `${f.way === "pr" ? (pr ? `From PR ${pr.prNo}: an` : "From a purchase request: an") : "An"} RFQ with ${items}, sent to ${names(invited(f)).join(", ") || "(no vendor yet)"}. ` +
      (b.length ? `${b.map((v) => `${v.name} bids ${v.price}`).join(", ")} on each line. ` : "No bids. ") +
      (f.award && w ? `Award to L1 (${names(w.who).join(" / ")}). ` : "") + (f.po ? "Generate the PO." : "");
  }
  function flowCase(f) {
    const b = bidders(f), w = l1(f), inv = invited(f), pr = prOf(f);
    const id = `FLOW-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    const lines = `${f.lines} line${f.lines === 1 ? "" : "s"}`;
    const steps = ["Log in to Procol (buyer side) with the buyer user"];
    if (f.way === "pr") {
      steps.push('From the left menu click "Purchase Requisitions". The PR list opens on the "Open" tab');
      steps.push(pr ? `Find PR "${pr.prNo}" on the "Open" tab and tick ${f.lines} of its open line${f.lines === 1 ? "" : "s"}` : `Tick ${f.lines} open material PR line${f.lines === 1 ? "" : "s"}`);
      steps.push("Purchase Items > Start New Project > Single Stage > RFQ > RFQ template");
    } else {
      // the runner reads 'click the blue "Create Event"' as "the case creates its event"; other words made it start
      // from an API-built event with a bid instead (15 Dec, FLOW-SA0141 opened Master QCS)
      steps.push('Click the blue "Create Event" button > Single Stage > RFQ > RFQ template');
      steps.push(`Add ${lines}: products from the company's product list, quantity ${f.qty} each`);
    }
    steps.push(`Scroll to "Participants". Search and add by name: ${names(inv).join(", ")}. Do not press "Invite Vendor"`);
    // no evaluation time (Aanya, 15 Dec): no step sets it — the dropdown did not answer on screen — so Procol's default is kept
    steps.push("Schedule: Duration 10 Mins; Save Schedule");
    steps.push("Publish the event");
    for (const v of b) steps.push(`Log in to the vendor portal as ${v.name}, open the event and quote ${v.price} per unit on every line; submit the bid`);
    if (f.award) {
      steps.push("After bidding closes, log in as the buyer and open the event's Master QCS");
      steps.push("Award the whole quantity of every line to the L1 vendor and submit the award proposal; approve it if an approval is asked");
    }
    if (f.po) steps.push("Open the PO form for the awarded vendor, fill the required fields and generate the PO; open it in Purchase Orders");
    const exp = [`The event is published with ${names(inv).join(", ")} among its participants`];
    if (b.length) exp.push(`${b.map((v) => `${v.name}'s bid shows ${v.price} per unit on every line`).join("; ")}`);
    if (f.award && w) exp.push(w.who.length === 1 ? `Master QCS ranks ${w.who[0].name} L1 on every line (${w.low} per unit), and the award gives ${w.who[0].name} the whole quantity at ${w.low}` : `${names(w.who).join(" and ")} tie at ${w.low}; Master QCS shows the tie and the award goes to one of them at ${w.low}`);
    if (f.po && w) exp.push(`One PO is generated for the awarded vendor with ${lines} at ${w.low} per unit${f.way === "create" ? `, quantity ${f.qty} each, total ${w.low * Number(f.qty) * f.lines}` : ""}`);
    if (f.way === "pr" && f.po) exp.push("The PR lines move from Open to In Progress and then to Ordered");
    return {
      id, module: "Purchase Requisitions to PO", scenario: "Own flow, built on the regression page",
      title: f.name.trim() || `Own flow: ${f.way === "pr" ? "PR → " : ""}RFQ (${lines}) → ${b.length} bid${b.length === 1 ? "" : "s"}${f.award ? " → award L1" : ""}${f.po ? " → PO" : ""}`,
      role: "Buyer (event owner); the bidding vendors with their own logins", portal: "Buyer portal; vendor portal",
      preconditions: (f.way === "pr" ? (pr ? `PR ${pr.prNo} on ${companyName()} has at least ${lines} open. ` : `${companyName()} has an open material PR with at least ${lines} open. `) : "") +
        `Real vendors of the company, added by name: ${names(inv).join(", ")}${pr ? " (mapped to the PR's products)" : ""}. ${b.length ? `${names(b).join(" and ")} sign${b.length === 1 ? "s" : ""} in to the vendor portal with ${b.length === 1 ? "its" : "their"} own login and bid${b.length === 1 ? "s" : ""}.` : "Nobody bids."}`,
      realVendors: names(inv), ...(pr ? { flowPr: pr.id } : {}),
      configs: "None",
      testData: [f.way === "create" ? `Quantity ${f.qty} on each line` : "", ...b.map((v) => `${v.name}: ${v.price} per unit on every line`)].filter(Boolean).join("; ") || "-",
      steps, expected: exp.join(". ") + ".", priority: "P1", testType: "Positive",
    };
  }
  function prPickHtml(f) {
    if (flowPrs.state === "loading" || flowPrs.state === "idle") return `<p class="rg-muted rg-flow-hint">Reading the open purchase requests…</p>`;
    if (flowPrs.state === "error") return `<p class="rg-flow-bad">Could not list the purchase requests: ${h(flowPrs.why)} The run can still pick one itself.</p>`;
    const opt = (p) => `<option value="${p.id}"${String(f.pr) === String(p.id) ? " selected" : ""}>PR ${h(p.prNo)} · ${p.openLines} open line${p.openLines === 1 ? "" : "s"} · ${p.bidders ?? 0} vendor${p.bidders === 1 ? "" : "s"} can bid · ${h(p.products.slice(0, 2).join(", "))}${p.products.length > 2 ? "…" : ""}</option>`;
    return `<label class="rg-flow-f"><span>Which purchase request <small class="rg-muted">its vendors are the ones Procol maps to its products</small></span><select name="pr"><option value=""${f.pr ? "" : " selected"}>Any open PR (the run picks one)</option>${flowPrs.prs.map(opt).join("")}</select></label>`;
  }
  function vendorTableHtml(f) {
    const list = flowVendors[vendorKey(f)];
    if (!list || list.state === "loading") return `<p class="rg-muted">Reading the company's vendors…</p>`;
    if (list.state === "error") return `<p class="rg-flow-bad">${h(list.why)}</p>`;
    if (!f.vendors.length) return `<p class="rg-flow-bad">${prOf(f) ? "No vendor is mapped to this PR's products — pick another PR." : "This company has no vendor anyone can sign in as."}</p>`;
    const full = invited(f).length >= REAL_MAX;
    return `<div class="rg-flow-vwrap"><table class="rg-flow-v"><thead><tr><th>Invite</th><th>Vendor</th><th>Bids?</th><th>Price per unit</th></tr></thead><tbody>` +
      f.vendors.map((v, i) => `<tr${v.on ? " class=\"is-on\"" : ""}><td><input type="checkbox" data-v="on" data-i="${i}"${v.on ? " checked" : ""}${!v.on && full ? " disabled" : ""} aria-label="Invite ${h(v.name)}"></td>` +
        `<td><span class="rg-flow-vn">${h(v.name)}</span>${v.code ? ` <small class="rg-muted">${h(v.code)}</small>` : ""}${v.canSignIn ? "" : ` <small class="rg-flow-nolog" title="Nobody is linked to this vendor with an active login, so the run cannot bid for it">no login</small>`}</td>` +
        `<td><input type="checkbox" data-v="bid" data-i="${i}"${v.bid && v.on ? " checked" : ""}${v.on && v.canSignIn ? "" : " disabled"} aria-label="${h(v.name)} bids"></td>` +
        `<td><input class="rg-flow-price" data-v="price" data-i="${i}" inputmode="decimal" value="${h(v.price)}" placeholder="${v.bid && v.on ? "e.g. 100" : "—"}"${v.bid && v.on ? "" : " disabled"} aria-label="${h(v.name)} price per unit"></td></tr>`).join("") +
      `</tbody></table></div>`;
  }
  function flowHtml() {
    const F = S.flow, f = F.f;
    syncVendors(f);
    const head = `<div class="rg-flow-h"><b>Build your own flow</b><button type="button" class="pl-link" data-act="flow-close">Close</button></div>`;
    let body = "";
    if (F.mode === "start") {
      const ready = f.vendorsFor === vendorKey(f);
      body =
        `<p class="rg-flow-q">How do you want to set it up?</p><p class="rg-muted">Here is the setup spine.ai suggests, with ${h(companyName())}'s own vendors.</p>` +
        `<div class="rg-flow-sug"><span>spine.ai suggests</span>${ready ? h(flowLine(f)) : "Reading the open purchase requests and their vendors…"}</div>` +
        `<div class="rg-flow-opts">` +
          `<button type="button" class="rg-flow-opt is-rec" data-flow="suggested"${ready && !flowProblems(f).length ? "" : " disabled"}><b>1</b><span>Use the suggested setup <em>Recommended</em><small>Skip the questions. Check the steps, then add it.</small></span></button>` +
          `<button type="button" class="rg-flow-opt" data-flow="myself"><b>2</b><span>Set it up myself<small>Pick where to start, the items, the vendors and their prices.</small></span></button>` +
        `</div>` + (ready && flowProblems(f).length ? `<ul class="rg-flow-bad">${flowProblems(f).map((p) => `<li>${h(p)}</li>`).join("")}</ul>` : "");
    } else if (F.mode === "form") {
      const bad = F.showBad ? flowProblems(f) : [];
      body =
        `<form class="rg-flow-form" novalidate>` +
          `<label class="rg-flow-f"><span>Where the event starts</span><select name="way"><option value="pr"${f.way === "pr" ? " selected" : ""}>From an open purchase request</option><option value="create"${f.way === "create" ? " selected" : ""}>A new event (no purchase request)</option></select></label>` +
          (f.way === "pr" ? prPickHtml(f) : "") +
          `<div class="rg-flow-row"><label class="rg-flow-f"><span>Line items</span><input name="lines" inputmode="numeric" value="${h(f.lines)}"></label>` +
          (f.way === "create" ? `<label class="rg-flow-f"><span>Quantity on each line</span><input name="qty" inputmode="decimal" value="${h(f.qty)}"></label>` : `<p class="rg-muted rg-flow-hint">Quantities come from the purchase request's lines.</p>`) +
          `</div>` +
          `<div class="rg-flow-f"><span>Vendors <small class="rg-muted">${prOf(f) ? "mapped to this PR's products" : "the company's vendors someone can sign in as"} · up to ${REAL_MAX} · up to ${MAX_BIDDERS} bid · ${invited(f).length} ticked</small></span>` +
            vendorTableHtml(f) +
            `<p class="rg-muted rg-flow-warn">Real vendors: each one ticked gets Procol's invitation email for this test event, every time the flow runs. The bidders sign in with their own logins.</p></div>` +
          `<div class="rg-flow-f"><span>After the bids</span><label class="rg-flow-c"><input type="checkbox" name="award"${f.award ? " checked" : ""}> Award to L1 (the lowest price)</label><label class="rg-flow-c"><input type="checkbox" name="po"${f.po ? " checked" : ""}> Generate the PO for the awarded vendor</label></div>` +
          `<label class="rg-flow-f"><span>Name <small class="rg-muted">optional</small></span><input name="name" value="${h(f.name)}" placeholder="Leave empty for a name made from the flow"></label>` +
          (bad.length ? `<ul class="rg-flow-bad">${bad.map((p) => `<li>${h(p)}</li>`).join("")}</ul>` : "") +
          `<div class="rg-flow-acts"><button type="submit" class="pl-run">Show me the steps →</button></div>` +
        `</form>`;
    } else if (F.mode === "review") {
      const c = F.case;
      body =
        `<p class="rg-flow-q">Here is what the run will do</p><div class="rg-flow-sug"><span>In one line</span>${h(flowLine(f))}</div>` +
        `<ol class="rg-flow-steps">${c.steps.map((s) => `<li>${h(s)}</li>`).join("")}</ol>` +
        `<p class="rg-flow-exp"><b>It passes when:</b> ${h(c.expected)}</p>` +
        `<p class="rg-jtwo">Runs two ways: in the browser, and through Procol’s API — its API copy is ticked with it (pick API only, Browser only or Both on the right).</p>` +
        `<div class="rg-flow-acts"><button type="button" class="pl-run" data-flow="save">Add to the suite and tick it</button><button type="button" class="pl-link" data-flow="edit">Change it</button></div>`;
    } else if (F.mode === "saving") {
      body = `<p class="pl-msg">Adding it to the suite and reading the suite again…</p>`;
    } else if (F.mode === "error") {
      body = `<p class="rg-flow-bad">${h(F.err)}</p><div class="rg-flow-acts"><button type="button" class="pl-link" data-flow="edit">Back</button></div>`;
    }
    return `<div class="rg-flow-bg" data-act="flow-close"></div><div class="rg-flow" role="dialog" aria-label="Build your own flow">${head}${body}</div>`;
  }
  function readFlowForm(form) {
    const f = S.flow.f, fd = new FormData(form);
    f.way = String(fd.get("way") || "pr");
    f.lines = Number(String(fd.get("lines") || "").trim()) || 0;
    if (fd.has("qty")) f.qty = String(fd.get("qty") || "").trim();
    f.award = fd.has("award"); f.po = fd.has("po");
    f.name = String(fd.get("name") || "");
    if (fd.has("pr")) { const pr = String(fd.get("pr") || ""); if (pr !== String(f.pr || "")) { f.pr = pr; f.autoPr = false; } }
    if (f.way !== "pr") f.pr = "";
    form.querySelectorAll("[data-v]").forEach((x) => {
      const v = f.vendors[Number(x.dataset.i)];
      if (!v) return;
      if (x.dataset.v === "on") v.on = x.checked;
      else if (x.dataset.v === "bid") v.bid = x.checked;
      else v.price = x.value.trim();
    });
    for (const v of f.vendors) if (!v.on || !v.canSignIn) v.bid = false;
    if (f.po) f.award = true;
  }
  /** save a flow case to the "your-own-flows" sheet, read the suite again, and return its keys (one per stage) */
  async function addFlowToSuite(c) {
    const r = await fetch("/api/sheets/add", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ cases: [c], sheet: "your-own-flows", companyId: clientId() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.why || `the case was not saved (${r.status})`);
    await fetch("/api/regression/rebuild", { method: "POST" });
    await load(true);
    // the flow and its API version (FLOW-…-API, flowApi.ts): both ticked, so Both / API only / Browser only all have it
    const keys = S.cases.filter((x) => x.id === c.id || x.key === c.id || x.id === `${c.id}-API` || String(x.key).startsWith(`${c.id}·`) || String(x.key).startsWith(`${c.id}@`) || String(x.key).startsWith(`${c.id}-API`)).map((x) => x.key);
    if (!keys.length) throw new Error(`Saved as ${c.id}, but the suite did not list it. Press "Read the stores again" at the top.`);
    return keys;
  }
  async function saveFlow() {
    const c = S.flow.case;
    S.flow.mode = "saving"; render();
    try {
      const keys = await addFlowToSuite(c);
      for (const k of keys) tick(k);
      sweep();
      S.flow = null; S.chat = null;
      S.q = c.id;
      S.flowNote = `Your flow is in the suite as ${c.id}${keys.length > 1 ? ` (${keys.length} parts, one per stage)` : ""} and is ticked. Press Run on the right.`;
    } catch (e) { S.flow.mode = "error"; S.flow.err = e.message; }
    render();
  }
  function wireFlow(el) {
    el.querySelector("[data-act=flow]")?.addEventListener("click", () => { freshFlowLists(); S.flow = { mode: "start", f: flowDefaults() }; render(); });
    if (!S.flow) return;
    loadFlowPrs();
    loadFlowVendors(vendorKey(S.flow.f));
    el.querySelectorAll("[data-act=flow-close]").forEach((b) => b.addEventListener("click", () => { S.flow = null; render(); }));
    el.querySelectorAll("[data-flow]").forEach((b) => b.addEventListener("click", () => {
      const a = b.dataset.flow;
      if (a === "suggested") { S.flow.case = flowCase(S.flow.f); S.flow.mode = "review"; }
      else if (a === "myself" || a === "edit") { S.flow.mode = "form"; S.flow.showBad = false; }
      else if (a === "save") return saveFlow();
      render();
    }));
    const form = el.querySelector(".rg-flow-form");
    if (form) {
      // ticking Invite / Bids switches the row's other boxes on or off; the way and the PR change the vendor list
      form.addEventListener("change", (e) => {
        if (!e.target.matches("[data-v=on], [data-v=bid], [name=way], [name=po], [name=award], [name=pr]")) return;
        // no award, no PO (reading the form would otherwise put the award back for a ticked PO)
        if (e.target.name === "award" && !e.target.checked) { const p = form.querySelector("[name=po]"); if (p) p.checked = false; }
        readFlowForm(form);
        render();
      });
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        readFlowForm(form);
        if (flowProblems(S.flow.f).length) { S.flow.showBad = true; render(); return; }
        S.flow.case = flowCase(S.flow.f); S.flow.mode = "review"; render();
      });
    }
  }

  // ── the prompt box ───────────────────────────────────────────────────────
  // Aanya, 15 Dec: type the journey in plain words ("make an event from a PR → 2 line items → Vendor 1 bids 100,
  // Vendor 2 bids 90 → award L1 → PO"); spine.ai lays the journey out, ticks its steps in the suite, then asks to run
  // it. The words become the "Build your own flow" setup (journeyPrompt.js, rules, no model), so the case, the parts
  // per stage and the run are the builder's own. Words that are not a journey search the suite instead.
  const JP = () => window.spineJourneyPrompt;
  const EXAMPLE = "Make an event from a PR with 2 line items, Vendor 1 bids 100 and Vendor 2 bids 90, award L1 and make the PO";
  /** a run uses up a PR's open lines (15 Dec: PR 0260000043 was offered again after its run, and the save then said
   *  its vendors were "not mapped"), so every new plan and every new flow reads the PRs and vendors afresh */
  function freshFlowLists() {
    if (flowPrs.state !== "loading") flowPrs.state = "idle";
    for (const k of Object.keys(flowVendors)) if (flowVendors[k].state !== "loading") delete flowVendors[k];
  }
  async function ensurePrs() {
    loadFlowPrs();
    for (let i = 0; i < 40 && flowPrs.state === "loading"; i++) await new Promise((r) => setTimeout(r, 250));
  }
  function journeyStages(f) {
    const pr = prOf(f), b = bidders(f), w = l1(f);
    const ln = `${f.lines} line${f.lines === 1 ? "" : "s"}`;
    const out = [[ "Draft", f.way === "pr" ? `${pr ? `PR ${pr.prNo}` : "An open purchase request"}: tick ${ln}, Purchase Items → single-stage RFQ` : `A new single-stage RFQ with ${ln}, quantity ${f.qty} each` ]];
    out.push(["Publish", `Add ${names(invited(f)).join(", ")} by name, set the schedule, publish`]);
    if (b.length) out.push(["Bid", b.map((v) => `${v.name} signs in and bids ${v.price}`).join(" · ")]);
    if (f.award && w) out.push(["Award", w.who.length === 1 ? `Award L1 — ${w.who[0].name} at ${w.low}` : `${names(w.who).join(" and ")} tie at ${w.low}; award one of them`]);
    if (f.po && w) out.push(["PO", `Generate the PO for the awarded vendor at ${w.low} per unit`]);
    return out;
  }
  const STOP = new Set("that this with from have when then into what which their there about after before every each case cases check checks should would could make made test tests user users page screen click open shows show".split(" "));
  function searchSuite(text) {
    const words = [...new Set(String(text).toLowerCase().match(/[a-z]{4,}/g) || [])].filter((w) => !STOP.has(w));
    if (!words.length) return [];
    const need = Math.max(1, Math.min(3, Math.ceil(words.length / 2)));
    const PR = { P0: 0, P1: 1, P2: 2, P3: 3 };
    return S.cases.map((c) => { const t = `${c.title} ${c.id}`.toLowerCase(); return { c, n: words.filter((w) => t.includes(w)).length }; })
      .filter((x) => x.n >= need && !CANT.has(x.c.runnable))
      .sort((a, b) => b.n - a.n || PR[a.c.priority] - PR[b.c.priority]).slice(0, 8).map((x) => x.c);
  }
  async function planFromPrompt(text) {
    text = String(text || "").trim();
    if (!text) return;
    S.chatDraft = "";
    if (!JP()) { S.chat = { text, phase: "error", err: "The prompt reader did not load — press Cmd+Shift+R once." }; return render(); }
    const p = JP().parseJourney(text);
    if (!p.journey) {
      const hits = searchSuite(text);
      S.chat = { text, phase: "search", hits: hits.map((c) => c.key) };
      return render();
    }
    S.chat = { text, phase: "reading" }; render();
    freshFlowLists();
    await ensurePrs();
    const company = companyName();
    const f = flowDefaults(), notes = [...p.notes];
    f.way = p.f.way; f.lines = p.f.lines; f.qty = p.f.qty; f.award = p.f.award; f.po = p.f.po;
    if (p.f.prNo && f.way === "pr") {
      const pr = flowPrs.prs.find((x) => String(x.prNo) === p.f.prNo);
      if (pr) { f.pr = String(pr.id); f.autoPr = false; }
      else notes.push(`PR ${p.f.prNo} is not among the open purchase requests I can read on ${company} — I picked another.`);
    }
    if (f.way === "pr" && flowPrs.state === "ok" && !flowPrs.prs.length) { S.chat = { text, phase: "nopr", company }; return render(); }
    // the company's real vendors: for the PR, the ones mapped to its products (an open PR with two who can bid is picked)
    autoPickPr(f);
    const key = vendorKey(f);
    await loadFlowVendors(key);
    for (let i = 0; i < 40 && flowVendors[key]?.state === "loading"; i++) await new Promise((r) => setTimeout(r, 250));
    const list = flowVendors[key];
    if (!list || list.state !== "ok") { S.chat = { text, phase: "error", err: `I could not read ${company}'s vendors: ${list?.why || "no answer"}` }; return render(); }
    f.vendors = list.vendors.map((v) => ({ ...v, on: false, bid: false, price: "" }));
    f.vendorsFor = key;
    const pr = prOf(f);
    if (pr && !p.f.prNo) notes.push(`PR ${pr.prNo}: ${pr.openLines} open lines, ${pr.bidders} vendor${pr.bidders === 1 ? "" : "s"} mapped to its products who can sign in and bid.`);
    if (pr && f.lines > pr.openLines) { notes.push(`PR ${pr.prNo} has ${pr.openLines} open line${pr.openLines === 1 ? "" : "s"} — using ${pr.openLines}.`); f.lines = pr.openLines; }
    // who bids: a vendor named in the words ("Acme Traders bids 100"), else "vendor 1 / 2" = the 1st / 2nd who can sign in
    const low = text.toLowerCase(), signers = f.vendors.filter((v) => v.canSignIn);
    const named = [];
    for (const v of f.vendors) {
      const at = low.indexOf(v.name.toLowerCase());
      if (at < 0) continue;
      const m = low.slice(at + v.name.length, at + v.name.length + 60).match(/^[^.;]*?(?:bids?|quotes?|quoted|at|for|of|price(?: of)?)\s*:?\s*(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?)/);
      named.push(v); v.on = true;
      if (m) { if (v.canSignIn) { v.bid = true; v.price = m[1]; } else notes.push(`${v.name} has nobody the run can sign in as, so it is invited but cannot bid.`); }
    }
    if (!named.some((v) => v.bid)) {
      for (const b of p.f.bids) { const v = signers[b.i]; if (v) { v.on = true; v.bid = true; v.price = b.price; } else notes.push(`Only ${signers.length} vendor${signers.length === 1 ? "" : "s"} here can sign in and bid — vendor ${b.i + 1}'s bid is left out.`); }
      for (const i of p.f.invite) if (signers[i]) signers[i].on = true;
    }
    // about 3 invited, as runs do: top up with the next vendors (who can sign in first)
    const extra = [...signers, ...f.vendors.filter((v) => !v.canSignIn)].filter((v) => !v.on);
    const before = invited(f).length;
    for (const v of extra) { if (invited(f).length >= INVITES) break; v.on = true; }
    if (invited(f).length > before) notes.push(`Also invites ${names(invited(f).slice(before)).join(", ")} so about ${INVITES} vendors are on the event, as runs do.`);
    if (!p.f.bids.length && !named.some((v) => v.bid) && (f.award || f.po)) { f.award = false; f.po = false; }
    if (bidders(f).length < p.f.bids.length && (f.award || f.po) && !bidders(f).length) { f.award = false; f.po = false; notes.push("No award or PO: nobody here can bid."); }
    const bad = flowProblems(f);
    if (bad.length) { S.chat = { text, phase: "error", err: `I could not make a runnable journey from that: ${bad.join(" ")}` }; return render(); }
    S.chat = { text, phase: "plan", f, notes, case: flowCase(f) };
    render();
  }
  async function tickJourney() {
    const ch = S.chat;
    const before = pickedCases().length;
    ch.phase = "saving"; render();
    try {
      const keys = await addFlowToSuite(ch.case);
      S.picked.clear(); S.pinned.clear();
      for (const k of keys) tick(k);
      sweep();
      S.q = ch.case.id; S.flowNote = "";
      Object.assign(ch, { phase: "ticked", keys, cleared: before });
    } catch (e) { Object.assign(ch, { phase: "error", err: e.message }); }
    render();
  }
  function tickHits() {
    const ch = S.chat, before = pickedCases().length;
    S.picked.clear(); S.pinned.clear();
    for (const k of ch.hits) tick(k);
    sweep();
    S.q = "";
    for (const k of ch.hits) { const c = S.byKey.get(k); if (c) { S.open.add(c.module); S.openF.add(`${c.module}|${c.feature}`); } }
    Object.assign(ch, { phase: "ticked", keys: ch.hits, cleared: before, search: true });
    render();
  }
  function runJourney() {
    S.mode = "both"; try { localStorage.setItem("rg.mode", "both"); } catch {}
    S.chat.phase = "running";
    startRun({});
  }
  function chatHtml() {
    const ch = S.chat;
    const box =
      `<form class="rg-chat-box" data-chat="form"><label class="sr-only" for="rg-prompt">Describe a journey to test</label>` +
        `<textarea id="rg-prompt" rows="2" placeholder="Describe a journey to test — e.g. ${h(EXAMPLE)}" spellcheck="false">${h(S.chatDraft)}</textarea>` +
        `<button type="submit" class="pl-run"${ch && (ch.phase === "reading" || ch.phase === "saving") ? " disabled" : ""}>Plan it ${icon("arrow-right")}</button></form>`;
    const hint = ch ? "" : `<p class="rg-chat-hint">spine.ai lays out the journey, ticks its steps below, then asks before it runs. <button type="button" class="pl-link" data-chat="example">Try the example</button></p>`;
    if (!ch) return `<section class="rg-chat" aria-label="Describe a journey">${box}${hint}</section>`;
    const me = `<div class="rg-msg me">${h(ch.text)}</div>`;
    let bot = "";
    const company = q("#client")?.selectedOptions?.[0]?.textContent?.trim() || "this company";
    if (ch.phase === "reading") bot = `<p class="pl-msg">Reading the journey and the open purchase requests…</p>`;
    else if (ch.phase === "error") bot = `<p class="rg-flow-bad">${h(ch.err)}</p>`;
    else if (ch.phase === "nopr") bot = `<p class="rg-jq">${h(ch.company)} has no open purchase request, so a journey from a PR cannot start here.</p>` +
      `<p class="rg-muted">PROCOL DEMO has open PRs whose vendors can sign in and bid. Or start from a new event instead of a PR.</p>` +
      `<div class="rg-jacts">${clientId() !== 198678 && q('#client option[value="198678"]') ? `<button type="button" class="pl-run" data-chat="todemo">Switch to PROCOL DEMO and plan again</button>` : ""}<button type="button" class="pl-link" data-chat="newevent">Use a new event instead</button></div>`;
    else if (ch.phase === "search") {
      const hits = ch.hits.map((k) => S.byKey.get(k)).filter(Boolean);
      bot = hits.length
        ? `<p class="rg-jq">That is not a PR → event → bid → award → PO journey, so I looked through the suite. ${plural(hits.length, "case")} match:</p>` +
          `<ul class="rg-jhits">${hits.map((c) => `<li><code class="rg-id">${h(c.id)}</code><span>${h(c.title)}</span><span class="rg-pill ${c.layer}">${c.layer.toUpperCase()}</span></li>`).join("")}</ul>` +
          `<div class="rg-jacts"><button type="button" class="pl-run" data-chat="tickhits">Tick these ${hits.length}</button></div>`
        : `<p class="rg-jq">That is not a PR → event → bid → award → PO journey, and no runnable case in the suite matches those words. Name the steps (PR, line items, who bids, award, PO), or search the list below.</p>`;
    } else {
      const f = ch.f, st = ch.f ? journeyStages(f) : [];
      const card = ch.f
        ? `<p class="rg-jq">Here is the journey I will test:</p>` +
          `<ol class="rg-jstages">${st.map(([k, v]) => `<li><span class="rg-jst">${h(k)}</span><span>${h(v)}</span></li>`).join("")}</ol>` +
          `<p class="rg-jexp"><b>It passes when:</b> ${h(ch.case.expected)}</p>` +
          `<p class="rg-jtwo">Runs two ways: in the browser, and through Procol’s API — its API copy is ticked with it (pick API only, Browser only or Both on the right).</p>` +
          (ch.notes.length ? `<div class="rg-jnotes"><b>I assumed</b><ul>${ch.notes.map((n) => `<li>${h(n)}</li>`).join("")}</ul></div>` : "")
        : "";
      if (ch.phase === "plan") bot = card + `<div class="rg-jacts"><button type="button" class="pl-run" data-chat="tick">Tick its steps in the suite</button><button type="button" class="pl-link" data-chat="change">Change it</button></div>`;
      else if (ch.phase === "saving") bot = card + `<p class="pl-msg">Adding the journey to the suite and ticking its steps…</p>`;
      else if (ch.phase === "ticked" || ch.phase === "running") {
        const parts = ch.keys.map((k) => S.byKey.get(k)).filter(Boolean);
        const stages = [...new Set(parts.map((c) => stageWord(c.stage)))];
        const mins = parts.reduce((m, c) => m + caseMins(c), 0);
        const done = ch.search
          ? `Ticked ${plural(parts.length, "case")}${stages.length ? ` (${stages.join(", ")})` : ""} — open below and counted in Your run.`
          : `Ticked ${h(ch.case.id)} — the whole journey as one case, ${journeyStages(ch.f).map(([k]) => k).join(" → ")}, run in one browser on the same event. It is listed below and lit on the track in Your run.`;
        bot = card + `<p class="rg-jdone">${icon("check")} ${done}${ch.cleared ? ` Your ${plural(ch.cleared, "earlier tick")} ${ch.cleared === 1 ? "was" : "were"} cleared so only this runs.` : ""}</p>` +
          (ch.phase === "running"
            ? `<p class="pl-msg">${S.run?.done ? "The run finished." : "Running — the run screen shows each step."} <button type="button" class="pl-link" data-chat="openrun">${S.run?.done ? "Open the run" : "Watch it"}</button>${S.run && !S.run.done ? ` <button type="button" class="pl-link rg-stop" data-act="stop"${S.run.stopping ? " disabled" : ""}>${S.run.stopping ? "Stopping…" : "Stop the run"}</button>` : ""}</p>`
            : `<p class="rg-jq">Run the ${ch.search ? "cases" : "journey"} now? ${parts.some((c) => c.layer !== "api") && parts.some((c) => c.layer === "api") ? "It runs in the browser and through the API" : parts.some((c) => c.layer !== "api") ? "It runs in the browser" : "It runs through the API"} on ${h(company)}, about ${Math.max(1, Math.round(mins))} min${!ch.search && flowSpan(parts[0] || {}).includes(4) ? " (bidding and evaluation each stay open 10 min before the award)" : ""}.</p>` +
              `<div class="rg-jacts"><button type="button" class="pl-run" data-chat="run"${S.run && !S.run.done ? " disabled" : ""}>${S.run && !S.run.done ? "A run is going" : `Run the ${ch.search ? "cases" : "journey"}`}</button><button type="button" class="pl-link" data-chat="later">Not now</button></div>`);
      }
    }
    return `<section class="rg-chat" aria-label="Describe a journey">${box}<div class="rg-chat-log" aria-live="polite">${me}<div class="rg-msg bot">${bot}</div></div></section>`;
  }
  function wireChat(el) {
    const form = el.querySelector("[data-chat=form]");
    if (!form) return;
    const ta = form.querySelector("textarea");
    ta.addEventListener("input", () => { S.chatDraft = ta.value; });
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); planFromPrompt(ta.value); } });
    form.addEventListener("submit", (e) => { e.preventDefault(); planFromPrompt(ta.value); });
    el.querySelector("[data-chat=example]")?.addEventListener("click", () => planFromPrompt(EXAMPLE));
    el.querySelector("[data-chat=tick]")?.addEventListener("click", () => tickJourney());
    el.querySelector("[data-chat=tickhits]")?.addEventListener("click", () => tickHits());
    el.querySelector("[data-chat=change]")?.addEventListener("click", () => { S.flow = { mode: "form", f: S.chat.f }; render(); });
    el.querySelector("[data-chat=run]")?.addEventListener("click", () => runJourney());
    el.querySelector("[data-chat=todemo]")?.addEventListener("click", () => {
      const sel = q("#client"), text = S.chat.text;
      sel.value = "198678"; sel.dispatchEvent(new Event("change", { bubbles: true }));
      setTimeout(() => planFromPrompt(text), 300);
    });
    el.querySelector("[data-chat=newevent]")?.addEventListener("click", () => planFromPrompt(`${S.chat.text} — a new event without a PR`));
    el.querySelector("[data-chat=openrun]")?.addEventListener("click", () => { S.runView = true; render(); });
    el.querySelector("[data-chat=later]")?.addEventListener("click", () => { S.chat = null; render(); });
  }

  // ── the run ──────────────────────────────────────────────────────────────
  // The run starts at once. What a case lacks (a setting, a start it cannot build, a step it does not know) is
  // asked when that case comes up — one question at a time, while the other cases go on.
  /** the ticked cases the chosen mode runs: both, the API ones, or the browser ones */
  function modePicked(picked) { const m = S.mode || "both"; return m === "both" ? picked : picked.filter((c) => (m === "api" ? c.layer === "api" : c.layer !== "api")); }
  async function startRun(choice) {
    // API only needs no set-up events (those are built for the browser cases that open them)
    const keys = [...modePicked(pickedCases()).map((c) => c.key), ...((S.mode || "both") === "api" ? [] : runSetup().map((n) => n.id))];
    if (!keys.length) return;
    S.run = { lines: [], results: [], tally: {}, current: "", total: 0, doneCount: 0, done: false, error: null, bugs: [], plainBugs: [], block: "", blocks: [], asks: [], cases: [], since: Date.now(), byId: {}, openSteps: new Set(), keys };
    S.runView = true;
    render();
    try {
      const r = await fetch("/api/regression/run", { method: "POST", headers: { "content-type": "application/json", accept: "text/event-stream" }, body: JSON.stringify({ keys, companyId: S.pack ? S.pack.companyId : clientId(), pack: S.pack ? S.pack.id : undefined, switchSettings: !!choice?.switchSettings, leaveOut: choice?.leaveOut || [] }) });
      if (!r.ok) throw new Error(`the run did not start (${r.status})`);
      const dec = new TextDecoder(); let buf = "";
      const reader = r.body.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, i); buf = buf.slice(i + 2);
          const type = block.match(/^event:\s*(.+)$/m)?.[1] || "message";
          let d = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("\n");
          try { d = JSON.parse(d); } catch {}
          onRunEvent(type, d);
        }
      }
    } catch (e) { S.run.error = e.message; }
    S.run.done = true; S.run.current = "";
    render();
  }
  function onRunEvent(type, d) {
    const R = S.run;
    // AN API CASE'S REQUESTS, LIVE (Aanya, 15 Dec: "instead of the browser it should show the requests log")
    if (type === "request" && d) {
      (R.reqs = R.reqs || []).push({ id: d.id, n: d.n, title: d.title, method: d.method, path: d.path, status: d.status, ms: d.ms, pass: d.pass });
      const list = document.querySelector("#rg-reqs");
      if (list) { list.insertAdjacentHTML("beforeend", reqRow(R.reqs[R.reqs.length - 1])); list.scrollTop = list.scrollHeight; return; }
      render(); return;
    }
    // THE BROWSER, LIVE (Aanya, 13 Dec: "why dont i see the browser running?"): the run already streamed its pictures;
    // this page dropped them. Swapped in place — a full render per picture would make the page jump.
    // THE SUPPLIER'S BROWSER, under the buyer's (14 Dec, as on Home): pane "side" pictures and its caption
    if (type === "frame" && d && d.pane === "side") {
      if (d.label) R.sideLabel = d.label;
      if (d.state) R.sideState = d.state;
      if (d.frame) {
        R.sideFrame = d.frame;
        const img = root().querySelector("#rg-frame-side");
        if (img) { img.src = `data:image/jpeg;base64,${d.frame}`; return; }
      }
      render(); return;
    }
    if (type === "frame" && d && d.frame) {
      R.frame = d.frame;
      const img = root().querySelector("#rg-frame");
      if (img) { img.src = `data:image/jpeg;base64,${d.frame}`; return; }
      render(); return;
    }
    // each browser step as it ends, so the panel moves while a case runs
    if (type === "step" && d) { R.step = `Step ${d.n} of ${d.total} ${d.outcome === "failed" ? "failed" : d.outcome === "skipped" ? "skipped" : "done"}${d.read ? ` — ${String(d.read).slice(0, 120)}` : ""}`; }
    if (type === "order") { R.total = d.total; R.lines.push(d.note); }
    else if (type === "case-start") { R.caseSince = Date.now(); R.cases.push({ id: d.id, title: d.title, index: d.index, total: d.total, status: "", why: "", steps: [] }); R.step = ""; R.current = `${d.index ? `${d.index} of ${d.total} — ` : ""}${d.title || d.id || ""}`; R.total = d.total || R.total; }
    else if (type === "line") {
      if (d.line) R.lines.push(d.line);
      const cur = R.cases[R.cases.length - 1];
      const pl = cur && String(d.line || "").match(/^Plan: \d+ steps — (.+)$/);
      if (pl) cur.steps = pl[1].split(" → ").map((name, i) => ({ n: i + 1, name: name.trim(), state: "wait", read: "" }));
      // an own flow through the API: "✓ 7. Open the pricing round — The app …" (flowApi.ts), and its wait
      const fl = cur && String(d.line || "").match(/^(✓|✗|–) (\d+)\. (.+?) — (.*)$/);
      if (fl) {
        const n = Number(fl[2]);
        let st = cur.steps.find((x) => x.n === n);
        if (!st) { st = { n, name: fl[3], state: "wait", read: "" }; cur.steps.push(st); cur.steps.sort((a, b) => a.n - b.n); }
        st.state = fl[1] === "✓" ? "ok" : fl[1] === "✗" ? "bad" : "skip"; st.read = fl[4].trim().slice(0, 200);
        R.step = `Step ${n} done — ${fl[3]}`;
      }
      const wl = cur && String(d.line || "").match(/^waiting for the bidding window to close — (.+)$/);
      if (wl) R.step = `Waiting for the bidding window to close — ${wl[1]}`;
      const sl = cur && String(d.line || "").match(/^(\d+)\/(\d+) (\S+) (✓|✗|⊘|—)\s*(.*)$/);
      if (sl) {
        const n = Number(sl[1]);
        let st = cur.steps.find((x) => x.n === n);
        if (!st) { st = { n, name: sl[3], state: "wait", read: "" }; cur.steps.push(st); cur.steps.sort((a, b) => a.n - b.n); }
        st.name = sl[3]; st.state = sl[4] === "✓" ? "ok" : sl[4] === "✗" ? "bad" : "skip"; st.read = sl[5].trim().slice(0, 200);
        const next = cur.steps.find((x) => x.n === n + 1); if (next && next.state === "wait") next.state = "run";
      }
    }
    else if (type === "case-done") { const c = d.result || d; const rc = R.cases.find((x) => x.id === c.id); if (rc) { rc.status = c.status; rc.why = String(c.why || ""); for (const st of rc.steps) if (st.state === "run") st.state = "wait"; } R.results.push({ id: c.id, status: c.status, why: String(c.why || "").slice(0, 160) }); R.byId[c.id] = { status: c.status, why: String(c.why || ""), steps: (c.api && c.api.steps) || [] }; if (c.apiRunId) (R.apiRunIds = R.apiRunIds || []).push(String(c.apiRunId)); R.tally[c.status] = (R.tally[c.status] || 0) + 1; R.doneCount++; R.current = ""; }
    else if (type === "block") { R.block = d.say || ""; }
    // a test case got stuck on something I can tell it: one question at a time, the run goes on meanwhile
    else if (type === "ask" && d.ask) { const i = R.asks.findIndex((x) => x.id === d.ask.id); if (i >= 0) R.asks[i] = d.ask; else R.asks.push(d.ask); }
    // A BROWSER STEP'S OWN QUESTION (15 Dec dry run, FLOW-SA0141 step 8): the run waited on "How should I do it?" and
    // this page showed nothing — those come as "tester", not "ask"
    else if (type === "tester" && d.ask) {
      const a = d.ask, id = `t:${a.runId || d.id}:${a.n}`;
      if (a.answered) R.asks = R.asks.filter((x) => !(x.tester && x.n === a.n));
      else if (a.question) {
        const q = { id, tester: true, runId: a.runId, n: a.n, text: a.question, why: a.detail || "", free: "Type how to do it (logins are kept hidden)", options: (a.options || []).map((o) => ({ label: o.label, value: o.id })) };
        const i = R.asks.findIndex((x) => x.id === id); if (i >= 0) R.asks[i] = q; else R.asks.push(q);
      }
    }
    else if (type === "answered") { R.asks = R.asks.filter((x) => x.id !== d.ask); if (d.did) R.lines.push(d.did); }
    else if (type === "waiting") { R.current = `Waiting for your answer on ${d.cases} test case${d.cases === 1 ? "" : "s"}`; }
    else if (type === "finished") { Object.assign(R, { run: d.run, tally: d.tally, bugs: d.bugs, bugsLink: d.bugsLink, report: d.report, workbook: d.workbook, blocks: d.blocks || [], block: "" }); R.done = true; loadPlainBugs(d.run); }
    else if (type === "error") R.error = d.why;
    if (R.results.length % 1 === 0) render();
  }
  async function loadPlainBugs(runId) {
    try {
      const j = await fetch("/api/findings", { cache: "no-store" }).then((r) => r.json());
      S.run.plainBugs = (j.groups || []).filter((g) => (g.runs || []).includes(runId)).map((g) => ({ title: g.plain?.title || g.title, summary: g.plain?.summary || g.rationale }));
      render();
    } catch {}
  }

  async function openCase(key) {
    S.drawer = { key, loading: true }; render();
    try {
      const j = await fetch(`/api/regression/case?key=${encodeURIComponent(key)}`, { cache: "no-store" }).then((r) => r.json());
      if (!j.case) throw new Error(j.why || "not found");
      S.drawer = { key, case: j.case, startsFrom: j.startsFrom };
    } catch (e) { S.drawer = null; S.err = e.message; }
    render();
  }

  // ── wiring ───────────────────────────────────────────────────────────────
  function wire(el) {
    el.querySelector("[data-act=retry]")?.addEventListener("click", () => load(true));
    wireFlow(el);
    wireChat(el);
    wireStop(el);
    document.querySelector("#rg-ctx [data-act=rebuild]")?.addEventListener("click", async () => { S.rebuilding = true; render(); await fetch("/api/regression/rebuild", { method: "POST" }).catch(() => {}); S.rebuilding = false; await load(true); });
    const qel = el.querySelector("#rg-q");
    if (qel) { let t; qel.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => { S.q = qel.value.trim(); render(); const n = root().querySelector("#rg-q"); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 200); }); }
    for (const name of ["layer", "pri", "run"]) el.querySelectorAll(`input[name="rg-${name}"]`).forEach((r) => r.addEventListener("change", () => { S.f[name] = r.value; render(); }));
    el.querySelectorAll('input[name="rg-depth"]').forEach((r) => r.addEventListener("change", () => { S.depth = r.value; render(); }));
    el.querySelectorAll('input[name="rg-mode"]').forEach((r) => r.addEventListener("change", () => { S.mode = r.value; try { localStorage.setItem("rg.mode", r.value); } catch {} render(); }));
    el.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", (e) => { if (e.target.closest("input")) return; const id = b.dataset.toggle; if (S.open.has(id)) S.open.delete(id); else S.open.add(id); render(); }));
    el.querySelectorAll("[data-ftoggle]").forEach((b) => b.addEventListener("click", () => { const id = b.dataset.ftoggle; if (S.openF.has(id)) S.openF.delete(id); else S.openF.add(id); render(); }));
    el.querySelectorAll("input[data-key]").forEach((cb) => cb.addEventListener("change", () => { if (cb.checked) tick(cb.dataset.key); else untick(cb.dataset.key); if (S.pack && !S.pack.keys.includes(cb.dataset.key)) { S.pack = null; try { localStorage.removeItem("rg.pack"); } catch {} } render(); }));
    el.querySelectorAll("input[data-setup]").forEach((cb) => cb.addEventListener("change", () => { if (cb.checked) tickSetup(cb.dataset.setup); else untickSetup(cb.dataset.setup); render(); }));
    el.querySelectorAll("[data-unsetup]").forEach((b) => b.addEventListener("click", () => { untickSetup(b.dataset.unsetup); render(); }));
    el.querySelectorAll("input[data-mod]").forEach((cb) => cb.addEventListener("change", (e) => { e.stopPropagation(); const rows = (S.byModule.get(cb.dataset.mod) || []).filter(matches).filter(depthOk); for (const c of rows) cb.checked ? tick(c.key) : untick(c.key); sweep(); render(); }));
    el.querySelectorAll("input[data-feat]").forEach((cb) => cb.addEventListener("change", () => { const rows = (S.byFeature.get(cb.dataset.feat) || []).filter(matches).filter(depthOk); for (const c of rows) cb.checked ? tick(c.key) : untick(c.key); sweep(); render(); }));
    el.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => openCase(b.dataset.open)));
    el.querySelector("[data-act=close]")?.addEventListener("click", () => { S.drawer = null; render(); });
    el.querySelectorAll("[data-tick]").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.tick; if (S.picked.has(k)) untick(k); else tick(k); render(); }));
    el.querySelector("[data-act=clear]")?.addEventListener("click", () => { S.picked.clear(); S.pinned.clear(); S.pack = null; try { localStorage.removeItem("rg.pack"); } catch {} sweep(); render(); });
    el.querySelector("[data-act=run]")?.addEventListener("click", () => startRun({}));
    el.querySelector("[data-act=export-postman]")?.addEventListener("click", exportPostman);
    el.querySelectorAll("[data-pack]").forEach((b) => b.addEventListener("click", () => { pickPack(b.dataset.pack); render(); }));
    el.querySelectorAll("[data-lsteps]").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.lsteps; const R = S.run; if (!R) return; if (R.openSteps.has(k)) R.openSteps.delete(k); else R.openSteps.add(k); render(); }));
    el.querySelectorAll("[data-ask]").forEach((b) => b.addEventListener("click", () => answerAsk(b.dataset.ask, b.dataset.v)));
    el.querySelector("[data-askform]")?.addEventListener("submit", (e) => { e.preventDefault(); const v = e.target.querySelector("input").value.trim(); if (v) answerAsk(e.target.dataset.askform, v); });
    el.querySelector("[data-act=runview-open]")?.addEventListener("click", () => { S.runView = true; render(); });
  }

  function route() { if (/^#\/(regression|run-tests)\b/.test(location.hash)) load(false); }
  window.addEventListener("hashchange", route);
  route();
})();
