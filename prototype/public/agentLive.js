/**
 * HEADLESS CLAUDE CODE — live panel on the Agent runs page (#/agents, not the Benchmark tab).
 * Shows the case running now with every step as it happens (agents/headless/run-case.mjs writes live.json), a box to
 * start case ids (one batch at a time, from this computer), and each recent run's results with their step traces.
 * Data: GET /api/headless, GET /api/headless/case, POST /api/headless/start | stop. Loaded after agentRuns.js.
 */
(function () {
  "use strict";
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PILL = { Pass: "ok", Fail: "bad", Observation: "warn", "Couldn't Tell": "warn", Blocked: "idle", "Not Run": "idle" };
  const pill = (s) => `<span class="pill ${PILL[s] ?? "idle"}">${h(s)}</span>`;
  let timer = null, open = new Set(), cases = new Map(), msg = "";

  const css = `
  #hl-panel{margin:0 0 22px;padding:16px 18px;border:1px solid var(--card-line);border-radius:12px;background:var(--panel);display:flex;flex-direction:column;gap:12px;box-sizing:border-box;min-width:0;max-width:100%}
  #hl-panel > *{min-width:0;max-width:100%}
  #view-agents{min-width:0;max-width:100%}
  #ag-root .ag-layout{grid-template-columns:320px minmax(0,1fr)} #ag-root .ag-main{min-width:0;overflow-x:auto}
  @media (max-width:900px){#ag-root .ag-layout{grid-template-columns:minmax(0,1fr)}}
  #hl-panel td:nth-child(3){min-width:220px;overflow-wrap:anywhere}
  #hl-panel h2{margin:0;font-size:15px}
  #hl-panel .hl-sub{margin:0;color:var(--ink-soft);font-size:12.5px;max-width:75ch}
  #hl-panel .hl-start{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  #hl-panel .hl-start select{min-height:32px;border-radius:8px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font:inherit;font-size:12.5px;padding:0 8px}
  #hl-panel .hl-start input[type=text]{flex:1;min-width:240px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font:inherit}
  #hl-panel .hl-msg{font-size:12.5px;color:var(--ink-soft)}
  #hl-panel .hl-live{border:1px solid var(--line);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}
  #hl-panel .hl-livehead{display:flex;gap:10px;align-items:center;flex-wrap:wrap;font-size:13px}
  #hl-panel .hl-dot{width:8px;height:8px;border-radius:50%;background:var(--good);display:inline-block;animation:hlp 1.2s infinite}
  @keyframes hlp{50%{opacity:.25}} @media (prefers-reduced-motion:reduce){#hl-panel .hl-dot{animation:none}}
  #hl-panel ol.hl-lines{margin:0;padding:0;list-style:none;font-family:var(--mono);font-size:11.5px;line-height:1.6;max-height:260px;overflow:auto}
  #hl-panel ol.hl-lines li{display:flex;gap:10px;white-space:nowrap}
  #hl-panel ol.hl-lines .t{color:var(--ink-soft)} #hl-panel ol.hl-lines .n{color:var(--accent);min-width:2.5em;text-align:right}
  #hl-panel ol.hl-lines .note{color:var(--ink-soft);font-style:italic;white-space:normal}
  #hl-panel ol.hl-lines .hint{color:var(--ink-soft);overflow:hidden;text-overflow:ellipsis}
  #hl-panel table{width:100%;border-collapse:collapse;font-size:12.5px} #hl-panel th,#hl-panel td{text-align:left;padding:6px 8px;border-top:1px solid var(--line);vertical-align:top}
  #hl-panel .hl-tablewrap{overflow-x:auto} #hl-panel .hl-dim{color:var(--ink-soft)} #hl-panel button.linkish{background:none;border:0;color:var(--accent);cursor:pointer;padding:0;font:inherit}
  #hl-panel .hl-steps{margin:6px 0 0;padding-left:18px} #hl-panel .hl-steps li{margin:2px 0}`;

  function ensurePanel() {
    const root = document.querySelector("#ag-root");
    if (!root) return null;
    let p = document.querySelector("#hl-panel");
    if (!p) {
      if (!document.querySelector("#hl-style")) { const s = document.createElement("style"); s.id = "hl-style"; s.textContent = css; document.head.appendChild(s); }
      p = document.createElement("section");
      p.id = "hl-panel";
      p.innerHTML = `<div><h2>Claude Code — headless runs</h2>
        <p class="hl-sub">Each case runs in its own Claude Code session on the Procol plan (no API key), with the procol and spine tools and a signed-in browser. Every step shows here as it happens.</p></div>
        <form class="hl-start" id="hl-form"><input type="text" id="hl-ids" placeholder="Case ids to run, e.g. SRC-PR-009, SRC-CRE-014" autocomplete="off">
          <select id="hl-browser" aria-label="Browser"><option value="playwright">In the background</option><option value="visible">Show me the browser</option><option value="chrome">My Chrome</option></select>
          <select id="hl-account" aria-label="Claude account" hidden></select>
          <button class="btn primary" type="submit" id="hl-go">Run</button><button class="btn" type="button" id="hl-stop" hidden>Stop</button></form>
        <div class="hl-msg" id="hl-msg"></div><div id="hl-body"></div>`;
      root.parentNode.insertBefore(p, root);
      fetch("/api/headless/accounts").then((x) => x.json()).then((a) => {
        const list = a.accounts || [], sel = p.querySelector("#hl-account");
        if (list.length > 1) { sel.innerHTML = list.map((x) => `<option value="${h(x.name)}">Claude: ${h(x.label)}</option>`).join(""); sel.hidden = false; }
      }).catch(() => {});
      p.querySelector("#hl-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const ids = p.querySelector("#hl-ids").value.trim();
        if (!ids) return;
        const r = await fetch("/api/headless/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids, browser: p.querySelector("#hl-browser").value, account: p.querySelector("#hl-account").value || "" }) }).then((x) => x.json()).catch(() => ({ why: "spine did not answer" }));
        msg = r.started ? `Started ${r.ids.length} case${r.ids.length === 1 ? "" : "s"} in run ${r.run}.` : (r.why || "Could not start.");
        if (r.started) p.querySelector("#hl-ids").value = "";
        draw();
      });
      p.querySelector("#hl-stop").addEventListener("click", async () => {
        const r = await fetch("/api/headless/stop", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }).then((x) => x.json()).catch(() => ({}));
        msg = r.stopped ? "Stopped. The case in hand ends without a result." : (r.why || "Nothing to stop.");
        draw();
      });
      p.addEventListener("click", async (e) => {
        const b = e.target.closest("button[data-case]");
        if (!b) return;
        const key = `${b.dataset.run}/${b.dataset.case}`;
        if (open.has(key)) open.delete(key);
        else {
          open.add(key);
          if (!cases.has(key)) cases.set(key, await fetch(`/api/headless/case?run=${encodeURIComponent(b.dataset.run)}&case=${encodeURIComponent(b.dataset.case)}`).then((x) => x.json()).catch(() => null));
        }
        draw();
      });
    }
    p.hidden = location.hash.startsWith("#/agents/bench");
    return p;
  }

  const elapsed = (iso) => { const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };

  function liveCard(l) {
    const running = l.state === "running" && l.alive;
    const lines = (l.lines || []).slice(-18).map((x) => x.note
      ? `<li><span class="t">${h(x.t)}</span><span class="n"></span><span class="note">${h(x.note)}</span></li>`
      : `<li><span class="t">${h(x.t)}</span><span class="n">${h(x.n)}</span><span>${h(x.tool)}</span><span class="hint">${h(x.hint)}</span></li>`).join("");
    const head = running
      ? `<span class="hl-dot" aria-hidden="true"></span><strong>${h(l.case_id)}</strong> running · ${elapsed(l.startedAt)} · ${l.toolCalls} steps`
      : l.state === "running" ? `<strong>${h(l.case_id)}</strong> <span class="hl-dim">stopped without a result</span>`
      : `<strong>${h(l.case_id)}</strong> ${pill(l.status)} <span class="hl-dim">${h(l.minutes)} min · ${h(l.turns ?? "?")} turns</span>`;
    return `<div class="hl-live"><div class="hl-livehead">${head}<span class="hl-dim">run ${h(l.run)} · ${h(l.browser)} · ${h(l.model)}</span></div>
      ${l.actual && !running ? `<div>${h(l.actual)}</div>` : ""}${lines ? `<ol class="hl-lines">${lines}</ol>` : `<div class="hl-dim">Starting…</div>`}</div>`;
  }

  function caseDetail(rec) {
    if (!rec || rec.why) return `<div class="hl-dim">No record.</div>`;
    const r = rec.result || {};
    const steps = (r.steps || []).map((s) => `<li>${s.ok ? "✓" : "✗"} <strong>${h(s.step)}</strong> — ${h(s.did)}${s.saw ? ` <span class="hl-dim">(saw: ${h(s.saw)})</span>` : ""}</li>`).join("");
    const bugs = (r.bugs || []).map((b) => `<li><strong>${h(b.title)}</strong> — expected ${h(b.expected)}; got ${h(b.actual)}</li>`).join("");
    const qs = (r.questions || []).map((q) => `<li>${h(q)}</li>`).join("");
    return `${steps ? `<ol class="hl-steps">${steps}</ol>` : ""}${bugs ? `<p><strong>Bugs</strong></p><ul class="hl-steps">${bugs}</ul>` : ""}${qs ? `<p><strong>Questions</strong></p><ul class="hl-steps">${qs}</ul>` : ""}${rec.error ? `<p class="hl-dim">${h(rec.error)}</p>` : ""}${rec.session_id ? `<p class="hl-dim">Claude Code session ${h(rec.session_id)} — reopen it in a terminal (in /Users/animesh/Desktop/procol) with <code>claude --resume ${h(rec.session_id)}</code></p>` : ""}`;
  }

  async function draw() {
    clearTimeout(timer);
    if (!location.hash.startsWith("#/agents")) return;
    const p = ensurePanel();
    if (!p || p.hidden) { timer = setTimeout(draw, 15000); return; }
    const d = await fetch("/api/headless", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    const body = p.querySelector("#hl-body");
    p.querySelector("#hl-msg").textContent = msg;
    if (!d) { body.innerHTML = `<div class="hl-dim">Spine could not read the headless runs.</div>`; timer = setTimeout(draw, 15000); return; }
    const batchOn = d.batch && d.batch.alive;
    p.querySelector("#hl-stop").hidden = !batchOn;
    p.querySelector("#hl-go").disabled = !!batchOn;
    const live = (d.live || []).slice(0, 3).map(liveCard).join("");
    const rows = (d.runs || []).flatMap((r) => r.cases.map((c) => {
      const key = `${r.run}/${c.case_id}`;
      return `<tr><td><code>${h(c.case_id)}</code></td><td>${pill(c.status)}</td><td>${h(c.actual)}${c.refused ? ` <span class="hl-dim">(${c.refused} tool calls refused)</span>` : ""}
        ${open.has(key) ? caseDetail(cases.get(key)) : ""}</td><td class="hl-dim">${h(c.minutes)} min · ${h(c.turns ?? "?")} turns<br>${h(c.model ?? "")}${c.tokensOut != null ? ` · ${Math.round(c.tokensOut / 1000)}k written` : ""}</td><td class="hl-dim">${h(r.run)}</td>
        <td><button class="linkish" type="button" data-run="${h(r.run)}" data-case="${h(c.case_id)}">${open.has(key) ? "hide" : "steps"}</button></td></tr>`;
    })).join("");
    body.innerHTML = `${batchOn ? `<div class="hl-msg">Batch running: ${h(d.batch.ids.join(", "))} (run ${h(d.batch.run)}, started ${h(new Date(d.batch.startedAt).toLocaleTimeString())})</div>` : ""}
      ${live || `<div class="hl-dim">Nothing running right now.</div>`}
      ${rows ? `<div class="hl-tablewrap"><table><thead><tr><th>Case</th><th>Status</th><th>What happened</th><th>Time · model</th><th>Run</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}`;
    const anyRunning = (d.live || []).some((l) => l.state === "running" && l.alive) || batchOn;
    timer = setTimeout(draw, anyRunning ? 3000 : 15000);
  }

  window.addEventListener("hashchange", draw);
  draw();
})();
