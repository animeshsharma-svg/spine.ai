/**
 * PRODUCT QUESTIONS (#/questions) — what spine must know about Procol, module by module, answered with one tap.
 *
 *   Left: the modules, each with how many are answered. Right: the module's questions as rows of chips.
 *   A tap saves at once (no Save button) and the row gets a tick. "Spine thinks: X" marks spine's own guess with a
 *   dashed chip; one tap on it confirms, another chip corrects it. A checklist saves on every tick.
 *   Keys: Y / N / D (depends) / S (not sure), 1–9 for a choice, ↑ ↓ to move. After an answer the next open one is taken.
 *   The box on top asks spine what it knows about anything — the same search its prompts use.
 *
 * Data: GET /api/product/questions, POST /api/product/questions/{answer,confirm,clear}, GET /api/product/knows?q=
 * Loaded after app.js.
 */
(function () {
  "use strict";
  const q = (s, el = document) => el.querySelector(s);
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const root = () => q("#pq-root");
  const S = { data: null, mod: null, cur: null, onlyOpen: false, hits: null, ask: "", noteFor: null, err: "", sheetMsg: "" };
  try { S.mod = localStorage.getItem("pq.mod") || null; S.onlyOpen = localStorage.getItem("pq.open") === "1"; } catch { /* fine without */ }

  async function api(method, path, body) {
    const r = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.why || "That did not work.");
    return j;
  }
  const mod = () => S.data?.modules.find((m) => m.code === S.mod) || S.data?.modules[0];
  const shown = () => (mod()?.questions || []).filter((x) => !S.onlyOpen || !x.answer || x.key === S.cur);
  const choices = (Q) => (Q.type === "yn" ? ["Yes", "No", "Depends on the company"] : Q.options);
  const guessIdx = (Q) => { if (!Q.thinks) return []; const c = choices(Q); if (Q.type === "multi") return Q.thinks.split(";").map((x) => c.indexOf(x.trim())).filter((i) => i >= 0); const i = c.findIndex((o) => o.toLowerCase() === Q.thinks.toLowerCase()); return i >= 0 ? [i] : Q.type === "yn" && /^(depends|only)/i.test(Q.thinks) ? [2] : []; };

  function paint() {
    const el = root(); if (!el) return;
    if (!S.data) { el.innerHTML = `<div class="pq"><p class="pq-empty">${S.err ? h(S.err) : "Loading the questions…"}</p></div>`; return; }
    const P = S.data.progress, M = mod(), K = S.data.knowledge;
    const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
    const mods = S.data.modules.map((m) => { const pm = P.modules.find((x) => x.code === m.code) || { answered: 0, total: m.questions.length }; return `<button type="button" class="pq-mod${m.code === M.code ? " on" : ""}${pm.answered === pm.total ? " done" : ""}" data-mod="${h(m.code)}"><span>${h(m.name)}</span><em>${pm.answered}/${pm.total}</em><span class="pq-bar"><i style="width:${pct(pm.answered, pm.total)}%"></i></span></button>`; }).join("");
    const list = shown();
    if (!list.some((x) => x.key === S.cur)) S.cur = (list.find((x) => !x.answer) || list[0])?.key ?? null;
    const guesses = M.questions.filter((x) => !x.answer && guessIdx(x).length).length;
    const rows = list.map((Q) => {
      const c = choices(Q), g = guessIdx(Q), A = Q.answer, picked = A?.picked || [];
      const keyOf = (i) => (Q.type === "yn" ? ["Y", "N", "D"][i] : i < 9 ? String(i + 1) : "");
      let body = "";
      if (Q.type === "text") body = `<form class="pq-text" data-form="text" data-key="${h(Q.key)}"><input type="text" value="${h(picked[0] || "")}" placeholder="${h(Q.thinks ? `Spine thinks: ${Q.thinks}` : "One word or a number")}" aria-label="Your answer"><button class="pq-btn" type="submit">Save</button></form>`;
      else body = c.map((o, i) => `<button type="button" class="pq-chip${picked.includes(o) ? " on" : ""}${!A && g.includes(i) ? " guess" : ""}" data-act="${Q.type === "multi" ? "tick" : "pick"}" data-key="${h(Q.key)}" data-v="${h(o)}" aria-pressed="${picked.includes(o)}">${h(o)}${Q.key === S.cur && keyOf(i) ? `<kbd>${keyOf(i)}</kbd>` : ""}</button>`).join("") +
        (Q.type === "multi" ? `<button type="button" class="pq-chip soft${picked.includes("None of these") ? " on" : ""}" data-act="pick" data-key="${h(Q.key)}" data-v="None of these">None of these</button>` : "");
      body += `<button type="button" class="pq-chip soft${A?.unsure ? " on" : ""}" data-act="unsure" data-key="${h(Q.key)}" aria-pressed="${!!A?.unsure}">Not sure${Q.key === S.cur ? `<kbd>S</kbd>` : ""}</button>`;
      const thinks = Q.thinks && !A ? `<span class="pq-thinks">Spine thinks: ${h(Q.thinks.replace(/;\s*/g, ", "))}</span>` : "";
      const noteBox = S.noteFor === Q.key ? `<form class="pq-note" data-form="note" data-key="${h(Q.key)}"><input type="text" value="${h(A?.note || "")}" placeholder="Anything to add? (for example: only on some companies)" aria-label="A note"><button class="pq-btn" type="submit">Save note</button></form>` : A?.note ? `<p class="pq-notetext">Note: ${h(A.note)} <button type="button" class="pq-link" data-act="note" data-key="${h(Q.key)}">Change</button></p>` : "";
      return `<li class="pq-q${A ? " ans" : ""}${Q.key === S.cur ? " cur" : ""}" data-key="${h(Q.key)}"><span class="pq-n">${A ? "✓" : Q.n}</span><p class="pq-qt">${h(Q.text)}${thinks}${A && !A.note && S.noteFor !== Q.key ? `<button type="button" class="pq-link" data-act="note" data-key="${h(Q.key)}">Add a note</button>` : ""}${A ? `<button type="button" class="pq-link" data-act="clear" data-key="${h(Q.key)}">Clear</button>` : ""}</p><div class="pq-chips">${body}</div>${noteBox}</li>`;
    }).join("");
    const hits = S.hits ? (S.hits.length ? `<ul class="pq-hits">${S.hits.map((x) => `<li><small>${h(x.from)}</small><b>${h(x.title)}</b><span>${h(x.text)}</span></li>`).join("")}</ul>` : `<ul class="pq-hits"><li><span>Spine found nothing about this. A question for the team.</span></li></ul>`) : "";
    const keep = document.activeElement?.closest?.(".pq-know") ? "know" : null;
    el.innerHTML = `<div class="pq">
      <header class="pq-head">
        <div><h1>Product questions</h1><p>Tap an answer — it is saved at once and spine uses it from then on, before it asks, plans or writes. Skip what you do not know with “Not sure”.</p></div>
        <div class="pq-sheet"><a class="pq-btn" href="/api/product/questions/sheet" download>Download as a sheet</a><label class="pq-btn">Upload the filled sheet<input type="file" accept=".xlsx" data-form="sheet" hidden></label>${S.sheetMsg ? `<span>${h(S.sheetMsg)}</span>` : ""}</div>
        <div class="pq-total"><b>${P.answered} of ${P.total}</b>answered<div class="pq-bar"><i style="width:${pct(P.answered, P.total)}%"></i></div></div>
      </header>
      <form class="pq-know" data-form="know"><input type="search" value="${h(S.ask)}" placeholder="Ask what spine knows — for example: can a vendor revise while a counter offer is waiting" aria-label="Ask what spine knows"><button class="pq-btn" type="submit">Look up</button>${S.hits ? `<button class="pq-btn" type="button" data-act="hide-hits">Close</button>` : ""}</form>
      ${hits}
      <div class="pq-body">
        <nav class="pq-mods" aria-label="Modules">${mods}</nav>
        <section class="pq-main" aria-label="${h(M.name)}">
          <div class="pq-mhead"><h2>${h(M.name)}</h2><span class="pq-sp"></span>
            ${guesses ? `<button type="button" class="pq-btn" data-act="confirm">Spine's ${guesses} guess${guesses === 1 ? " is" : "es are"} right</button>` : ""}
            <button type="button" class="pq-btn${S.onlyOpen ? " on" : ""}" data-act="only-open" aria-pressed="${S.onlyOpen}">Only what is open</button>
          </div>
          <p class="pq-keys">Keys: <kbd>Y</kbd> yes · <kbd>N</kbd> no · <kbd>D</kbd> depends on the company · <kbd>S</kbd> not sure · <kbd>1</kbd>–<kbd>9</kbd> a choice · <kbd>↑</kbd> <kbd>↓</kbd> move</p>
          ${list.length ? `<ul class="pq-list">${rows}</ul>` : `<p class="pq-empty">Everything in this module is answered.</p>`}
          <p class="pq-keys" style="margin-top:12px">Spine holds ${Number(K.chunks || 0).toLocaleString("en-US")} pieces of product knowledge and ${K.questions} questions. Your answers come first.</p>
        </section>
      </div></div>`;
    if (keep === "know") { const i = q(".pq-know input", el); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }
    if (S.noteFor) q(".pq-note input", el)?.focus();
  }

  const find = (key) => S.data.modules.flatMap((m) => m.questions).find((x) => x.key === key);
  function next() { const l = shown(); const i = l.findIndex((x) => x.key === S.cur); const n = l.slice(i + 1).find((x) => !x.answer) || l.find((x) => !x.answer && x.key !== S.cur); if (n) S.cur = n.key; }
  async function save(Q, picked, extra = {}) {
    const was = Q.answer;
    Q.answer = { picked, unsure: !!extra.unsure, note: extra.note ?? was?.note ?? "" };
    const pm = S.data.progress.modules.find((x) => x.code === S.mod || x.code === mod().code);
    if (!was && pm) { pm.answered++; S.data.progress.answered++; }
    try { const r = await api("POST", "/api/product/questions/answer", { key: Q.key, answer: picked, unsure: !!extra.unsure, note: Q.answer.note || undefined }); S.data.progress = r.progress; S.err = ""; }
    catch (e) { Q.answer = was; S.err = e.message; }
  }
  async function pick(key, v) { const Q = find(key); if (!Q) return; S.cur = key; const p = save(Q, [v]); next(); paint(); await p; paint(); }
  async function tick(key, v) { const Q = find(key); if (!Q) return; S.cur = key; const cur = (Q.answer?.picked || []).filter((x) => x !== "None of these"); const now = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]; if (!now.length) return clear(key); const p = save(Q, now); paint(); await p; paint(); }
  async function unsure(key) { const Q = find(key); if (!Q) return; S.cur = key; const p = save(Q, [], { unsure: true }); next(); paint(); await p; paint(); }
  async function clear(key) { const Q = find(key); if (!Q?.answer) return; Q.answer = null; S.cur = key; try { const r = await api("POST", "/api/product/questions/clear", { key }); S.data.progress = r.progress; } catch (e) { S.err = e.message; } paint(); }

  document.addEventListener("change", async (ev) => {
    const f = ev.target.closest?.('#pq-root input[data-form="sheet"]'); if (!f?.files?.[0]) return;
    S.sheetMsg = "Reading the sheet…"; paint();
    try {
      const b64 = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => no(new Error("I could not read the file.")); r.readAsDataURL(f.files[0]); });
      const r = await api("POST", "/api/product/questions/sheet", { data: b64 });
      S.data = { ...S.data, modules: r.modules, progress: r.progress };
      S.sheetMsg = r.saved ? `${r.saved} answer${r.saved === 1 ? "" : "s"} saved from the sheet${r.same ? `, ${r.same} already the same` : ""}.` : r.same ? "Nothing new in the sheet — every answer was already saved." : "The sheet had no answers yet.";
    } catch (e) { S.sheetMsg = e.message; }
    paint();
  });
  document.addEventListener("click", async (ev) => {
    const t = ev.target.closest("#pq-root [data-act], #pq-root [data-mod]"); if (!t) return;
    if (t.dataset.mod) { S.mod = t.dataset.mod; S.cur = null; S.noteFor = null; try { localStorage.setItem("pq.mod", S.mod); } catch { /* fine */ } paint(); q(".pq-main")?.scrollIntoView({ block: "nearest" }); return; }
    const a = t.dataset.act, key = t.dataset.key;
    if (a === "pick") return pick(key, t.dataset.v);
    if (a === "tick") return tick(key, t.dataset.v);
    if (a === "unsure") return unsure(key);
    if (a === "clear") return clear(key);
    if (a === "note") { S.noteFor = key; S.cur = key; return paint(); }
    if (a === "only-open") { S.onlyOpen = !S.onlyOpen; try { localStorage.setItem("pq.open", S.onlyOpen ? "1" : "0"); } catch { /* fine */ } return paint(); }
    if (a === "hide-hits") { S.hits = null; S.ask = ""; return paint(); }
    if (a === "confirm") { try { const r = await api("POST", "/api/product/questions/confirm", { module: mod().code }); S.data = { ...S.data, modules: r.modules, progress: r.progress }; } catch (e) { S.err = e.message; } return paint(); }
  });
  document.addEventListener("submit", async (ev) => {
    const f = ev.target.closest("#pq-root form[data-form]"); if (!f) return;
    ev.preventDefault();
    const v = q("input", f).value.trim();
    if (f.dataset.form === "know") { S.ask = v; if (v.length < 3) { S.hits = null; return paint(); } try { S.hits = (await api("GET", `/api/product/knows?q=${encodeURIComponent(v)}`)).hits; } catch (e) { S.hits = []; } return paint(); }
    const Q = find(f.dataset.key); if (!Q) return;
    if (f.dataset.form === "text") { if (!v) return; S.cur = Q.key; const p = save(Q, [v]); next(); paint(); await p; return paint(); }
    if (f.dataset.form === "note") { S.noteFor = null; const p = save(Q, Q.answer?.picked || [], { note: v, unsure: !v && !(Q.answer?.picked || []).length }); paint(); await p; return paint(); }
  });
  document.addEventListener("keydown", (ev) => {
    if (!/^#\/questions\b/.test(location.hash) || !S.data || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) { if (ev.key === "Escape") { S.noteFor = null; ev.target.blur(); paint(); } return; }
    const l = shown(); const i = l.findIndex((x) => x.key === S.cur); const Q = l[i];
    const scroll = () => q(`.pq-q[data-key="${S.cur}"]`)?.scrollIntoView({ block: "nearest" });
    if (ev.key === "ArrowDown" || ev.key === "j") { ev.preventDefault(); if (l[i + 1]) S.cur = l[i + 1].key; paint(); return scroll(); }
    if (ev.key === "ArrowUp" || ev.key === "k") { ev.preventDefault(); if (l[i - 1]) S.cur = l[i - 1].key; paint(); return scroll(); }
    if (!Q) return;
    const k = ev.key.toLowerCase();
    const after = (p) => Promise.resolve(p).then(scroll);
    if (k === "s") { ev.preventDefault(); return after(unsure(Q.key)); }
    if (Q.type === "yn" && "ynd".includes(k) && k.length === 1) { ev.preventDefault(); return after(pick(Q.key, ["Yes", "No", "Depends on the company"]["ynd".indexOf(k)])); }
    if (/^[1-9]$/.test(k) && Q.type !== "text") { const o = choices(Q)[Number(k) - 1]; if (!o) return; ev.preventDefault(); return after(Q.type === "multi" ? tick(Q.key, o) : pick(Q.key, o)); }
  });

  async function load() { try { S.data = await api("GET", "/api/product/questions"); S.err = ""; if (!S.data.modules.some((m) => m.code === S.mod)) S.mod = (S.data.progress.modules.find((m) => m.answered < m.total) || S.data.modules[0])?.code; } catch (e) { S.err = e.message; } paint(); }
  function route() { if (/^#\/questions\b/.test(location.hash)) load(); }
  window.addEventListener("hashchange", route);
  route();
})();
