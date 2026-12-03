/**
 * WATCH LIVE — one test case's browser, big, with its steps beside it (Animesh's execution brief, 1 Dec, part 1).
 *
 *   live   the browser picture as it streams (the run's `frame` events), the case's steps with the one in hand
 *          marked, under the picture what the run is doing now ("Step 3 of 7 — clicking Counter Offer") and what
 *          it just read. Take control / Hand back come from liveControl.js, which finds #gd-watch-panel.
 *   again  a finished case: its framed pictures one by one (and the video, when the run kept one), its steps
 *          with how each ended, through GET /api/ui-trail?run=<browser run>.
 *
 * The pages feed it: window.spineWatch.open(state), .update(state), .frame(base64), .again(run, title).
 * `state` = { id, title, steps: [{n, words}], outcome: {n: "done"|"failed"|"skipped"}, spot: {step, action, target},
 * read, done: "Passed"|… }. Words a tester uses only; no ids, no dates.
 */
(function () {
  "use strict";
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const VERB = { click: "clicking", fill: "typing in", type: "typing in", select: "choosing in", hover: "pointing at", check: "ticking", tick: "ticking", uncheck: "unticking", upload: "uploading to", press: "pressing", verify: "checking", scroll: "scrolling to", download: "downloading", open: "opening" };
  const MARK = { done: "✓", failed: "✗", skipped: "–" };
  let box = null;
  let mode = null; // "live" | "again"
  let liveId = null;
  let again = null; // { pictures, steps, at }

  function shell(title, tag) {
    if (!box) {
      box = document.createElement("div");
      box.id = "gd-watch";
      box.className = "wl";
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
      box.addEventListener("click", onClick);
      document.addEventListener("keydown", (e) => { if (e.key === "Escape" && box && !box.hidden && !document.querySelector("#gd-watch .lc-held")) close(); });
      document.body.appendChild(box);
    }
    box.setAttribute("aria-label", tag === "Live" ? "Watch live" : "Watch again");
    box.innerHTML =
      `<div class="wl-box">` +
      `<header class="wl-h"><b class="wl-title">${h(title)}</b><span class="wl-tag${tag === "Live" ? " live" : ""}">${h(tag)}</span><button type="button" class="wl-x" data-wl="close" aria-label="Close">✕</button></header>` +
      `<div class="wl-body">` +
      `<div class="wl-pic"><div id="${tag === "Live" ? "gd-watch-panel" : "gd-watch-replay"}" class="wl-panel"><img id="${tag === "Live" ? "gd-watch-frame" : "gd-watch-shot"}" alt="" hidden><p class="wl-wait">The browser picture shows here once the browser opens.</p></div>` +
      `<p class="wl-now"></p><p class="wl-read"></p><div class="wl-extra"></div></div>` +
      `<div class="wl-side"><h3>Steps</h3><ol class="wl-steps"></ol></div>` +
      `</div></div>`;
    box.hidden = false;
    document.body.classList.add("wl-open");
  }

  function close() {
    if (!box) return;
    // closing while holding the browser hands it back, so the run is never left paused behind a closed view
    if (window.spineLiveControl?.held && box.querySelector(".lc-held")) void window.spineLiveControl.handBack();
    box.hidden = true;
    box.innerHTML = "";
    mode = null; liveId = null; again = null;
    document.body.classList.remove("wl-open");
  }

  // ── live ──────────────────────────────────────────────────────────────────
  function open(state, frame) {
    mode = "live";
    liveId = state?.id ?? null;
    shell(state?.title || "The test case in hand", "Live");
    if (frame) setFrame(frame);
    update(state);
  }
  function setFrame(b64) {
    if (mode !== "live" || !box) return;
    const img = box.querySelector("#gd-watch-frame");
    if (!img) return;
    img.src = `data:image/jpeg;base64,${b64}`;
    img.alt = "The browser, live";
    img.hidden = false;
    const w = box.querySelector(".wl-wait"); if (w) w.hidden = true;
  }
  /** the step in hand: the one the last action landed on, else the first not yet ended */
  function inHand(s) {
    const total = s.steps.length;
    if (s.done) return 0;
    const ended = Object.keys(s.outcome || {}).map(Number);
    const next = (ended.length ? Math.max(...ended) : 0) + 1;
    const spotted = s.spot && s.spot.step && !(s.outcome || {})[s.spot.step] ? s.spot.step : 0;
    return Math.min(total || next, spotted || next);
  }
  function update(state) {
    if (mode !== "live" || !box || !state) return;
    if (liveId && state.id && state.id !== liveId) return; // another case started: the page reopens for it
    const s = { steps: [], outcome: {}, ...state };
    const total = s.steps.length;
    const now = inHand(s);
    const t = box.querySelector(".wl-title"); if (t && s.title) t.textContent = s.title;
    box.querySelector(".wl-steps").innerHTML = total
      ? s.steps.map((x) => { const o = s.outcome[x.n]; return `<li class="${o ? `is-${o}` : x.n === now ? "is-now" : ""}"${x.n === now ? ' aria-current="step"' : ""}><span class="wl-n">${o ? MARK[o] : x.n}</span><span>${h(x.words)}</span></li>`; }).join("")
      : `<li class="wl-none">Setting up what the case starts from…</li>`;
    let doing = "";
    if (s.done) doing = `Finished: ${s.done}`;
    else if (!total) doing = "Getting ready";
    else if (now) {
      const step = s.steps.find((x) => x.n === now);
      const sp = s.spot && s.spot.step === now && s.spot.target ? `${VERB[s.spot.action] || s.spot.action || "at"} ${s.spot.target}` : step ? step.words : "";
      doing = `Step ${now} of ${total}${sp ? ` — ${sp}` : ""}`;
    }
    box.querySelector(".wl-now").textContent = doing;
    const r = box.querySelector(".wl-read");
    r.textContent = s.read ? `It saw: ${s.read}` : "";
    r.hidden = !s.read;
    const cur = box.querySelector(".wl-steps .is-now");
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: "nearest" });
  }

  // ── again ─────────────────────────────────────────────────────────────────
  const OUT = { ok: "done", failed: "failed", skipped: "skipped" };
  async function playAgain(run, title) {
    mode = "again";
    shell(title || "A finished test case", "Finished");
    box.querySelector(".wl-now").textContent = "Loading what the run saw…";
    let d;
    try {
      const r = await fetch(`/api/ui-trail?run=${encodeURIComponent(run)}`, { cache: "no-store" });
      d = await r.json();
      if (!r.ok) throw new Error(d.error || "not kept");
    } catch {
      box.querySelector(".wl-now").textContent = "The pictures of this run were not kept.";
      return;
    }
    if (mode !== "again") return;
    const pictures = (d.pictures || []).filter((p) => p.action !== "screenshot" || !/^map /.test(p.target || ""));
    again = { pictures, steps: d.steps || [], at: 0 };
    const words = (x) => String(x.words || x.title || x.text || x.step || "").replace(/_/g, " ");
    box.querySelector(".wl-steps").innerHTML = again.steps.length
      ? again.steps.map((x, i) => { const o = OUT[x.status] || (x.status === "passed" ? "done" : ""); return `<li class="${o ? `is-${o}` : ""}" data-step="${x.n || i + 1}"><span class="wl-n">${o ? MARK[o] : x.n || i + 1}</span><span>${h(words(x))}${x.detail ? `<small>${h(String(x.detail).slice(0, 160))}</small>` : ""}</span></li>`; }).join("")
      : `<li class="wl-none">No steps were kept.</li>`;
    const extra = box.querySelector(".wl-extra");
    extra.innerHTML =
      (pictures.length > 1 ? `<div class="wl-nav"><button type="button" class="gd-link" data-wl="prev">‹ Back</button><input type="range" min="0" max="${pictures.length - 1}" value="0" aria-label="Picture"><button type="button" class="gd-link" data-wl="next">Next ›</button></div>` : "") +
      (d.video ? `<video class="wl-video" controls preload="none" src="/api/ui-evidence?path=${encodeURIComponent(d.video)}"></video>` : "");
    const range = extra.querySelector("input[type=range]");
    if (range) range.addEventListener("input", () => show(Number(range.value)));
    if (!pictures.length) { box.querySelector(".wl-now").textContent = "No pictures were kept for this run."; return; }
    show(0);
  }
  function show(i) {
    if (!again || !box) return;
    again.at = Math.max(0, Math.min(again.pictures.length - 1, i));
    const p = again.pictures[again.at];
    const img = box.querySelector("#gd-watch-shot");
    img.src = `/api/ui-evidence?path=${encodeURIComponent(p.file)}`;
    img.alt = p.step ? `Step ${p.step}` : "The screen";
    img.hidden = false;
    const w = box.querySelector(".wl-wait"); if (w) w.hidden = true;
    const total = again.steps.length;
    box.querySelector(".wl-now").textContent = `Picture ${again.at + 1} of ${again.pictures.length}${p.step ? ` — step ${p.step}${total ? ` of ${total}` : ""}${p.action && p.action !== "screenshot" ? `, ${VERB[p.action] || p.action}` : ""}` : ""}`;
    box.querySelectorAll(".wl-steps li").forEach((li) => li.classList.toggle("is-now", Number(li.dataset.step) === p.step));
    const range = box.querySelector(".wl-extra input[type=range]"); if (range) range.value = String(again.at);
  }

  function onClick(e) {
    if (e.target === box) return close();
    const b = e.target.closest("[data-wl]");
    if (!b) return;
    if (b.dataset.wl === "close") close();
    else if (b.dataset.wl === "prev") show((again?.at ?? 0) - 1);
    else if (b.dataset.wl === "next") show((again?.at ?? 0) + 1);
  }

  window.spineWatch = {
    open,
    update,
    frame: setFrame,
    /** the run's conversation (guide.js chatHtml), under the steps of the live panel */
    chat(html) { if (mode !== "live" || !box) return; const x = box.querySelector(".wl-extra"); if (!x) return; x.innerHTML = html || ""; const ch = x.querySelector(".gd-chat"); if (ch) ch.scrollTop = ch.scrollHeight; },
    again: playAgain,
    close,
    /** the case the live view is showing (null when closed or replaying) */
    liveCase: () => (mode === "live" ? liveId : null),
    isOpen: () => !!mode,
  };
})();
