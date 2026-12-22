/**
 * BUSY: a spinner + what is happening + why it takes that long, wherever something runs
 * (Aanya, 15 Dec 2026: "whenever anything is running, be it regression suite or test cases making,
 * execution, anything… show a loading spinner and a valid reason of what's happening and why it's taking time").
 *
 * Three parts, all here so every screen says it the same way:
 *  - Busy.explain(text)  → { what, why }: a run's own progress line ("step 3/9 — publish event",
 *    "logging in (visible)", "waiting for your answer"…) turned into plain words plus the reason it is slow.
 *  - Busy.html({what, why, since}) → the inline card a screen puts where it waits (regression run view, PRD…).
 *  - The pill, bottom-left on every page: what the server is doing right now (the browser slot and any
 *    regression / test-sheet run, from /api/argus?lite=1) and any slow request this page is waiting on.
 *    It steps aside while a screen already shows its own card (.busy on screen), so nothing is said twice.
 *
 * Loaded before app.js (index.html) so its fetch wrapper sees every request.
 */
(function () {
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const clock = (ms) => {
    const s = Math.max(0, Math.round(ms / 1000));
    return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  };

  // ── why a STEP is slow, by what the step does ─────────────────────────────
  const STEP_WHY = [
    [/close.?event|wait.?for.?end|end.?time/i, "The event has to reach its end time before Procol lets it close — the run waits for the clock, not for you."],
    [/publish/i, "Procol checks every field, saves the event and sends the invites — one save can take 20–40 s on UAT."],
    [/invite|vendor|participant/i, "Procol looks up the vendors mapped to the template and product, then adds them one by one."],
    [/bid|quote|surrogate|supplier|vendor.?portal/i, "A real vendor signs in on the supplier portal (their own login code) and fills the quote line by line."],
    [/award|po\b|purchase.?order|approve|approval|workflow/i, "Procol runs the approval workflow and writes the document — the server takes its time on these."],
    [/upload|attach|file/i, "The file is sent to Procol and checked before the page moves on."],
    [/login|sign.?in|otp/i, "The login code is read from the UAT database, then Procol's login page loads — about a minute on UAT."],
    [/create|new.?event|rfq|form|fill|line.?item|item/i, "Each field waits for Procol's page to finish loading before the next one is typed."],
    [/open|go.?to|navigate|screen|page|tab/i, "Procol's page is loading; the run waits until it is ready rather than clicking too early."],
    [/check|verify|read|assert|expect/i, "The run reads what the screen (and the database) now says, to judge the result."],
    [/do.?on.?screen|explore|figure|work.?out/i, "No saved step for this part — the AI looks at the screen and works out each click (5–15 s a move)."],
  ];
  const stepWhy = (words) => (STEP_WHY.find(([re]) => re.test(words)) || [0, "Each step waits for Procol's page to finish before the next click — UAT is slow, so steps take 5–30 s."])[1];

  // ── the phases every run goes through, in the words the runs use ──────────
  const PHASES = [
    // the session screen's own words first, so "Going on with your answer" is not read as "waiting for your answer"
    [/going on with your answer|carrying on|continuing/i, () => ({ what: "Carrying on", why: "Picking up where it stopped, with your answer — the next step starts in a few seconds." })],
    [/your turn in the browser|hand back/i, () => ({ what: "Your turn in the browser", why: "The run is paused while you use the browser. Press Hand back when you're done." })],
    [/done with its steps|tell me what to do next/i, () => ({ what: "Done — waiting for you", why: "Nothing is running. The browser stays open on this screen for your next instruction." })],
    [/stopping|writing up|writing the report/i, () => ({ what: "Wrapping up", why: "Saving what the run got to and writing the report — a few seconds." })],
    [/finishing/i, () => ({ what: "Finishing", why: "Last checks and the report — a few seconds." })],
    // 22 Dec: the agent engine's own wait (sheets.js run panel), not the old compiler's "turning the case into steps"
    [/agent is getting ready/i, () => ({ what: "Getting ready", why: "The agent looks up the records it needs and signs in, then shows its plan in the box below. The picture appears with the first page, usually in 1–2 minutes." })],
    [/^thinking/i, () => ({ what: "Thinking", why: "The AI reads your message and decides whether to answer or run it — a few seconds." })],
    [/against the api/i, () => ({ what: "Calling Procol's API", why: "Each call goes to Procol's UAT server and waits for its answer — about a second each, more for creates." })],
    [/running \d+ steps? in the browser/i, () => ({ what: "Running in the browser", why: "The browser signs in to Procol first (about a minute), then goes step by step." })],
    [/waiting for your answer|your answer|asks? you|question/i, () => ({ what: "Waiting for your answer", why: "The run can't guess this part. It carries on the moment you answer." })],
    [/starting the browser|opening the browser|launch/i, () => ({ what: "Opening the browser", why: "Chromium starts and loads Procol — usually 10–20 s." })],
    [/logging in|signing in|sign in|login/i, () => ({ what: "Signing in to Procol", why: "The login code comes from the UAT database, then Procol's login page loads — about a minute, longer when UAT is slow." })],
    [/compil|turning .* into|working out the steps|writing the steps|reading the case/i, () => ({ what: "Turning the case into browser steps", why: "The AI reads the case and writes each click — 20–60 s the first time. Saved after, so the next run starts at once." })],
    [/model|budget|not answering/i, () => ({ what: "Waiting for the AI model", why: "The model is busy or over its limit. Cases with saved steps keep going; the rest run as soon as it answers." })],
    [/vpn|cannot be reached|network|site is back/i, () => ({ what: "Waiting for the test site", why: "Procol's UAT can't be reached (is the VPN on?). Nothing is marked failed while it waits." })],
    [/queued|waiting for the browser|in line|behind/i, () => ({ what: "Waiting for the browser", why: "Only one browser runs at a time, so two runs don't fight over the same account. It starts when the other one ends." })],
  ];

  /** A run's progress line → what is happening + why it takes long. */
  function explain(text) {
    const t = String(text ?? "").trim();
    if (!t) return { what: "Working", why: "Getting ready — this part usually takes a few seconds." };
    // "step 3/9 — publish event ✓" (uiFlowRunner), "Step 3 of 9: Publish the event" (session), "3/9 publish_event"
    const m = t.match(/step\s+(\d+)\s*(?:\/|of)\s*(\d+)\s*(?:—|:|-)?\s*(.*)$/i) || t.match(/^(\d+)\/(\d+)\s+(\S+.*)$/);
    if (m) {
      const words = m[3].replace(/_/g, " ").replace(/\s*[✓✗]\s*$/, "").trim();
      return { what: `Step ${m[1]} of ${m[2]}${words ? `: ${words[0].toUpperCase()}${words.slice(1)}` : ""}`, why: stepWhy(words) };
    }
    const s1 = t.match(/^step\s+(\d+)\s*(?:—|:|-)\s*(.*)$/i);
    if (s1) return { what: `Step ${s1[1]}: ${s1[2]}`, why: stepWhy(s1[2]) };
    for (const [re, fn] of PHASES) if (re.test(t)) return { ...fn(), raw: t };
    return { what: t[0].toUpperCase() + t.slice(1), why: stepWhy(t) };
  }

  /** The inline card: spinner, what, why, and a clock when `since` is given. */
  function html(o) {
    const e = o.what && o.why ? o : { ...explain(o.text ?? o.what), ...o };
    return (
      `<div class="busy${o.small ? " busy-s" : ""}" role="status" aria-live="polite">` +
      `<span class="busy-spin" aria-hidden="true"></span>` +
      `<div class="busy-t"><b>${h(e.what)}</b>${e.why ? `<small>${h(e.why)}</small>` : ""}</div>` +
      (o.since ? `<span class="busy-clock" data-busy-since="${Number(o.since)}">${clock(Date.now() - o.since)}</span>` : "") +
      `</div>`
    );
  }

  // one clock for every card on the page
  setInterval(() => {
    document.querySelectorAll("[data-busy-since]").forEach((n) => { n.textContent = clock(Date.now() - Number(n.dataset.busySince)); });
  }, 1000);

  // ── slow requests this page waits on ──────────────────────────────────────
  // Only the ones that do real work (AI, the browser, Procol). Shown after 1.2 s, so quick answers never flash.
  const SLOW = [
    [/^\/api\/prd\b/, "POST", "Writing test cases from the PRD", "The AI reads every rule, plans the scenarios, then writes each case — usually 1–3 minutes for a full PRD."],
    [/^\/api\/sheets\/understand/, "", "Reading the test cases", "The AI reads each case and maps it to steps the platform can run — a few seconds a case."],
    [/^\/api\/sheets\/(upload|add)/, "", "Reading the sheet", "Every row is read and checked against the cases already saved."],
    [/^\/api\/home\/upload/, "", "Reading the file", "The file is read and turned into test cases — about 10–40 s, longer for big sheets."],
    [/^\/api\/home\/job\/run/, "", "Starting the run", "The cases are being lined up and the browser is being started."],
    [/^\/api\/regression\/rebuild/, "", "Rebuilding the regression suite", "Every saved case is read again and grouped by module — about half a minute."],
    [/^\/api\/regression\/run/, "", "Starting the regression run", "Lining up the cases; the first one then signs in to Procol."],
    [/^\/api\/screens\/(walk|newcase|case|combos)/, "", "Reading Procol's screens", "The browser opens each screen and the AI notes what can be done there — 10–30 s a screen."],
    [/^\/api\/build\b/, "", "Building the test cases", "The AI turns the flow into cases one feature at a time — under a minute usually."],
    [/^\/api\/run-cases/, "", "Running the cases", "Each case signs in and runs its steps on Procol; UAT is slow, so a case takes 1–4 minutes."],
    [/^\/api\/crosscheck\/start/, "", "Starting the cross-check", "The browser opens the same records the API read, to compare them."],
    [/^\/api\/template-check\/run/, "", "Checking the template", "Each field of the template is filled and saved on Procol to see what it accepts."],
    [/^\/api\/flow\/(prs|vendors)/, "", "Reading Procol's database", "Looking up the open PRs and the vendors mapped to them — a few seconds over the VPN."],
    [/^\/api\/(catalogue|features)\b/, "", "Loading the client's features", "Reading what this client has switched on — first load can take 10 s."],
    [/^\/api\/cases\/search/, "", "Finding matching cases", "Comparing what you typed with every saved case."],
    [/^\/api\/session\/reply/, "POST", "Working out what you asked", "The AI reads your message and decides whether to answer or run it — a few seconds."],
    [/^\/api\/live\/say/, "POST", "Working out the steps", "The AI turns your words into clicks on the screen that's open — a few seconds."],
    [/^\/api\/journeys\b/, "POST", "Building the journey", "The AI plans each screen of the journey and the values it needs."],
  ];
  const pending = new Map(); // id → { what, why, since }
  let seq = 0;
  const realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    let path = "";
    let method = String(init?.method || (input && input.method) || "GET").toUpperCase();
    try { path = new URL(typeof input === "string" ? input : input.url, location.href).pathname; } catch {}
    const rule = SLOW.find(([re, m]) => re.test(path) && (!m || m === method));
    if (!rule) return realFetch(input, init);
    const id = ++seq;
    const t = setTimeout(() => { pending.set(id, { what: rule[2], why: rule[3], since: Date.now() - 1200 }); paint(); }, 1200);
    const done = () => { clearTimeout(t); if (pending.delete(id)) paint(); };
    return realFetch(input, init).then((r) => { done(); return r; }, (e) => { done(); throw e; });
  };

  /** For work a screen does itself (no single request): Busy.start("key", what, why) … Busy.stop("key"). */
  function start(key, what, why) { pending.set(`k:${key}`, { what, why: why ?? explain(what).why, since: pending.get(`k:${key}`)?.since ?? Date.now() }); paint(); }
  function stop(key) { if (pending.delete(`k:${key}`)) paint(); }

  // ── what the server is doing: the browser slot + regression / sheet runs ──
  let server = null; // { what, why, since, extra }
  let lastSheets = [];
  const subs = new Set();
  async function poll() {
    if (document.hidden) return;
    try {
      const j = await realFetch("/api/argus?lite=1", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
      const live = j?.live || {};
      const run = live.running;
      lastSheets = Array.isArray(live.sheets) ? live.sheets : [];
      if (run) {
        const e = explain(run.progress || "starting the browser");
        const who = String(run.label || "").replace(/\s+/g, " ").slice(0, 80);
        let why = e.why;
        if (live.alert === "quiet" && !/answer/i.test(e.what)) why = `${live.alertText} Procol may be stuck on this screen — open the run to look.`;
        server = { what: e.what, why, since: run.since, who, waiting: live.waiting || [] };
      } else if (lastSheets.length) {
        // a regression / sheet run between cases: the next case is being turned into steps
        const s = lastSheets[0];
        server = { what: `Regression run — preparing case ${Math.min(s.done + 1, s.total)} of ${s.total}`, why: "The agent signs in, looks up what the case needs and shows its plan, then works through it — the plan ticks off on the Test sheets page.", since: Date.now() - (s.minutes || 0) * 60_000, who: s.sheet };
      } else server = null;
      if (server && lastSheets.length && run) server.who = `${lastSheets[0].sheet} · ${lastSheets[0].done}/${lastSheets[0].total} cases done`;
    } catch {
      /* server restarting: keep the last word */
    }
    subs.forEach((f) => { try { f(server, lastSheets); } catch {} });
    paint();
  }
  /** A screen that wants the server's state (regression run view): Busy.onServer(fn) → fn(server|null, sheets). */
  function onServer(fn) { subs.add(fn); fn(server, lastSheets); return () => subs.delete(fn); }

  // ── the pill ──────────────────────────────────────────────────────────────
  let pill = null;
  // the × hides it until what it says changes — kept across pages and reloads (17 Dec: it came back on every page)
  let hiddenFor = (() => { try { return sessionStorage.getItem("busy.hiddenFor") || ""; } catch { return ""; } })();
  /**
   * <div data-busy-live data-fallback="Turning the case into steps"></div> anywhere: filled with what the server's
   * run is doing now and why (or the fallback while no browser is held yet — the AI compiles before the browser opens).
   */
  function fillLive() {
    document.querySelectorAll("[data-busy-live]").forEach((n) => {
      const fb = n.dataset.fallback;
      const o = server ? { what: server.what, why: server.why, since: server.since, small: n.hasAttribute("data-small") } : fb ? { ...explain(fb), small: n.hasAttribute("data-small") } : null;
      const next = o ? html(o) : "";
      const sig = next.replace(/data-busy-since="\d+">[^<]*</, "");
      if (n.dataset.sig !== sig) { n.dataset.sig = sig; n.innerHTML = next; }
    });
  }
  function paint() {
    if (!document.body) return;
    fillLive();
    const mine = [...pending.values()].sort((a, b) => b.since - a.since)[0];
    const show = mine || server;
    const key = show ? show.what : "";
    // a screen already shows its own card: don't say it twice
    // …and a page that shows the run's question (Sessions' card, the regression ask, a session's ask) already says "waiting";
    // Home shows each step's progress in its own words: the toast would describe another step (15 Dec demo)
    const own = /^#\/home|^#?$/.test(location.hash) || [...document.querySelectorAll(".busy, [data-busy-own], .rg-ask, .sht-ask, .gd-ask")].some((n) => !n.closest(".busy-pill") && !n.hidden && n.offsetParent !== null);
    if (!show || own || key === hiddenFor) { if (pill) pill.hidden = true; return; }
    if (!pill) {
      pill = document.createElement("div");
      pill.className = "busy-pill";
      pill.addEventListener("click", (e) => { if (e.target.closest(".busy-x")) { hiddenFor = pill.dataset.key || ""; try { sessionStorage.setItem("busy.hiddenFor", hiddenFor); } catch {} pill.hidden = true; } });
      document.body.appendChild(pill);
    }
    pill.dataset.key = key;
    pill.hidden = false;
    const extra = !mine && server?.who ? `<span class="busy-who">${h(server.who)}${server.waiting?.length ? ` · ${server.waiting.length} more waiting` : ""}</span>` : "";
    const next = html(show) + extra + `<button type="button" class="busy-x" aria-label="Hide until it changes" title="Hide until it changes">×</button>`;
    // rewritten only when the words change (the clock ticks on its own), so the observer below stays quiet
    const sig = next.replace(/data-busy-since="\d+">[^<]*</, "");
    if (pill.dataset.sig !== sig) { pill.dataset.sig = sig; pill.innerHTML = next; }
  }
  // a screen drawing or removing its own card changes whether the pill should show
  const mo = new MutationObserver((list) => {
    // the pill itself and the ticking clocks are not news
    if (list.every((m) => (pill && pill.contains(m.target)) || m.target.closest?.("[data-busy-since]") || m.target.parentElement?.closest?.("[data-busy-since]"))) return;
    clearTimeout(mo.t);
    mo.t = setTimeout(paint, 150);
  });
  function boot() {
    mo.observe(document.body, { childList: true, subtree: true });
    poll();
    setInterval(poll, 4000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) poll(); });
    window.addEventListener("hashchange", () => setTimeout(paint, 200));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  window.Busy = { explain, html, start, stop, onServer, clock };
})();
