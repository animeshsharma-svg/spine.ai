/**
 * TEST WITH CLAUDE — a card under Home's guide (16 Dec 2026). Home itself stays as it is.
 *   1. Give Claude a PRD (file) or describe a journey in a few sentences → Claude writes the test cases with the team's
 *      prd-brain method, saying what it is doing in plain English while it works (POST/GET /api/claude/write).
 *   2. Tick the cases → Run with Claude: each case in its own Claude Code session with spine's tools, in the background,
 *      in a browser window you can watch, or in your own Chrome (POST /api/headless/start). Every step shows here live.
 * Loaded after guide.js; draws into #view-home only.
 */
(function () {
  "use strict";
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEY = "cl.home";
  const S = { job: null, data: null, picked: new Set(), open: new Set(), browser: "playwright", account: "", accounts: [], run: null, live: null, msg: "", file: null };
  try { const saved = JSON.parse(localStorage.getItem(KEY) || "{}"); S.job = saved.job || null; S.run = saved.run || null; S.browser = saved.browser || "playwright"; } catch { /* private window */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ job: S.job, run: S.run, browser: S.browser })); } catch { /* ignore */ } };
  let timer = null;
  const PILL = { Pass: "ok", Fail: "bad", Observation: "warn", "Couldn't Tell": "warn", Blocked: "idle", "Not Run": "idle" };

  const css = `
  #cl-card{margin:22px auto 32px;max-width:880px;padding:18px 20px;border:1px solid var(--card-line, var(--border));border-radius:14px;background:var(--panel, var(--surface));display:flex;flex-direction:column;gap:12px;box-sizing:border-box;min-width:0}
  #cl-card h2{margin:0;font-size:16px} #cl-card .cl-sub{margin:2px 0 0;color:var(--ink-soft, var(--text-2));font-size:12.5px;line-height:1.55;max-width:72ch}
  #cl-card textarea{width:100%;box-sizing:border-box;min-height:64px;resize:vertical;padding:9px 11px;border:1px solid var(--line, var(--border));border-radius:10px;background:var(--paper, var(--bg));color:inherit;font:inherit;font-size:13px}
  #cl-card .cl-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  #cl-card .cl-btn{min-height:34px;padding:0 14px;border-radius:8px;border:1px solid var(--line, var(--border));background:transparent;color:inherit;font:inherit;font-size:13px;cursor:pointer}
  #cl-card .cl-btn.primary{background:var(--accent, var(--primary-fill));border-color:transparent;color:#fff;font-weight:600}
  #cl-card .cl-btn:disabled{opacity:.5;cursor:not-allowed}
  #cl-card .cl-file{font-size:12.5px;color:var(--ink-soft, var(--text-2))}
  #cl-card select{min-height:34px;border-radius:8px;border:1px solid var(--line, var(--border));background:var(--paper, var(--bg));color:inherit;font:inherit;font-size:12.5px;padding:0 8px}
  #cl-card .cl-seg{display:inline-flex;border:1px solid var(--line, var(--border));border-radius:8px;overflow:hidden}
  #cl-card .cl-seg label{display:flex;align-items:center;gap:6px;padding:6px 10px;font-size:12.5px;cursor:pointer;border-right:1px solid var(--line, var(--border))} #cl-card .cl-seg label:last-child{border-right:0}
  #cl-card .cl-seg input{margin:0}
  #cl-card ol.cl-lines{margin:0;padding:10px 12px;list-style:none;border-radius:10px;background:var(--paper, var(--bg));font-size:12.5px;line-height:1.65;max-height:240px;overflow:auto}
  #cl-card ol.cl-lines li{display:flex;gap:10px} #cl-card ol.cl-lines .t{color:var(--ink-soft, var(--text-2));font-family:var(--mono, monospace);font-size:11px;padding-top:2px;flex:none}
  #cl-card ol.cl-lines .tool{color:var(--ink-soft, var(--text-2));font-style:italic}
  #cl-card .cl-dot{width:8px;height:8px;border-radius:50%;background:var(--good, #17915a);display:inline-block;animation:clp 1.2s infinite} @keyframes clp{50%{opacity:.25}} @media (prefers-reduced-motion:reduce){#cl-card .cl-dot{animation:none}}
  #cl-card .cl-msg{font-size:12.5px;color:var(--ink-soft, var(--text-2))}
  #cl-card ul.cl-cases{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px;max-height:420px;overflow:auto}
  #cl-card ul.cl-cases li{border:1px solid var(--line, var(--border));border-radius:10px;padding:8px 10px;font-size:13px}
  #cl-card .cl-chead{display:flex;gap:8px;align-items:flex-start} #cl-card .cl-chead label{display:flex;gap:8px;align-items:flex-start;flex:1;min-width:0;cursor:pointer}
  #cl-card .cl-id{font-family:var(--mono, monospace);font-size:11.5px;color:var(--ink-soft, var(--text-2));flex:none}
  #cl-card .cl-tag{font-size:11px;padding:1px 7px;border-radius:999px;background:var(--idle-soft, var(--chip-bg));flex:none}
  #cl-card .cl-more{background:none;border:0;color:var(--accent, var(--primary-text-strong));cursor:pointer;font:inherit;font-size:12px;padding:0;flex:none}
  #cl-card .cl-detail{margin:6px 0 0 24px;font-size:12.5px;line-height:1.55} #cl-card .cl-detail ol{margin:4px 0;padding-left:18px}
  #cl-card table{width:100%;border-collapse:collapse;font-size:12.5px} #cl-card td,#cl-card th{text-align:left;padding:6px 8px;border-top:1px solid var(--line, var(--border));vertical-align:top}
  #cl-card .cl-wrap{overflow-x:auto}`;

  function card() {
    const home = document.querySelector("#view-home");
    if (!home) return null;
    let el = document.querySelector("#cl-card");
    if (!el) {
      if (!document.querySelector("#cl-style")) { const s = document.createElement("style"); s.id = "cl-style"; s.textContent = css; document.head.appendChild(s); }
      el = document.createElement("section");
      el.id = "cl-card";
      el.setAttribute("aria-label", "Test with Claude");
      home.appendChild(el);
    }
    return el;
  }
  const company = () => { const sel = document.querySelector("#client"); const id = Number(sel?.value) || 198678; return { id, name: sel?.selectedOptions?.[0]?.textContent?.trim() || `company ${id}` }; };

  function linesHtml(lines, live) {
    if (!lines || !lines.length) return "";
    return `<ol class="cl-lines" aria-live="polite">${lines.slice(-40).map((l) => `<li><span class="t">${h(l.t)}</span>${l.note ? `<span>${h(l.note)}</span>` : l.tool ? `<span class="tool">${h(l.tool)}${l.hint ? ` — ${h(l.hint)}` : ""}</span>` : ""}</li>`).join("")}${live ? `<li><span class="t"></span><span class="cl-dot" aria-label="working"></span></li>` : ""}</ol>`;
  }

  function caseHtml(c) {
    const open = S.open.has(c.id);
    const steps = (c.steps || []).map((s) => `<li>${h(String(s).replace(/^\d+\.\s*/, ""))}</li>`).join("");
    return `<li><div class="cl-chead"><label><input type="checkbox" data-pick="${h(c.id)}"${S.picked.has(c.id) ? " checked" : ""}><span class="cl-id">${h(c.id)}</span><span>${h(c.title)}</span></label>
      <span class="cl-tag">${h(c.lane === "api" ? "API" : c.lane === "both" ? "screen + API" : "screen")}</span>${c.priority ? `<span class="cl-tag">${h(c.priority)}</span>` : ""}<button type="button" class="cl-more" data-open="${h(c.id)}">${open ? "hide" : "steps"}</button></div>
      ${open ? `<div class="cl-detail">${c.preconditions ? `<div><b>Before:</b> ${h(c.preconditions)}</div>` : ""}${c.configs && !/^none$/i.test(c.configs) ? `<div><b>Settings:</b> ${h(c.configs)}</div>` : ""}${c.data ? `<div><b>Data:</b> ${h(c.data)}</div>` : ""}${steps ? `<ol>${steps}</ol>` : ""}<div><b>Expected:</b> ${h(c.expected)}</div></div>` : ""}</li>`;
  }

  function runHtml() {
    if (!S.run) return "";
    const d = S.live;
    const live = d && (d.live || []).find((l) => l.run === S.run.run && S.run.ids.includes(l.case_id));
    const done = d ? ((d.runs || []).find((r) => r.run === S.run.run)?.cases || []).filter((c) => S.run.ids.includes(c.case_id) && c.at >= S.run.startedAt) : [];
    const running = d && d.batch && d.batch.alive;
    const head = running ? `<span class="cl-dot"></span> Claude is running ${S.run.ids.length} case${S.run.ids.length === 1 ? "" : "s"} — ${done.length} finished` : `Claude's run: ${done.length} of ${S.run.ids.length} finished`;
    const rows = done.map((c) => `<tr><td class="cl-id">${h(c.case_id)}</td><td><span class="pill ${PILL[c.status] || "idle"}">${h(c.status)}</span></td><td>${h(c.actual)}</td><td class="cl-msg">${h(c.minutes)} min</td></tr>`).join("");
    return `<div class="cl-row" style="justify-content:space-between"><b>${head}</b><span class="cl-row">${running ? `<button type="button" class="cl-btn" data-act="stoprun">Stop</button>` : ""}<a class="cl-btn" href="#/agents" style="display:inline-flex;align-items:center;text-decoration:none">Open in Agent runs</a></span></div>
      ${live && live.state === "running" ? `<div class="cl-msg"><b>${h(live.case_id)}</b> — step ${h(live.toolCalls)}</div>${linesHtml(live.lines, true)}` : ""}
      ${rows ? `<div class="cl-wrap"><table><thead><tr><th>Case</th><th>Result</th><th>What happened</th><th>Time</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}`;
  }

  function draw() {
    const el = card();
    if (!el) return;
    const j = S.data;
    const writing = j && (j.state === "reading" || j.state === "writing");
    const cases = j?.result?.cases || [];
    // keep what the tester is typing across redraws
    const prev = el.querySelector("#cl-text"), prevText = prev ? prev.value : "", hadFocus = document.activeElement === prev, sel = prev ? [prev.selectionStart, prev.selectionEnd] : null;
    const acc = S.accounts.length > 1 ? `<select id="cl-acc" aria-label="Claude account">${S.accounts.map((a) => `<option value="${h(a.name)}"${a.name === S.account ? " selected" : ""}>Claude: ${h(a.label)}</option>`).join("")}</select>` : "";
    el.innerHTML = `<div><h2>Test with Claude</h2><p class="cl-sub">Give Claude a PRD or describe a journey. Claude writes the test cases the team's way, then runs the ones you tick — each in its own session with spine's tools, saying in plain words what it is doing at every step.</p></div>
      <textarea id="cl-text" placeholder="Describe a journey to test, or paste the PRD here — e.g. “Create an RFQ with 2 line items, invite Vendor A and Vendor B, both quote, award line 1 to Vendor A and line 2 to Vendor B, check both POs.”"${writing ? " disabled" : ""}></textarea>
      <div class="cl-row"><label class="cl-btn" style="display:inline-flex;align-items:center">Attach PRD<input type="file" id="cl-file" accept=".docx,.pdf,.md,.markdown,.txt" hidden></label><span class="cl-file">${S.file ? h(S.file.name) : ""}</span>
        ${acc}<span style="flex:1"></span><button type="button" class="cl-btn primary" data-act="write"${writing ? " disabled" : ""}>${writing ? "Claude is writing…" : "Write test cases"}</button>${writing ? `<button type="button" class="cl-btn" data-act="stopwrite">Stop</button>` : ""}</div>
      ${S.msg ? `<div class="cl-msg">${S.msg}</div>` : ""}
      ${j ? linesHtml(j.lines, writing) : ""}
      ${cases.length ? `<div class="cl-row" style="justify-content:space-between"><b>${cases.length} test cases from “${h(j.name)}”${j.result.rules?.length ? ` · ${j.result.rules.length} rules` : ""}</b><span class="cl-row"><button type="button" class="cl-more" data-act="all">tick all</button><button type="button" class="cl-more" data-act="none">untick all</button></span></div>
        <ul class="cl-cases">${cases.map(caseHtml).join("")}</ul>
        ${j.result.openQuestions?.length ? `<details><summary class="cl-msg">${j.result.openQuestions.length} question${j.result.openQuestions.length === 1 ? "" : "s"} the document leaves open</summary><ul class="cl-msg">${j.result.openQuestions.map((q) => `<li>${h(q)}</li>`).join("")}</ul></details>` : ""}
        <div class="cl-row"><span class="cl-seg" role="radiogroup" aria-label="Browser">${[["playwright", "In the background"], ["visible", "Show me the browser"], ["chrome", "My Chrome"]].map(([v, l]) => `<label><input type="radio" name="cl-br" value="${v}"${S.browser === v ? " checked" : ""}>${l}</label>`).join("")}</span>
          <span style="flex:1"></span><button type="button" class="cl-btn primary" data-act="run"${S.picked.size && S.picked.size <= 50 && !(S.live?.batch?.alive) ? "" : " disabled"}>Run ${S.picked.size} with Claude</button></div>` : ""}
      ${runHtml()}`;
    const ta = el.querySelector("#cl-text");
    if (ta && prevText) { ta.value = prevText; if (hadFocus) { ta.focus(); try { ta.setSelectionRange(sel[0], sel[1]); } catch { /* ignore */ } } }
    wire(el);
  }

  function wire(el) {
    el.querySelector("#cl-file")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { S.file = { name: f.name, data: String(r.result).split(",")[1] || "" }; draw(); };
      r.readAsDataURL(f);
    });
    el.querySelector("#cl-acc")?.addEventListener("change", (e) => { S.account = e.target.value; });
    el.querySelectorAll("input[name=cl-br]").forEach((r) => r.addEventListener("change", () => { S.browser = r.value; keep(); }));
    el.querySelector("[data-act=write]")?.addEventListener("click", write);
    el.querySelector("[data-act=stopwrite]")?.addEventListener("click", async () => { await post("/api/claude/write/stop", { job: S.job }); poll(); });
    el.querySelector("[data-act=run]")?.addEventListener("click", run);
    el.querySelector("[data-act=stoprun]")?.addEventListener("click", async () => { await post("/api/headless/stop", {}); S.msg = "Stopped. The case in hand ends without a result."; poll(); });
    el.querySelector("[data-act=all]")?.addEventListener("click", () => { (S.data?.result?.cases || []).slice(0, 50).forEach((c) => S.picked.add(c.id)); draw(); });
    el.querySelector("[data-act=none]")?.addEventListener("click", () => { S.picked.clear(); draw(); });
    el.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("change", () => { b.checked ? S.picked.add(b.dataset.pick) : S.picked.delete(b.dataset.pick); draw(); }));
    el.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => { const k = b.dataset.open; S.open.has(k) ? S.open.delete(k) : S.open.add(k); draw(); }));
  }

  const post = (url, body) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({ why: "spine did not answer — is the server running?" }));

  async function write() {
    const text = document.querySelector("#cl-text")?.value.trim() || "";
    if (!text && !S.file) { S.msg = "Type a few sentences about the journey, or attach the PRD."; draw(); return; }
    const c = company();
    S.msg = `Starting Claude for ${h(c.name)}…`; S.picked.clear(); S.open.clear(); draw();
    const r = await post("/api/claude/write", { text, file: S.file, company: c.id, companyName: c.name, account: S.account });
    if (!r.job) { S.msg = h(r.why || "Claude could not start."); draw(); return; }
    S.job = r.job; S.file = null; S.msg = ""; S.run = null; keep(); poll();
  }

  async function run() {
    const cases = (S.data?.result?.cases || []).filter((c) => S.picked.has(c.id)).slice(0, 50);
    if (!cases.length) return;
    S.msg = `Handing ${cases.length} case${cases.length === 1 ? "" : "s"} to Claude…`; draw();
    const r = await post("/api/headless/start", { cases, browser: S.browser, account: S.account });
    if (!r.started) { S.msg = h(r.why || "Claude could not start the run."); draw(); return; }
    S.run = { run: r.run, ids: r.ids, startedAt: r.startedAt }; S.msg = S.browser === "visible" ? "A browser window opens on this computer — you can watch Claude work in it." : ""; keep(); poll();
  }

  async function poll() {
    clearTimeout(timer);
    if (!(location.hash === "" || location.hash.startsWith("#/home"))) return;
    if (!S.accounts.length) S.accounts = (await fetch("/api/headless/accounts").then((x) => x.json()).catch(() => ({ accounts: [] }))).accounts || [];
    if (S.job) {
      S.data = await fetch(`/api/claude/write?job=${encodeURIComponent(S.job)}`, { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
      if (S.data?.state === "done" && !S.picked.size && !S.run) (S.data.result?.cases || []).slice(0, 50).forEach((c) => S.picked.add(c.id));
    }
    if (S.run) S.live = await fetch("/api/headless", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    draw();
    const busy = (S.data && (S.data.state === "reading" || S.data.state === "writing")) || (S.live && S.live.batch && S.live.batch.alive);
    timer = setTimeout(poll, busy ? 2500 : 20000);
  }

  window.addEventListener("hashchange", poll);
  poll();
})();
