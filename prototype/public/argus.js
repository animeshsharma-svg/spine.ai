/**
 * ARGUS — the eye in the top-right of every screen, and its drawer.
 *
 * The eye's colour is what Argus sees:
 *   green  watching, nothing new        amber + number  repeating platform issues
 *   blue   it has a question for you    red (pulsing)   a run has gone quiet or is running long
 *
 * The drawer: Now (live run + what happened), Repeating (issues by whose problem),
 * Waiting for you (Argus's questions), With Claude Code (sent → fix ready → verified).
 * Nothing reaches Claude Code until the tester presses "Send to Claude Code".
 * Server side: src/argus/ + src/routes/argus.ts.
 */
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const day = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "");
  const clock = (iso) => {
    if (!iso) return "";
    const d = new Date(iso);
    const today = new Date().toDateString() === d.toDateString();
    return today ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : day(iso);
  };

  const ANSWERS = [
    ["platform", "Platform problem"],
    ["procol", "Procol bug"],
    ["setup", "Test setup or data"],
    ["environment", "Environment"],
  ];
  const BUCKET_ORDER = ["platform", "unsure", "setup", "environment", "procol"];
  const SHORT = { platform: "Platform", unsure: "Needs your call", setup: "Setup", environment: "Environment", procol: "Procol bug" };

  /* ── the eye ─────────────────────────────────────────────────────────── */
  const eye = document.createElement("button");
  eye.id = "argus-eye";
  eye.type = "button";
  eye.dataset.state = "green";
  eye.setAttribute("aria-haspopup", "dialog");
  eye.setAttribute("aria-label", "Argus — the platform watcher");
  eye.innerHTML = `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs><clipPath id="ag-clip"><path d="M2 12C5 6.6 8.4 4.6 12 4.6S19 6.6 22 12c-3 5.4-6.4 7.4-10 7.4S5 17.4 2 12Z"/></clipPath></defs>
      <path class="ag-white" d="M2 12C5 6.6 8.4 4.6 12 4.6S19 6.6 22 12c-3 5.4-6.4 7.4-10 7.4S5 17.4 2 12Z"/>
      <g clip-path="url(#ag-clip)">
        <g class="ag-look">
          <circle class="ag-iris" cx="12" cy="12" r="4.7"/>
          <circle class="ag-pupil" cx="12" cy="12" r="2.1"/>
          <circle class="ag-glint" cx="13.3" cy="10.7" r=".85"/>
        </g>
        <rect class="ag-lid" x="0" y="4" width="24" height="16"/>
      </g>
    </svg>
    <span class="ag-ring"></span>
    <span class="ag-badge" hidden></span>
    <span class="ag-dot" hidden></span>`;
  document.body.appendChild(eye);
  const look = eye.querySelector(".ag-look");
  const badge = eye.querySelector(".ag-badge");
  const dot = eye.querySelector(".ag-dot");

  // It looks around while it watches.
  let lookTimer;
  const glance = () => {
    if (!drawer.hidden) return;
    const x = (Math.random() * 4 - 2).toFixed(1);
    const y = (Math.random() * 2.4 - 1.2).toFixed(1);
    look.style.transform = `translate(${x}px, ${y}px)`;
  };
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) lookTimer = setInterval(glance, 3800);

  let lite = null;
  async function poll() {
    try {
      const r = await fetch("/api/argus?lite=1");
      if (!r.ok) return;
      lite = await r.json();
      paintEye();
    } catch {
      /* server restarting — keep the last colour */
    }
  }
  function paintEye() {
    if (!lite) return;
    eye.dataset.state = lite.state;
    badge.hidden = !lite.badge;
    badge.textContent = lite.badge > 99 ? "99+" : String(lite.badge);
    dot.hidden = !lite.questions;
    const parts = [`Argus — watching ${lite.runs} runs`];
    if (lite.live?.alertText) parts.push(lite.live.alertText);
    else if (lite.live?.running) parts.push(`running now: ${lite.live.running.label}`);
    for (const r of lite.live?.sheets || []) if (!lite.live.alertText) parts.push(`regression ${r.done}/${r.total}`);
    if (lite.badge) parts.push(`${lite.badge} platform issue${lite.badge === 1 ? "" : "s"} repeating`);
    if (lite.questions) parts.push(`${lite.questions} question${lite.questions === 1 ? "" : "s"} for you`);
    eye.title = parts.join(" · ");
  }
  poll();
  setInterval(() => {
    if (document.visibilityState === "visible") poll();
  }, 20_000);

  /* ── the drawer ──────────────────────────────────────────────────────── */
  const scrim = document.createElement("div");
  scrim.id = "argus-scrim";
  scrim.hidden = true;
  const drawer = document.createElement("aside");
  drawer.id = "argus-drawer";
  drawer.hidden = true;
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-label", "Argus");
  document.body.append(scrim, drawer);

  let data = null;
  let tab = "now";
  let filter = "platform";
  let shown = 30;
  const open = new Set(); // expanded issue ids
  const runsOf = new Map(); // id → full issue (with runs)

  async function load() {
    const r = await fetch("/api/argus");
    if (!r.ok) throw new Error(r.status === 404 ? "not-running" : `HTTP ${r.status}`);
    data = await r.json();
    lite = { state: data.state, badge: data.badge, questions: data.questions.length, live: data.live, runs: data.runs.total, issues: data.repeating.length };
    paintEye();
    render();
  }

  function openDrawer(which) {
    if (which) tab = which;
    scrim.hidden = false;
    drawer.hidden = false;
    look.style.transform = "translate(-2px, 0)";
    drawer.innerHTML = `<div class="ag-empty">Argus is reading the runs…</div>`;
    load().then(
      () => drawer.querySelector(".ag-close")?.focus(),
      (e) => {
        drawer.innerHTML = `<header class="ag-head"><div class="ag-sp"><h2>Argus</h2></div><button type="button" class="ag-icon-btn ag-close" aria-label="Close">✕</button></header>
          <div class="ag-empty">${e.message === "not-running" ? "Argus isn't running on this server yet — restart the server to start it." : `Argus couldn't read the runs (${esc(e.message)}).`}</div>`;
        drawer.querySelector(".ag-close")?.focus();
      },
    );
  }
  function closeDrawer() {
    scrim.hidden = true;
    drawer.hidden = true;
    eye.focus();
  }
  eye.addEventListener("click", () => (drawer.hidden ? openDrawer() : closeDrawer()));
  scrim.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !drawer.hidden) closeDrawer();
  });
  // Refresh while open, so a run ending shows up.
  setInterval(() => {
    if (!drawer.hidden && document.visibilityState === "visible" && !drawer.contains(document.activeElement?.closest?.("textarea"))) load().catch(() => {});
  }, 15_000);

  function toast(text) {
    const t = document.createElement("div");
    t.className = "ag-toast";
    t.setAttribute("role", "status");
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3600);
  }

  /* ── rendering ───────────────────────────────────────────────────────── */
  function render() {
    if (!data) return;
    const q = data.questions.length;
    const handed = data.handed.length;
    drawer.innerHTML = `
      <header class="ag-head">
        <div class="ag-sp">
          <h2>Argus</h2>
          <p>Watching ${data.runs.total} runs · ${data.repeating.length} repeating issues · updated ${clock(data.at)}</p>
        </div>
        <a class="ag-icon-btn" href="/api/argus/report" target="_blank" rel="noopener" style="display:inline-grid;place-items:center;text-decoration:none">Report</a>
        <button type="button" class="ag-icon-btn ag-rescan">Rescan</button>
        <button type="button" class="ag-icon-btn ag-close" aria-label="Close">✕</button>
      </header>
      <nav class="ag-tabs" role="tablist">
        ${tabBtn("now", "Now")}
        ${tabBtn("repeating", "Repeating", data.repeating.length)}
        ${tabBtn("waiting", "Waiting for you", q, q > 0)}
        ${tabBtn("claude", "With Claude Code", handed)}
      </nav>
      <div class="ag-body">${tab === "now" ? nowTab() : tab === "repeating" ? repeatingTab() : tab === "waiting" ? waitingTab() : claudeTab()}</div>`;
  }
  const tabBtn = (id, label, n, hot) =>
    `<button type="button" class="ag-tab" role="tab" data-tab="${id}" aria-selected="${tab === id}">${label}${n != null ? `<span class="ag-n${hot ? " hot" : ""}">${n}</span>` : ""}</button>`;

  function nowTab() {
    const L = data.live || {};
    const pass14 = data.runs.since14 ? Math.round((100 * (data.runs.since14 - data.runs.failed14)) / data.runs.since14) + "%" : "—";
    const liveCard = L.running
      ? `<div class="ag-card ag-live${L.alert ? " alert" : ""}">
           <div class="ag-label">${L.alert ? "Needs a look" : "Running now"}</div>
           <h3>${esc(L.running.label)}</h3>
           <div class="ag-said">${L.running.minutes} min${L.running.progress ? ` · ${esc(L.running.progress)}` : ""}</div>
           ${L.alertText ? `<div class="ag-said" style="color:var(--bad-text);margin-top:4px">${esc(L.alertText)}</div>` : ""}
           ${L.waiting?.length ? `<div class="ag-meta">Waiting: ${L.waiting.map(esc).join(", ")}</div>` : ""}
         </div>`
      : `<div class="ag-card ag-live"><div class="ag-label">Right now</div><div class="ag-said">No browser run is going. Argus checks every 20 seconds.</div></div>`;
    const feed = data.events.length
      ? `<ul class="ag-feed">${data.events.map((e) => `<li><time>${esc(clock(e.at))}</time><span>${esc(e.text)}</span></li>`).join("")}</ul>`
      : `<div class="ag-empty">Nothing yet.</div>`;
    const sheetCards = (L.sheets || [])
      .map((r) => {
        const stuck = r.quietFor >= r.quietAfter;
        const tally = Object.entries(r.counts).map(([k, n]) => `${n} ${esc(k)}`).join(" · ") || "no case finished yet";
        return `<div class="ag-card ag-live${stuck ? " alert" : ""}">
           <div class="ag-label">${stuck ? "Regression looks stuck" : "Regression running"} · ${esc(r.from)}</div>
           <h3>${esc(r.sheet)} — ${r.done} of ${r.total} cases</h3>
           <div class="ag-said">${r.minutes} min · ${tally}</div>
           ${r.last ? `<div class="ag-meta">Last: ${esc(r.last.id)} ${esc(r.last.status)} — ${esc(r.last.why)}</div>` : ""}
           ${stuck ? `<div class="ag-said" style="color:var(--bad-text);margin-top:4px">No case finished for ${Math.round(r.quietFor / 60000)} min — stuck on case ${r.done + 1}.</div>` : ""}
         </div>`;
      })
      .join("");
    return `${sheetCards}${L.sheets?.length && !L.running ? "" : liveCard}
      <div class="ag-tiles">
        <div class="ag-tile"><b>${data.runs.total}</b><span>runs read</span></div>
        <div class="ag-tile"><b>${pass14}</b><span>passed, last 14 days (${data.runs.since14} run${data.runs.since14 === 1 ? "" : "s"})</span></div>
        <div class="ag-tile"><b>${data.counts.platform ?? 0}</b><span>platform issues</span></div>
      </div>
      <div class="ag-card"><div class="ag-label" style="margin-bottom:4px">What Argus saw</div>${feed}</div>`;
  }

  function issueMeta(i) {
    return `<div class="ag-meta">
      <span class="ag-id">${esc(i.id)}</span>
      ${i.cases ? `<span><b>${i.cases}</b> case${i.cases === 1 ? "" : "s"}</span>` : ""}
      <span><b>${i.runs}</b> run${i.runs === 1 ? "" : "s"}${i.recent ? ` · ${i.recent} recent` : ""}</span>
      ${i.minutesLost ? `<span><b>${i.minutesLost}</b> min lost</span>` : ""}
      <span>last ${esc(day(i.lastSeen))}</span>
      ${i.clients?.length ? `<span>${esc(i.clients.slice(0, 2).join(", "))}${i.clients.length > 2 ? " …" : ""}</span>` : ""}
    </div>`;
  }

  function pills(i) {
    return `<div class="ag-pills"><span class="ag-pill b-${i.bucket}">${esc(i.bucketLabel)}</span>${
      i.status !== "open" ? `<span class="ag-pill s-${i.status}">${esc(i.statusLabel)}</span>` : ""
    }</div>`;
  }

  function answerBlock(i, ask) {
    return `<div class="ag-ask">${ask}</div>
      <div class="ag-answers">
        ${ANSWERS.map(([b, l]) => `<button type="button" class="ag-btn" data-answer="${b}" data-id="${i.id}" aria-pressed="${i.bucket === b && i.placedBy.startsWith("you")}">${l}</button>`).join("")}
        <button type="button" class="ag-btn" data-status="ignored" data-id="${i.id}">Ignore</button>
      </div>
      <label class="ag-same"><input type="checkbox" data-same="${i.id}"> Same answer for ${i.alike > 1 ? `all ${i.alike} issues` : "every issue"} with these words</label>
      <textarea class="ag-note" data-note="${i.id}" placeholder="Anything Claude Code should know (optional)">${esc(i.note ?? "")}</textarea>`;
  }

  function sendBtn(i) {
    if (i.bucket !== "platform") return "";
    if (i.status === "open" || i.status === "came-back") return `<button type="button" class="ag-btn primary" data-send="${i.id}">${i.status === "came-back" ? "Send to Claude Code again" : "Send to Claude Code"}</button>`;
    return "";
  }

  function detail(i) {
    const full = runsOf.get(i.id);
    const runs = full
      ? `<ul class="ag-runs">${full.runIds
          .map((r) => `<li>${esc(day(r.at))} · <code>${esc(r.runId)}</code> · ${esc(r.from)}${r.client ? ` · ${esc(r.client)}` : ""}</li>`)
          .join("")}${full.checks ? `<li>Checks: ${esc(full.checks.slice(0, 30).join(", "))}${full.checks.length > 30 ? " …" : ""}</li>` : ""}</ul>`
      : `<div class="ag-said">Loading runs…</div>`;
    return `<div class="ag-detail" data-stop>
      ${i.need ? `<div class="ag-said"><b>Root cause:</b> ${esc(i.need)}</div>` : ""}
      <div class="ag-said">${esc(i.sample)}</div>
      <div class="ag-meta">${i.placedBy.startsWith("you") ? `You placed it here${i.placedBy === "you" ? "" : " (same words)"}.` : `Why it's here: ${esc(i.placedBy)}.`}</div>
      ${answerBlock(i, "Whose problem is it?")}
      <div class="ag-answers">${sendBtn(i)}${i.brief ? `<button type="button" class="ag-btn" data-copy="${i.id}">Copy for Claude Code</button>` : ""}</div>
      <div class="ag-label">Runs (latest first)</div>
      ${runs}
    </div>`;
  }

  function issueCard(i) {
    const isOpen = open.has(i.id);
    return `<div class="ag-card ag-row" data-row="${i.id}" aria-expanded="${isOpen}" tabindex="0">
      ${pills(i)}
      <h3>${esc(i.title)}</h3>
      ${isOpen ? "" : `<div class="ag-said clip">${esc(i.sample)}</div>`}
      ${issueMeta(i)}
      ${isOpen ? detail(i) : ""}
    </div>`;
  }

  function repeatingTab() {
    const list = data.repeating.filter((i) => filter === "all" || i.bucket === filter);
    const chips = [...BUCKET_ORDER, "all"]
      .map((b) => {
        const n = b === "all" ? data.repeating.length : (data.counts[b] ?? 0);
        return `<button type="button" class="ag-chip" data-filter="${b}" aria-pressed="${filter === b}">${b === "all" ? "All" : SHORT[b]} ${n}</button>`;
      })
      .join("");
    return `<div class="ag-chips">${chips}</div>
      ${list.length ? list.slice(0, shown).map(issueCard).join("") : `<div class="ag-empty">Nothing repeating here.</div>`}
      ${list.length > shown ? `<button type="button" class="ag-btn ag-more" data-more>Show ${Math.min(30, list.length - shown)} more of ${list.length - shown}</button>` : ""}`;
  }

  function waitingTab() {
    if (!data.questions.length) return `<div class="ag-empty">Nothing to ask you right now.</div>`;
    const rest = Math.max(0, data.unsureTotal - data.questions.length);
    return (
      data.questions
        .map(
          (i) => `<div class="ag-card">
        ${pills(i)}
        <h3>${esc(i.title)}</h3>
        ${i.need ? `<div class="ag-said"><b>Root cause:</b> ${esc(i.need)}</div>` : ""}
        <div class="ag-said">${esc(i.sample)}</div>
        ${issueMeta(i)}
        ${answerBlock(i, i.alike > 1 ? `${i.alike} issues fail with these words. Whose problem is it?` : `This failed ${i.runs} runs. Whose problem is it?`)}
      </div>`,
        )
        .join("") + (rest ? `<button type="button" class="ag-btn ag-more" data-goto-unsure>${rest} more in Repeating → Needs your call</button>` : "")
    );
  }

  function claudeTab() {
    if (!data.handed.length)
      return `<div class="ag-empty">Nothing sent yet. Open a platform issue in <b>Repeating</b> and press <b>Send to Claude Code</b>.<br><br>Claude Code picks it up with <code>/argus</code>, fixes it, and Argus checks the next runs.</div>`;
    const order = { "came-back": 0, sent: 1, "fix-ready": 2, verified: 3 };
    return [...data.handed]
      .sort((a, b) => order[a.status] - order[b.status])
      .map((i) => {
        const since = i.since ? `Since the fix: passed in ${i.since.passed} run${i.since.passed === 1 ? "" : "s"}${i.since.again ? `, seen again ${i.since.again}×` : ""}.` : "";
        const what =
          i.status === "sent"
            ? `Brief: <code>${esc(i.brief ?? "")}</code>`
            : i.status === "fix-ready"
              ? `${esc(i.fix ?? "Fix ready.")} ${esc(since)} Verified after 3.`
              : i.status === "verified"
                ? `${esc(i.fix ?? "")} ${esc(since)}`
                : `The fix didn't hold. ${esc(since)}`;
        return `<div class="ag-card">
          ${pills(i)}
          <h3>${esc(i.title)}</h3>
          <div class="ag-said">${what}</div>
          ${issueMeta(i)}
          <div class="ag-answers" style="margin-top:8px">
            ${i.status === "sent" ? `<button type="button" class="ag-btn" data-copy="${i.id}">Copy for Claude Code</button>` : ""}
            ${i.status === "came-back" ? `<button type="button" class="ag-btn primary" data-send="${i.id}">Send to Claude Code again</button>` : ""}
            ${i.status === "fix-ready" ? `<button type="button" class="ag-btn" data-status="verified" data-id="${i.id}">Mark verified</button>` : ""}
          </div>
        </div>`;
      })
      .join("");
  }

  /* ── actions ─────────────────────────────────────────────────────────── */
  async function post(url, body) {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  async function expand(id) {
    if (open.has(id)) open.delete(id);
    else {
      open.add(id);
      if (!runsOf.has(id)) {
        fetch(`/api/argus/issue?id=${encodeURIComponent(id)}`)
          .then((r) => r.json())
          .then((full) => {
            runsOf.set(id, full);
            render();
          })
          .catch(() => {});
      }
    }
    render();
  }

  drawer.addEventListener("click", async (e) => {
    const t = e.target.closest("button, [data-row]");
    if (!t) return;
    try {
      if (t.classList.contains("ag-close")) return closeDrawer();
      if (t.classList.contains("ag-rescan")) {
        t.disabled = true;
        await post("/api/argus/rescan", {});
        await load();
        return toast("Argus read every run again.");
      }
      if (t.dataset.tab) {
        tab = t.dataset.tab;
        return render();
      }
      if (t.dataset.filter) {
        filter = t.dataset.filter;
        shown = 30;
        return render();
      }
      if (t.hasAttribute("data-more")) {
        shown += 30;
        return render();
      }
      if (t.hasAttribute("data-goto-unsure")) {
        tab = "repeating";
        filter = "unsure";
        return render();
      }
      if (t.dataset.answer) {
        const same = drawer.querySelector(`[data-same="${t.dataset.id}"]`)?.checked;
        const note = drawer.querySelector(`[data-note="${t.dataset.id}"]`)?.value;
        await post("/api/argus/decide", { id: t.dataset.id, bucket: t.dataset.answer, sameWords: !!same, note });
        await load();
        return toast(t.dataset.answer === "platform" ? `Saved. Open it in Repeating → Platform to send it to Claude Code.` : "Saved — Argus will remember.");
      }
      if (t.dataset.status) {
        await post("/api/argus/decide", { id: t.dataset.id, status: t.dataset.status });
        await load();
        return toast(t.dataset.status === "ignored" ? "Ignored — it won't be shown again." : "Marked verified.");
      }
      if (t.dataset.send) {
        t.disabled = true;
        const note = drawer.querySelector(`[data-note="${t.dataset.send}"]`)?.value;
        if (note != null) await post("/api/argus/decide", { id: t.dataset.send, note });
        const r = await post("/api/argus/brief", { id: t.dataset.send });
        await copy(t.dataset.send);
        await load();
        return toast(`Brief written to ${r.path}. Copied “/argus ${t.dataset.send}” — paste it into Claude Code.`);
      }
      if (t.dataset.copy) {
        await copy(t.dataset.copy);
        return toast(`Copied “/argus ${t.dataset.copy}” — paste it into Claude Code.`);
      }
      if (t.dataset.row && !e.target.closest("[data-stop]")) return expand(t.dataset.row);
    } catch (err) {
      toast(`Argus: ${err.message}`);
      load().catch(() => {});
    }
  });
  drawer.addEventListener("keydown", (e) => {
    const row = e.target.closest?.("[data-row]");
    if (row && e.target === row && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      expand(row.dataset.row);
    }
  });
  // A note saves when you leave the box.
  drawer.addEventListener(
    "blur",
    (e) => {
      const id = e.target?.dataset?.note;
      if (!id) return;
      const was = [...data.repeating, ...data.questions, ...data.handed].find((i) => i.id === id)?.note ?? "";
      if (e.target.value.trim() === was.trim()) return;
      post("/api/argus/decide", { id, note: e.target.value }).then(() => toast("Note saved."), () => {});
    },
    true,
  );

  async function copy(id) {
    const text = `/argus ${id}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      window.prompt("Copy this into Claude Code:", text);
    }
  }

  window.argus = { open: openDrawer, refresh: poll };
})();
