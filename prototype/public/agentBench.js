/**
 * BENCHMARK (#/agents/bench) — how much of a test-case sheet the agents can execute, round by round (14 Dec 2026).
 * The strict funnel (given → understood → routable → start state → ran to the end → verdict with proof → passed), why
 * cases got stuck (cause letters A–H and the exact gaps), a per-module table, the rounds chart (R0 → Rn) and every case
 * with its step trace and pictures. Data: GET /api/agent-runs/bench, /api/agent-runs/bench/case?run=&id=.
 * One hue for every bar (a single series each); names and numbers are written on the bars; hover gives the detail.
 */
(function () {
  "use strict";
  const q = (s, el = document) => el.querySelector(s);
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const STATUS_CLASS = { Pass: "ok", Fail: "bad", Observation: "warn", "Couldn't Tell": "warn", Blocked: "idle", "Not Run": "idle" };
  const pill = (s) => `<span class="pill ${STATUS_CLASS[s] ?? "idle"}">${h(s)}</span>`;
  let pickedRun = null;
  let openCase = null;
  let timer = null;

  /** horizontal bars, one hue; label left, value written at the bar's end; title = hover detail */
  function bars(items, { max, unit = "", tip = () => "" } = {}) {
    const top = max ?? Math.max(1, ...items.map((i) => i.n));
    return `<div class="bn-bars">${items.map((i) => `<div class="bn-row" title="${h(tip(i))}">
      <div class="bn-label">${h(i.label)}</div>
      <div class="bn-track"><div class="bn-fill${i.dim ? " dim" : ""}" style="width:${Math.max(i.n ? 1.5 : 0, (i.n / top) * 100)}%"></div><span class="bn-val">${i.n}${unit}${i.extra ? ` <span class="ag-dim">${h(i.extra)}</span>` : ""}</span></div>
    </div>`).join("")}</div>`;
  }

  /** the rounds chart: for each funnel stage, one bar per round (earlier rounds lighter), each bar labelled with its round */
  function roundsChart(rounds) {
    const withM = rounds.filter((r) => r.metrics);
    if (!withM.length) return `<p class="ag-dim">No round measured yet.</p>`;
    const stages = withM[withM.length - 1].metrics.funnel.map((f) => f.stage);
    const given = Math.max(1, ...withM.map((r) => r.metrics.given));
    return `<div class="bn-rounds">${stages.map((st) => `<div class="bn-stage"><div class="bn-stage-name">${h(st)}</div>${withM.map((r, i) => {
      const f = r.metrics.funnel.find((x) => x.stage === st) ?? { n: 0, pct: 0 };
      const op = withM.length === 1 ? 1 : 0.45 + (0.55 * i) / (withM.length - 1);
      return `<div class="bn-row" title="${h(`${r.round} · ${r.label} · ${f.n} of ${r.metrics.given} (${f.pct}%)`)}"><div class="bn-label small">${h(r.round)}</div><div class="bn-track"><div class="bn-fill" style="width:${Math.max(f.n ? 1.5 : 0, (f.n / given) * 100)}%;opacity:${op.toFixed(2)}"></div><span class="bn-val">${f.n} <span class="ag-dim">${f.pct}%</span></span></div></div>`;
    }).join("")}</div>`).join("")}</div>`;
  }

  /** THE ROUNDS MATRICES (15 Dec): (1) every funnel stage × every round, (2) the same rounds split by who carried the
   *  case — spine on its own vs the Claude agent (Claude Code, the procol-executor) — counted with the same strict rules,
   *  so the two columns add up to the round's total. Shown on Agent runs and on this tab; cached 2 minutes. */
  let mxCache = null;
  async function matrixHtml() {
    if (mxCache && Date.now() - mxCache.at < 120_000) return mxCache.html;
    const all = await fetch("/api/agent-runs/bench").then((r) => r.json()).catch(() => ({ rounds: [] }));
    const rs = (all.rounds ?? []).filter((r) => r.metrics);
    if (!rs.length) return `<p class="ag-dim">No round measured yet.</p>`;
    const rows = await Promise.all(rs.map((r) => fetch(`/api/agent-runs/bench/cases?run=${encodeURIComponent(r.run)}`).then((x) => (x.ok ? x.json() : { rows: [] })).then((j) => j.rows ?? []).catch(() => [])));
    const pct = (n, of) => (of ? Math.round((n / of) * 100) : 0);
    const cell = (n, of, best) => `<td class="rmx-n${best ? " rmx-best" : ""}">${n}<span class="rmx-p">${pct(n, of)}%</span></td>`;
    // matrix 1 — the strict funnel, plus spine's own plan coverage as a side row
    const stages = rs[rs.length - 1].metrics.funnel.map((f) => f.stage);
    const label = { given: "Given", understood: "Understood", "start state reached": "Start state built", "ran to the end (every written step seen)": "Ran to the end, every written step seen", "verdict with proof": "Verdict with proof", passed: "Passed" };
    const line = (name, vals, of, side) => { const top = Math.max(...vals); return `<tr${side ? ' class="rmx-side"' : ""}><th>${h(name)}</th>${vals.map((v, i) => cell(v, of[i], !side && v === top && vals.some((x) => x !== top))).join("")}<td class="rmx-n rmx-delta">${vals[vals.length - 1] - vals[0] >= 0 ? "+" : ""}${vals[vals.length - 1] - vals[0]}</td></tr>`; };
    const given = rs.map((r) => r.metrics.given);
    const m1 = `<table class="ag-table rmx"><thead><tr><th>Stage</th>${rs.map((r) => `<th class="rmx-n" title="${h(r.label)}">${h(r.round)}</th>`).join("")}<th class="rmx-n">${h(rs[0].round)} → ${h(rs[rs.length - 1].round)}</th></tr></thead><tbody>
      ${stages.map((st) => line(label[st] ?? st, rs.map((r) => r.metrics.funnel.find((f) => f.stage === st)?.n ?? 0), given)).join("")}
      ${line("Spine has a plan covering every step (side measure)", rs.map((r) => r.metrics.routable ?? 0), given, true)}
    </tbody></table>`;
    // matrix 2 — spine alone vs the Claude agent, same strict counting
    const strict = (c) => c.understood && c.startReached && c.ranToEnd && c.proof;
    const split = rows.map((list) => {
      const sp = list.filter((c) => c.ranBy === "spine"), cl = list.filter((c) => c.ranBy === "agent" || c.ranBy === "both");
      const mins = (xs) => { const m = xs.map((c) => c.minutes).filter((v) => typeof v === "number"); return m.length ? Math.round((m.reduce((a, b) => a + b, 0) / m.length) * 10) / 10 : "–"; };
      const one = (xs) => ({ ran: xs.length, end: xs.filter((c) => c.understood && c.startReached && c.ranToEnd).length, proof: xs.filter(strict).length, pass: xs.filter((c) => strict(c) && c.status === "Pass").length, fail: xs.filter((c) => strict(c) && c.status === "Fail").length, obs: xs.filter((c) => strict(c) && c.status === "Observation").length, min: mins(xs) });
      return { spine: one(sp), claude: one(cl), none: list.filter((c) => c.ranBy === "none").length, total: list.length };
    });
    const m2 = `<table class="ag-table rmx"><thead>
      <tr><th rowspan="2">Round</th><th colspan="4" class="rmx-g">Spine on its own</th><th colspan="6" class="rmx-g rmx-claude">With the Claude agent</th><th rowspan="2" class="rmx-n">Passed in all</th><th rowspan="2" class="rmx-n">Not reached</th></tr>
      <tr><th class="rmx-n">Ran</th><th class="rmx-n">To the end</th><th class="rmx-n">Passed</th><th class="rmx-n">Min / case</th><th class="rmx-n rmx-claude">Ran</th><th class="rmx-n rmx-claude">To the end</th><th class="rmx-n rmx-claude">Verdict with proof</th><th class="rmx-n rmx-claude">Passed</th><th class="rmx-n rmx-claude">Fail / Obs.</th><th class="rmx-n rmx-claude">Min / case</th></tr></thead><tbody>
      ${rs.map((r, i) => { const s = split[i]; return `<tr><th title="${h(r.label)}">${h(r.round)}</th><td class="rmx-n">${s.spine.ran}</td><td class="rmx-n">${s.spine.end}</td><td class="rmx-n">${s.spine.pass}</td><td class="rmx-n">${s.spine.min}</td><td class="rmx-n rmx-claude">${s.claude.ran}</td><td class="rmx-n rmx-claude">${s.claude.end}</td><td class="rmx-n rmx-claude">${s.claude.proof}</td><td class="rmx-n rmx-claude">${s.claude.pass}</td><td class="rmx-n rmx-claude">${s.claude.fail} / ${s.claude.obs}</td><td class="rmx-n rmx-claude">${s.claude.min}</td><td class="rmx-n"><b>${s.spine.pass + s.claude.pass}</b><span class="rmx-p">${pct(s.spine.pass + s.claude.pass, s.total)}%</span></td><td class="rmx-n">${s.none}</td></tr>`; }).join("")}
    </tbody></table>`;
    const html = `<div class="rmx-wrap"><h3>Round by round — ${given[given.length - 1]} cases</h3><div class="rmx-scroll">${m1}</div>
      <p class="ag-dim">Strict: each stage counts only cases that passed every stage above it. The highest round in each row is marked. Hover a round for what changed in it.</p>
      <h3>Spine on its own vs with the Claude agent</h3><div class="rmx-scroll">${m2}</div>
      <p class="ag-dim">“Spine on its own” = spine's built-in runner finished the case with no agent. “With the Claude agent” = the Claude Code execution agent ran it (alone or after spine stopped). Same strict counting, so the two Passed columns add up to the round's total.</p></div>`;
    mxCache = { at: Date.now(), html };
    return html;
  }
  window.AgentMatrix = { fill: async (el) => { if (!el) return; try { el.innerHTML = await matrixHtml(); } catch { el.innerHTML = `<p class="ag-dim">The rounds could not be read.</p>`; } } };

  function modulesTable(m) {
    return `<table class="ag-table"><thead><tr><th>Module</th><th>Given</th><th>Spine plan covers all</th><th>Ran to the end</th><th>Verdict with proof</th><th>Passed</th><th>Spine alone</th><th>Min / case</th></tr></thead><tbody>${m.modules.map((x) => `<tr><td>${h(x.module)}</td><td>${x.given}</td><td>${x.routable}</td><td>${x.ran}</td><td>${x.proof}</td><td>${x.passed}</td><td>${x.spineAlone}</td><td>${x.minPerCase ?? ""}</td></tr>`).join("")}</tbody></table>`;
  }

  function caseTable(run, rows) {
    return `<table class="ag-table bn-cases"><thead><tr><th>Case</th><th>Spine's plan</th><th>Spine ran</th><th>Status</th><th>Ran by</th><th>Steps</th><th>Min</th><th>Spec</th></tr></thead><tbody>${rows.map((r) => `<tr class="bn-case" data-id="${h(r.id)}"><td><code>${h(r.id)}</code><div class="ag-dim">${h(r.title)}</div></td><td>${h(r.coverage)}</td><td>${r.spine ? h(r.spine.status) + ` <span class="ag-dim">${r.spine.done}/${r.spine.steps}</span>` : `<span class="ag-dim">—</span>`}</td><td>${pill(r.status)}${r.cause ? ` <code>${h(r.cause)}</code>` : ""}${r.watcher ? `<div class="ag-dim">watcher: ${h(r.watcher)}</div>` : ""}</td><td>${h(r.ranBy)}</td><td>${r.stepsTraced ? `${r.stepsOk}/${r.written}` : r.written}</td><td>${r.minutes ?? ""}</td><td>${r.spec ? (r.spec.stable ? "stable" : r.spec.passing ? "passing" : "written") : ""}</td></tr>${openCase === r.id ? `<tr><td colspan="8"><div id="bn-detail" class="bn-detail">loading…</div></td></tr>` : ""}`).join("")}</tbody></table>`;
  }

  async function caseDetail(run, id) {
    const el = q("#bn-detail");
    if (!el) return;
    const d = await fetch(`/api/agent-runs/bench/case?run=${encodeURIComponent(run)}&id=${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!d) { el.textContent = "Nothing recorded for this case."; return; }
    const pic = (f) => `<a href="/api/agent-runs/bench/file?run=${encodeURIComponent(run)}&f=${encodeURIComponent(f)}" target="_blank" rel="noopener"><img loading="lazy" src="/api/agent-runs/bench/file?run=${encodeURIComponent(run)}&f=${encodeURIComponent(f)}" alt="evidence"></a>`;
    const written = (d.text?.steps ?? []).map((s) => `<li>${h(s)}</li>`).join("");
    const trace = (d.trace?.steps ?? []).map((s) => `<tr><td>${s.n}</td><td>${h(s.step)}</td><td>${h(s.how ?? "")}</td><td>${h(s.saw ?? "")}</td><td>${s.ok ? "yes" : "no"}</td></tr>`).join("");
    el.innerHTML = `<div class="bn-detail-grid">
      <div><h4>The case as written</h4><ol>${written}</ol><p><strong>Expected:</strong> ${h(d.text?.expected ?? "")}</p>${d.text?.checker && !d.text.checker.ready ? `<p class="ag-dim">Case checker: needs fixing — ${h(d.text.checker.reasons.join("; "))}</p>` : ""}</div>
      <div><h4>What happened</h4><p>${pill(d.status)} ${h(d.actual ?? "")}</p>
        ${d.route ? `<p class="ag-dim">Spine's plan: ${h(d.route.coverage)} · ${h((d.route.plannedSteps ?? []).length)} steps${(d.route.gaps ?? []).length ? ` · gaps: ${h(d.route.gaps.join("; "))}` : ""}</p>` : ""}
        ${d.spine ? `<p class="ag-dim">Spine ran it: ${h(d.spine.status)} (${d.spine.done}/${d.spine.steps} planned steps)${d.spine.why ? ` — ${h(d.spine.why)}` : ""}${d.spine.settings?.length ? `<br>settings: ${h(d.spine.settings.join(" | "))}` : ""}</p>` : ""}
        ${d.spec ? `<p class="ag-dim">Playwright spec: <code>${h(d.spec.file.split("/agents/")[1] ?? d.spec.file)}</code></p>` : ""}
      </div></div>
      ${trace ? `<h4>Step trace</h4><table class="ag-table"><thead><tr><th>#</th><th>Step (as written)</th><th>How</th><th>Saw</th><th>OK</th></tr></thead><tbody>${trace}</tbody></table>` : ""}
      ${d.evidence?.length ? `<h4>Pictures</h4><div class="bn-pics">${d.evidence.filter((f) => /\.(png|jpe?g|gif)$/i.test(f)).slice(0, 8).map(pic).join("")}</div>` : ""}
      ${d.spineLines?.length ? `<details><summary>Spine's log (last lines)</summary><pre class="ag-pre">${h(d.spineLines.join("\n"))}</pre></details>` : ""}`;
  }

  async function draw() {
    const el = q("#ag-root");
    if (!el) return;
    const all = await fetch("/api/agent-runs/bench").then((r) => r.json()).catch(() => ({ rounds: [] }));
    const rounds = all.rounds ?? [];
    const run = pickedRun ?? all.latest;
    const cur = rounds.filter((r) => r.run === run).pop();
    const m = cur?.metrics;
    const caseRows = m ? await fetch(`/api/agent-runs/bench/cases?run=${encodeURIComponent(run)}`).then((r) => (r.ok ? r.json() : { rows: [] })).then((j) => j.rows ?? []).catch(() => []) : [];
    const funnel = m ? bars(m.funnel.map((f) => ({ label: f.stage, n: f.n, extra: `${f.pct}%` })), { max: m.given, tip: (i) => `${i.label}: ${i.n} of ${m.given}` }) : "";
    const causes = m && m.causes.length ? bars(m.causes.map((c) => ({ label: `${c.cause} · ${c.label}`, n: c.n })), { tip: (i) => `${i.n} cases stuck on ${i.label}` }) : `<p class="ag-dim">Nothing stuck.</p>`;
    const gaps = m && m.topGaps.length ? `<ol class="bn-gaps">${m.topGaps.map((g) => `<li><strong>${g.n}</strong> ${h(g.gap)} <span class="ag-dim">${h(g.cases.join(", "))}</span></li>`).join("")}</ol>` : "";
    el.innerHTML = `<div class="bn">
      <div class="bn-head"><a class="btn" href="#/agents">← Agent runs</a>
        <h2>Benchmark — how much of a test-case sheet the agents can execute</h2>
        <div class="bn-roundpick">${rounds.map((r) => `<a class="pill ${r.run === run ? "ok" : "idle"}" href="#/agents/bench/${encodeURIComponent(r.run)}" title="${h(r.label)}">${h(r.round)}</a>`).join(" ") || `<span class="ag-dim">No rounds yet.</span>`}</div>
      </div>
      ${cur ? `<p class="ag-run-meta">${h(cur.round)} · ${h(cur.label)} · input: ${h(cur.input)} · run <code>${h(cur.run)}</code></p>` : ""}
      ${m ? `<div class="bn-tiles">
        <div class="bn-tile"><div class="bn-big">${m.given}</div><div class="ag-dim">cases given</div></div>
        <div class="bn-tile"><div class="bn-big">${m.funnel.find((f) => f.stage.startsWith("verdict"))?.n ?? 0}</div><div class="ag-dim">with a verdict and proof</div></div>
        <div class="bn-tile"><div class="bn-big">${m.ranBy.spine ?? 0}</div><div class="ag-dim">run by spine alone</div></div>
        <div class="bn-tile"><div class="bn-big">${m.fidelityPct}%</div><div class="ag-dim">steps done as written</div></div>
        <div class="bn-tile"><div class="bn-big">${m.minutesPerCase ?? "–"}</div><div class="ag-dim">minutes per case</div></div>
        <div class="bn-tile"><div class="bn-big">${m.automations.specs}</div><div class="ag-dim">Playwright specs (${m.automations.passing} passing, ${m.automations.stable} stable)</div></div>
        ${m.watcher ? `<div class="bn-tile"><div class="bn-big">${m.watcher.agreed}/${m.watcher.checked}</div><div class="ag-dim">verified by the watcher</div></div>` : ""}
      </div>
      <div class="bn-grid">
        <section><h3>The funnel</h3>${funnel}<p class="ag-dim">Strict: a case counts as "ran to the end" only when every written step has what was seen; a Pass needs that and proof.</p></section>
        <section><h3>Why cases got stuck</h3>${causes}</section>
      </div>
      <section id="bn-matrix">${mxCache?.html ?? `<p class="ag-dim">Reading the rounds…</p>`}</section>
      <section><h3>Rounds</h3>${roundsChart(rounds)}</section>
      <section><h3>Top gaps (what exactly is missing)</h3>${gaps || `<p class="ag-dim">None recorded.</p>`}</section>
      <section><h3>By module</h3>${modulesTable(m)}</section>
      <section><h3>Every case</h3><p class="ag-dim">Click a case for its step trace and pictures.</p>${caseTable(run, caseRows)}</section>` : `<p class="ag-dim">The first round appears here once the harness has run (agents/bench/bench.ts).</p>`}
    </div>`;
    el.querySelectorAll(".bn-case").forEach((tr) => tr.addEventListener("click", () => { openCase = openCase === tr.dataset.id ? null : tr.dataset.id; draw(); }));
    if (openCase && run) caseDetail(run, openCase);
    window.AgentMatrix.fill(q("#bn-matrix"));
    clearTimeout(timer);
    if (location.hash.startsWith("#/agents/bench")) timer = setTimeout(() => { if (!openCase) draw(); }, 30_000);
  }

  function route() {
    const m = location.hash.match(/^#\/agents\/bench(?:\/([^/?]+))?/);
    if (!m) { clearTimeout(timer); return; }
    pickedRun = m[1] ? decodeURIComponent(m[1]) : null;
    draw();
  }
  window.AgentBench = { route };
  window.addEventListener("hashchange", route);
  route();
})();
