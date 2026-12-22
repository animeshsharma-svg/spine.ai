/**
 * AGENT RUNS (#/agents) — what the execution agents did, run by run: the status mix, every case's latest attempt
 * with its cause when it did not pass, bugs with their state, what waits on a person, and how the agents were
 * improved (agents/IMPROVEMENTS.md). Refreshes every 10 s while a run is going. Data: GET /api/agent-runs,
 * /api/agent-runs/run?run=, pictures /api/agent-runs/shot?run=&f=. Loaded after app.js.
 */
(function () {
  "use strict";
  const q = (s, el = document) => el.querySelector(s);
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const root = () => q("#ag-root");
  const STATUS_CLASS = { Pass: "ok", Fail: "bad", Observation: "warn", "Couldn't Tell": "warn", Blocked: "idle", "Not Run": "idle" };
  const pill = (s) => `<span class="pill ${STATUS_CLASS[s] ?? "idle"}">${h(s)}</span>`;
  let current = null;
  let timer = null;
  let matrixKeep = ""; // the rounds matrices (agentBench.js) — kept between redraws so the page does not flicker

  const when = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  const mix = (counts) => Object.entries(counts).filter(([, n]) => n).map(([s, n]) => `${pill(s)} ${n}`).join(" ");

  function runCard(r) {
    return `<a class="ag-run ${current === r.run ? "active" : ""}" href="#/agents/${encodeURIComponent(r.run)}">
      <div class="ag-run-head"><strong>${h(r.title)}</strong> <span class="pill ${r.status === "Running" ? "ok" : "idle"}">${h(r.status)}</span></div>
      <div class="ag-run-meta">${h(r.company)}${r.ticket ? ` · ${h(r.ticket)}` : ""} · started ${h(when(r.started))}${r.updated ? ` · last activity ${h(when(r.updated))}` : ""}</div>
      <div class="ag-run-mix">${mix(r.counts)} <span class="ag-dim">of ${r.planned} planned</span></div>
      ${r.bugs.total ? `<div class="ag-run-meta">bugs: ${r.bugs.total} (new ${r.bugs.isNew}, fixed ${r.bugs.fixed}, still failing ${r.bugs.stillFail})${r.waiting ? ` · waiting on a person: ${r.waiting}` : ""}</div>` : ""}
    </a>`;
  }

  function detail(d) {
    const cases = d.cases.map((c) => `<tr><td><code>${h(c.id)}</code>${c.attempts > 1 ? ` <span class="ag-dim">×${c.attempts}</span>` : ""}</td><td>${pill(c.status)}</td><td>${h(c.actual)}${c.why ? `<div class="ag-dim">${h(c.why)}</div>` : ""}</td><td>${h(c.rfxPo)}</td><td>${h(c.agent)}${c.chain ? ` · ${h(c.chain)}` : ""}</td><td>${c.minutes ? `${c.minutes} min` : ""}</td><td>${c.shots.map((f) => `<a href="/api/agent-runs/shot?run=${encodeURIComponent(d.run)}&f=${encodeURIComponent(f)}" target="_blank" rel="noopener">picture</a>`).join(" ")}</td></tr>`).join("");
    const bugs = d.bugs.map((b) => `<tr><td><code>${h(b.id)}</code></td><td>${h(b.bug)}</td><td>${h(b.priority)}</td><td>${pill(/fixed/i.test(b.state) ? "Pass" : /still|fail|new/i.test(b.state) ? "Fail" : "Not Run")} ${h(b.state)}</td><td>${h(b.note ?? "")}</td></tr>`).join("");
    const waiting = d.waiting.map((w) => `<li><strong>${h(w.what)}</strong> — ${h(w.cases)} — <em>${h(w.who)}</em></li>`).join("");
    const fixes = d.fixes.map((f) => `<tr><td>${h(f.date)}</td><td>${h(f.whatFailed)}</td><td>${h(f.fix)}</td><td>${h(f.beforeAfter)}</td></tr>`).join("");
    const causes = d.causes.map((c) => `<li><code>${h(c.cause)}</code> ${h(c.why)}: ${c.cases}</li>`).join("");
    return `<section class="ag-detail">
      <h2>${h(d.title)} <span class="pill ${d.status === "Running" ? "ok" : "idle"}">${h(d.status)}</span></h2>
      <p>${h(d.summary)}</p>
      <p class="ag-run-meta">${h(d.company)} · ${h(d.environment)} · ${d.sheet ? `<a href="${h(d.sheet)}" target="_blank" rel="noopener">results sheet</a> · ` : ""}${d.writes} writes sent · ${d.scripts} scripts run</p>
      <div class="ag-run-mix">${mix(d.counts)} <span class="ag-dim">of ${d.planned} planned</span></div>
      ${causes ? `<h3>Why cases did not pass</h3><ul>${causes}</ul>` : ""}
      <h3>Cases (latest attempt each)</h3>
      <table class="ag-table"><thead><tr><th>Case</th><th>Status</th><th>What happened</th><th>RFX / PO</th><th>Who</th><th>Time</th><th>Proof</th></tr></thead><tbody>${cases || `<tr><td colspan="7" class="ag-dim">nothing recorded yet</td></tr>`}</tbody></table>
      ${bugs ? `<h3>Bugs</h3><table class="ag-table"><thead><tr><th>Id</th><th>Bug</th><th>Priority</th><th>State</th><th>Note</th></tr></thead><tbody>${bugs}</tbody></table>` : ""}
      ${waiting ? `<h3>Waiting on a person</h3><ul>${waiting}</ul>` : ""}
      ${fixes ? `<h3>How the agents got better</h3><table class="ag-table"><thead><tr><th>When</th><th>What failed</th><th>Fix</th><th>Before → after</th></tr></thead><tbody>${fixes}</tbody></table>` : ""}
      ${d.chains ? `<details><summary>Chains (start states)</summary><pre class="ag-pre">${h(d.chains)}</pre></details>` : ""}
      ${d.plan ? `<details><summary>Plan</summary><pre class="ag-pre">${h(d.plan)}</pre></details>` : ""}
    </section>`;
  }

  async function draw() {
    const el = root();
    if (!el) return;
    const all = await fetch("/api/agent-runs").then((r) => r.json()).catch(() => ({ runs: [] }));
    const runs = all.runs ?? [];
    if (!current && runs[0]) current = runs[0].run;
    let d = null;
    if (current) d = await fetch(`/api/agent-runs/run?run=${encodeURIComponent(current)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    el.innerHTML = `<div class="ag-layout">
      <aside class="ag-list">
        <p><a class="btn" href="#/agents/bench">Benchmark</a>${all.teamPage ? ` <a class="btn" href="${h(all.teamPage)}" target="_blank" rel="noopener">Team page</a>` : ""}</p>
        ${runs.map(runCard).join("") || `<p class="ag-dim">No agent runs yet. A run appears here once the procol tools write its ledger (data/evidence/&lt;run&gt;/work).</p>`}
      </aside>
      <main class="ag-main"><section id="ag-matrix" class="ag-detail">${matrixKeep || `<p class="ag-dim">Reading the rounds…</p>`}</section>${d ? detail(d) : `<p class="ag-dim">Pick a run.</p>`}</main>
    </div>`;
    window.AgentMatrix?.fill(q("#ag-matrix")).then(() => { matrixKeep = q("#ag-matrix")?.innerHTML ?? matrixKeep; });
    const live = runs.some((r) => r.status === "Running");
    clearTimeout(timer);
    if (location.hash.startsWith("#/agents")) timer = setTimeout(draw, live ? 10_000 : 60_000);
  }

  function route() {
    const m = location.hash.match(/^#\/agents(?:\/([^/?]+))?/);
    if (!m || m[1] === "bench") { clearTimeout(timer); return; } // the Benchmark tab draws itself (agentBench.js)
    if (m[1]) current = decodeURIComponent(m[1]);
    draw();
  }
  window.addEventListener("hashchange", route);
  route();
})();
