/**
 * "Take control" on the agent's live pictures (typed case, sheet run, whole-sheet run) — 21 Dec 2026, Aanya:
 * "give take control button here as well". The server side is /api/agent/control + /api/agent/input
 * (src/claude/claudeCase.ts): taking control pauses the agent before its next browser step; clicks, double-clicks,
 * the wheel and the keyboard on the picture go into the agent's real Chrome; "Hand back" lets it carry on.
 * Kept out of sheets.js / singleCase.js: it finds the live pictures and adds itself (they repaint often).
 */
(function () {
  const st = { live: null, held: false, pane: null, busy: false };
  const BOXES = ".sht-live, .sht-campshot";
  const post = (path, body) => fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .then((r) => r.json().catch(() => ({}))).catch((e) => ({ ok: false, error: e.message }));
  const paneOf = (img) => (/side/.test(img.id || "") || img.classList.contains("sht-frame-side") ? "side" : undefined);
  const isLiveImg = (el) => el && el.tagName === "IMG" && el.closest(BOXES);

  function bar() {
    const b = document.createElement("div");
    b.className = "ac-bar";
    b.innerHTML = st.held
      ? `<button type="button" class="btn primary ac-hand">Hand back</button><button type="button" class="btn ac-reload">Reload page</button><span class="ac-note">You have the browser — click, scroll and type on the picture. The agent waits.</span>`
      : `<button type="button" class="btn ac-take">Take control</button><span class="ac-note">Pauses the agent before its next browser step so you can do it yourself.</span>`;
    return b;
  }
  function paint() {
    document.querySelectorAll(BOXES).forEach((box) => {
      const has = box.querySelector("img");
      let b = box.querySelector(":scope > .ac-bar");
      if (!st.live || !has) { b?.remove(); box.classList.remove("ac-held"); return; }
      const want = st.held ? "held" : "free";
      if (!b || b.dataset.s !== want) { b?.remove(); b = bar(); b.dataset.s = want; box.prepend(b); }
      box.classList.toggle("ac-held", st.held);
    });
  }
  async function poll() {
    const r = await fetch("/api/agent/control", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    if (r) { st.live = r.live; st.held = !!r.held; }
    paint();
  }
  setInterval(poll, 1500);
  poll();
  new MutationObserver(() => { if (st.live) paint(); }).observe(document.body, { childList: true, subtree: true });

  document.addEventListener("click", async (e) => {
    const t = e.target;
    if (t.closest?.(".ac-take")) { if (st.busy) return; st.busy = true; const r = await post("/api/agent/control", { held: true }); st.busy = false; if (r.ok === false) alert(r.error || "Could not take control."); return poll(); }
    if (t.closest?.(".ac-hand")) { await post("/api/agent/control", { held: false }); return poll(); }
    if (t.closest?.(".ac-reload")) { await post("/api/agent/input", { events: [{ t: "nav", to: "reload", pane: st.pane }] }); return; }
    if (st.held && isLiveImg(t)) {
      e.preventDefault();
      const r = t.getBoundingClientRect();
      st.pane = paneOf(t);
      post("/api/agent/input", { events: [{ t: "click", pane: st.pane, fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height, count: Math.min(3, e.detail || 1) }] });
    }
  });
  let wheel = null;
  document.addEventListener("wheel", (e) => {
    if (!st.held || !isLiveImg(e.target)) return;
    e.preventDefault();
    const r = e.target.getBoundingClientRect();
    const pane = paneOf(e.target);
    if (!wheel) { wheel = { pane, fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height, dx: 0, dy: 0 }; setTimeout(() => { const w = wheel; wheel = null; post("/api/agent/input", { events: [{ t: "wheel", ...w }] }); }, 120); }
    wheel.dx += e.deltaX; wheel.dy += e.deltaY;
  }, { passive: false });
  let typed = "", typeTimer = null;
  const flush = () => { if (typed) post("/api/agent/input", { events: [{ t: "type", text: typed, pane: st.pane }] }); typed = ""; };
  document.addEventListener("keydown", (e) => {
    if (!st.held) return;
    const a = document.activeElement;
    if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable)) return;
    e.preventDefault();
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { typed += e.key; clearTimeout(typeTimer); typeTimer = setTimeout(flush, 150); return; }
    if (["Shift", "Control", "Meta", "Alt"].includes(e.key)) return;
    flush();
    const mods = [e.ctrlKey && "Control", e.metaKey && "Meta", e.altKey && "Alt", e.shiftKey && e.key.length > 1 && "Shift"].filter(Boolean);
    post("/api/agent/input", { events: [{ t: "key", key: [...mods, e.key].join("+"), pane: st.pane }] });
  });
})();
