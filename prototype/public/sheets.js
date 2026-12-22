/**
 * Test sheets — run the team's manual test-case sheets (13 columns) one case at a time or many in a row.
 *
 *   #/sheets   pick a sheet (the sourcing sheet is there already) or upload one, tick cases, run them one by
 *              one with the browser live, then open the report (bugs with screenshots) or download the
 *              sheet back with Status filled in.
 *
 * Data: /api/sheets, /api/sheets/cases, /api/sheets/upload, /api/sheets/run (SSE), /api/sheets/stop,
 * /api/sheets/runs, /api/sheets/report, /api/sheets/export. Loaded after app.js.
 */
(function () {
  const q = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const root = () => q("#sht-root");
  const S = { sheets: [], sheet: "", cases: [], picked: new Set(), qtext: "", mod: "", open: new Set(), es: null, run: null, runs: [], camp: null, from: "3", single: null, und: null };
  const PILL = { Pass: "ok", Fail: "bad", "Partly checked": "warn", "Couldn't tell": "idle", "Not run": "idle" };

  function clientId() {
    const n = Number(q("#client")?.value);
    return n > 0 ? n : 198678;
  }

  async function load() {
    if (!root()) return;
    const r = await fetch("/api/sheets", { cache: "no-store" }).then((x) => x.json()).catch(() => ({ sheets: [] }));
    S.sheets = r.sheets || [];
    // a sheet Home just imported opens here with every row ticked
    let opened = null;
    try { opened = JSON.parse(sessionStorage.getItem("sht-open") || "null"); sessionStorage.removeItem("sht-open"); } catch { opened = null; }
    if (opened?.sheet && S.sheets.some((s) => s.id === opened.sheet)) { S.sheet = opened.sheet; S.picked.clear(); S.tickAll = !!opened.tickAll; S.tickIds = Array.isArray(opened.ids) ? opened.ids : null; }
    if (!S.sheet || !S.sheets.some((s) => s.id === S.sheet)) S.sheet = S.sheets[0]?.id || "";
    S.camp = await fetch("/api/sheets/campaign", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    S.ask = await askNow();
    const runs = await fetch("/api/sheets/runs", { cache: "no-store" }).then((x) => x.json()).catch(() => ({ runs: [] }));
    S.runs = runs.runs || [];
    if (S.sheet) {
      const c = await fetch(`/api/sheets/cases?sheet=${encodeURIComponent(S.sheet)}`, { cache: "no-store" }).then((x) => x.json()).catch(() => ({ cases: [] }));
      // set-up modules ("0. Set-up: Events the other cases use") go last — they are helpers, not tests (Aanya, 22 Dec)
      const setup = (x) => /^\s*0\.\s*set-?up\b/i.test(x.module || "");
      S.cases = (c.cases || []).map((x, i) => [x, i]).sort((a, b) => setup(a[0]) - setup(b[0]) || a[1] - b[1]).map((p) => p[0]);
      if (S.tickAll) { S.cases.forEach((x) => S.picked.add(x.id)); S.tickAll = false; }
      // Home's "Run the ticked cases": exactly those rows ticked here, ready for Understand / Run
      if (S.tickIds) { const want = new Set(S.tickIds.map((x) => String(x).toUpperCase())); S.cases.forEach((x) => { if (want.has(x.id.toUpperCase())) S.picked.add(x.id); }); S.tickIds = null; }
    } else S.cases = [];
    paint();
  }

  function shown() {
    const words = S.qtext.toLowerCase().split(/\s+/).filter(Boolean);
    return S.cases.filter((c) => {
      if (S.mod && c.module !== S.mod) return false;
      if (!words.length) return true;
      const hay = `${c.id} ${c.title} ${c.scenario} ${c.steps.join(" ")} ${c.expected}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }

  const COLS = "Test Case ID, Module, Scenario, Test Case Title, User Role, Portal, Pre-conditions, Test Data, Test Steps, Expected Result, Priority, Test Type, Status. A sheet with the same name replaces the old one.";
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

  // A cleaner page (Aanya, 17 Dec: "make the ui betterrrr"): one slim bar for the sheet, the two ways to run side by side,
  // 22 Dec: the sheet picker was a wall of ids (session-s-…, gen-s-…). Group it, name each kind in words,
  // newest first, typed cases on top, and leave out empty sheets (unless one is the sheet open now).
  function sheetOptions() {
    if (!S.sheets.length) return `<option value="">No sheet yet</option>`;
    const day = (t) => { const d = new Date(t || 0); return isNaN(d) || !t ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
    const n = (s) => plural(s.count || 0, "case");
    const kind = (s) => s.id === "typed-cases" ? 0 : /^wf-/.test(s.id) ? 2 : /^session-/.test(s.id) ? 3 : /^gen-/.test(s.id) ? 4 : 1;
    const label = (s) => {
      const when = day(s.importedAt);
      if (s.id === "typed-cases") return `Typed test cases · ${n(s)}`;
      if (/^session-/.test(s.id)) return `Session cases · ${when} · ${n(s)}`;
      if (/^gen-/.test(s.id)) return `Written by the platform · ${when} · ${n(s)}`;
      return `${String(s.name).replace(/\s*\(workflows\)\s*$/, "")} · ${when} · ${n(s)}`;
    };
    const groups = ["Typed", "Uploaded sheets and approved sets", "From client workflows", "From sessions", "Written by the platform"];
    return groups.map((g, k) => {
      const rows = S.sheets.filter((s) => kind(s) === k && (s.count > 0 || s.id === S.sheet)).sort((a, b) => String(b.importedAt).localeCompare(String(a.importedAt)));
      return rows.length ? `<optgroup label="${esc(g)}">${rows.map((s) => `<option value="${esc(s.id)}" ${s.id === S.sheet ? "selected" : ""} title="${esc(s.name)}">${esc(label(s))}</option>`).join("")}</optgroup>` : "";
    }).join("");
  }
  // the cases grouped by module with a tick per module, and the run buttons only once something is ticked.
  function paint() {
    const el = root();
    if (!el) return;
    const mods = [...new Set(S.cases.map((c) => c.module))];
    const list = shown();
    const cut = list.slice(0, 400);
    const top = S.cases.filter((c) => /critical|high/i.test(c.priority || "")).length;
    const allOn = cut.length > 0 && cut.every((c) => S.picked.has(c.id));
    // a typed case with an answer, or a running campaign, needs the whole width
    const wide = !!(S.single && Object.keys(S.single).some((k) => k !== "text")) || !!S.camp?.running;
    el.innerHTML = `
      <div class="sht-bar">
        <label class="sht-field"><span>Sheet</span><select id="sht-sheet">${sheetOptions()}</select></label>
        <span class="sht-meta">${S.sheet ? `${plural(S.cases.length, "case")} · ${plural(mods.length, "module")}${top ? ` · <b>${top}</b> critical or high` : ""}` : "Upload a sheet to start"}</span>
        <label class="btn sht-upload" title="An .xlsx or .csv with the columns: ${esc(COLS)}"><svg class="sht-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0-4 4m4-4 4 4M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>Upload sheet<input type="file" id="sht-file" accept=".xlsx,.xls,.csv"></label>
      </div>
      <div class="sht-actions ${wide ? "wide" : ""}">
        <section class="sht-card sht-single" id="sht-single">${singleHtml()}</section>
        <section class="sht-card sht-camp" id="sht-camp">${campHtml(mods)}</section>
      </div>
      <div class="sht-und" id="sht-und" ${S.und ? "" : "hidden"}>${undHtml()}</div>
      <div class="sht-run" id="sht-run" ${S.run ? "" : "hidden"}></div>
      <section class="sht-cases">
        <div class="sht-tools">
          <label class="sht-allbox" title="Tick every case shown"><input type="checkbox" id="sht-all" ${allOn ? "checked" : ""} ${cut.length ? "" : "disabled"} aria-label="Tick every case shown"></label>
          <div class="sht-search"><svg class="sht-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" id="sht-q" placeholder="Search IDs, titles, steps…" value="${esc(S.qtext)}"></div>
          <select id="sht-mod"><option value="">All modules</option>${mods.map((m) => `<option ${m === S.mod ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>
          <div class="sht-sel ${S.picked.size ? "on" : ""}" id="sht-sel">${selHtml()}</div>
        </div>
        ${cut.length ? groupsHtml(mods, cut) : `<p class="sht-empty">${S.cases.length ? "No case matches the search." : "This sheet has no cases yet."}</p>`}
        ${list.length > 400 ? `<p class="sht-hint">Showing the first 400 of ${list.length}. Narrow the search or pick a module to see the rest.</p>` : ""}
      </section>
      ${S.runs.length ? `<section class="sht-past"><h3>Earlier runs</h3><ul>${S.runs.map(pastRow).join("")}</ul></section>` : ""}`;
    wire();
    if (S.run) paintRun();
  }

  /** The cases under their module, each module with its own tick and count. */
  function groupsHtml(mods, cut) {
    return mods
      .map((m) => [m, cut.filter((c) => c.module === m)])
      .filter(([, l]) => l.length)
      .map(([m, l]) => {
        const n = l.filter((c) => S.picked.has(c.id)).length;
        return `<div class="sht-mod">
          <label class="sht-modhead"><input type="checkbox" class="sht-modpick" data-mod="${esc(m)}" ${n === l.length ? "checked" : ""} aria-label="Tick every case in ${esc(m)}"><b>${esc(m)}</b><span class="sht-count">${l.length}</span>${n ? `<span class="sht-modsel">${n} ticked</span>` : ""}</label>
          <ol class="sht-list">${l.map(row).join("")}</ol>
        </div>`;
      })
      .join("");
  }

  /** The ticked-cases actions: shown only once something is ticked. */
  function selHtml() {
    const n = S.picked.size;
    if (!n) return "";
    return `<span class="sht-selcount">${n} ticked</span><button class="btn ghost" id="sht-none">Clear</button>
      <span class="sht-grow"></span>
      <label class="sht-check"><input type="checkbox" id="sht-headed" ${S.headed ? "checked" : ""}> Watch the browser</label>
      <button class="btn" id="sht-understand" title="Where each ticked case starts, what it will check, and whether it can run here">Understand first</button>
      <button class="btn primary" id="sht-go" ${S.run?.live ? "disabled" : ""}>Run ${plural(n, "case")}</button>`;
  }

  function pastRow(r) {
    const when = new Date(r.startedAt);
    return `<li><span class="sht-when">${esc(when.toLocaleDateString(undefined, { day: "numeric", month: "short" }))} <small>${esc(when.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }))}</small></span>
      <span class="sht-pastname">${esc(r.sheet)} <small>${plural(r.total, "case")}</small></span>
      <span class="sht-pills">${Object.entries(r.counts || {}).map(([k, v]) => `<span class="pill ${PILL[k] || "idle"}">${v} ${esc(k.toLowerCase())}</span>`).join("")}</span>
      <span class="sht-links">${r.left && !S.runs.some((x) => x.status === "running") ? `<button type="button" class="btn sht-continue" data-run="${esc(r.id)}" title="Runs the ${r.left} cases that did not finish, in this same run and report">Continue (${r.left} left)</button>` : ""}<a href="/api/sheets/report?run=${r.id}" target="_blank" rel="noopener">Report</a><a href="/api/sheets/export?run=${r.id}&format=xlsx">Results sheet</a></span></li>`;
  }

  function singleHtml() {
    const g = S.single;
    const busy = g?.live;
    return `<div class="sht-cardhead"><b>Type one test case</b><span class="sht-muted">Plain English. It is turned into the sheet's columns, run, and answered.</span></div>
      <textarea id="sht-text" rows="2" placeholder='e.g. On a live RFQ with a bid, extend the time by 30 minutes; the end time moves by exactly 30 minutes' ${busy ? "disabled" : ""}>${esc(g?.text || "")}</textarea>
      <div class="sht-cardfoot"><label class="sht-check"><input type="checkbox" id="sht-single-headed"> Watch the browser</label><span class="sht-grow"></span><button class="btn" id="sht-single-dry" ${busy ? "disabled" : ""}>Understand only</button><button class="btn primary" id="sht-single-go" ${busy ? "disabled" : ""}>Run it</button></div>
      ${g?.case ? `<p class="sht-muted">Saved as <b>${esc(g.case.id)}</b> in "Typed test cases" — run it again from the list.</p>` : ""}
      ${g ? window.spineSingle.render(g) : ""}`;
  }
  function undHtml() {
    if (!S.und) return "";
    if (S.und.loading) return `<p class="sht-hint">Reading ${S.und.n} ticked case${S.und.n === 1 ? "" : "s"}: where each starts, what it checks, and whether it can run here…</p>`;
    const list = S.und.list || [];
    const no = list.filter((u) => !u.canRunHere).length;
    return `<div class="sht-cchead"><b>Understood ${list.length} case${list.length === 1 ? "" : "s"} before running</b><span class="pill ${no ? "warn" : "ok"}">${list.length - no} can run here</span>${no ? `<span class="pill bad">${no} cannot — see why</span>` : ""}<button class="btn" id="sht-und-close">Close</button></div>
      <table class="sht-table"><thead><tr><th>Case</th><th>Starts from</th><th>Checks</th><th>Steps cover</th><th>Can run here</th></tr></thead><tbody>${list.map((u) => `<tr><td><b>${esc(u.id)}</b><br><small>${esc(u.goal)}</small></td><td>${esc(u.startState)}${u.configs.length ? `<br><small>settings: ${esc(u.configs.map((x) => `${x.key} = ${JSON.stringify(x.value)}`).join(", "))}</small>` : ""}</td><td>${u.checks.map((k) => `<div><span class="pill idle">${esc(k.how)}</span> ${esc(k.what)}</div>`).join("")}</td><td>${u.layer === "api" ? "API test" : u.coverage ? `<span class="pill ${u.coverage === "full" ? "ok" : u.coverage === "partial" ? "warn" : "bad"}">${esc(u.coverage)}</span>${u.gaps?.length ? `<br><small>${esc(u.gaps.join("; "))}</small>` : ""}` : "-"}</td><td>${u.canRunHere ? `<span class="pill ok">yes</span>` : `<span class="pill bad">no</span><br><small>${esc(u.whyNot || "")}</small>`}</td></tr>`).join("")}</tbody></table>`;
  }

  // THE RUN'S QUESTION (17 Dec 2026): a stuck case asked "How should I finish it?" and this page showed only
  // "Waiting for your answer" — no question, no buttons. The question and its choices are shown here, answered in place.
  async function askNow() {
    const r = await fetch("/api/run-state", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    return r?.running?.ask || null;
  }
  function askHtml() {
    const a = S.ask;
    if (!a) return "";
    const opts = (a.options || []).map((o) => `<button class="btn${o.id === "stop" ? "" : " primary"}" data-sht-ask="${esc(o.id)}">${esc(o.label)}</button>`).join("");
    return `<div class="sht-ask" style="border:1px solid var(--warn,#e0a100);background:var(--warn-bg,#fff7e0);border-radius:10px;padding:12px 14px;margin-bottom:12px">
      <b style="display:block;margin-bottom:6px">The run is asking you</b><p style="margin:0 0 10px">${esc(a.question || "")}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">${opts}</div>
      <div style="display:flex;gap:8px"><input id="sht-ask-text" placeholder="Or type your answer" style="flex:1"><button class="btn" data-sht-ask="text">Send</button></div></div>`;
  }
  // CONTINUE a stopped run from where it stopped, in the same run and report (19 Dec 2026); the live view below picks it up
  document.addEventListener("click", async (ev) => {
    const b = ev.target.closest?.(".sht-continue");
    if (!b) return;
    b.disabled = true;
    b.textContent = "Starting…";
    const r = await fetch("/api/sheets/continue", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: b.dataset.run }) }).then((x) => x.json()).catch(() => ({ ok: false, why: "The server did not answer." }));
    if (!r.ok) { b.textContent = r.why || "Could not continue"; return; }
    b.textContent = `Carrying on with ${r.left}…`;
    setTimeout(load, 1500);
  });
  document.addEventListener("click", async (ev) => {
    const b = ev.target.closest?.("[data-sht-ask]");
    if (!b || !S.ask) return;
    const id = b.getAttribute("data-sht-ask");
    const text = id === "text" ? (q("#sht-ask-text")?.value || "").trim() : "";
    if (id === "text" && !text) return;
    b.disabled = true;
    await fetch("/api/explore/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ runId: S.ask.runId, n: S.ask.n, ...(id === "text" ? { text } : { option: id }) }) }).catch(() => {});
    S.ask = null;
    const el = q("#sht-camp");
    if (el && S.camp?.running) el.innerHTML = campHtml([...new Set(S.cases.map((c) => c.module))]);
    if (S.run?.live) paintRun();
  });
  function campHtml(mods) {
    const c = S.camp?.campaign;
    const keyOf = (m) => (m.match(/^(\d+[A-Z]?)/) || [])[1] || m;
    const pick = `<select id="sht-from">${mods.map((m) => `<option value="${esc(keyOf(m))}" ${keyOf(m) === S.from ? "selected" : ""}>Start from ${esc(m)}</option>`).join("")}</select>`;
    if (c && S.camp.running) {
      const done = c.modules.reduce((n, m) => n + m.done.length, 0), total = c.modules.reduce((n, m) => n + m.ids.length, 0);
      const k = S.camp.counts || {};
      const pct = total ? Math.round((done / total) * 100) : 0;
      return `<div class="sht-camptop"><div class="sht-cardhead"><b>Running the whole sheet — ${done} of ${total} done</b><span class="sht-muted">${S.camp.repaired} fixed by the agent · ${S.camp.backlog} on the automation backlog</span></div>
          <span class="sht-grow"></span><a class="btn primary" href="${esc(S.camp.report)}" target="_blank" rel="noopener">Campaign report</a><button class="btn" id="sht-camp-stop">Stop</button></div>
        <div class="sht-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
        <div class="sht-pills"><span class="pill ok">${k.Pass || 0} pass</span><span class="pill bad">${k.Fail || 0} fail</span><span class="pill warn">${k["Partly checked"] || 0} partly</span><span class="pill idle">${(k["Couldn't tell"] || 0) + (k["Not run"] || 0)} not checked</span></div>
        <div class="sht-campbody"><div class="sht-live sht-campshot"><img id="sht-camp-frame" src="/api/sheets/campaign/frame?t=${Date.now()}" alt="The browser the run is driving" onload="this.parentNode.classList.remove('noimg')" onerror="this.parentNode.classList.add('noimg')"><p class="sht-noimg"><span data-busy-live data-fallback="Signing in and reading the case"></span>Signing in and reading the case. The browser picture shows here as soon as the first page opens (about a minute).</p></div>
        <div class="sht-campside">${askHtml()}${c.current ? `<div class="sht-now"><span class="sht-dot"></span><div><b>${esc(c.current.caseId)}</b> ${esc(c.current.title)}<small>${esc(c.current.module)} · case ${c.current.index} of ${c.current.total}</small></div></div>` : ""}
        <ul class="sht-mods">${c.modules.map((m) => `<li class="${esc(m.status || "")}"><span class="sht-modname">${esc(m.name.replace(/ — .*/, ""))}</span><span class="sht-minibar"><i style="width:${m.ids.length ? Math.round((m.done.length / m.ids.length) * 100) : 0}%"></i></span><small>${m.done.length}/${m.ids.length}${m.status === "done" ? " ✓" : ""}</small></li>`).join("")}</ul></div></div>`;
    }
    return `<div class="sht-cardhead"><b>Run the whole sheet</b><span class="sht-muted">Module by module, on its own. It fixes what it can and lists the rest.</span></div>
      <div class="sht-cardfoot">${pick}<button class="btn primary" id="sht-camp-go" ${S.sheet ? "" : "disabled"}>Start</button><span class="sht-grow"></span>${c ? `<a class="sht-link" href="${esc(S.camp.report)}" target="_blank" rel="noopener">Last report <span class="pill idle">${esc(c.status)}</span></a>` : ""}</div>`;
  }

  function row(c) {
    const on = S.picked.has(c.id);
    const open = S.open.has(c.id);
    const sf = String(c.startsFrom || "");
    const scratch = !sf || /^from scratch/i.test(sf);
    const built = /built by API/i.test(sf);
    const where = c.layer === "api" ? "API" : String(c.portal || "").replace(/\s*portal$/i, "") || "Browser";
    const st = c.status && !/^not run$/i.test(c.status) ? c.status : "";
    return `<li class="sht-case ${open ? "open" : ""} ${on ? "picked" : ""}" data-id="${esc(c.id)}">
      <div class="sht-row"><input type="checkbox" class="sht-pick" ${on ? "checked" : ""} aria-label="Tick ${esc(c.id)}">
        <button class="sht-title" aria-expanded="${open}"><span class="sht-id">${esc(c.id)}</span><span class="sht-tt"><span class="sht-name">${esc(c.title)}</span>
          <span class="sht-sub"><span class="sht-tag">${esc(where)}</span>${scratch ? `<span class="sht-tag soft">From scratch</span>` : `<span class="sht-tag build">${built ? "Built by API" : "Starts from a state"}</span><span class="sht-start">${esc(sf.replace(/\s+—\s+built by API.*$/i, ""))}</span>`}</span></span></button>
        ${st ? `<span class="pill ${PILL[st] || "idle"}">${esc(st)}</span>` : ""}
        <span class="pill ${c.priority === "Critical" ? "bad" : c.priority === "High" ? "warn" : "idle"}">${esc(c.priority)}</span>
        <button class="btn sht-one" ${S.run?.live ? "disabled" : ""} title="Run only this case"><svg class="sht-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>Run</button>
        <svg class="sht-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></div>
      ${open ? `<div class="sht-body">
        <div class="sht-bcols">
          <div><h4>Before you start</h4><p>${esc(c.preconditions)}</p>${!scratch ? `<p class="sht-muted"><b>How it starts:</b> ${esc(sf)}</p>` : ""}${c.configs && c.configs !== "None" ? `<h4>Settings needed</h4><p>${esc(c.configs)}</p>` : ""}${c.testData && c.testData !== "-" ? `<h4>Test data</h4><p>${esc(c.testData)}</p>` : ""}</div>
          <div><h4>Steps</h4><ol>${c.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>
        </div>
        <p class="sht-exp"><b>Expected</b>${esc(c.expected)}</p>
        ${c.reference ? `<p class="sht-muted"><b>Reference:</b> ${esc(c.reference)}</p>` : ""}</div>` : ""}
    </li>`;
  }

  /** After a tick: the bar, the module ticks and the select-all box follow, without repainting the list. */
  function refreshSel() {
    const bar = q("#sht-sel");
    if (bar) { bar.innerHTML = selHtml(); bar.classList.toggle("on", S.picked.size > 0); wireSel(); }
    const cut = shown().slice(0, 400);
    const all = q("#sht-all");
    if (all) all.checked = cut.length > 0 && cut.every((c) => S.picked.has(c.id));
    root().querySelectorAll(".sht-modpick").forEach((b) => {
      const l = cut.filter((c) => c.module === b.dataset.mod);
      const n = l.filter((c) => S.picked.has(c.id)).length;
      b.checked = n === l.length;
      b.indeterminate = n > 0 && n < l.length;
      const head = b.closest(".sht-modhead");
      let tag = head && q(".sht-modsel", head);
      if (head && n && !tag) { tag = document.createElement("span"); tag.className = "sht-modsel"; head.appendChild(tag); }
      if (tag) { if (n) tag.textContent = `${n} ticked`; else tag.remove(); }
    });
  }
  function wireSel() {
    q("#sht-none")?.addEventListener("click", () => { S.picked.clear(); paint(); });
    q("#sht-go")?.addEventListener("click", () => start([...S.picked]));
    q("#sht-understand")?.addEventListener("click", understandPicked);
    q("#sht-headed")?.addEventListener("change", (e) => { S.headed = e.target.checked; });
  }

  function wire() {
    q("#sht-sheet")?.addEventListener("change", (e) => { S.sheet = e.target.value; S.picked.clear(); S.mod = ""; load(); });
    q("#sht-q")?.addEventListener("input", (e) => { S.qtext = e.target.value; clearTimeout(wire.t); wire.t = setTimeout(() => { paint(); const s = q("#sht-q"); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 200); });
    q("#sht-mod")?.addEventListener("change", (e) => { S.mod = e.target.value; paint(); });
    q("#sht-all")?.addEventListener("change", (e) => { const cut = shown().slice(0, 400); cut.forEach((c) => (e.target.checked ? S.picked.add(c.id) : S.picked.delete(c.id))); paint(); });
    root().querySelectorAll(".sht-modpick").forEach((b) => b.addEventListener("change", (e) => {
      shown().slice(0, 400).filter((c) => c.module === b.dataset.mod).forEach((c) => (e.target.checked ? S.picked.add(c.id) : S.picked.delete(c.id)));
      paint();
    }));
    root().querySelectorAll(".sht-modpick").forEach((b) => { const l = shown().slice(0, 400).filter((c) => c.module === b.dataset.mod); const n = l.filter((c) => S.picked.has(c.id)).length; b.indeterminate = n > 0 && n < l.length; });
    wireSel();
    q("#sht-single-go")?.addEventListener("click", () => startSingle(false));
    q("#sht-single-dry")?.addEventListener("click", () => startSingle(true));
    q("#sht-text")?.addEventListener("input", (e) => { S.single = S.single || {}; S.single.text = e.target.value; });
    q("#sht-und-close")?.addEventListener("click", () => { S.und = null; paint(); });
    if (S.single) window.spineSingle.wire(root(), S.single, { onAdded: (r) => { S.sheet = r.sheet; load(); } });
    q("#sht-file")?.addEventListener("change", upload);
    q("#sht-from")?.addEventListener("change", (e) => (S.from = e.target.value));
    q("#sht-camp-go")?.addEventListener("click", async () => {
      const r = await fetch("/api/sheets/campaign/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sheet: S.sheet, from: S.from, companyId: clientId() }) }).then((x) => x.json()).catch(() => ({ why: "The server did not answer." }));
      if (r.why) alertBox(r.why);
      load();
    });
    q("#sht-camp-stop")?.addEventListener("click", async () => { await fetch("/api/sheets/campaign/stop", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); load(); });
    root().querySelectorAll(".sht-case").forEach((li) => {
      const id = li.dataset.id;
      q(".sht-pick", li).addEventListener("change", (e) => { e.target.checked ? S.picked.add(id) : S.picked.delete(id); li.classList.toggle("picked", e.target.checked); refreshSel(); });
      q(".sht-title", li).addEventListener("click", () => { S.open.has(id) ? S.open.delete(id) : S.open.add(id); paint(); });
      q(".sht-one", li).addEventListener("click", () => start([id]));
    });
  }

  async function upload(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const buf = await f.arrayBuffer();
    let bin = "";
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    const r = await fetch("/api/sheets/upload", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: f.name, data: btoa(bin) }) }).then((x) => x.json()).catch(() => ({ why: "The upload did not reach the server." }));
    if (r.why) { alertBox(r.why); return; }
    S.sheet = r.sheet.id;
    S.picked.clear();
    alertBox(`Imported "${r.sheet.name}": ${r.sheet.count} test cases${r.sheet.skipped ? ` (${r.sheet.skipped} rows skipped — no title or no steps)` : ""}.`, "ok");
    load();
  }
  function alertBox(text, tone = "bad") {
    const el = document.createElement("p");
    el.className = `sht-msg ${tone}`;
    el.textContent = text;
    root().prepend(el);
    setTimeout(() => el.remove(), 9000);
  }

  async function understandPicked() {
    const ids = [...S.picked];
    if (!ids.length) return;
    S.und = { loading: true, n: ids.length };
    paint();
    const r = await fetch(`/api/sheets/understand?sheet=${encodeURIComponent(S.sheet)}&ids=${encodeURIComponent(ids.join(","))}`, { cache: "no-store" }).then((x) => x.json()).catch(() => ({ understood: [] }));
    S.und = { list: r.understood || [] };
    paint();
    q("#sht-und")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function startSingle(dry) {
    const text = (q("#sht-text")?.value || "").trim();
    if (!text || S.single?.live || S.run?.live) return;
    const headed = !!q("#sht-single-headed")?.checked;
    const repaint = () => { const el = q("#sht-single"); if (el) { el.innerHTML = singleHtml(); q(".sht-actions")?.classList.add("wide"); wire(); } };
    S.singleRun?.stop?.();
    S.singleRun = window.spineSingle.start({ text, client: clientId(), headed, dry, onState: (g) => { S.single = g; repaint(); if (!g.live) load(); } });
  }

  function start(ids) {
    if (!ids.length || S.run?.live) return;
    const headed = (q("#sht-headed")?.checked ?? S.headed) ? "1" : "0";
    S.run = { live: true, total: ids.length, done: [], current: null, lines: [], frame: null, runId: null, end: null };
    paint();
    const es = new EventSource(`/api/sheets/run?sheet=${encodeURIComponent(S.sheet)}&ids=${encodeURIComponent(ids.join(","))}&headed=${headed}&c=${clientId()}`);
    S.es = es;
    es.addEventListener("case-start", (ev) => { const d = JSON.parse(ev.data); S.run.current = d; S.run.lines = []; paintRun(); });
    es.addEventListener("line", (ev) => { const d = JSON.parse(ev.data); S.run.lines.push(d.line); S.run.lines = S.run.lines.slice(-6); paintRun(); });
    // Two browsers send pictures when a case goes to the vendor portal: the buyer's ("") and the vendor's ("side").
    // One picture showed both, flickering between them (17 Dec 2026, DM_001); they are shown side by side instead.
    es.addEventListener("frame", (ev) => {
      const d = JSON.parse(ev.data);
      const side = d.pane === "side";
      if (side && d.label) S.run.sideLabel = d.label;
      if (side && d.state) S.run.sideState = d.state;
      if (!d.frame) return;
      const had = side ? !!S.run.side : !!S.run.frame;
      if (side) S.run.side = d.frame;
      else S.run.frame = d.frame;
      const img = q(side ? "#sht-frame-side" : "#sht-frame");
      if (img && had) img.src = `data:image/jpeg;base64,${d.frame}`;
      else paintRun();
    });
    // the run's question (a stuck step, a pick): shown in this panel, answered in place
    const askTimer = setInterval(async () => {
      if (!S.run?.live) return clearInterval(askTimer);
      const a = await askNow();
      const key = (x) => (x ? `${x.runId}#${x.n}` : "");
      if (key(a) === key(S.ask)) return;
      const typing = q("#sht-ask-text");
      if (typing && (typing.value || document.activeElement === typing)) return;
      S.ask = a;
      paintRun();
    }, 3000);
    es.addEventListener("case-done", (ev) => { const d = JSON.parse(ev.data); S.run.done.push(d.result); S.run.current = null; paintRun(); });
    es.addEventListener("done", (ev) => { S.run.end = JSON.parse(ev.data); S.run.live = false; es.close(); paint(); load(); });
    es.addEventListener("run-error", (ev) => { S.run.end = { error: JSON.parse(ev.data).line }; S.run.live = false; es.close(); paint(); });
    es.onerror = () => { if (S.run?.live) { S.run.live = false; S.run.end = S.run.end || { error: "The live connection dropped. The run goes on on the server; its report will appear under Earlier runs." }; es.close(); paint(); } };
  }

  function paintRun() {
    const el = q("#sht-run");
    if (!el || !S.run) return;
    el.hidden = false;
    const r = S.run;
    const counts = {};
    r.done.forEach((c) => (counts[c.status] = (counts[c.status] || 0) + 1));
    el.innerHTML = `
      <div class="sht-runhead"><b>${r.rejoined ? (r.live ? `Running ${esc(r.current?.id || "a case")} (started earlier)` : "That case has finished — its result is under Earlier runs") : r.live ? `Running ${r.done.length + (r.current ? 1 : 0)} of ${r.total}` : r.end?.error ? "The run stopped" : `Done — ${r.total} case${r.total === 1 ? "" : "s"} run one by one`}</b>
        <span>${Object.entries(counts).map(([k, v]) => `<span class="pill ${PILL[k]}">${v} ${esc(k)}</span>`).join(" ")}</span>
        ${r.live ? `<button class="btn" id="sht-stop">Stop after this case</button>` : ""}
        ${r.end?.report ? `<a class="btn primary" href="${esc(r.end.report)}" target="_blank" rel="noopener">Open the report</a><a class="btn" href="${esc(r.end.export)}">Download the results sheet</a>` : ""}</div>
      ${r.end?.error ? `<p class="sht-msg bad">${esc(r.end.error)}</p>` : ""}
      <div class="sht-runbody">
        <div class="sht-live">${r.side ? `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><figure style="margin:0"><figcaption class="sht-muted" style="margin-bottom:4px">Buyer</figcaption>${r.frame ? `<img id="sht-frame" src="data:image/jpeg;base64,${r.frame}" alt="The buyer's browser" style="width:100%">` : ""}</figure><figure style="margin:0"><figcaption class="sht-muted" style="margin-bottom:4px">${esc(r.sideLabel || "Vendor portal")}${r.sideState === "done" ? " · done" : ""}</figcaption><img id="sht-frame-side" src="data:image/jpeg;base64,${r.side}" alt="The vendor portal's browser" style="width:100%"></figure></div>` : r.frame ? `<img id="sht-frame" src="data:image/jpeg;base64,${r.frame}" alt="The browser the run is driving">` : `<p class="sht-hint">The browser picture appears here while a browser case runs.</p><div data-busy-live data-fallback="The agent is getting ready"></div>`}
          ${r.live ? askHtml() : ""}
          ${r.current ? `<p><b>${esc(r.current.id)}</b>${r.current.title ? ` — ${esc(r.current.title)}` : ""}</p><ul class="sht-lines">${r.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}</div>
        <ol class="sht-done">${r.done.map((c) => `<li><span class="pill ${PILL[c.status]}">${esc(c.status)}</span> <b>${esc(c.id)}</b> ${esc(c.title)}<small>${esc(c.why)}</small></li>`).join("")}</ol>
      </div>`;
    q("#sht-stop")?.addEventListener("click", async () => { await fetch("/api/sheets/stop", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); q("#sht-stop").textContent = "Stopping after this case…"; });
  }

  function route() {
    if (location.hash.startsWith("#/sheets")) load();
  }
  // while a campaign runs, refresh its panel (counts, current case, the live picture) every 8 s
  setInterval(async () => {
    if (!location.hash.startsWith("#/sheets") || !S.camp?.running) return;
    S.camp = await fetch("/api/sheets/campaign", { cache: "no-store" }).then((x) => x.json()).catch(() => S.camp);
    S.ask = await askNow();
    const typing = q("#sht-ask-text");
    if (typing && (typing.value || document.activeElement === typing)) return;
    const el = q("#sht-camp");
    if (el) {
      el.innerHTML = campHtml([...new Set(S.cases.map((c) => c.module))]);
      q("#sht-camp-stop")?.addEventListener("click", async () => { await fetch("/api/sheets/campaign/stop", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); load(); });
    }
  }, 8000);
  // A case started from another tab, or before a reload, still shows here: its last buyer and vendor pictures and
  // its question come from the server (/api/sheets/live, 17 Dec 2026 — Aanya: "i dont see it on browser tho").
  setInterval(async () => {
    if (!location.hash.startsWith("#/sheets") || (S.run?.live && !S.run.rejoined)) return;
    // 22 Dec ("why do i see 2 browsers?"): a case typed in this page's box already shows its own live picture above;
    // the "started earlier" panel is only for runs this page did not start
    if (S.single?.live) {
      if (S.run?.rejoined) { S.run = null; const el = q("#sht-run"); if (el) { el.hidden = true; el.innerHTML = ""; } }
      return;
    }
    const L = await fetch("/api/sheets/live", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    if (!L) return;
    // the whole-sheet panel: its picture moves every second too, and the vendor's browser sits beside the buyer's
    // (17 Dec: "i dont see this going" — it refreshed every 8 s, one browser only, and not while the answer box had focus)
    if (S.camp?.running) {
      const img = q("#sht-camp-frame");
      if (!img || !L.runId) return;
      // 21 Dec: a run that starts before the first picture marked the box "no picture" for good, so later frames stayed hidden
      if (L.frame) { img.parentNode.classList.remove("noimg"); img.src = `data:image/jpeg;base64,${L.frame}`; }
      let side = q("#sht-camp-side");
      if (L.side && !side) {
        const box = img.parentNode;
        box.style.display = "grid"; box.style.gridTemplateColumns = "1fr 1fr"; box.style.gap = "10px";
        side = document.createElement("img"); side.id = "sht-camp-side"; side.alt = "The vendor portal's browser";
        box.insertBefore(side, img.nextSibling);
      }
      if (side && L.side) side.src = `data:image/jpeg;base64,${L.side}`;
      return;
    }
    if (!L.runId) {
      if (S.run?.rejoined && S.run.live) { S.run.live = false; S.run.end = { rejoinedDone: true }; paintRun(); load(); }
      return;
    }
    if (!S.run?.rejoined || !S.run.live) S.run = { live: true, rejoined: true, total: 1, done: [], current: null, lines: [], frame: null, runId: L.runId, end: null };
    const r = S.run;
    const shape = `${!!L.side}|${!!L.frame}|${L.caseId}|${L.sideLabel}|${L.sideState}`;
    r.current = L.caseId ? { id: L.caseId, title: L.title || (S.cases || []).find((c) => c.id === L.caseId)?.title || "" } : null;
    r.frame = L.frame; r.side = L.side; r.sideLabel = L.sideLabel; r.sideState = L.sideState;
    const a = await askNow();
    const typing = q("#sht-ask-text");
    const askChanged = `${a?.runId}#${a?.n}` !== `${S.ask?.runId}#${S.ask?.n}`;
    if (askChanged && !(typing && (typing.value || document.activeElement === typing))) S.ask = a;
    // 22 Dec ("this part of ui glitches"): with no picture yet, "!#sht-frame" was true every tick, so the whole panel
    // (spinner included) was rebuilt every second; repaint only when a picture first arrives or something changed
    if (r.shape !== shape || askChanged || (L.frame && !q("#sht-frame"))) { r.shape = shape; if (!(typing && (typing.value || document.activeElement === typing))) paintRun(); return; }
    if (L.frame && q("#sht-frame")) q("#sht-frame").src = `data:image/jpeg;base64,${L.frame}`;
    if (L.side && q("#sht-frame-side")) q("#sht-frame-side").src = `data:image/jpeg;base64,${L.side}`;
  }, 1200);
  window.addEventListener("hashchange", route);
  route();
})();
