/**
 * HOME — the guide. One testing session, asked one step at a time (src/session/guide.ts, routes/guidedSession.ts).
 *
 *   Where should I test?  →  What should I test?  →  Here's what I'll test  →  it tries each flow once  →
 *   it writes the test cases (saying from which flow or rule)  →  the run, and what it found.
 *
 * The page is a short vertical line of six steps. A step that is done is one line; the step in hand is a
 * card with one question on it. Whenever spine.ai cannot go on by itself it asks, on the card, and goes on
 * with the answer. Everything shown comes from GET /api/session/<id>/guide, already in plain words; the page
 * only paints it. A step that takes time streams short lines (POST …/where | read | auto | go | recheck); a
 * page that reloads mid-step picks the same lines up again (GET …/live).
 *
 * House rules: as few words as the step needs, no ids or setting names on screen, no dates, every wait says
 * what it is waiting for. The paper tokens (home.css) for both themes. Loaded after home.js.
 */
(function () {
  "use strict";
  const $ = (sel, el = document) => el.querySelector(sel);
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const icon = (name, cls = "") => `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const root = () => $("#gd-root");
  const KEY = "spine.guide.session";
  const UAT = "https://cpanel.ag-ri.in";

  const STEPS = [["where", "Where"], ["what", "What"], ["plan", "Plan"], ["check", "Quick check"], ["cases", "Test cases"], ["run", "Run"]];
  const ORDER = STEPS.map((s) => s[0]);
  const DEPTHS = [["quick", "Quick", "The main paths, and what must be refused"], ["standard", "Standard", "Also limits, who is allowed, each stage, settings"], ["deep", "Deep", "Everything, including timing and unusual values"]];

  const G = {
    id: null,          // the session in hand (none until the first answer)
    view: null,        // GET …/guide
    show: null,        // a step the tester opened; null follows the step in hand
    live: null,        // the step that is running: what it said so far
    form: {},          // what is typed or ticked, kept across repaints
    files: [],         // files picked for the document step
    open: new Set(),   // what is unfolded (flows, cases, groups, lists)
    questions: [],     // open questions, in the order asked
    places: [],        // companies to choose from
    earlier: null,     // the list of earlier tests, when shown
    err: null,
    ready: false,
  };

  // ── talking to the server ────────────────────────────────────────────────
  async function json(method, path, body) {
    const r = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.why || d.error || "The server did not answer."); e.status = r.status; throw e; }
    return d;
  }
  /** A streamed step: each {type, …} goes to on(); resolves when the stream ends. */
  async function stream(method, path, body, on) {
    const r = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok || !r.body) throw new Error("The server did not answer.");
    const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let at;
      while ((at = buf.indexOf("\n\n")) >= 0) {
        const chunk = buf.slice(0, at); buf = buf.slice(at + 2);
        let ev = ""; let data = "";
        for (const l of chunk.split("\n")) { if (l.startsWith("event:")) ev = l.slice(6).trim(); else if (l.startsWith("data:")) data += l.slice(5).trim(); }
        if (!data) continue;
        try { const j = JSON.parse(data); on({ type: j.type || ev, ...j }); } catch { /* not ours */ }
      }
    }
  }
  const sid = () => encodeURIComponent(G.id);
  const remember = () => { try { G.id ? localStorage.setItem(KEY, G.id) : localStorage.removeItem(KEY); } catch {} };

  async function loadView() {
    if (!G.id) { G.view = null; G.questions = []; return; }
    try { setView(await json("GET", `/api/session/${sid()}/guide`)); }
    catch (e) { if (e.status === 404) { G.id = null; G.view = null; G.questions = []; remember(); } else G.err = e.message; }
  }
  function setView(v) {
    if (!v) return;
    G.view = v;
    G.questions = v.questions || [];
    if (G.form.flows == null && v.plan) G.form.flows = new Set(v.plan.modules.flatMap((m) => m.flows.filter((f) => f.on).map((f) => f.id)));
    if (!G.form.depth && v.plan) G.form.depth = v.plan.depth;
  }
  async function loadPlaces() {
    const [p, d] = await Promise.all([
      json("GET", "/api/session/env/profiles").catch(() => ({ profiles: [] })),
      json("GET", `/api/session/env/describe?url=${encodeURIComponent(UAT)}`).catch(() => ({ companies: [] })),
    ]);
    const seen = new Set(); const out = [];
    for (const x of p.profiles || []) { if (seen.has(x.companyId)) continue; seen.add(x.companyId); out.push({ id: x.companyId, name: x.companyName || x.label, profileId: x.id, vendors: x.snapshot?.vendors?.count ?? null, uat: x.kind === "uat", url: x.url }); }
    for (const c of d.companies || []) { if (seen.has(c.id) || c.signIn === "token") continue; seen.add(c.id); out.push({ id: c.id, name: c.name, profileId: null, vendors: null, uat: true, url: UAT }); }
    G.places = out;
  }

  // ── a step that takes time ───────────────────────────────────────────────
  const newLive = (action) => ({ action, phase: action === "auto" ? "check" : action, text: "", doing: "", notes: [], flows: {}, current: null, frame: null, sections: [], cases: [], results: [], cur: null, watch: null, total: 0, error: null, flowsFor: [], rules: 0, chat: [], typing: "" });
  /**
   * THE RUN AS A CONVERSATION (3 Dec 2026, the tester: "it should look like a claude chat, how we perform testing,
   * rather than random things appearing"). Every event becomes a line someone said: spine.ai says what it is doing
   * and what it concluded, the app says what the screen showed, the tester's answers are theirs. Kept per run,
   * at most 400 lines; the latest case is what the tester reads.
   */
  const CHAT_MAX = 400;
  function chatSay(L, who, text, kind) {
    if (!text) return;
    const last = L.chat[L.chat.length - 1];
    if (last && last.who === who && last.text === text) return; // the same line twice in a row says nothing new
    L.chat.push({ who, text: String(text), kind: kind || "", at: Date.now() });
    if (L.chat.length > CHAT_MAX) L.chat.splice(0, L.chat.length - CHAT_MAX);
  }
  function chatFeed(L, e) {
    const company = (G.view && G.view.where && G.view.where.company) || "the company";
    if (e.type === "case-start") {
      chatSay(L, "spine", `Test case ${e.index || "?"} of ${e.total || L.total || "?"}: ${e.title}`, "case");
      chatSay(L, "spine", `Signing in with the saved buyer login on ${company} and opening the screen this case starts on.`);
      L.typing = "";
    } else if (e.type === "plan" && Array.isArray(e.steps) && e.steps.length) {
      chatSay(L, "spine", `My steps for this one:\n${e.steps.map((x) => `${x.n}. ${x.words}`).join("\n")}`, "steps");
    } else if (e.type === "spot" && e.target) {
      L.typing = `${VERB_CHAT[e.action] || e.action || "At"} ${e.target}`;
    } else if (e.type === "step") {
      const st = L.watch && L.watch.steps ? L.watch.steps.find((x) => x.n === e.n) : null;
      const words = st ? st.words : `step ${e.n}`;
      if (e.outcome === "done") chatSay(L, "spine", `Step ${e.n} of ${e.total} done — ${words}`, "ok");
      else if (e.outcome === "failed") chatSay(L, "spine", `Step ${e.n} of ${e.total} did not go through — ${words}`, "bad");
      else chatSay(L, "spine", `Step ${e.n} of ${e.total} skipped — ${words}`, "skip");
      if (e.read) chatSay(L, "app", e.read, "read");
      L.typing = "";
    } else if (e.type === "doing" && e.text) {
      chatSay(L, "spine", e.text);
    } else if (e.type === "note" && e.text) {
      chatSay(L, "spine", e.text, "note");
    } else if (e.type === "ask" && e.question && e.question.source !== "flows" && e.question.source !== "cases") {
      const q = e.question;
      const opts = Array.isArray(q.options) && q.options.length ? `\n${q.options.map((o, i) => `${i + 1}. ${o.label || o}`).join("\n")}` : "";
      chatSay(L, "spine", `${q.text || "I have a question."}${q.why ? `\n${q.why}` : ""}${opts}`, "ask");
    } else if (e.type === "answered" && e.question) {
      const a = e.answer && (e.answer.text || e.answer.label || e.answer.option);
      chatSay(L, "you", a ? String(a) : "Answered.", "answer");
    } else if (e.type === "case-done") {
      chatSay(L, "spine", `Result: ${e.status}.${e.why ? ` ${e.why}` : ""}${e.bug ? `\nBug: ${e.bug}` : ""}`, e.status === "Passed" ? "pass" : e.status === "Failed" ? "fail" : "end");
      L.typing = "";
    } else if (e.type === "error" && e.why) {
      chatSay(L, "spine", e.why, "bad");
    }
  }
  const VERB_CHAT = { click: "Clicking", fill: "Typing into", type: "Typing into", select: "Choosing in", check: "Ticking", upload: "Uploading to", hover: "Looking at", press: "Pressing", read: "Reading", scroll: "Scrolling to", dblclick: "Double-clicking" };
  /** the conversation panel: who said what, newest at the end, the screen's own words set apart */
  function chatHtml(L) {
    if (!L || !L.chat || !L.chat.length) return "";
    const who = { spine: "spine.ai", app: "The screen", you: "You" };
    const lines = L.chat.slice(-120).map((m) => `<div class="gd-msg is-${m.who}${m.kind ? ` k-${m.kind}` : ""}"><span class="gd-msg-who">${who[m.who] || m.who}</span><div class="gd-msg-text">${h(m.text).replace(/\n/g, "<br>")}</div></div>`).join("");
    const typing = L.typing && L.cur ? `<div class="gd-msg is-spine k-typing"><span class="gd-msg-who">spine.ai</span><div class="gd-msg-text">${h(L.typing)}…</div></div>` : "";
    return `<div id="gd-chat" class="gd-chat" aria-live="polite" aria-label="What spine.ai is doing, as a conversation">${lines}${typing}</div>`;
  }
  function hear(e) {
    const L = G.live; if (!L) return;
    let repaint = true;
    chatFeed(L, e);
    if (e.type === "spot") repaint = true;
    if (e.type === "phase") { L.phase = e.phase; L.text = e.text || L.text; L.doing = ""; if (e.flows) { L.flowsFor = e.flows; L.rules = e.rules || 0; } if (e.phase === "write") L.frame = null; G.show = null; }
    else if (e.type === "doing") { L.doing = e.text; sideCaption(); const n = $("#gd-doing"); if (n) { n.textContent = e.text; repaint = false; } }
    else if (e.type === "note") L.notes.push(e.text);
    else if (e.type === "flow-start") { L.current = e.id; L.flows[e.id] = { state: "running", since: e.at || Date.now() }; L.doing = ""; L.frame = null; sideClear(); }
    else if (e.type === "flow-done") { L.flows[e.id] = { state: e.result, why: e.why }; L.current = null; G.questions = G.questions.filter((q) => q.source !== "runner"); }
    else if (e.type === "frame" && e.pane === "side") { vendorFrame(e); }
    else if (e.type === "frame") { L.frame = e.frame; sideFrame(e.frame); window.spineWatch?.frame(e.frame); const img = $("#gd-frame"); if (img) { img.src = `data:image/jpeg;base64,${e.frame}`; img.hidden = false; img.alt = "The browser, live"; repaint = false; } }
    // Watch live: the case's browser steps, how each ended, and the control each action lands on
    else if (e.type === "plan") { if (L.watch && L.watch.id === e.id) { L.watch.steps = e.steps || []; L.watch.outcome = {}; L.watch.run = e.run; L.watch.read = ""; L.watch.spot = null; window.spineWatch?.update(L.watch); } }
    else if (e.type === "step") { if (L.watch && L.watch.id === e.id) { L.watch.outcome[e.n] = e.outcome; if (e.read) L.watch.read = e.read; window.spineWatch?.update(L.watch); } }
    else if (e.type === "spot") { if (L.watch) { L.watch.spot = { step: e.step, action: e.action, target: e.target }; window.spineWatch?.update(L.watch); } repaint = false; }
    else if (e.type === "section-start") L.sections.push({ kind: e.kind, label: e.label, how: e.how, planned: e.planned, count: 0, live: true });
    else if (e.type === "case") { L.cases.push({ ...e.case, module: e.module }); const sec = L.sections.at(-1); if (sec) sec.count++; }
    else if (e.type === "section-done") { const sec = L.sections.findLast((x) => x.kind === e.kind && x.live); if (sec) { sec.live = false; sec.count = e.count; } }
    else if (e.type === "case-start") { vendorClear(); L.cur = { ...e, since: e.at || Date.now() }; L.total = e.total || L.total; L.doing = ""; L.frame = null; L.watch = { id: e.id, title: e.title, steps: [], outcome: {}, spot: null, read: "" }; if (!sideOn() && window.spineWatch?.liveCase()) window.spineWatch.open(L.watch); }
    else if (e.type === "case-done") { L.results.push(e); L.cur = null; if (L.watch && L.watch.id === e.id) { L.watch.done = e.status; window.spineWatch?.update(L.watch); } G.questions = G.questions.filter((q) => q.source !== "runner"); }
    else if (e.type === "ask" && e.question) { if (e.question.source !== "flows" && e.question.source !== "cases" && !G.questions.some((q) => q.qid === e.question.qid)) G.questions.push(e.question); }
    else if (e.type === "answered" && e.question) G.questions = G.questions.filter((q) => q.qid !== e.question.qid);
    else if (e.type === "closed") G.questions = G.questions.filter((q) => q.qid !== e.qid);
    else if (e.type === "error") L.error = e.why || "Something stopped this step.";
    else if (e.type === "done" || e.type === "view" || e.type === "idle") { if (e.view) { L.gotView = true; setView(e.view); } repaint = false; }
    else repaint = false;
    if (repaint) paintSoon();
  }
  async function settle() {
    const L = G.live; if (!L) return;
    if (!L.gotView) await loadView();
    G.err = L.error || null;
    if (L.action === "where" && /API address/.test(G.err || "")) G.form.more = true;
    // the company chosen here is the company the rest of spine.ai works on too (the shell's own picker, hidden on Home)
    if (L.action === "where" && !L.error) {
      const id = String(G.places.find((p) => p.name === G.view?.where?.company)?.id ?? "");
      const sel = document.getElementById("client");
      if (id && sel && sel.value !== id && [...sel.options].some((o) => o.value === id)) { sel.value = id; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    }
    const wrote = L.action === "auto" && !L.error;
    G.live = null; G.show = null;
    if (wrote || L.action === "read") { G.form.flows = null; setView(G.view); }
    try { window.spineMascot?.busy(false, "guide"); if (!L.error) window.spineMascot?.cheer(); } catch {}
    if (G.ending) return endTest();
    paint();
    focusNow();
  }
  function endTest() {
    G.ending = false; G.id = null; remember(); G.view = null; G.form = {}; G.files = []; G.open.clear(); G.questions = []; G.show = null; G.err = null; G.earlier = null;
    paint(); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  /** Start a step and listen to it until it ends. */
  async function act(action, body) {
    if (G.live) return;
    G.err = null;
    try {
      if (!G.id) { G.id = (await json("POST", "/api/session/start", { name: "Untitled session" })).id; remember(); }
    } catch (e) { G.err = e.message; return paint(); }
    G.live = newLive(action); G.show = null;
    try { window.spineMascot?.busy(true, "guide"); } catch {}
    paint(); focusNow();
    try { await stream("POST", `/api/session/${sid()}/${action}`, body || {}, hear); }
    catch { return recover(); }
    await settle();
  }
  /** The stream broke (the network, or spine.ai restarting). Wait for the server, then pick the step up or say it stopped. */
  async function recover() {
    const L = G.live; if (!L) return;
    L.doing = "Reconnecting"; paint();
    let back = false;
    for (let i = 0; i < 20 && !back; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      try { setView(await json("GET", `/api/session/${sid()}/guide`)); back = true; } catch { /* still away */ }
    }
    if (back && G.view?.busy) return follow(true);
    L.gotView = back;
    L.error = back ? "That step stopped before it finished. Start it again." : "I can't reach spine.ai. Check that it is running, then reload.";
    await settle();
  }
  /** The page came back while a step was still going: listen to the rest of it. */
  async function follow(keep) {
    const busy = G.view?.busy;
    if (!keep) { if (!busy) return; G.live = newLive(busy.action); }
    try { window.spineMascot?.busy(true, "guide"); } catch {}
    paint();
    try { await stream("GET", `/api/session/${sid()}/live`, undefined, hear); } catch { return recover(); }
    await settle();
  }

  // ── where things stand ───────────────────────────────────────────────────
  function cur() {
    const L = G.live;
    if (L) return L.action === "where" ? "where" : L.action === "read" ? "what" : L.action === "auto" ? (L.phase === "write" ? "cases" : "check") : "run";
    // a run started elsewhere (another tab, the API) that is going or waiting on a question: show the run (16 Dec)
    if (G.view?.busy?.action === "go" || G.questions.some((q) => q.step === "run")) return "run";
    return G.view?.at || "where";
  }
  const shown = () => G.show || cur();
  const qFor = (step) => { const map = { where: ["environment"], plan: ["requirement"], check: ["sanity"], cases: ["cases", "sanity"], run: ["run"] }[step] || []; return G.questions.filter((q) => map.includes(q.step)); };

  // ── the run's browser beside the guide ──────────────────────────────────
  // Aanya, 13 Dec: "side by side, on the right side, the whole Chrome screen with a cursor to navigate". While a
  // flow runs (the quick check, or the run), the browser's live picture fills the right of the page. Its ids are
  // the ones Take control (liveControl.js) looks for, so the cursor, tabs, address bar and Hand back come with it.
  // Always there once the session has a plan (not only while a flow runs: "I still don't see the browser on the right").
  const wantSide = () => !!G.id && ["plan", "check", "cases", "run"].includes(cur());
  const sideOn = () => document.documentElement.classList.contains("gd-has-side");
  function side(on) {
    let s = document.getElementById("gd-side");
    if (!on) { if (s) { s.hidden = true; const img = s.querySelector("#gd-watch-frame"); if (img) { img.hidden = true; img.removeAttribute("src"); } const w = s.querySelector(".gd-side-wait"); if (w) w.hidden = false; } document.documentElement.classList.remove("gd-has-side"); return; }
    if (!s) {
      s = document.createElement("aside");
      s.id = "gd-side"; s.className = "gd-side"; s.setAttribute("aria-label", "The run's browser, live");
      s.innerHTML =
        `<div class="gd-side-grip" role="separator" aria-orientation="vertical" aria-label="Drag to resize the browser" tabindex="0" title="Drag to resize · double-click for half and half"></div>` +
        `<div class="gd-side-h"><b>Browser</b><span class="gd-side-tag">Live</span><span id="gd-side-cap" class="gd-side-cap"></span></div>` +
        `<div class="gd-half-h gd-buyer-h" hidden><b>Buyer</b><span>${h(G.view?.where?.company || "the client")}</span></div>` +
        `<div id="gd-watch-panel" class="gd-side-panel"><img id="gd-watch-frame" class="gd-side-frame" alt="" hidden><p class="gd-side-wait">The browser shows here as soon as a flow opens it — press Start testing.</p></div>` +
        // the vendor portal, when a case signs in as a vendor: the lower half (Aanya, 16 Dec: "upper buyer side, lower vendor side")
        `<div class="gd-half-h gd-vendor-h" hidden><b>Vendor</b><span id="gd-vendor-cap"></span></div>` +
        `<div id="gd-vendor-panel" class="gd-side-panel gd-vendor-panel" hidden><img id="gd-vendor-frame" class="gd-side-frame" alt="The vendor portal, live"></div>`;
      document.body.appendChild(s);
      sideGrip(s.querySelector(".gd-side-grip"));
    }
    s.hidden = false;
    document.documentElement.classList.add("gd-has-side");
    sideTag();
    if (G.live?.frame) sideFrame(G.live.frame);
    sideCaption();
  }
  // The split is the tester's: drag the browser's left edge (or arrow keys on it); double-click goes back to half
  // and half. The width is kept in this browser only (Aanya, 13 Dec: "make the browser adjustable … or equal").
  const SIDE_KEY = "spine.guide.sideWidth";
  const sideMin = () => Math.max(360, innerWidth * 0.25);
  // the steps column always keeps 560px right of the sidebar (13 Dec: innerWidth - 420 let the browser squeeze the
  // steps to one word a line, the sidebar included in those 420)
  const sideMax = () => { const left = document.querySelector("main.views")?.getBoundingClientRect().left || 0; return Math.max(sideMin(), innerWidth - left - 560); };
  /** Half and half: the space right of the sidebar, split equally between the steps and the browser. */
  const sideEqual = () => { const left = document.querySelector("main.views")?.getBoundingClientRect().left || 0; return (innerWidth - left) / 2; };
  let sideSaved = false;
  function setSideWidth(px, save) {
    const root = document.documentElement;
    if (px == null) { sideSaved = false; if (save) { try { localStorage.removeItem(SIDE_KEY); } catch {} } px = sideEqual(); save = false; }
    else if (save) sideSaved = true;
    const w = Math.round(Math.min(sideMax(), Math.max(sideMin(), px)));
    root.style.setProperty("--gd-side-w", `${w}px`);
    if (save) { try { localStorage.setItem(SIDE_KEY, String(w / innerWidth)); } catch {} }
  }
  function sideGrip(grip) {
    if (!grip) return;
    let f = 0; try { f = Number(localStorage.getItem(SIDE_KEY)); } catch {}
    if (f > 0 && f < 1) { sideSaved = true; setSideWidth(f * innerWidth, false); } else setSideWidth(null, false);
    addEventListener("resize", () => { if (!sideSaved) setSideWidth(null, false); else { try { const g = Number(localStorage.getItem(SIDE_KEY)); if (g > 0 && g < 1) setSideWidth(g * innerWidth, false); } catch {} } });
    grip.addEventListener("pointerdown", (e) => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId); document.documentElement.classList.add("gd-resizing");
      const move = (ev) => setSideWidth(innerWidth - ev.clientX, false);
      const up = (ev) => { grip.releasePointerCapture(e.pointerId); grip.removeEventListener("pointermove", move); grip.removeEventListener("pointerup", up); document.documentElement.classList.remove("gd-resizing"); setSideWidth(innerWidth - ev.clientX, true); };
      grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", up);
    });
    grip.addEventListener("dblclick", () => setSideWidth(null, true));
    grip.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      const now = document.getElementById("gd-side")?.getBoundingClientRect().width || innerWidth / 2;
      setSideWidth(now + (e.key === "ArrowLeft" ? 40 : -40), true);
    });
  }
  /** "Live" only while a flow drives the browser; otherwise the picture is the last screen it showed (15 Dec). */
  function sideTag() {
    const tag = document.querySelector("#gd-side .gd-side-tag"); if (!tag) return;
    const L = G.live; const driving = !!L && (L.action === "run" || (L.action === "auto" && L.phase !== "write"));
    const img = document.getElementById("gd-watch-frame"); const shown = !!img && !img.hidden && !!img.getAttribute("src");
    tag.hidden = !driving && !shown;
    tag.classList.toggle("last", !driving);
    tag.textContent = driving ? "Live" : "Last screen";
  }
  function sideFrame(b64) {
    const img = document.getElementById("gd-watch-frame"); if (!img || !b64 || !document.getElementById("gd-side")) return;
    img.src = `data:image/jpeg;base64,${b64}`; img.hidden = false; img.alt = "The browser, live";
    const w = document.querySelector("#gd-side .gd-side-wait"); if (w) w.hidden = true;
    sideTag();
  }
  /** The vendor portal's picture: the side splits in two, buyer on top, vendor below. */
  function vendorFrame(e) {
    const s = document.getElementById("gd-side"); if (!s) return;
    s.classList.add("split");
    for (const n of s.querySelectorAll(".gd-half-h, #gd-vendor-panel")) n.hidden = false;
    if (e.label) { const c = document.getElementById("gd-vendor-cap"); if (c) c.textContent = String(e.label).replace(/^Vendor portal\s*·\s*/i, ""); }
    if (e.frame) { const img = document.getElementById("gd-vendor-frame"); if (img) img.src = `data:image/jpeg;base64,${e.frame}`; }
  }
  /** Back to one picture (a new case starts with the buyer only). */
  function vendorClear() {
    const s = document.getElementById("gd-side"); if (!s) return;
    s.classList.remove("split");
    for (const n of s.querySelectorAll(".gd-half-h, #gd-vendor-panel")) n.hidden = true;
    const img = document.getElementById("gd-vendor-frame"); if (img) img.removeAttribute("src");
  }
  /** A new flow: the last flow's picture goes, the panel says the browser is coming. */
  function sideClear() {
    const img = document.getElementById("gd-watch-frame"); if (img) { img.hidden = true; img.removeAttribute("src"); }
    const w = document.querySelector("#gd-side .gd-side-wait"); if (w) { w.hidden = false; w.textContent = "Opening the browser for this flow…"; }
    sideTag();
  }
  function sideCaption() {
    const c = document.getElementById("gd-side-cap"); const L = G.live; if (!c || !L) return;
    const name = L.current ? (G.view?.plan?.modules || []).flatMap((m) => m.flows).find((f) => f.id === L.current)?.name : L.cur?.title;
    c.textContent = [name, L.doing].filter(Boolean).join(" · ");
  }

  // ── painting ─────────────────────────────────────────────────────────────
  let queued = false;
  function paintSoon() { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; paint(); stickChat(); }); }
  function stickChat() {
    const ch = document.getElementById("gd-chat"); if (ch) ch.scrollTop = ch.scrollHeight;
    const L = G.live; if (L && L.watch && window.spineWatch && window.spineWatch.chat) window.spineWatch.chat(chatHtml(L));
  }
  function paint() {
    const el = root(); if (!el) return;
    side(wantSide());
    // keep what is being typed
    const a = document.activeElement; const keep = a && el.contains(a) && a.id ? { id: a.id, s: a.selectionStart, e: a.selectionEnd } : null;
    const now = cur(); const at = ORDER.indexOf(now); const open = shown();
    el.innerHTML =
      `<div class="gd-top"><h1 class="gd-title">${h(G.view?.what?.title || "What should spine.ai test today?")}</h1><span class="gd-top-acts">${G.id ? `<button type="button" class="gd-link" data-act="new"${G.live ? " disabled" : ""}>${icon("plus")}New test</button><button type="button" class="gd-link danger" data-act="end"${G.ending ? " disabled" : ""}>${icon("square")}${G.ending ? "Ending…" : "End this test"}</button>` : ""}<button type="button" class="gd-link" data-act="earlier">${icon("history")}Earlier tests</button></span></div>` +
      (G.earlier ? earlierPanel() : "") +
      `<ol class="gd-steps">${STEPS.map(([key, label], i) => {
        const state = i < at ? "done" : i === at ? "now" : "todo";
        const isOpen = open === key && state !== "todo";
        return `<li class="gd-node ${state}${isOpen ? " open" : ""}" data-node="${key}"><span class="gd-dot" aria-hidden="true">${state === "done" ? icon("check") : i + 1}</span><div class="gd-main">` +
          `<button type="button" class="gd-line" data-act="show" data-step="${key}"${state === "todo" || (isOpen && state === "now") ? " disabled" : ""}><span class="gd-label">${h(label)}</span><span class="gd-sum">${isOpen ? "" : h(summary(key, state))}</span>${state === "done" && !isOpen ? `<span class="gd-change">${key === "check" || key === "cases" ? "Open" : "Change"}</span>` : ""}${state === "done" && isOpen ? `<span class="gd-change">Close</span>` : ""}</button>` +
          (isOpen ? `<div class="gd-card">${key === "plan" ? "" : ask(key)}${body(key)}${G.err && key === now && !G.live ? `<p class="gd-msg bad" role="alert">${h(G.err)}</p>` : ""}</div>` : "") +
          `</div></li>`;
      }).join("")}</ol>`;
    if (keep) { const n = document.getElementById(keep.id); if (n) { n.focus({ preventScroll: true }); try { n.setSelectionRange(keep.s, keep.e); } catch {} } }
    G.ready = true;
  }
  function focusNow() { const n = $(`.gd-node.now`, root() || document); if (n && document.documentElement.dataset.view === "home") n.scrollIntoView({ block: "nearest", behavior: "smooth" }); }

  function summary(key, state) {
    const v = G.view; if (!v || state === "todo") return "";
    if (key === "where") return v.where && !v.where.error ? `${v.where.company}${v.where.settings ? ` · ${v.where.settings} settings read` : ""}${v.where.canRun ? ` · ${v.where.vendors ? plural(v.where.vendors, "test vendor") : "no test vendor"}` : ` · ${v.where.place}`}` : "";
    if (key === "what") return v.what ? v.what.file || (v.what.brief ? `“${v.what.brief}”` : v.what.title) : "";
    if (key === "plan") return v.plan ? `${plural(G.form.flows ? G.form.flows.size : v.plan.modules.reduce((n, m) => n + m.flows.filter((f) => f.on).length, 0), "flow")} · ${plural(v.plan.rules.length, "rule")}` : "";
    if (key === "check") { const L = G.live; if (L?.action === "auto" && Object.keys(L.flows).length) { const all = Object.values(L.flows).filter((f) => !/^Stopped before/.test(f.why || "")); return all.length ? `${all.filter((f) => f.state === "works" || f.state === "partly").length} of ${all.length} work` : "Skipped"; } return v.check ? `${v.check.works} of ${v.check.total} work` : "Skipped"; }
    if (key === "cases") return v.cases ? plural(v.cases.total, "test case") : "";
    return "";
  }
  const body = (key) => ({ where: whereBody, what: whatBody, plan: planBody, check: checkBody, cases: casesBody, run: runBody }[key]());
  const since = (ms) => (ms ? `<i class="gd-since" data-since="${Number(ms)}">${sinceWords(ms)}</i>` : "");
  const sinceWords = (ms) => { const m = Math.floor((Date.now() - Number(ms)) / 60000); return m >= 1 ? ` · ${m} min` : ""; };
  setInterval(() => { for (const n of document.querySelectorAll(".gd-since[data-since]")) n.textContent = sinceWords(n.dataset.since); }, 5000);
  const working = (text, sub) => `<p class="gd-working"><i class="gd-spin" aria-hidden="true"></i><span>${h(text)}</span>${sub != null ? `<small id="gd-doing">${h(sub)}</small>` : ""}</p>`;
  const notes = (L) => (L?.notes?.length ? `<ul class="gd-notes">${L.notes.slice(-3).map((n) => `<li>${h(n)}</li>`).join("")}</ul>` : "");

  // ── a question spine.ai asks ─────────────────────────────────────────────
  function ask(step) {
    const qs = qFor(step); if (!qs.length) return "";
    const Q = qs.find((q) => q.blocking) || qs[0];
    const many = Q.kind === "many"; const sug = String(Q.suggested || "").split(",").filter(Boolean);
    const typed = Q.kind === "text" || !Q.options.length;
    const picked = G.form[`q:${Q.qid}`] || sug;
    const talk = Q.source === "interview" || !!Q.free; // a choice, or the tester's own words (asked before testing, or by a test case that got stuck)
    const rows = !many && Q.options.some((o) => o.means); // choices that say what they lead to are shown as rows
    const mine = qs.filter((q) => q.source === "interview");
    return (
      `<div class="gd-ask${Q.blocking ? " waiting" : ""}" data-qid="${h(Q.qid)}">` +
      `<p class="gd-ask-q">${h(Q.text)}</p>${Q.why ? `<p class="gd-ask-why">${h(Q.why)}</p>` : ""}` +
      (typed ? `<form class="gd-ask-form" data-form="answer"><input id="gd-q-${h(Q.qid)}" type="text" data-f="qa:${h(Q.qid)}" value="${h(G.form[`qa:${Q.qid}`] || "")}" placeholder="Your answer" aria-label="Your answer" autocomplete="off"><button type="submit" class="gd-btn small primary">Answer</button></form>` : "") +
      (Q.options.length ? `<div class="gd-opts${rows ? " rows" : ""}">${Q.options.map((o) => `<button type="button" class="gd-opt${!typed && !many && sug.includes(o.value) ? " best" : ""}${many && picked.includes(o.value) ? " on" : ""}" data-act="${many ? "q-tick" : "q-pick"}" data-v="${h(o.value)}"${rows ? "" : ` title="${h(o.means)}"`}>${rows ? `<b>${h(o.label)}${!typed && sug.includes(o.value) ? `<i>Suggested</i>` : ""}</b>${o.means ? `<small>${h(o.means)}</small>` : ""}` : h(o.label)}</button>`).join("")}${many ? `<button type="button" class="gd-btn small primary" data-act="q-many">Use these</button>` : ""}</div>` : "") +
      (talk ? `<form class="gd-ask-form" data-form="answer"><input id="gd-q-${h(Q.qid)}" type="text" data-f="qa:${h(Q.qid)}" value="${h(G.form[`qa:${Q.qid}`] || "")}" placeholder="${h(Q.free || "Or say it in your own words")}" aria-label="Your own answer" autocomplete="off"><button type="submit" class="gd-btn small">Answer</button></form>` : "") +
      `<p class="gd-ask-foot">${Q.deadlineAt ? `<span class="gd-wait" data-deadline="${h(Q.deadlineAt)}">${h(waitWords(Q))}</span>` : ""}${qs.length > 1 ? `<span>${qs.length - 1} more after this</span>` : ""}${!Q.blocking && !talk ? `<button type="button" class="gd-link" data-act="q-skip">Skip</button>${qs.length > 1 ? `<button type="button" class="gd-link" data-act="q-skip-all">Skip all</button>` : ""}` : ""}${talk && mine.length ? `<button type="button" class="gd-link" data-act="q-skip-all">${mine.length > 1 ? "Go with your suggestions for all" : "Go with your suggestion"}</button>` : ""}</p>` +
      `</div>`
    );
  }
  /** What was asked before testing and what the tester said: the conversation so far, one line each. */
  function talkTrail() {
    const list = G.view?.talk || [];
    if (!list.length && !G.form.thinking) return "";
    return `<ul class="gd-talk">${list.map((x) => `<li>${icon("check")}<span><b>${h(x.q)}</b> ${h(x.a)}${x.did && !/^Got it\.$/.test(x.did) ? `<small>${h(x.did.replace(/^Got it: /, "").replace(/^./, (c) => c.toUpperCase()))}</small>` : ""}</span></li>`).join("")}${G.form.thinking ? `<li class="now"><i class="gd-spin" aria-hidden="true"></i><span>Thinking about your answer</span></li>` : ""}</ul>`;
  }
  function waitWords(Q) {
    const s = Math.max(0, Math.round((new Date(Q.deadlineAt).getTime() - Date.now()) / 1000));
    const best = Q.options.find((o) => o.value === Q.suggested)?.label;
    const t = s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`;
    return s > 0 ? (best ? `I'll go with “${best}” in ${t}` : `I'll wait ${t}`) : "Going on…";
  }
  setInterval(() => { for (const n of document.querySelectorAll(".gd-wait[data-deadline]")) { const Q = G.questions.find((q) => q.deadlineAt === n.dataset.deadline); if (Q) n.textContent = waitWords(Q); } }, 1000);
  setInterval(() => { const n = G.questions.length; G.questions = G.questions.filter((q) => !(q.source === "runner" && q.deadlineAt && new Date(q.deadlineAt).getTime() + 5000 < Date.now())); if (G.questions.length !== n) paint(); }, 2000);
  // a question that holds the work must be seen from anywhere: the tab's title and the Home entry in the sidebar say so
  let titleWas = "";
  setInterval(() => {
    const waiting = G.questions.some((q) => q.blocking);
    const away = document.hidden || document.documentElement.dataset.view !== "home";
    document.querySelector('.nav-item[data-view="home"]')?.classList.toggle("has-ask", waiting && document.documentElement.dataset.view !== "home");
    if (waiting && away && !document.title.startsWith("●")) { titleWas = document.title; document.title = "● spine.ai has a question"; }
    else if (!(waiting && away) && document.title.startsWith("●")) document.title = titleWas || "spine.ai";
  }, 1000);
  async function answerQ(qid, answer, skip, option) {
    const Q = G.questions.find((q) => q.qid === qid); if (!Q) return;
    G.questions = G.questions.filter((q) => q.qid !== qid);
    if (G.live) chatSay(G.live, "you", skip ? "Skip this one." : (option ? ((Q.options || []).find((o) => o.value === answer) || {}).label || String(answer) : String(answer || "")), "answer");
    delete G.form[`qa:${qid}`]; delete G.form[`q:${qid}`];
    if (Q.source === "interview" && !skip && !option) G.form.typedAnswer = true;
    paint();
    try { await json("POST", `/api/session/${sid()}/questions/answer`, skip ? { qid, skip: true } : { qid, answer, option: !!option }); } catch { /* answered meanwhile, or its time ran out */ }
    // a test case that waited for this answer after the run ended: it runs now, nothing more to press
    if (Q.source === "stuck" && !G.live) { await loadView(); if (G.view?.run?.resume) return act("resume", {}); return paint(); }
    if (Q.source !== "interview" || G.live) return;
    await replan();
    // every question answered, and one in the tester's own words: think once more, maybe ask a little more
    if (G.form.typedAnswer && !G.questions.some((q) => q.source === "interview")) {
      G.form.typedAnswer = false; G.form.thinking = true; paint();
      try { const d = await json("POST", `/api/session/${sid()}/interview/more`, {}); if (d.view) setView(d.view); } catch { /* nothing more to ask */ }
      G.form.thinking = false; paint();
    }
  }
  /** The plan as it stands after an answer: its ticks and its depth come from the server again. */
  async function replan() {
    await loadView();
    if (G.view?.plan) { G.form.flows = new Set(G.view.plan.modules.flatMap((m) => m.flows.filter((f) => f.on).map((f) => f.id))); G.form.depth = G.view.plan.depth; }
    paint();
  }

  // ── 1 · where ────────────────────────────────────────────────────────────
  function whereBody() {
    const L = G.live?.action === "where" ? G.live : null; const w = G.view?.where; const f = G.form;
    if (L) return working(L.text || "Signing in") + (f.adding ? `<p class="gd-small">${h(f.adding)}: I sign in, read its settings and look for its test vendors. Nothing to fill in.</p>` : "");
    return (
      `<h2 class="gd-q">Which company should I test?</h2>` +
      `<div class="gd-find">${icon("search")}<input id="gd-find" type="text" value="${h(f.find || "")}" placeholder="Search a company, or type its number" autocomplete="off" aria-label="Search a company by name, or type its number" role="combobox" aria-controls="gd-hits" aria-expanded="true"></div>` +
      `<ul class="gd-hits" id="gd-hits" role="listbox" aria-label="Companies">${hitsHtml()}</ul>` +
      (w && !w.error && w.vendors === 0 && w.canRun ? `<p class="gd-msg warn">No test vendor on ${h(w.company)}, so I can't place bids there.</p>` : "") +
      (w?.error && !G.err ? `<p class="gd-msg bad">${h(w.error)}</p>` : "")
    );
  }
  /** The companies under the box: the ones used before when nothing is typed, else what the search found. */
  function hitsHtml() {
    const f = G.form; const q = (f.find || "").trim(); const cur = G.view?.where && !G.view.where.error ? G.view.where.companyId : 0;
    const list = q ? (G.hits?.q === q ? G.hits.hits : null) : G.places.filter((p) => p.uat).slice(0, 6).map((p) => ({ id: p.id, name: p.name, saved: !!p.profileId, profileId: p.profileId, vendors: p.vendors }));
    if (list == null) return `<li class="gd-hit-note">${icon("loader")}Looking…</li>`;
    const address = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(:\d+)?(\/\S*)?$/i.test(q) && !/^\d+$/.test(q);
    const rows = list.map((c) => `<li role="option"><button type="button" class="gd-hit${c.id === cur ? " on" : ""}" data-act="company" data-id="${h(c.id)}" data-name="${h(c.name)}"${c.profileId ? ` data-profile="${h(c.profileId)}"` : ""}><b>${h(c.name)}</b><small>${h(c.id)}${c.saved ? ` · used before${c.vendors ? ` · ${plural(c.vendors, "test vendor")}` : ""}` : " · new here"}</small></button></li>`).join("");
    if (address) return `<li role="option"><button type="button" class="gd-hit" data-act="address"><b>Test at ${h(q)}</b><small>another address</small></button></li>`;
    if (!list.length) return `<li class="gd-hit-note">${/^\d+$/.test(q) ? `No company has the number ${h(q)}.` : G.hits?.note ? h(G.hits.note) : `No company is called that. Try fewer letters, or type its number.`}</li>`;
    return rows + (q && G.hits?.note ? `<li class="gd-hit-note">${h(G.hits.note)}</li>` : "");
  }
  let findTimer = null;
  function findCompanies() {
    const q = (G.form.find || "").trim();
    const list = () => { const el = $("#gd-hits"); if (el) el.innerHTML = hitsHtml(); };
    clearTimeout(findTimer);
    if (!q) { G.hits = null; return list(); }
    list();
    findTimer = setTimeout(async () => {
      const r = await json("GET", `/api/session/env/companies?q=${encodeURIComponent(q)}`).catch(() => ({ hits: [], note: "I couldn't search just now." }));
      if ((G.form.find || "").trim() !== q) return; // the tester typed on
      G.hits = { q, hits: r.hits || [], note: r.note || "" };
      list();
    }, 220);
  }
  const hostOf = (u) => { try { return new URL(u).hostname; } catch { return u || ""; } };

  // ── 2 · what ─────────────────────────────────────────────────────────────
  const KIND_OF = (name) => (/\.(xlsx|xls|csv)$/i.test(name) ? "sheet" : /\.(png|jpe?g)$/i.test(name) ? "frame" : /\.(pdf|docx|md|markdown|txt)$/i.test(name) ? "prd" : null);
  function whatBody() {
    const L = G.live?.action === "read" ? G.live : null; const w = G.view?.what; const f = G.form;
    if (L) return working(L.text || "Reading the document", L.doing || "") + notes(L);
    if (w && !f.again) return `<h2 class="gd-q">${h(w.title)}</h2>${w.brief ? `<p class="gd-msg warn">You asked: “${h(w.brief)}”. No document was given, so I worked from what I know of Procol.</p>` : ""}<p class="gd-p">${h(w.summary)}</p>${w.extras.length ? `<p class="gd-small">Also given: ${h(w.extras.join(", "))}</p>` : ""}<div class="gd-acts"><button type="button" class="gd-btn" data-act="again">${icon("upload")}Give another document</button></div>`;
    const prd = G.files.find((x) => KIND_OF(x.name) === "prd");
    return (
      `<h2 class="gd-q">What should I test?</h2>` +
      `<label class="gd-drop" id="gd-drop"><input type="file" id="gd-file" multiple accept=".pdf,.docx,.md,.markdown,.txt,.xlsx,.xls,.csv,.png,.jpg,.jpeg" hidden>${icon("upload")}<b>Drop the requirement document</b><span>PDF, Word or text</span></label>` +
      (G.files.length ? `<div class="gd-files">${G.files.map((x, i) => `<span class="gd-file">${h(x.name)}<small>${{ prd: "document", sheet: "your test cases", frame: "screen design" }[KIND_OF(x.name)]}</small><button type="button" data-act="unfile" data-i="${i}" aria-label="Remove ${h(x.name)}">${icon("x")}</button></span>`).join("")}</div>` : "") +
      `<textarea id="gd-text" class="gd-text${(f.text || "").length > 160 ? " tall" : ""}" data-f="text" rows="2" placeholder="…or just tell me what to test" aria-label="What to test, in your own words, or the requirement's text">${h(f.text || "")}</textarea>` +
      (f.figmaOn ? `<label class="gd-field"><span>Figma link</span><input id="gd-figma" type="text" inputmode="url" data-f="figma" value="${h(f.figma || "")}" placeholder="https://www.figma.com/design/…" autocomplete="off"></label>` : "") +
      `<div class="gd-acts">${prd || (f.text || "").trim().length >= 8 ? `<button type="button" class="gd-btn primary" data-act="read">${prd || (f.text || "").trim().length > 500 ? "Read it" : "Go"} ${icon("arrow-right")}</button>` : ""}${f.figmaOn ? "" : `<button type="button" class="gd-link" data-act="figma">Add a Figma link</button>`}${w ? `<button type="button" class="gd-link" data-act="keep">Keep the one I gave</button>` : ""}</div>` +
      `<p class="gd-small">You can drop your own test cases (Excel) and screen designs with it.</p>`
    );
  }
  const toB64 = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = rej; r.readAsDataURL(file); });
  function addFiles(list) {
    for (const x of list) { const k = KIND_OF(x.name); if (!k) { G.err = `I can't read “${x.name}”. Give a PDF, Word, text, Excel or picture file.`; continue; } if (k === "prd") G.files = G.files.filter((y) => KIND_OF(y.name) !== "prd"); if (k === "sheet") G.files = G.files.filter((y) => KIND_OF(y.name) !== "sheet"); G.files.push(x); }
    // a document alone is enough to start reading
    if (list.length && G.files.some((x) => KIND_OF(x.name) === "prd") && !(G.form.text || "").trim() && !G.form.figmaOn) return read();
    paint();
  }
  async function read() {
    const f = G.form; const body = {};
    const prd = G.files.find((x) => KIND_OF(x.name) === "prd"); const sheet = G.files.find((x) => KIND_OF(x.name) === "sheet"); const frames = G.files.filter((x) => KIND_OF(x.name) === "frame");
    try {
      if (prd) body.prd = { name: prd.name, data: await toB64(prd) }; else if ((f.text || "").trim()) body.prd = { text: f.text.trim() };
      if (sheet) body.sheet = { name: sheet.name, data: await toB64(sheet) };
      if (frames.length) body.frames = await Promise.all(frames.map(async (x) => ({ name: x.name, data: await toB64(x) })));
    } catch { G.err = "I could not open that file. Try again."; return paint(); }
    if ((f.figma || "").trim()) body.figma = { url: f.figma.trim() };
    if (!body.prd) { G.err = "Drop a document, or paste its text."; return paint(); }
    G.form = { depth: f.depth }; G.files = []; G.open.clear();
    await act("read", body);
  }

  // ── 3 · the plan ─────────────────────────────────────────────────────────
  function planBody() {
    const v = G.view; const p = v?.plan; if (!p) return "";
    const ticks = G.form.flows || new Set(); const depth = G.form.depth || p.depth || "standard";
    const n = ticks.size; const redo = !!(v.check || v.cases);
    const canRun = v.where?.canRun !== false;
    return (
      `<h2 class="gd-q">Here's what I'll test</h2>${v.what?.summary ? `<p class="gd-p">${h(v.what.summary)}</p>` : ""}` +
      (v.what?.brief ? `<p class="gd-msg warn">No document was given. This plan is from what I know of Procol: read it before you start.</p>` : "") +
      talkTrail() + ask("plan") +
      `<div class="gd-mods">${p.modules.map((m) => `<section class="gd-mod"><h3><label class="gd-tick"><input type="checkbox" data-act="mod" data-id="${h(m.id)}"${m.flows.every((f) => ticks.has(f.id)) ? " checked" : ""} aria-label="All flows of ${h(m.name)}"><span>${h(m.name)}</span></label>${m.off ? `<span class="tag-v tag-warn">switched off here</span>` : ""}</h3>${m.flows.map((f) => { const open = G.open.has(`f:${f.id}`); return `<div class="gd-flow${open ? " open" : ""}"><label class="gd-tick"><input type="checkbox" data-act="flow" data-id="${h(f.id)}"${ticks.has(f.id) ? " checked" : ""}><span>${h(f.name)}</span></label>${f.person ? `<span class="tag-v tag-grey" title="A developer, a signed list, the ERP or a company setting: not tried in the browser; its test cases are written for a person">for a person</span>` : ""}<button type="button" class="gd-more" data-act="fold" data-k="f:${h(f.id)}" aria-expanded="${open}" aria-label="The steps of ${h(f.name)}">${plural(f.steps.length, "step")}${icon("chevron-down")}</button>${open ? `<ol class="gd-steplist">${f.steps.map((s) => `<li>${h(s)}</li>`).join("")}</ol>${f.ends ? `<p class="gd-ends">${icon("circle-check")}${h(f.ends)}</p>` : ""}` : ""}</div>`; }).join("")}</section>`).join("")}</div>` +
      (p.rules.length ? `<div class="gd-fold${G.open.has("rules") ? " open" : ""}"><button type="button" class="gd-more wide" data-act="fold" data-k="rules" aria-expanded="${G.open.has("rules")}">${icon("list-checks")}and ${plural(p.rules.length, "rule")} from the document${icon("chevron-down")}</button>${G.open.has("rules") ? `<ul class="gd-rules">${p.rules.map((r) => `<li>${h(r)}</li>`).join("")}</ul>` : ""}</div>` : "") +
      (p.touches && p.touches.length && depth !== "quick" ? `<p class="gd-small gd-touch">${icon("info")}<span>This can also change: <b>${p.touches.map(h).join("</b> · <b>")}</b>. I write a test case for each.</span></p>` : "") +
      `<div class="gd-depth" role="group" aria-label="How deep">${DEPTHS.map(([k, l, t]) => `<button type="button" class="${depth === k ? "on" : ""}" data-act="depth" data-v="${k}" aria-pressed="${depth === k}" title="${h(t)}">${h(l)}</button>`).join("")}<span class="gd-small">${h(DEPTHS.find((d) => d[0] === depth)[2])}</span></div>` +
      `<div class="gd-acts"><button type="button" class="gd-btn primary big" data-act="start"${n ? "" : " disabled"}>${canRun ? "Start testing" : "Write the test cases"} ${icon("arrow-right")}</button><span class="gd-small">${canRun ? (v.where && v.where.straight ? `I write the test cases from ${n === 1 ? "this flow" : `these ${n} flows`}, then run each one step by step.` : `I try ${n === 1 ? "the flow" : `each of the ${n} flows`} once, then write the test cases.`) : "I can only try flows on Procol's UAT."}${redo ? " This replaces the test cases I wrote before." : ""}</span></div>`
    );
  }

  // ── 4 · the quick check ──────────────────────────────────────────────────
  const RESULT = { works: ["tag-ok", "Works"], partly: ["tag-ok", "Works · one part not checked"], broken: ["tag-bad", "Does not work"], unreached: ["tag-warn", "Could not finish"], running: ["tag-live", "Trying it"], waiting: ["tag-grey", "Next"] };
  function checkBody() {
    const v = G.view; const L = G.live?.action === "auto" && G.live.phase !== "write" ? G.live : null;
    const planned = (v?.plan?.modules || []).flatMap((m) => m.flows);
    if (L) {
      const ticks = G.form.flows || new Set();
      const rows = planned.filter((f) => ticks.has(f.id) || L.flows[f.id]);
      return (
        (qFor("check").some((q) => q.blocking && q.source !== "runner") ? "" : working(L.text || "Trying each flow once", L.current ? L.doing || "Getting ready" : null)) +
        `<ul class="gd-results">${rows.map((f) => { const r = L.flows[f.id]; const [cls, word] = RESULT[r?.state || "waiting"]; return `<li class="${r?.state || "waiting"}"><span class="gd-r-name">${h(f.name)}</span><span class="tag-v ${cls}">${word}${r?.state === "running" ? since(r.since) : ""}</span>${r?.why ? `<p class="gd-why">${h(r.why)}</p>` : ""}</li>`; }).join("")}</ul>` +
        (L.frame ? `<img id="gd-frame" class="gd-frame" alt="The browser, live" src="data:image/jpeg;base64,${L.frame}">` : `<img id="gd-frame" class="gd-frame" alt="" hidden>`) +
        notes(L) +
        `<div class="gd-acts"><button type="button" class="gd-link" data-act="skip-check">Skip the rest and write the test cases</button><button type="button" class="gd-link danger" data-act="stop">Stop</button></div>`
      );
    }
    const c = v?.check;
    if (!c) return `<p class="gd-p">I did not try the flows this time.</p>`;
    return (
      `<h2 class="gd-q">${c.works === c.total ? (c.total === 1 ? "The flow works" : `All ${c.total} flows work`) : `${c.works} of ${c.total} flows work`}</h2>` +
      `<ul class="gd-results">${c.flows.map((f) => { const [cls, word] = RESULT[f.result]; return `<li class="${f.result}"><span class="gd-r-name">${h(f.name)}</span><span class="tag-v ${cls}">${word}</span>${f.why ? `<p class="gd-why">${h(f.why)}</p>` : ""}</li>`; }).join("")}</ul>` +
      (v.at === "check" ? `<div class="gd-acts"><button type="button" class="gd-btn primary" data-act="write">Write the test cases ${icon("arrow-right")}</button><button type="button" class="gd-btn" data-act="start">Try the flows again</button><button type="button" class="gd-btn" data-act="end">${icon("square")}End this test</button></div>` : "")
    );
  }

  // ── 5 · the test cases ───────────────────────────────────────────────────
  function caseRow(c, editable) {
    const open = G.open.has(`c:${c.id}`); const ed = G.form.edit === c.id;
    return (
      `<li class="gd-case${open ? " open" : ""}"><div class="gd-case-line"><button type="button" class="gd-case-t" data-act="fold" data-k="c:${h(c.id)}" aria-expanded="${open}">${icon("chevron-right")}<span>${h(c.title)}</span></button>${c.toConfirm ? `<span class="tag-v tag-warn">needs your answer</span>` : ""}${c.manual ? `<span class="tag-v tag-warn" title="I cannot see this from here, so it is written for a person">For a person</span>` : ""}${c.kind ? `<span class="tag-v tag-grey">${h(c.kind)}</span>` : ""}${editable ? `<button type="button" class="gd-x" data-act="drop" data-id="${h(c.id)}" aria-label="Remove this test case" title="Remove">${icon("x")}</button>` : ""}</div>` +
      (open
        ? ed
          ? `<form class="gd-case-body" data-form="edit" data-id="${h(c.id)}"><label class="gd-field"><span>Test case</span><input id="gd-e-title" type="text" data-f="e:title" value="${h(G.form["e:title"] ?? c.title)}"></label><label class="gd-field"><span>Steps, one a line</span><textarea id="gd-e-steps" data-f="e:steps" rows="${Math.min(12, c.steps.length + 1)}">${h(G.form["e:steps"] ?? c.steps.join("\n"))}</textarea></label><label class="gd-field"><span>You should see</span><textarea id="gd-e-exp" data-f="e:expected" rows="3">${h(G.form["e:expected"] ?? c.expected)}</textarea></label><div class="gd-acts"><button type="submit" class="gd-btn small primary">Save</button><button type="button" class="gd-link" data-act="edit-cancel">Cancel</button></div></form>`
          : `<div class="gd-case-body">${c.from ? `<p class="gd-from">${h(c.from)}</p>` : ""}${c.after ? `<p class="gd-kv"><b>Continues from</b>${h(c.after)}</p>` : c.pre ? `<p class="gd-kv"><b>Before you start</b>${h(c.pre)}</p>` : ""}<ol class="gd-steplist">${c.steps.map((s) => `<li>${h(s)}</li>`).join("")}</ol>${/^Record what happens/i.test(c.expected) ? `<p class="gd-kv note"><b>The document does not say</b>${h(c.expected.replace(/^Record what happens\s*[—–-]\s*/i, "Note what happens: "))}</p>` : `<p class="gd-kv see"><b>You should see</b>${h(c.expected)}</p>`}${c.toConfirm ? `<form class="gd-ask-form" data-form="confirm" data-qid="${h(c.toConfirm.qid)}"><input id="gd-c-${h(c.id)}" type="text" data-f="qa:${h(c.toConfirm.qid)}" value="${h(G.form[`qa:${c.toConfirm.qid}`] || "")}" placeholder="What should the app do here?" aria-label="What should the app do here?" autocomplete="off"><button type="submit" class="gd-btn small primary">Answer</button></form>` : ""}${editable ? `<div class="gd-acts"><button type="button" class="gd-link" data-act="edit" data-id="${h(c.id)}">${icon("pen-line")}Change it</button></div>` : ""}</div>`
        : "") +
      `</li>`
    );
  }
  function casesBody() {
    const v = G.view; const L = G.live?.action === "auto" && G.live.phase === "write" ? G.live : null;
    if (L) {
      const mods = [...new Set(L.cases.map((c) => c.module))];
      const sec = L.sections.findLast((x) => x.live);
      return (
        working(L.text || "Writing the test cases", sec ? `${sec.label}: ${sec.how}` : L.doing || "Getting ready") +
        (L.flowsFor.length ? `<p class="gd-small">From ${plural(L.flowsFor.length, "flow")}${L.rules ? ` and ${plural(L.rules, "rule")}` : ""} of the document: ${h(L.flowsFor.join(" · "))}</p>` : "") +
        (L.sections.length ? `<ul class="gd-how">${L.sections.map((s) => `<li class="${s.live ? "now" : "done"}">${s.live ? `<i class="gd-spin" aria-hidden="true"></i>` : icon("check")}<b>${h(s.label)}</b><span>${h(s.how)}</span><em>${s.live ? `${s.count} of ${s.planned}` : s.count}</em></li>`).join("")}</ul>` : "") +
        mods.map((m) => `<section class="gd-group"><h3>${h(m)}<em>${L.cases.filter((c) => c.module === m).length}</em></h3><ul class="gd-caselist">${L.cases.filter((c) => c.module === m).map((c) => `<li class="gd-case fresh"><div class="gd-case-line"><span class="gd-case-t static"><span>${h(c.title)}</span></span>${c.kind ? `<span class="tag-v tag-grey">${h(c.kind)}</span>` : ""}</div>${c.from ? `<p class="gd-from in">${h(c.from)}</p>` : ""}</li>`).join("")}</ul></section>`).join("") +
        notes(L)
      );
    }
    const c = v?.cases; if (!c) return "";
    const canRun = v.where?.canRun !== false;
    const ran = !!v.run;
    return (
      `<h2 class="gd-q">${plural(c.total, "test case")} ready</h2>` +
      `<div class="gd-fold${G.open.has("how") ? " open" : ""}"><button type="button" class="gd-more wide" data-act="fold" data-k="how" aria-expanded="${G.open.has("how")}">${icon("info")}How I wrote them${icon("chevron-down")}</button>${G.open.has("how") ? `<p class="gd-small">From ${plural(v.plan.modules.reduce((n, m) => n + m.flows.filter((f) => f.on).length, 0), "flow")} and ${plural(v.plan.rules.length, "rule")} of the document. Each test case says which one it comes from.</p><ul class="gd-how">${c.how.map((s) => `<li class="done">${icon("check")}<b>${h(s.label)}</b><span>${h(s.how)}</span><em>${s.count}</em></li>`).join("")}</ul>` : ""}</div>` +
      c.groups.map((g, i) => { const k = `g:${i}`; const shut = G.open.has(k); return `<section class="gd-group${shut ? " shut" : ""}"><h3><button type="button" class="gd-group-h" data-act="fold" data-k="${k}" aria-expanded="${!shut}">${icon("chevron-down")}${h(g.module)}<em>${g.cases.length}</em></button></h3>${shut ? "" : `<ul class="gd-caselist">${g.cases.map((x) => caseRow(x, !G.live && !ran)).join("")}</ul>`}</section>`; }).join("") +
      (cur() === "cases"
        ? `<div class="gd-acts sticky">${canRun ? `<button type="button" class="gd-btn primary big" data-act="run" data-scope="all">${icon("play")}Run all ${c.total}</button>${c.important && c.important < c.total ? `<button type="button" class="gd-btn" data-act="run" data-scope="p0p1">Run the ${c.important} most important</button>` : ""}` : `<span class="gd-small">I can only run test cases on Procol's UAT.</span>`}<span class="gd-acts-end"><a class="gd-link" href="/api/session/${sid()}/sheet">${icon("download")}Excel sheet</a><label class="gd-link gd-filebtn">${icon("upload")}Add my own test cases<input type="file" id="gd-own" accept=".xlsx,.xls,.csv" hidden></label></span></div>`
        : ran ? "" : "")
    );
  }

  // ── 6 · the run ──────────────────────────────────────────────────────────
  const PILL = { Passed: "tag-ok", Failed: "tag-bad", "Could not check": "tag-warn", "Partly checked": "tag-warn", "Not run": "tag-grey", "Not run yet": "tag-grey" };
  const tallyOf = (list) => ["Passed", "Failed", "Partly checked", "Could not check", "Not run"].map((k) => [k, list.filter((r) => r.status === k).length]).filter((x) => x[1]);
  const chips = (pairs) => `<div class="gd-tally">${pairs.map(([k, n]) => `<span class="tag-v ${PILL[k]}">${n} ${h(k.toLowerCase())}</span>`).join("")}</div>`;
  /** Every test case of this run, with what has happened to it so far — the tester can check the list while it runs. */
  function allCasesFold(L) {
    const v = G.view; const base = (v && v.run && v.run.results) || (v && v.cases && v.cases.groups ? v.cases.groups.flatMap((g) => g.cases.map((c) => ({ id: c.id, title: c.title, status: "Not run yet" }))) : []);
    if (!base.length) return "";
    const done = new Map(L.results.map((r) => [r.id, r]));
    const open = G.open.has("run-all");
    const rows = base.map((x) => { const r = done.get(x.id); const now = L.cur && L.cur.id === x.id; const st = r ? r.status : now ? "Running" : (x.status === "Not run yet" ? "Waiting" : x.status); return `<li${now ? ' class="now"' : ""}><span class="gd-r-name">${h(x.title)}</span><span class="tag-v ${now ? "tag-warn" : PILL[st] || "tag-grey"}">${h(st)}</span></li>`; });
    return `<div class="gd-fold${open ? " open" : ""}"><button type="button" class="gd-more wide" data-act="fold" data-k="run-all" aria-expanded="${open}">Test cases in this run · ${base.length}${icon("chevron-down")}</button>${open ? `<ul class="gd-results small">${rows.join("")}</ul>` : ""}</div>`;
  }
  /** THE CASE'S OWN RECORD (16 Dec): what happened, each written step with what was done and what was seen (✓ / ✗),
   *  questions for a person, time · turns · model, session — the same card as Agent runs. Open by default; "Hide steps"
   *  folds it (key tc:<id>). */
  const traceHtml = (r) => {
    const a = r.agent; if (!a) return "";
    const shut = G.open.has(`tc:${r.id}`);
    const toggle = `<button type="button" class="gd-link small" data-act="fold" data-k="tc:${h(r.id)}" aria-expanded="${!shut}">${shut ? "Show steps" : "Hide steps"}</button>`;
    if (shut) return `<div class="gd-trace shut">${toggle}</div>`;
    const steps = (a.steps || []).map((x) => `<li class="${x.ok ? "ok" : x.skipped ? "skip" : "bad"}"><span class="gd-tr-i" aria-label="${x.ok ? "done" : x.skipped ? "not reached" : "did not go through"}">${x.ok ? "✓" : x.skipped ? "–" : "✗"}</span><span><b>${h(x.step)}</b>${x.did && x.did !== x.step ? ` — ${h(x.did)}` : ""}${x.saw ? ` <span class="gd-tr-saw">(saw: ${h(x.saw)})</span>` : ""}</span></li>`).join("");
    const meta = [`${a.minutes} min`, a.turns ? `${a.turns} turns` : "", a.model || "", a.rfxPo || ""].filter(Boolean).join(" · ");
    return `<div class="gd-trace">${a.actual ? `<p class="gd-tr-what">${h(a.actual)}</p>` : ""}${steps ? `<ol class="gd-tr-steps">${steps}</ol>` : ""}` +
      (a.questions && a.questions.length ? `<p class="gd-tr-h">Questions</p><ul class="gd-tr-q">${a.questions.map((q) => `<li>${h(q)}</li>`).join("")}</ul>` : "") +
      `<p class="gd-tr-meta">${h(meta)}${a.sessionId ? `<span>Session ${h(a.sessionId)}</span>` : ""}${toggle}</p></div>`;
  };
  /** one finished case in a results list: the card when the agent ran it, the one-line why otherwise */
  const resultLi = (r) => `<li class="${r.agent ? "has-trace" : ""}"><span class="gd-r-name">${h(r.title)}</span>${again(r)}<span class="tag-v ${PILL[r.status] || "tag-grey"}">${h(r.status)}</span>${r.agent ? traceHtml(r) : r.status !== "Passed" && (r.bug || r.why) ? `<p class="gd-why">${h(r.bug || r.why)}</p>` : ""}</li>`;
  /** a finished case that ran in the browser: its pictures again */
  const again = (r) => (r.run ? `<button type="button" class="gd-link small" data-act="watch-again" data-run="${h(r.run)}" data-title="${h(r.title)}">${icon("video")}Watch again</button>` : "");
  function runBody() {
    const v = G.view; const L = G.live && (G.live.action === "go" || G.live.action === "recheck" || G.live.action === "resume") ? G.live : null;
    if (L) {
      const done = L.results.length; const total = L.total || done || 1;
      return (
        working(L.cur ? `Running ${L.cur.index} of ${total}` : L.text || "Starting the run", L.cur ? L.doing || "Getting ready" : null) +
        `<div class="gd-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${Math.round((done / total) * 100)}%"></i></div>` +
        (L.cur ? `<p class="gd-now">${h(L.cur.title)}${since(L.cur.since)}<button type="button" class="gd-btn small" data-act="watch">${icon("monitor")}Watch live</button></p>` : "") +
        `<div class="gd-live-grid${G.open.has("frame-large") ? " large" : ""}">` +
        (L.frame ? `<img id="gd-frame" class="gd-frame${G.open.has("frame-large") ? " large" : ""}" alt="The browser, live" src="data:image/jpeg;base64,${L.frame}">` : `<img id="gd-frame" class="gd-frame${G.open.has("frame-large") ? " large" : ""}" alt="" hidden>`) +
        chatHtml(L) +
        `</div>` +
        (done ? chips(tallyOf(L.results)) + `<ul class="gd-results small">${L.results.slice(-6).reverse().map(resultLi).join("")}</ul>` : "") +
        allCasesFold(L) +
        notes(L) +
        `<div class="gd-acts"><button type="button" class="gd-link" data-act="fold" data-k="frame-large">${G.open.has("frame-large") ? "Smaller picture" : "Watch large"}</button><button type="button" class="gd-link danger" data-act="stop">Stop</button></div>`
      );
    }
    const r = v?.run; if (!r) return "";
    const ranRows = r.results.filter((x) => x.status !== "Not run yet");
    const pairs = tallyOf(ranRows);
    const rest = r.results.filter((x) => x.status === "Not run yet").length;
    const group = (key, label, list) => { if (!list.length) return ""; const open = G.open.has(key); return `<div class="gd-fold${open ? " open" : ""}"><button type="button" class="gd-more wide" data-act="fold" data-k="${key}" aria-expanded="${open}">${h(label)} · ${list.length}${icon("chevron-down")}</button>${open ? `<ul class="gd-results small">${list.map(resultLi).join("")}</ul>` : ""}</div>`; };
    const fails = ranRows.filter((x) => x.status === "Failed");
    const noBug = fails.filter((x) => !r.bugs.some((b) => b.caseId === x.id));
    return (
      `<h2 class="gd-q">${r.bugs.length ? `${plural(r.bugs.length, "bug")} found` : fails.length ? `${plural(fails.length, "test case")} failed` : ranRows.length ? "No bug found" : "Nothing ran"}</h2>` + chips(pairs) +
      (r.bugs.length ? `<ul class="gd-bugs">${r.bugs.map((b) => `<li><div class="gd-bug-h"><b>${h(b.title)}</b>${b.severity ? `<span class="tag-v tag-bad">${h(b.severity)}</span>` : ""}</div>${b.happened ? `<p class="gd-kv"><b>What happens</b>${h(b.happened)}</p>` : ""}${b.expected ? `<p class="gd-kv see"><b>What should happen</b>${h(b.expected)}</p>` : ""}${b.shots.length ? `<div class="gd-shots">${b.shots.map((s) => `<a href="${h(s.src)}" target="_blank" rel="noopener"><img loading="lazy" src="${h(s.src)}" alt="${h(s.caption)}"></a>`).join("")}</div>` : ""}<div class="gd-acts"><span class="tag-v ${b.repeat === "confirmed" ? "tag-bad" : "tag-warn"}">${h(b.repeatWords)}</span>${b.repeat === "confirmed" ? "" : `<button type="button" class="gd-link" data-act="recheck" data-id="${h(b.caseId)}">${icon("rotate-cw")}Check it again</button>`}</div></li>`).join("")}</ul>` : "") +
      group("r:fail", "Failed, no bug written", noBug) +
      group("r:cant", "Could not check", ranRows.filter((x) => x.status === "Could not check" || x.status === "Partly checked" || x.status === "Not run")) +
      group("r:pass", "Passed", ranRows.filter((x) => x.status === "Passed")) +
      `<div class="gd-acts"><a class="gd-btn" href="/api/session/${sid()}/sheet">${icon("download")}Excel sheet</a>${r.bugsLink && r.bugs.length ? `<a class="gd-btn" href="${h(r.bugsLink)}">${icon("bug")}All bugs</a>` : ""}</div>` +
      `<div class="gd-acts">${fails.length > 1 ? `<button type="button" class="gd-btn" data-act="recheck">${icon("rotate-cw")}Check the ${fails.length} failures again</button>` : ""}${ranRows.filter((x) => x.status !== "Passed").length > fails.length ? `<button type="button" class="gd-btn" data-act="recheck" data-all="1">${icon("rotate-cw")}Run the ${ranRows.filter((x) => x.status !== "Passed").length} that did not pass again</button>` : ""}${rest ? `<button type="button" class="gd-btn" data-act="run" data-scope="all">${icon("play")}Run all ${r.total}</button>` : ""}<button type="button" class="gd-btn primary" data-act="new">Test something else ${icon("arrow-right")}</button></div>`
    );
  }

  // ── earlier tests ────────────────────────────────────────────────────────
  function earlierPanel() {
    const list = G.earlier || [];
    const WORD = { environment: "Where", requirement: "Plan", sanity: "Quick check", cases: "Test cases", review: "Test cases", run: "Ran" };
    return `<div class="gd-earlier">${list.length ? list.map((s) => `<div class="gd-e-row${s.id === G.id ? " on" : ""}"><button type="button" class="gd-e-open" data-act="open" data-id="${h(s.id)}"><b>${h(nameOf(s))}</b><small>${h((s.env || "").split(" · ")[0])}</small></button><span class="tag-v ${s.step === "run" ? "tag-ok" : "tag-grey"}">${h(WORD[s.step] || s.step)}</span>${G.form.forget === s.id ? `<button type="button" class="gd-link danger" data-act="forget" data-id="${h(s.id)}">Delete it</button><button type="button" class="gd-link" data-act="forget-no">Keep</button>` : `<button type="button" class="gd-x" data-act="forget-ask" data-id="${h(s.id)}" aria-label="Delete ${h(nameOf(s))}" title="Delete">${icon("trash")}</button>`}</div>`).join("") : `<p class="gd-small">Nothing yet.</p>`}</div>`;
  }
  /** a test is known by what it tested; a name that is only a stamp or a script's label gives way to the document's title */
  const nameOf = (s) => (/\d{4}-\d{2}-\d{2}|^Untitled|^Session /.test(s.name) && s.feature ? s.feature : s.name).replace(/^PRD\s*[—:-]\s*/i, "").replace(/^Feature:\s*/i, "");
  async function loadEarlier() {
    try { G.earlier = ((await json("GET", "/api/session/list")).sessions || []).filter((s) => s.feature && !/^Untitled session$/.test(s.name) || s.id === G.id).filter((s) => s.env).slice(0, 12); } catch { G.earlier = []; }
  }
  async function openSession(id) {
    G.id = id; remember(); G.form = {}; G.files = []; G.open.clear(); G.show = null; G.err = null; G.earlier = null; G.live = null;
    await loadView(); paint();
    if (G.view?.busy) follow();
  }

  // ── what the tester does ─────────────────────────────────────────────────
  const fold = (k) => { G.open.has(k) ? G.open.delete(k) : G.open.add(k); };
  async function onClick(e) {
    const b = e.target.closest("[data-act]"); if (!b || !root().contains(b) || b.tagName === "INPUT") return;
    const act_ = b.dataset.act; const f = G.form;
    if (act_ === "show") { const k = b.dataset.step; G.show = shown() === k ? null : k; if (G.show === cur()) G.show = null; G.err = null; return paint(); }
    if (act_ === "fold") { fold(b.dataset.k); return paint(); }
    // End this test (Aanya, 15 Dec: "give a button to end this run"): whatever is running stops, then Home is clear
    // for a new test. The test itself is kept — Earlier tests and Sessions still open it.
    if (act_ === "end") {
      if (G.ending) return;
      if (G.live) { G.ending = true; paint(); await json("POST", `/api/session/${sid()}/stop`, {}).catch(() => {}); return; } // settle() finishes it
      return endTest();
    }
    if (act_ === "new") { if (G.live) return; G.id = null; remember(); G.view = null; G.form = {}; G.files = []; G.open.clear(); G.questions = []; G.show = null; G.err = null; G.earlier = null; paint(); return window.scrollTo({ top: 0, behavior: "smooth" }); }
    if (act_ === "earlier") { if (G.earlier) G.earlier = null; else await loadEarlier(); return paint(); }
    if (act_ === "open") return openSession(b.dataset.id);
    if (act_ === "forget-ask") { f.forget = b.dataset.id; return paint(); }
    if (act_ === "forget-no") { f.forget = null; return paint(); }
    if (act_ === "forget") { if (b.dataset.id === G.id && G.live) return; await json("DELETE", `/api/session/${encodeURIComponent(b.dataset.id)}`).catch(() => {}); G.form.forget = null; if (b.dataset.id === G.id) { G.id = null; remember(); G.view = null; G.form = {}; G.questions = []; } await loadEarlier(); return paint(); }
    // where
    if (act_ === "company") { f.adding = b.dataset.profile ? "" : b.dataset.name || ""; f.find = ""; G.hits = null; return act("where", b.dataset.profile ? { profileId: b.dataset.profile } : { companyId: Number(b.dataset.id) }); }
    if (act_ === "address") { const url = (f.find || "").trim(); f.find = ""; G.hits = null; return act("where", { url }); }
    // what
    if (act_ === "paste") { f.paste = true; paint(); return $("#gd-text")?.focus(); }
    if (act_ === "figma") { f.figmaOn = true; paint(); return $("#gd-figma")?.focus(); }
    if (act_ === "unfile") { G.files.splice(Number(b.dataset.i), 1); return paint(); }
    if (act_ === "again") { f.again = true; return paint(); }
    if (act_ === "keep") { f.again = false; G.show = null; return paint(); }
    if (act_ === "read") return read();
    // plan
    if (act_ === "depth") { f.depth = b.dataset.v; return paint(); }
    if (act_ === "start" || act_ === "write") { const ids = [...(f.flows || [])]; G.open.clear(); return act("auto", { flowIds: ids, depth: f.depth || "standard", ...(act_ === "write" ? { skipCheck: true } : {}) }); }
    if (act_ === "watch") { const L = G.live; if (L?.watch) window.spineWatch?.open(L.watch, L.frame); return; }
    if (act_ === "watch-again") return window.spineWatch?.again(b.dataset.run, b.dataset.title);
    if (act_ === "skip-check" || act_ === "stop") { b.disabled = true; return json("POST", `/api/session/${sid()}/stop`, { skip: act_ === "skip-check" }).catch(() => {}); }
    // questions
    const card = b.closest("[data-qid]"); const qid = card?.dataset.qid;
    if (act_ === "q-pick") return answerQ(qid, b.dataset.v, false, true);
    if (act_ === "q-tick") { const Q = G.questions.find((q) => q.qid === qid); const set = new Set(f[`q:${qid}`] || String(Q?.suggested || "").split(",").filter(Boolean)); set.has(b.dataset.v) ? set.delete(b.dataset.v) : set.add(b.dataset.v); f[`q:${qid}`] = [...set]; return paint(); }
    if (act_ === "q-many") { const Q = G.questions.find((q) => q.qid === qid); return answerQ(qid, (f[`q:${qid}`] || String(Q?.suggested || "").split(",").filter(Boolean)).join(","), false); }
    if (act_ === "q-skip") return answerQ(qid, "", true);
    if (act_ === "q-skip-all") { for (const q of qFor(shown()).filter((x) => !x.blocking)) await answerQ(q.qid, "", true); return; }
    // cases
    if (act_ === "drop") { try { await json("POST", `/api/session/${sid()}/review`, { drops: [b.dataset.id] }); await loadView(); } catch (er) { G.err = er.message; } return paint(); }
    if (act_ === "edit") { f.edit = b.dataset.id; delete f["e:title"]; delete f["e:steps"]; delete f["e:expected"]; return paint(); }
    if (act_ === "edit-cancel") { f.edit = null; return paint(); }
    if (act_ === "run") return act("go", { scope: b.dataset.scope || "all" });
    if (act_ === "recheck") return act("recheck", b.dataset.id ? { caseId: b.dataset.id } : b.dataset.all ? { notPassed: true } : {});
  }
  async function onSubmit(e) {
    const form = e.target.closest("[data-form]"); if (!form || !root().contains(form)) return;
    e.preventDefault();
    const f = G.form; const kind = form.dataset.form;
    if (kind === "answer") { const qid = form.closest("[data-qid]").dataset.qid; const v = (f[`qa:${qid}`] || "").trim(); if (v) answerQ(qid, v, false); return; }
    if (kind === "confirm") { const qid = form.dataset.qid; const v = (f[`qa:${qid}`] || "").trim(); if (!v) return; try { await json("POST", `/api/session/${sid()}/questions/answer`, { qid, answer: v }); delete f[`qa:${qid}`]; await loadView(); } catch (er) { G.err = er.message; } return paint(); }
    if (kind === "edit") {
      const id = form.dataset.id; const patch = {};
      if (f["e:title"] != null) patch.title = f["e:title"]; if (f["e:steps"] != null) patch.steps = f["e:steps"]; if (f["e:expected"] != null) patch.expected = f["e:expected"];
      try { if (Object.keys(patch).length) await json("POST", `/api/session/${sid()}/review`, { edits: [{ id, patch }] }); f.edit = null; await loadView(); } catch (er) { G.err = er.message; }
      return paint();
    }
  }
  function onInput(e) {
    const t = e.target; if (!root().contains(t)) return;
    if (t.id === "gd-find") { G.form.find = t.value; return findCompanies(); }
    if (t.dataset.f) {
      const before = (G.form.text || "").trim().length >= 8;
      G.form[t.dataset.f] = t.value;
      // the Read button appears once there is enough text to read
      if (t.dataset.f === "text" && (before !== (t.value.trim().length >= 8) || (t.value.length > 160) !== t.classList.contains("tall"))) paint();
    }
  }
  function onKey(e) {
    if (e.target?.id !== "gd-find") return;
    const hits = [...document.querySelectorAll("#gd-hits .gd-hit")];
    if (e.key === "Enter") { e.preventDefault(); hits[0]?.click(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); hits[0]?.focus(); }
  }
  async function onChange(e) {
    const t = e.target; if (!root().contains(t)) return;
    if (t.id === "gd-file") return addFiles([...t.files]);
    if (t.dataset.act === "mod") { const set = G.form.flows || (G.form.flows = new Set()); for (const f of G.view?.plan?.modules.find((m) => m.id === t.dataset.id)?.flows || []) t.checked ? set.add(f.id) : set.delete(f.id); return paint(); }
    if (t.dataset.act === "flow") { const set = G.form.flows || (G.form.flows = new Set()); t.checked ? set.add(t.dataset.id) : set.delete(t.dataset.id); return paint(); }
    if (t.id === "gd-own" && t.files?.[0]) {
      try { const d = await json("POST", `/api/session/${sid()}/merge`, { name: t.files[0].name, data: await toB64(t.files[0]) }); G.err = d.added?.length ? null : "Every test case in that sheet is already here."; await loadView(); } catch (er) { G.err = "I could not read that sheet. It needs the usual test-case columns."; }
      paint();
    }
  }
  /** A file dropped anywhere on the guide goes to the document step when it is open — and never makes the browser leave the page. */
  function onDrag(e) {
    if (![...(e.dataTransfer?.types || [])].includes("Files")) return;
    e.preventDefault();
    const drop = $("#gd-drop");
    if (e.type === "dragover") drop?.classList.add("over");
    else if (e.type === "dragleave") { if (!root().contains(e.relatedTarget)) drop?.classList.remove("over"); }
    else if (e.type === "drop") { drop?.classList.remove("over"); if (drop && e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); }
  }

  // ── start ────────────────────────────────────────────────────────────────
  async function boot() {
    const el = root(); if (!el) return;
    el.addEventListener("click", onClick);
    el.addEventListener("submit", onSubmit);
    el.addEventListener("input", onInput);
    el.addEventListener("keydown", onKey);
    el.addEventListener("change", onChange);
    for (const t of ["dragover", "dragleave", "drop"]) (el.closest(".view") || el).addEventListener(t, onDrag);
    // an old link to a session (#/s/<id>) opens it here
    const old = location.hash.match(/^#\/s\/(s-[a-z0-9]+)/);
    try { G.id = old ? old[1] : localStorage.getItem(KEY); } catch {}
    if (old) { remember(); history.replaceState(null, "", "#/home"); }
    window.addEventListener("hashchange", () => { const m = location.hash.match(/^#\/s\/(s-[a-z0-9]+)/); if (m && !G.live) { history.replaceState(null, "", "#/home"); openSession(m[1]); } });
    await Promise.all([loadPlaces(), loadView()]);
    paint();
    if (G.view?.busy) follow();
  }
  if (document.readyState !== "loading") boot(); else document.addEventListener("DOMContentLoaded", boot);
  /** for the sidebar's run pill (home.js): what the guide is doing, in a few words; null when it is idle */
  function pill() {
    const L = G.live; if (!L) return null;
    const checking = L.action === "auto" && L.phase !== "write";
    const title = { where: "Signing in", read: "Reading the document", auto: L.phase === "write" ? "Writing the test cases" : "Quick check", go: "Running the test cases", recheck: "Checking again", resume: "Running the ones that were left" }[L.action] || "Working";
    const n = Object.values(L.flows).filter((f) => f.state !== "running").length;
    const total = (G.form.flows || new Set()).size || Object.keys(L.flows).length || n;
    const curName = L.current ? ((G.view?.what?.flows || G.view?.plan?.flows || []).find((f) => f.id === L.current)?.name || "") : "";
    const progress = checking ? `trying flow ${Math.min(n + 1, total)} of ${total}${curName ? ` — ${curName}` : ""}` : L.phase === "write" ? plural(L.cases.length, "test case") : L.cur ? `case ${L.cur.index} of ${L.total}` : (L.doing || "starting");
    return { title, progress, guide: true };
  }
  window.spineGuide = { state: G, paint, open: openSession, pill };
})();
