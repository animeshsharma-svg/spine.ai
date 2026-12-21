/**
 * #/workflows — a new client's workflows → map → questions → test cases → run (19 Dec 2026). Styles: workflows.css.
 * Server: src/workflows/workflows.ts, /api/workflows. The client is the one picked at the top of the page (#client).
 * One thing at a time on screen: the start card, or the job in hand (its stage, the ONE question it waits on,
 * the cases once written, and the map as it understood it).
 */
(() => {
  const q = (s) => document.querySelector(s);
  const root = () => q("#wf-root");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ico = (id, cls = "wf-ico") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const W = { jobs: [], job: null, files: [], timer: null, busy: false, title: "", text: "" };
  const BUSY = new Set(["reading", "writing", "running"]);
  const STATUS = { reading: "Reading", asking: "Needs you", writing: "Writing cases", running: "Running", done: "Done", failed: "Stopped" };
  const PILL = { reading: "busy", asking: "warn", writing: "busy", running: "busy", done: "ok", failed: "bad" };
  const initials = (n) => (String(n).match(/[A-Za-z0-9]+/g) || ["?"]).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const ago = (iso) => {
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  };

  const client = () => {
    const sel = q("#client");
    const id = Number(sel?.value) || 0;
    const name = sel?.selectedOptions?.[0]?.textContent?.replace(/\s*\(?\d+\)?\s*$/, "").trim() || "";
    return { id, name };
  };

  async function load() {
    if (!root()) return;
    const r = await fetch("/api/workflows", { cache: "no-store" }).then((x) => x.json()).catch(() => ({ jobs: [] }));
    W.jobs = r.jobs || [];
    const want = (location.hash.match(/#\/workflows\/(wf-[a-z0-9]+)/) || [])[1];
    if (want) await open(want);
    else { W.job = null; paint(); }
  }
  async function open(id) {
    W.job = await fetch(`/api/workflows?id=${encodeURIComponent(id)}`, { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    const typing = document.activeElement?.id === "wf-own" && document.activeElement.value;
    if (!typing) paint();
    clearTimeout(W.timer);
    if (W.job && (BUSY.has(W.job.status) || W.job.status === "asking")) W.timer = setTimeout(() => location.hash.startsWith(`#/workflows/${id}`) && open(id), 2500);
  }

  function paint() {
    const el = root();
    if (!el) return;
    el.innerHTML = `<div class="wf-wrap">${W.job ? jobHtml(W.job) : startHtml()}</div>`;
    wire();
  }

  // ── the stages, as a strip ─────────────────────────────────────────────────────────────────────────────────────────
  function stagesHtml(j) {
    const names = ["Read the workflows", "Ask you what's unclear", "Write the test cases", "Run them"];
    const at = !j ? -1 : { reading: j.round > 1 ? 1 : 0, asking: 1, writing: 2, running: 3, done: j.noRun || !j.campaignId ? 2 : 3 }[j.status] ?? (j.failedAt === "write" ? 2 : 0);
    return `<ol class="wf-steps">${names.map((n, i) => {
      const cls = !j ? "" : j.status === "failed" && i === at ? "bad" : (j.status === "done" && i <= at) || i < at ? "done" : i === at ? "on" : "";
      return `<li class="${cls}"><span class="n">${cls === "done" ? ico("check", "wf-ico") : i + 1}</span>${n}</li>`;
    }).join("")}</ol>`;
  }

  // ── start ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  function startHtml() {
    const c = client();
    const ready = c.id && (W.files.length || W.text.trim());
    return `
    <section class="wf-card">
      <div class="wf-card-top">
        <h3>New client workflows</h3>
        ${c.id ? `<span class="wf-client"><span class="wf-av">${esc(initials(c.name))}</span><b>${esc(c.name)}</b> ${c.id}</span>` : `<span class="wf-client none">${ico("triangle-alert")} Pick the client at the top of the page</span>`}
      </div>
      ${stagesHtml(null)}
      <input id="wf-title" class="wf-input" placeholder="Name it — e.g. PR to PO with approvals" value="${esc(W.title)}">
      <label class="wf-drop" id="wf-drop">
        <input type="file" id="wf-files" multiple accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.docx,.doc,.txt,.md,.rtf" hidden>
        <span class="wf-drop-ico">${ico("upload")}</span>
        <span><b>Drop flowcharts or documents here</b><span>Images, PDF, Word or text — as many as the client gave · or <u>choose files</u></span></span>
      </label>
      ${W.files.length ? `<div class="wf-files">${W.files.map((f, i) => `<span class="wf-file">${/^data:image\//.test(f.data) ? `<img src="${f.data}" alt="">` : ico("file-text")}<span class="nm">${esc(f.name)}</span><button type="button" data-wf-drop="${i}" title="Remove">${ico("x")}</button></span>`).join("")}</div>` : ""}
      <div class="wf-or">or in your own words</div>
      <textarea id="wf-text" class="wf-text" placeholder="e.g. The plant raises a PR; the Plant Head approves it, and above ₹5 lakh Finance approves too. Then an RFQ goes to 3 vendors, L1 is awarded, the PO is released, then GRN and invoice.">${esc(W.text)}</textarea>
      <div class="wf-foot">
        <button class="wf-btn primary" id="wf-go" ${ready && !W.busy ? "" : "disabled"}>${ico("search-check")} Understand it</button>
        <span class="wf-msg" id="wf-msg"></span>
      </div>
      ${c.id ? `<span class="wf-note warn">${ico("info")} Once the cases are written they run on ${esc(c.name)} and create real records there.</span>` : ""}
    </section>
    ${W.jobs.length ? `<h4 class="wf-sec-h">Earlier</h4><ul class="wf-list">${W.jobs.map((j) => `
      <li><a class="wf-row" href="#/workflows/${esc(j.id)}">
        <span class="wf-av">${esc(initials(j.companyName))}</span>
        <span><span class="t">${esc(j.title)}</span><span class="s">${esc(j.companyName)} · ${esc(ago(j.createdAt))}</span></span>
        <span class="c">${j.cases ? plural(j.cases, "case") : ""}</span>
        <span class="wf-pill ${PILL[j.status] || ""}">${esc(STATUS[j.status] || j.status)}</span></a></li>`).join("")}</ul>` : ""}`;
  }

  // ── a job ──────────────────────────────────────────────────────────────────────────────────────────────────────────
  function doubtHtml(j) {
    const d = (j.doubts || []).find((x) => !x.answer);
    if (!d || j.status !== "asking") return "";
    const left = (j.doubts || []).filter((x) => !x.answer).length;
    return `<section class="wf-q">
      <div class="wf-q-top">${ico("info")} A question for you<span class="left">${left > 1 ? `${left} to go` : "last one"}</span></div>
      <h4>${esc(d.question)}</h4>${d.why ? `<p class="why">${esc(d.why)}</p>` : ""}
      <div class="wf-opts">${(d.options || []).map((o) => `<button class="wf-opt" data-wf-answer="${esc(o)}"><span class="dot"></span>${esc(o)}${o === d.guess ? `<span class="g">my guess</span>` : ""}</button>`).join("")}</div>
      <div class="wf-own"><input id="wf-own" class="wf-input" placeholder="Or say it in your own words"><button class="wf-btn primary sm" id="wf-send">Send</button></div>
      <div><button class="wf-btn sm" data-wf-answer="" title="${esc(d.guess)}">Not sure — use your guess</button></div>
    </section>`;
  }

  function mapHtml(m) {
    if (!m) return "";
    const step = (s) => `<li><span class="k">${esc(s.n)}</span><div>
        <div class="does"><span class="who">${esc(s.who)}</span>${esc(s.does)}</div>
        <div class="meta">${s.where ? `<span>${esc(s.where)}</span>` : ""}${s.document ? `<span>${esc(s.document)}</span>` : ""}${s.condition ? `<span>if ${esc(s.condition)}</span>` : ""}${s.approval ? `<span class="ap">approval: ${esc(s.approval)}</span>` : ""}${s.statusAfter ? `<span class="st">${esc(s.statusAfter)}</span>` : ""}</div></div></li>`;
    const flow = (f, i) => `<details class="wf-flow" ${i === 0 ? "open" : ""}><summary><span class="wf-flow-n">${i + 1}</span><span class="wf-flow-t"><b>${esc(String(f.name || "").replace(/^\s*\d+[.)]\s*/, ""))}</b><span>Starts when ${esc(String(f.trigger || "").replace(/^(A|An|The) /, (w) => w.toLowerCase()))}</span></span><span class="wf-flow-c">${plural((f.steps || []).length, "step")}</span>${ico("chevron-right", "wf-ico chev")}</summary>
      <ol class="wf-tl">${(f.steps || []).map(step).join("")}</ol>
      ${(f.branches || []).length ? `<div class="wf-branches"><b>Branches</b><ul>${f.branches.map((b) => `<li>At ${esc(b.at)}, when ${esc(b.when)} → ${esc(b.goes)}</li>`).join("")}</ul></div>` : ""}
      <div class="wf-ends">Ends: ${esc(f.ends)}</div></details>`;
    return `<h4 class="wf-sec-h">What I understood</h4>
      <p class="wf-sum">${esc(m.summary)}</p>
      ${(m.roles || []).length ? `<h4 class="wf-sec-h">Who does what</h4><div class="wf-roles">${m.roles.map((r) => `<div class="wf-role"><b>${esc(r.role)}</b>${esc(r.who)}</div>`).join("")}</div>` : ""}
      ${(m.flows || []).length ? `<h4 class="wf-sec-h">The flows, step by step</h4>` : ""}${(m.flows || []).map(flow).join("")}
      ${(m.checked || []).length ? `<details class="wf-more"><summary>Checked in the client's Procol set-up (${m.checked.length})</summary><ul>${m.checked.map((c) => `<li><b>${esc(c.what)}</b> — ${esc(c.found)}</li>`).join("")}</ul></details>` : ""}`;
  }

  // Export — to share the map, the answers and the cases with a developer (21 Dec 2026)
  function exportHtml(j) {
    const u = (f) => `/api/workflows/export?id=${encodeURIComponent(j.id)}&format=${f}`;
    return `<details class="wf-export"><summary class="wf-btn sm">${ico("download")} Export</summary><div class="wf-export-menu">
      <a href="${u("html")}" download><b>Document</b><span>One page — opens in any browser, print it to PDF</span></a>
      <a href="${u("xlsx")}" download><b>Excel</b><span>Flows, questions, set-up checks and test cases, one tab each</span></a>
      <a href="${u("md")}" download><b>Markdown</b><span>Text to paste into Jira, Slack or a PR</span></a></div></details>`;
  }

  function jobHtml(j) {
    const answered = (j.doubts || []).filter((d) => d.answer);
    const now = (j.lines || []).slice(-1)[0] || "Working…";
    return `
      <a class="wf-back" href="#/workflows">${ico("arrow-left")} All workflows</a>
      <div class="wf-card-top"><h2 class="wf-title">${esc(j.title)} <small>${esc(j.companyName)}</small></h2><span class="wf-pill ${PILL[j.status] || ""}" style="margin-left:auto">${esc(STATUS[j.status] || j.status)}</span>${j.map ? exportHtml(j) : ""}</div>
      ${stagesHtml(j)}
      ${BUSY.has(j.status) && !(j.status === "running" && j.sheet) ? `<div class="wf-now"><span class="wf-spin"></span><span>${esc(now)}</span></div>` : ""}
      ${j.status === "failed" ? `<div class="wf-failed">${ico("circle-x")}<span>${esc(j.error || "It stopped.")}</span><button class="wf-btn sm" id="wf-retry">${ico("rotate-cw")} Try again</button></div>` : ""}
      ${doubtHtml(j)}
      ${j.sheet ? `<div class="wf-done"><span class="wf-done-ico">${ico("list-checks")}</span><span><b>${plural(j.cases, "test case")} written</b><span>${j.campaignId ? "Running now, one after another — you get a summary at the end." : j.noRun ? "Written only, not run." : "Start the run from Test sheets."}</span></span><span class="acts"><a class="wf-btn sm" href="#/sheets" id="wf-open-sheet">Open cases</a>${j.campaignId ? `<a class="wf-btn sm primary" href="/api/sheets/campaign/report?id=${esc(j.campaignId)}" target="_blank" rel="noopener">Run report</a>` : ""}</span></div>` : ""}
      ${mapHtml(j.map)}
      ${answered.length ? `<details class="wf-more"><summary>Your answers (${answered.length})</summary><ul>${answered.map((d) => `<li>${esc(d.question)} → <b>${esc(d.answer)}</b>${d.how === "guess" ? ` <span class="gs">(my guess)</span>` : ""}</li>`).join("")}</ul></details>` : ""}
      ${(j.lines || []).length ? `<details class="wf-more"><summary>What it did (${j.lines.length})</summary><ol>${j.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ol></details>` : ""}`;
  }

  // ── wiring ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  const asB64 = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); });
  async function addFiles(list) {
    for (const f of list) if (f.size < 25 * 1024 * 1024) W.files.push({ name: f.name, data: await asB64(f) });
    paint();
  }

  function wire() {
    q("#wf-title")?.addEventListener("input", (e) => (W.title = e.target.value));
    q("#wf-text")?.addEventListener("input", (e) => {
      W.text = e.target.value;
      const go = q("#wf-go");
      if (go) go.disabled = !(client().id && (W.files.length || W.text.trim())) || W.busy;
    });
    q("#wf-files")?.addEventListener("change", (e) => addFiles(e.target.files));
    const drop = q("#wf-drop");
    if (drop) {
      drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
      drop.addEventListener("dragleave", () => drop.classList.remove("over"));
      drop.addEventListener("drop", (e) => { e.preventDefault(); drop.classList.remove("over"); addFiles(e.dataTransfer.files); });
    }
    root()?.querySelectorAll("[data-wf-drop]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); W.files.splice(Number(b.dataset.wfDrop), 1); paint(); }));
    q("#wf-go")?.addEventListener("click", async () => {
      const c = client();
      W.busy = true; q("#wf-go").disabled = true; q("#wf-go").innerHTML = `<span class="wf-spin"></span> Starting…`;
      const r = await fetch("/api/workflows", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ companyId: c.id, companyName: c.name, title: W.title.trim(), text: W.text.trim(), files: W.files }) }).then((x) => x.json()).catch(() => ({ error: "The server did not answer." }));
      W.busy = false;
      if (r.error) { paint(); q("#wf-msg").textContent = r.error; return; }
      W.files = []; W.title = ""; W.text = "";
      location.hash = `#/workflows/${r.id}`;
    });
    const send = async (answer) => {
      const d = (W.job?.doubts || []).find((x) => !x.answer);
      if (!d) return;
      root().querySelectorAll("[data-wf-answer], #wf-send").forEach((b) => b.setAttribute("disabled", ""));
      await fetch("/api/workflows/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: W.job.id, doubt: d.id, answer }) }).catch(() => null);
      open(W.job.id);
    };
    root()?.querySelectorAll("[data-wf-answer]").forEach((b) => b.addEventListener("click", () => send(b.dataset.wfAnswer || null)));
    const own = () => { const v = q("#wf-own")?.value.trim(); if (v) send(v); };
    q("#wf-send")?.addEventListener("click", own);
    q("#wf-own")?.addEventListener("keydown", (e) => { if (e.key === "Enter") own(); });
    q("#wf-retry")?.addEventListener("click", async () => { await fetch("/api/workflows/retry", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: W.job.id }) }); open(W.job.id); });
    root()?.querySelectorAll(".wf-export-menu a").forEach((a) => a.addEventListener("click", () => { const d = a.closest("details"); if (d) setTimeout(() => (d.open = false), 50); }));
    q("#wf-open-sheet")?.addEventListener("click", () => { try { sessionStorage.setItem("sht-open", JSON.stringify({ sheet: W.job.sheet })); } catch { /* the page opens on its last sheet */ } });
  }

  function route() {
    if (location.hash.startsWith("#/workflows")) load();
    else clearTimeout(W.timer);
  }
  window.addEventListener("hashchange", route);
  document.addEventListener("change", (e) => { if (e.target?.id === "client" && location.hash.startsWith("#/workflows") && !W.job) paint(); });
  route();
})();
