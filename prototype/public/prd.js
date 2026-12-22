/**
 * PRD → TEST CASES — the "PRD" screen (Aanya, 10 Nov: "provide our chatbot the PRD … the agent makes
 * testcases out of the prd which covers all positive negative boundary regression cases, and gives user
 * the option to run all cases, or happy flow or selected cases").
 *
 * Left: drop a PRD (PDF, Word, Markdown, text) or paste it, name it, pick the client, press Write test
 * cases; under it, the PRDs read so far. Right: the PRD's rules and how many the cases cover, filter
 * chips (All · Positive · Negative · Boundary · Edge · Regression), the cases as the same cards the Test
 * cases tab shows, each with a tick, and Run all / Run positive / Run selected.
 *
 * Running hands the set to the Test cases tab (runCases.js, window.spineRunCases): the session screen
 * opens, the cases run one by one as turns, and every Pass/Fail waits for a person to approve it, as a
 * run's cases do. Results are kept with the set (key prd-…), so this screen shows them when reopened.
 */
(function () {
  const h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const ico = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const rich = (s) => h(s).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>");
  const TYPE_TONE = { Positive: "pos", Negative: "neg", Edge: "edge", Boundary: "bnd", Regression: "reg" };
  const FILTERS = [["all", "All"], ["Positive", "Positive"], ["Negative", "Negative"], ["Boundary", "Boundary"], ["Edge", "Edge"], ["Regression", "Regression"]];

  const S = { list: [], cur: null, busy: null, err: null, step: "start", choice: null, where: null, filter: "all", sel: new Set(), open: new Set(), rulesOpen: false, clients: [], pasting: false };
  const root = () => document.getElementById("prd-root");

  // ── data ──────────────────────────────────────────────────────────────────
  async function loadList() {
    try {
      const r = await fetch("/api/prd");
      const d = await r.json();
      S.list = Array.isArray(d.prds) ? d.prds : [];
    } catch {
      S.list = [];
    }
  }
  async function loadClients() {
    if (S.clients.length) return;
    try {
      const d = await (await fetch("/api/clients")).json();
      S.clients = (d.clients || []).map((c) => ({ id: c.id ?? c.companyId, name: c.name })).filter((c) => c.id && c.name);
      S.defaultClient = d.defaultClient;
    } catch {
      S.clients = [];
    }
  }
  async function openPrd(id) {
    S.err = null;
    S.sel.clear();
    S.open.clear();
    S.filter = "all";
    try {
      const r = await fetch(`/api/prd?id=${encodeURIComponent(id)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "could not open it");
      S.cur = d;
      S.step = "cases";
    } catch (e) {
      S.err = e.message;
    }
    paint();
  }
  const readFile = (f) =>
    new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result).split(",")[1] || "");
      fr.onerror = () => rej(new Error("the file could not be read"));
      fr.readAsDataURL(f);
    });
  async function write(file, text, name = "") {
    text = (text || "").trim();
    if (!file && text.length < 200) {
      S.err = "Paste at least a few paragraphs of the PRD, or upload the file.";
      return paint();
    }
    const client = S.clients.find((c) => String(c.id) === String(document.getElementById("client")?.value));
    S.busy = { what: file ? `Reading “${file.name}”` : "Reading the PRD", since: Date.now(), said: file ? `Here is the PRD: ${file.name}` : "Here is the PRD (pasted)" };
    S.err = null;
    S.pasting = false;
    paint();
    try {
      const body = { name: (name || S.named || "").trim(), companyId: client?.id, company: client?.name };
      if (file) {
        body.fileName = file.name;
        body.fileBase64 = await readFile(file);
      } else body.text = text;
      const r = await fetch("/api/prd", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok && !d.prd) throw new Error(d.error || "the cases could not be written");
      S.cur = d;
      S.err = d.error || null;
      S.step = "cases";
      S.typed = "";
      S.named = "";
      S.sel.clear();
      S.open.clear();
      S.filter = "all";
      await loadList();
    } catch (e) {
      S.err = e.message;
    }
    S.busy = null;
    paint();
  }
  async function again() {
    if (!S.cur) return;
    S.busy = { what: "Writing the cases again", since: Date.now() };
    paint();
    try {
      const r = await fetch("/api/prd", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: S.cur.prd.id, again: true }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "the cases could not be written again");
      S.cur = d;
      S.sel.clear();
      await loadList();
    } catch (e) {
      S.err = e.message;
    }
    S.busy = null;
    paint();
  }
  async function forget() {
    if (!S.cur || !confirm(`Forget “${S.cur.prd.name}” and its test cases?`)) return;
    await fetch(`/api/prd?id=${encodeURIComponent(S.cur.prd.id)}`, { method: "DELETE" }).catch(() => {});
    S.cur = null;
    await loadList();
    paint();
  }

  // ── the tester's review: reject (with why), undo, add their own ──────────
  // Kept with the set (PUT /api/run-cases); "Write again" then leaves the rejected ones out, keeps the added ones
  // and writes reworded ones their way (src/learn/caseFeedback.ts). The newest set is read first, so a result the
  // Test cases tab saved meanwhile is never overwritten.
  const REASONS = ["Wrong", "Not needed", "Duplicate"];
  async function review(change) {
    S.err = "";
    try {
      const r = await fetch(`/api/prd?id=${encodeURIComponent(S.cur.prd.id)}`, { cache: "no-store" });
      const d = await r.json();
      if (!r.ok || !Array.isArray(d.cases)) throw new Error(d.error || "the cases could not be read");
      change(d.cases);
      const put = await fetch("/api/run-cases", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ key: d.prd.key, cases: d.cases }) });
      if (!put.ok) throw new Error("the change could not be saved");
      S.cur = { ...S.cur, ...d, cases: d.cases };
    } catch (e) {
      S.err = `Not saved: ${e.message}. Reload and try again.`;
    }
    S.rejecting = null;
    paint();
  }
  const byId = (cases, id) => cases.find((c) => c.id === id);
  function reject(id, reason) {
    return review((cases) => {
      const c = byId(cases, id);
      if (!c) return;
      if (c.origin === "tester") cases.splice(cases.indexOf(c), 1); // their own case: just gone
      else Object.assign(c, { rejected: { reason, at: new Date().toISOString() }, keep: false });
    });
  }
  function unreject(id) {
    return review((cases) => {
      const c = byId(cases, id);
      if (c) { delete c.rejected; c.keep = true; }
    });
  }
  function addCase(f) {
    return review((cases) => {
      const mine = cases.filter((c) => c.origin === "tester").length;
      cases.push({
        id: `TC-99.${String(mine + 1).padStart(2, "0")}`, module: S.cur.prd.module || "", feature: "", scenario: f.title, expected: f.expected,
        steps: f.steps, preconditions: f.before, testData: "", priority: f.priority, type: f.type, layer: "UI",
        sourceStep: "added by the tester", status: "Suggested", automated: "", scenarioId: "TS-99", scenarioTitle: "Cases you added",
        origin: "tester", addedId: `add-${Date.now().toString(36)}`, keep: true,
      });
      S.adding = false;
    });
  }
  function addForm() {
    return (
      `<li class="prd-add"><form id="prd-add-form">` +
      `<label><span>Test case</span><input name="title" required maxlength="200" placeholder="What the tester does and what it proves"></label>` +
      `<label><span>Before</span><input name="before" maxlength="400" placeholder="What must already exist (optional)"></label>` +
      `<label><span>Steps</span><textarea name="steps" rows="4" placeholder="One step per line"></textarea></label>` +
      `<label><span>Expected</span><textarea name="expected" rows="2" required placeholder="What the app must do"></textarea></label>` +
      `<div class="prd-add-row"><label><span>Type</span><select name="type">${Object.keys(KIND).map((k) => `<option>${k}</option>`).join("")}</select></label>` +
      `<label><span>Priority</span><select name="priority"><option>P0</option><option selected>P1</option><option>P2</option></select></label>` +
      `<span class="home-spacer"></span><button type="button" class="prd-ghost" data-act="add-cancel">Cancel</button><button type="submit" class="prd-btn primary">Add the case</button></div>` +
      `</form></li>`
    );
  }

  // ── running ───────────────────────────────────────────────────────────────
  /** The set as the Test cases tab keeps one; the tab runs it, reviews it and saves its results under the same key. */
  function setFor() {
    const d = S.cur;
    return {
      key: d.prd.key,
      savedAt: d.savedAt || "",
      cases: d.cases.map((c) => ({ ...c, keep: c.keep !== false, unconfirmed: /\(to confirm\)/i.test(c.expected || "") })),
      note: d.prd.note || "",
      ask: `PRD: ${d.prd.name}`,
      source: null,
    };
  }
  function run(idx) {
    const ss = window.spineSession;
    const rc = window.spineRunCases;
    if (!ss || !rc) return alert("The session screen is not loaded yet — try again in a moment.");
    // A run still open in this tab: usually a real one, sometimes a stale one whose end never
    // arrived (the server restarted under it). Offer to stop it rather than refuse (12 Nov).
    if (ss.open) {
      if (!confirm("A run is still going in this tab. Stop it and run the PRD's cases instead?")) return;
      ss.stopNow?.();
    }
    if (!idx.length) return;
    if (!ss.on) {
      ss.begin({ text: `Test cases from the PRD “${S.cur.prd.name}”`, mode: "ui", kind: "prd" });
      ss.idle();
    }
    const set = rc.show(setFor());
    location.hash = ss.id ? `#/session/${encodeURIComponent(ss.id)}` : "#/run";
    setTimeout(() => {
      const show = document.getElementById("ss-show-right");
      if (show && !show.hidden) show.click();
      document.querySelector('.ss-tab[data-tab="cases"]')?.click();
      rc.enqueue(set, idx);
    }, 150);
  }

  // ── the screen ────────────────────────────────────────────────────────────
  // Home's own shape (home.css): a centred head, one card to act in, a recent list. Then, with a PRD open:
  // the stat tiles (which are the kind filters), the cases, and a bar that asks what to run — and where.
  const isSug = (c) => !c.rejected && /^suggested$/i.test(c.status || "");
  function state(c) {
    if (/^pass/i.test(c.status || "")) return "pass";
    if (/^fail/i.test(c.status || "")) return "fail";
    if (/not tested|not reached|not run|stopped/i.test(c.status || "")) return "warn";
    return "todo";
  }
  const when = (s) => (s ? new Date(s).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const KIND = { Positive: ["Positive", "pos"], Negative: ["Negative", "neg"], Boundary: ["Boundary", "bnd"], Edge: ["Edge", "edge"], Integration: ["Integration", "int"], Security: ["Security", "sec"], Performance: ["Performance", "perf"], Regression: ["Regression", "reg"], "Bug-confirm": ["Bug-confirm", "bug"], Observation: ["Observation", "obs"] };
  const search = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`;
  const targetWords = () => {
    const name = document.getElementById("ctx-client-name")?.textContent?.trim() || "Client";
    const env = document.getElementById("ctx-env-name")?.textContent?.trim() || "UAT";
    return `${name} · ${env}`;
  };

  let tick = 0;
  function paint() {
    const el = root();
    if (!el) return;
    const typed = el.querySelector("[name=text]")?.value ?? S.typed ?? "";
    const named = el.querySelector("[name=name]")?.value ?? S.named ?? "";
    el.innerHTML = S.cur && !S.busy ? opened() : landing();
    const t = el.querySelector("[name=text]");
    if (t) t.value = typed;
    const n = el.querySelector("[name=name]");
    if (n) n.value = named;
    clearInterval(tick);
    if (S.busy) tick = setInterval(() => { const b = el.querySelector(".prd-progress"); if (b) b.outerHTML = progress(); }, 2000);
    wire(el);
  }

  // ── landing: head, the card, recent PRDs ─────────────────────────────────
  function landing() {
    return (
      `<div class="prd-col">` +
      `<header class="prd-head"><span class="prd-mark" aria-hidden="true">${ico("file-text")}</span>` +
      `<h1>Turn a PRD into test cases</h1>` +
      `<p>Drop the document. spine.ai reads its rules, writes the cases, and runs the ones you choose.</p>` +
      `<ol class="home-steps"><li><span class="hs-n">01</span>Reads every rule</li><li><span class="hs-n">02</span>Writes positive, negative, boundary and regression cases</li><li><span class="hs-n">03</span>Runs what you pick, with proof</li></ol>` +
      `</header>` +
      (S.busy ? progress() : askCard()) +
      (S.err && !S.busy ? `<p class="prd-msg bad">${h(S.err)}</p>` : "") +
      recent() +
      `</div>`
    );
  }

  function askCard() {
    const ready = !!S.file || (S.typed || "").trim().length >= 200;
    return (
      `<section class="prd-ask${S.over ? " over" : ""}" id="prd-ask">` +
      (S.pasting
        ? `<textarea name="text" rows="9" placeholder="Paste the PRD's text here — the whole document, headings and all."></textarea>`
        : `<label class="prd-drop${S.file ? " has" : ""}" id="prd-drop"><input type="file" id="prd-file" accept=".pdf,.docx,.doc,.rtf,.md,.txt,.html" hidden>` +
          (S.file
            ? `<span class="prd-fileico">${ico("file-text")}</span><b>${h(S.file.name)}</b><span>${Math.round(S.file.size / 1024)} KB · click to pick another</span>`
            : `<span class="prd-fileico">${ico("upload")}</span><b>Drop a PRD here</b><span>or <u>choose a file</u> · PDF, Word, Markdown or text</span>`) +
          `</label>`) +
      `<div class="prd-ask-foot">` +
      `<button type="button" class="prd-ghost" id="prd-paste">${S.pasting ? `${ico("upload")}Use a file instead` : "Paste text instead"}</button>` +
      (S.pasting ? `<input type="text" name="name" class="prd-name" placeholder="Name it" maxlength="120">` : "") +
      `<span class="home-spacer"></span>` +
      `<span class="prd-target" title="The client and environment the cases will be written for">${ico("globe")}${h(targetWords())}</span>` +
      `<button type="button" class="prd-start" id="prd-go"${ready ? "" : " disabled"}>Write test cases <span class="home-start-arr">→</span></button>` +
      `</div></section>`
    );
  }

  function progress() {
    const s = Math.round((Date.now() - (S.busy?.since ?? Date.now())) / 1000);
    const stage = s < 25 ? 0 : s < 60 ? 1 : 2;
    const steps = ["Reading the rules", "Planning the scenarios", "Writing each scenario's cases"];
    // why each part takes time (Aanya, 15 Dec: "a valid reason of what's happening and why it's taking time")
    const WHY = [
      "The AI reads the whole PRD and pulls out every rule it states — a longer PRD takes longer.",
      "It groups the rules into scenarios and checks that no rule is left without one.",
      "Each scenario's cases are written and checked against its rules — the longest part.",
    ];
    return (
      `<section class="prd-ask prd-progress" role="status" data-busy-own>` +
      `<div class="prd-prog-head"><span class="prd-spin" aria-hidden="true"></span><b>${h(S.busy?.what ?? "Working")}</b><span class="prd-count">${s}s</span></div>` +
      `<ol class="prd-prog-steps">${steps.map((t, i) => `<li class="${i < stage ? "done" : i === stage ? "now" : ""}"><span class="hs-n">${i < stage ? "✓" : `0${i + 1}`}</span>${t}</li>`).join("")}</ol>` +
      `<p class="prd-why">${h(s > 180 ? "Taking longer than usual: the PRD is long or the AI model is slow right now. It is still working — nothing is lost." : WHY[stage])}</p>` +
      `<p class="prd-hint">Usually one to three minutes. Nothing runs until you say so.</p>` +
      `</section>`
    );
  }

  // ── the PRDs already turned into cases: one card each (Aanya, 15 Dec: "make the UI better for the already
  //    made test cases"). The client, a clean name, what it covers, cases · rules · how much has run, and a find box.
  function recent() {
    if (!S.list.length) return "";
    return (
      `<section class="prd-lib" aria-label="Your test cases">` +
      `<div class="prd-lib-head"><h2>Your test cases <span class="prd-lib-n">${S.list.length} PRD${S.list.length === 1 ? "" : "s"}</span></h2>` +
      (S.list.length > 3 ? `<input type="search" id="prd-lib-q" class="prd-lib-q" placeholder="Find a PRD, client or module" value="${h(S.libQ || "")}" aria-label="Find a PRD, client or module">` : "") +
      `</div><div id="prd-lib-body">${libBody()}</div></section>`
    );
  }
  function libBody() {
    const words = (S.libQ || "").toLowerCase().split(/\s+/).filter(Boolean);
    const list = S.list.filter((p) => !words.length || words.every((w) => `${p.name} ${p.company} ${p.module}`.toLowerCase().includes(w)));
    return list.length ? `<div class="prd-lib-grid">${list.map(prdCard).join("")}</div>` : `<p class="prd-lib-none">No PRD matches “${h(S.libQ)}”.</p>`;
  }
  function prdCard(p) {
    const brain = /\(prd-brain compare\)/i.test(p.name || "");
    const name = String(p.name || "Untitled PRD").replace(/\s*-\s*requirements only\s*\(prd-brain compare\)\s*/i, "").replace(/_/g, " ").trim();
    const cases = Number(p.cases) || 0;
    const ran = Math.min(Number(p.ran) || 0, cases);
    const pct = cases ? Math.round((100 * ran) / cases) : 0;
    const status = !cases ? `<span class="tag-v tag-warn">No cases yet</span>` : ran ? `<span class="tag-v tag-ok">${ran} of ${cases} run</span>` : `<span class="tag-v tag-grey">Not run yet</span>`;
    const initials = String(p.company || "?").split(/\s+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    const asking = S.delAsk === p.id;
    return (
      `<div class="prd-card${asking ? " asking" : ""}">` +
      `<button type="button" class="prd-card-main" data-open="${h(p.id)}">` +
      `<span class="prd-card-top"><span class="prd-card-av" aria-hidden="true">${h(initials)}</span><span class="prd-card-co">${h(p.company || "No client")}</span><span class="prd-card-when">${h(when(p.updatedAt))}</span></span>` +
      `<span class="prd-card-title">${h(name)}</span>` +
      (brain ? `<span class="prd-card-badge" title="Written from the requirements only, to compare with the PRD brain">Brain compare</span>` : "") +
      `<span class="prd-card-mod">${h(p.module || "")}</span>` +
      `<span class="prd-card-stats"><span><b>${cases}</b> cases</span><span><b>${Number(p.rules) || 0}</b> rules</span>${status}</span>` +
      `<span class="prd-card-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>` +
      `</button>` +
      `<span class="prd-card-foot">` +
      (asking
        ? `<span class="prd-card-ask">Delete “${h(name)}” and its ${cases} case${cases === 1 ? "" : "s"} for good?</span><button type="button" class="prd-card-del yes" data-del-yes="${h(p.id)}">${ico("trash")}Delete</button><button type="button" class="prd-card-btn" data-del-no>Keep it</button>`
        : `<button type="button" class="prd-card-open" data-open="${h(p.id)}">${cases ? "Open the cases" : "Open"} ${ico("arrow-right")}</button><button type="button" class="prd-card-del" data-del="${h(p.id)}" aria-label="Delete ${h(name)}" title="Delete this PRD and its cases">${ico("trash")}Delete</button>`) +
      `</span>` +
      `</div>`
    );
  }
  function bindLib(el) {
    const body = el.querySelector("#prd-lib-body") || el;
    body.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => openPrd(b.dataset.open)));
    const redraw = () => { const into = root().querySelector("#prd-lib-body"); if (into) { into.innerHTML = libBody(); bindLib(into.parentElement); } };
    // Delete asks once on the card itself; "Delete" again removes the PRD and its cases (DELETE /api/prd)
    body.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { S.delAsk = b.dataset.del; redraw(); root().querySelector(`[data-del-yes="${CSS.escape(S.delAsk)}"]`)?.focus(); }));
    body.querySelectorAll("[data-del-no]").forEach((b) => b.addEventListener("click", () => { S.delAsk = null; redraw(); }));
    body.querySelectorAll("[data-del-yes]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.dataset.delYes;
      b.disabled = true; b.textContent = "Deleting…";
      const r = await fetch(`/api/prd?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
      S.delAsk = null;
      if (r?.ok) S.list = S.list.filter((x) => x.id !== id);
      else alert("That PRD could not be deleted. Reload the page and try again.");
      if (!S.list.length) return paint(); // the whole section goes when nothing is left
      const n = root().querySelector(".prd-lib-n"); if (n) n.textContent = `${S.list.length} PRD${S.list.length === 1 ? "" : "s"}`;
      redraw();
    }));
  }

  // ── a PRD open: tiles, cases, the run bar ────────────────────────────────
  function opened() {
    const d = S.cur;
    const cases = d.cases;
    let cov = d.coverage || [];
    // process rules (how to test: deploys, logins, test data, Remarks) are not requirements to cover (2 Dec)
    const covAll = cov;
    cov = cov.filter((x) => x.state !== "Precondition / N/A");
    const covered = cov.filter((x) => x.cases.length).length;
    const pct = cov.length ? Math.round((covered / cov.length) * 100) : 0;
    const rejected = cases.filter((c) => c.rejected).length;
    const kinds = Object.keys(KIND).map((k) => [k, cases.filter((c) => c.type === k && !c.rejected).length]).filter(([, n]) => n);
    const tally = { pass: 0, fail: 0, warn: 0, todo: 0 };
    for (const c of cases) tally[state(c)]++;
    const ran = tally.pass + tally.fail + tally.warn;
    const words = (S.q || "").toLowerCase().split(/\s+/).filter(Boolean);
    const shown = cases
      .map((c, i) => i)
      .filter((i) => S.filter === "all" || cases[i].type === S.filter)
      .filter((i) => !words.length || words.every((w) => `${cases[i].id} ${cases[i].scenario} ${cases[i].expected} ${(cases[i].steps || []).join(" ")} ${cases[i].sourceStep}`.toLowerCase().includes(w)));
    const groups = [];
    for (const i of shown) {
      const c = cases[i];
      let g = groups.find((x) => x.id === (c.scenarioId || ""));
      if (!g) groups.push((g = { id: c.scenarioId || "", title: c.scenarioTitle || "", idx: [] }));
      g.idx.push(i);
    }
    const n = S.sel.size;
    const sug = cases.filter(isSug).length;
    const happy = cases.filter((c) => c.type === "Positive" && isSug(c)).length;
    const tile = (key, label, value, extra = "", tone = "") =>
      `<button type="button" class="prd-tile${tone ? ` t-${tone}` : ""}${S.filter === key ? " on" : ""}" data-f="${key}" aria-pressed="${S.filter === key}"><span class="prd-tile-l">${label}</span><span class="prd-tile-v">${value}</span>${extra}</button>`;

    return (
      `<div class="prd-col wide">` +
      `<header class="prd-top">` +
      `<button type="button" class="prd-ghost" data-act="home">${ico("arrow-left")}Another PRD</button>` +
      `<div class="prd-top-main"><h2>${h(d.prd.name)}</h2><span class="hr-meta">${ico("globe")}<span>${h([d.prd.module, d.prd.company, d.prd.fileName].filter(Boolean).join(" · "))} · read ${h(when(d.prd.createdAt))}</span></span></div>` +
      `<span class="home-spacer"></span>` +
      `<button type="button" class="prd-ghost" data-act="again" title="Write the cases again — cases you have run keep their result">${ico("rotate-cw")}Write again</button>` +
      `<button type="button" class="prd-ghost" data-act="forget">Forget</button>` +
      `</header>` +
      (d.prd.summary ? `<p class="prd-summary">${h(d.prd.summary)}</p>` : "") +
      (S.err ? `<p class="prd-msg bad">${h(S.err)}</p>` : "") +
      `<section class="prd-tiles" aria-label="What was written" style="--n:${kinds.length}">` +
      tile("all", "Test cases", cases.length - rejected, rejected ? `<span class="prd-tile-s"><i>${rejected} rejected</i></span>` : ran ? `<span class="prd-tile-s">${tally.pass ? `<i class="ok">${tally.pass} passed</i>` : ""}${tally.fail ? `<i class="bad">${tally.fail} failed</i>` : ""}${tally.todo ? `<i>${tally.todo} to run</i>` : ""}</span>` : `<span class="prd-tile-s">none run yet</span>`) +
      `<div class="prd-tile prd-tile-cov"><span class="prd-tile-l">Rules covered</span><span class="prd-tile-v">${covered}<small>/${cov.length}</small></span><span class="prd-cov-bar"><i style="width:${pct}%"></i></span><button type="button" class="prd-link" data-act="rules" aria-expanded="${S.rulesOpen}">${S.rulesOpen ? "Hide the coverage map" : "Coverage map"}</button></div>` +
      kinds.map(([k, c]) => tile(k, KIND[k][0], c, "", KIND[k][1])).join("") +
      `</section>` +
      ((d.prd.openQuestions || []).length || (d.prd.known || []).length
        ? `<section class="prd-oq"><button type="button" class="prd-link" data-act="oq" aria-expanded="${S.oqOpen}">${ico("info")}${(d.prd.openQuestions || []).length ? `${plural((d.prd.openQuestions || []).length, "open question")}` : ""}${(d.prd.openQuestions || []).length && (d.prd.known || []).length ? " · " : ""}${(d.prd.known || []).length ? `${plural((d.prd.known || []).length, "known item")}` : ""} — not turned into cases${S.oqOpen ? " (hide)" : ""}</button>` +
          (S.oqOpen
            ? `${(d.prd.openQuestions || []).length ? `<h4>Open questions / untestable</h4><ul>${(d.prd.openQuestions || []).map((q) => `<li>${h(q)}</li>`).join("")}</ul>` : ""}${(d.prd.known || []).length ? `<h4>Known behaviour the PRD flags</h4><ul>${(d.prd.known || []).map((q) => `<li>${h(q)}</li>`).join("")}</ul>` : ""}`
            : "") +
          `</section>`
        : "") +
      (S.rulesOpen
        ? `<section class="prd-rules">${d.prd.features
            .map(
              (f) =>
                `<h4>${h(f.title)}</h4><ul>${f.rules
                  .map((r) => {
                    const c = covAll.find((x) => x.rule.id === r.id);
                    const k = c?.cases.length || 0;
                    const old = { Covered: "Covered (has a negative/boundary)", "Partly covered": "Covered (positive only)" };
                    const state = old[c?.state] || c?.state || (k ? (c.negative ? "Covered (has a negative/boundary)" : "Covered (positive only)") : "NOT COVERED");
                    const cls = state === "Covered (has a negative/boundary)" ? "ok" : state === "Covered (positive only)" ? "part" : state === "Precondition / N/A" ? "na" : "gap";
                    const what = state === "Precondition / N/A" ? "precondition · n/a" : k ? `${h(c.cases.slice(0, 4).join(", "))}${c.cases.length > 4 ? ` +${c.cases.length - 4}` : ""} · ${h((c.types || []).join(" + "))}${state === "Covered (positive only)" ? " · positive only" : ""}` : "no case";
                    return `<li class="${cls}"><code>${h(r.id)}</code>${h(r.text)}<span title="${h(c?.label || "")}">${what}</span></li>`;
                  })
                  .join("")}</ul>`,
            )
            .join("")}</section>`
        : "") +
      (d.prd.note ? `<p class="prd-msg">${h(d.prd.note)}</p>` : "") +
      `<section class="prd-card">` +
      `<div class="prd-toolbar">` +
      `<label class="prd-search">${search}<input type="search" id="prd-q" placeholder="Search the cases" value="${h(S.q || "")}"></label>` +
      `<span class="prd-count">${n ? `${n} ticked` : `${shown.length} shown`}</span>` +
      `<button type="button" class="prd-link" data-act="tickall">Tick all</button><button type="button" class="prd-link" data-act="untick"${n ? "" : " disabled"}>Untick</button>` +
      `<span class="home-spacer"></span>` +
      `<button type="button" class="prd-link" data-act="add"${S.adding ? " disabled" : ""} title="Write a case the platform missed — Write again keeps it">${ico("plus")}Add a case</button>` +
      `<button type="button" class="prd-link" data-x="xlsx">${ico("download")}Excel</button><button type="button" class="prd-link" data-x="csv">${ico("download")}CSV</button>` +
      `</div>` +
      `<ol class="prd-list">` +
      (S.adding ? addForm() : "") +
      (groups.map((g) => `<li class="prd-group"><span class="prd-gid">${h(g.id)}</span><b>${h(g.title)}</b><span class="prd-count">${g.idx.length}</span></li>${g.idx.map((i) => row(cases[i], i)).join("")}`).join("") || `<li class="prd-empty">No case matches.</li>`) +
      `</ol></section>` +
      `<div class="prd-bar${S.step === "where" ? " where" : ""}">` +
      (S.step === "where"
        ? whereRow()
        : `<div class="prd-bar-row"><div class="prd-bar-ask"><b>Want to run them?</b><span>Each case runs as its own session, and every result waits for your approval.</span></div>` +
          `<button type="button" class="prd-btn" data-choose="happy"${happy ? "" : " disabled"}>${ico("play")}Positive <span class="prd-count">${happy}</span></button>` +
          `<button type="button" class="prd-btn" data-choose="all"${sug ? "" : " disabled"}>${ico("play")}All <span class="prd-count">${sug}</span></button>` +
          `<button type="button" class="prd-btn primary" data-choose="sel"${n ? "" : " disabled"}>${ico("play")}${n ? `Run ${n} ticked` : "Run ticked"}</button></div>`) +
      `</div>` +
      `</div>`
    );
  }

  function row(c, i) {
    const st = state(c);
    const opened = S.open.has(i);
    const rules = (c.sourceStep || "").match(/\bR\d+\b/g) || [];
    const [label, tone] = KIND[c.type] || [c.type, "none"];
    return (
      `<li class="prd-case${opened ? " open" : ""}${S.sel.has(i) ? " sel" : ""}${c.rejected ? " rejected" : ""}${c.origin === "tester" ? " mine" : ""}">` +
      `<div class="prd-row"><input type="checkbox" class="prd-pick" data-sel="${i}"${S.sel.has(i) ? " checked" : ""} aria-label="Tick ${h(c.id)}">` +
      `<button type="button" class="prd-title" data-more="${i}" aria-expanded="${opened}"><span>${rich(c.scenario)}</span><small><code>${h(c.id)}</code> ${rich(c.expected)}</small></button>` +
      `<span class="tag-v t-${tone}">${h(label)}</span>` +
      (c.rejected
        ? `<span class="prd-rej">Rejected${c.rejected.reason ? ` · ${h(c.rejected.reason)}` : ""}</span><button type="button" class="prd-link" data-unreject="${h(c.id)}">Undo</button></div>`
        : `${c.origin === "tester" ? `<span class="prd-mine" title="You wrote this case; Write again keeps it">Yours</span>` : ""}<span class="prd-st s-${st}" title="${h(st === "todo" ? "Not run yet" : c.status)}"><i></i>${h(st === "todo" ? "Not run" : c.status.replace(/ at step.*/i, ""))}</span></div>`) +
      (c.qaComment && /^(?:Needs:[^.]*\.\s*)?\[(BUG-CONFIRM|KNOWN[ -]BEHAVIOU?R)\]/i.test(c.qaComment) && !opened ? `<p class="prd-qa-tag">${h(c.qaComment.slice(0, 140))}${c.qaComment.length > 140 ? "…" : ""}</p>` : "") +
      (opened
        ? `<div class="prd-body">` +
          (c.preconditions ? `<p><b>Before</b> ${h(c.preconditions)}</p>` : "") +
          (c.steps?.length ? `<ol>${c.steps.map((s) => `<li>${rich(s)}</li>`).join("")}</ol>` : "") +
          (c.testData ? `<p><b>Data</b> ${h(c.testData)}</p>` : "") +
          `<p><b>Expected</b> ${rich(c.expected)}</p>` +
          (c.why && st !== "todo" ? `<p><b>Actual</b> ${h(c.why)} — ${h(c.status)}</p>` : "") +
          (rules.length ? `<p><b>From the PRD</b> ${rules.map((r) => `<code>${h(r)}</code>`).join(" ")}</p>` : "") +
          (c.qaComment ? `<p class="prd-qa"><b>QA comment</b> ${h(c.qaComment)}</p>` : "") +
          `<p class="prd-body-acts">${c.runId ? `<a class="prd-link" href="#/session/${encodeURIComponent(c.runId)}">See the run</a>` : ""}${c.rejected ? "" : `<button type="button" class="prd-link" data-run-one="${i}">${ico("play")}Run just this one</button>`}` +
          (c.rejected
            ? ""
            : S.rejecting === c.id
              ? `<span class="prd-why-rej">${c.origin === "tester" ? `<button type="button" class="prd-link danger" data-reject="${h(c.id)}" data-why="">Remove my case</button>` : `Why? ${REASONS.map((r) => `<button type="button" class="prd-chip" data-reject="${h(c.id)}" data-why="${h(r)}">${h(r)}</button>`).join("")}`}<button type="button" class="prd-link" data-act="rej-cancel">Cancel</button></span>`
              : `<button type="button" class="prd-link danger" data-ask-reject="${h(c.id)}">${c.origin === "tester" ? "Remove" : "Reject"}</button>`) +
          `</p>` +
          `</div>`
        : "") +
      `</li>`
    );
  }

  function whereRow() {
    const curId = String(S.where?.clientId ?? document.getElementById("client")?.value ?? S.defaultClient ?? "");
    const env = S.where?.env ?? (document.getElementById("env")?.value === "custom" ? "custom" : "uat");
    const url = S.where?.url ?? document.getElementById("env-custom")?.value ?? "";
    const clients = S.clients.map((c) => `<option value="${h(c.id)}"${String(c.id) === curId ? " selected" : ""}>${h(c.name)}</option>`).join("");
    return (
      `<div class="prd-bar-row"><div class="prd-bar-ask"><b>${h(S.choice.label)} — where?</b><span>The run signs in there; the top bar follows.</span></div>` +
      `<label class="prd-field"><span>Client</span><select id="prd-client">${clients || `<option value="">Client</option>`}</select></label>` +
      `<label class="prd-field"><span>Environment</span><select id="prd-env"><option value="uat"${env === "uat" ? " selected" : ""}>UAT</option><option value="custom"${env === "custom" ? " selected" : ""}>Custom URL…</option></select></label>` +
      `<label class="prd-field prd-field-url" id="prd-url-field"${env === "custom" ? "" : " hidden"}><span>Base URL</span><input type="url" id="prd-url" placeholder="https://…" value="${h(url)}"></label>` +
      `<button type="button" class="prd-ghost" data-act="back">Back</button>` +
      `<button type="button" class="prd-btn primary" data-act="go">${ico("play")}Run ${plural(S.choice.idx.length, "case")}</button></div>`
    );
  }

  /** The top bar's client and environment follow what was answered here. */
  function setTarget(clientId, env, url) {
    const sel = document.getElementById("client");
    if (sel && clientId && sel.value !== String(clientId)) {
      sel.value = String(clientId);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const envSel = document.getElementById("env");
    const box = document.getElementById("env-custom");
    if (!envSel) return;
    const want = env === "custom" && url ? "custom" : "uat";
    if (envSel.value !== want) {
      envSel.value = want;
      envSel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    if (want === "custom" && box) {
      box.value = url;
      for (const ev of ["input", "change", "blur"]) box.dispatchEvent(new Event(ev, { bubbles: true }));
    }
  }

  function wire(el) {
    const file = el.querySelector("#prd-file");
    file?.addEventListener("change", () => {
      S.file = file.files?.[0] || null;
      paint();
    });
    const ask = el.querySelector("#prd-ask");
    ask?.addEventListener("dragover", (e) => {
      if (!e.dataTransfer?.types?.includes("Files")) return;
      e.preventDefault();
      ask.classList.add("over");
    });
    ask?.addEventListener("dragleave", () => ask.classList.remove("over"));
    ask?.addEventListener("drop", (e) => {
      const f = e.dataTransfer?.files?.[0];
      if (!f) return;
      e.preventDefault();
      S.file = f;
      S.pasting = false;
      paint();
    });
    el.querySelector("#prd-paste")?.addEventListener("click", () => {
      S.pasting = !S.pasting;
      if (S.pasting) S.file = null;
      paint();
      root().querySelector("[name=text]")?.focus();
    });
    el.querySelector("[name=text]")?.addEventListener("input", (e) => {
      S.typed = e.target.value;
      const go = root().querySelector("#prd-go");
      if (go) go.disabled = S.typed.trim().length < 200;
    });
    el.querySelector("[name=name]")?.addEventListener("input", (e) => (S.named = e.target.value));
    el.querySelector("#prd-go")?.addEventListener("click", () => write(S.file, S.typed || "", S.named || ""));
    el.querySelectorAll("[data-open]:not(#prd-lib-body [data-open])").forEach((b) => b.addEventListener("click", () => openPrd(b.dataset.open)));
    const lib = el.querySelector("#prd-lib-body"); if (lib) bindLib(lib.parentElement);
    // finding a PRD repaints the cards only, so the box keeps its focus
    el.querySelector("#prd-lib-q")?.addEventListener("input", (e) => {
      S.libQ = e.target.value;
      const body = root().querySelector("#prd-lib-body");
      if (body) { body.innerHTML = libBody(); bindLib(body.parentElement); }
    });
    if (!S.cur) return;
    const cases = S.cur.cases;
    const shownIdx = () => [...el.querySelectorAll("[data-sel]")].map((cb) => Number(cb.dataset.sel));
    el.querySelector('[data-act="home"]')?.addEventListener("click", () => {
      S.cur = null;
      S.step = "start";
      S.err = null;
      paint();
    });
    el.querySelectorAll(".prd-tiles [data-f]").forEach((b) => b.addEventListener("click", () => ((S.filter = S.filter === b.dataset.f && b.dataset.f !== "all" ? "all" : b.dataset.f), paint())));
    el.querySelector("#prd-q")?.addEventListener("input", (e) => {
      S.q = e.target.value;
      clearTimeout(S.qT);
      S.qT = setTimeout(() => {
        const at = e.target.selectionStart;
        paint();
        const q = root().querySelector("#prd-q");
        q?.focus();
        try {
          q?.setSelectionRange(at, at);
        } catch {
          /* fine */
        }
      }, 250);
    });
    el.querySelector('[data-act="rules"]')?.addEventListener("click", () => ((S.rulesOpen = !S.rulesOpen), paint()));
    el.querySelector('[data-act="oq"]')?.addEventListener("click", () => ((S.oqOpen = !S.oqOpen), paint()));
    el.querySelector('[data-act="tickall"]')?.addEventListener("click", () => (shownIdx().forEach((i) => S.sel.add(i)), paint()));
    el.querySelector('[data-act="untick"]')?.addEventListener("click", () => (S.sel.clear(), paint()));
    el.querySelectorAll("[data-sel]").forEach((cb) =>
      cb.addEventListener("change", () => {
        const i = Number(cb.dataset.sel);
        cb.checked ? S.sel.add(i) : S.sel.delete(i);
        paint();
      }),
    );
    el.querySelectorAll("[data-more]").forEach((b) =>
      b.addEventListener("click", () => {
        const i = Number(b.dataset.more);
        S.open.has(i) ? S.open.delete(i) : S.open.add(i);
        paint();
      }),
    );
    el.querySelector('[data-act="add"]')?.addEventListener("click", () => ((S.adding = true), paint(), root().querySelector("#prd-add-form [name=title]")?.focus()));
    el.querySelector('[data-act="add-cancel"]')?.addEventListener("click", () => ((S.adding = false), paint()));
    el.querySelector("#prd-add-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const v = (k) => String(f.get(k) || "").trim();
      if (!v("title") || !v("expected")) return;
      addCase({ title: v("title"), before: v("before"), steps: v("steps").split(/\n/).map((x) => x.replace(/^\s*\d+[.)]\s*/, "").trim()).filter(Boolean), expected: v("expected"), type: v("type") || "Positive", priority: v("priority") || "P1" });
    });
    el.querySelectorAll("[data-ask-reject]").forEach((b) => b.addEventListener("click", () => ((S.rejecting = b.dataset.askReject), paint())));
    el.querySelector('[data-act="rej-cancel"]')?.addEventListener("click", () => ((S.rejecting = null), paint()));
    el.querySelectorAll("[data-reject]").forEach((b) => b.addEventListener("click", () => reject(b.dataset.reject, b.dataset.why || "")));
    el.querySelectorAll("[data-unreject]").forEach((b) => b.addEventListener("click", () => unreject(b.dataset.unreject)));
    el.querySelectorAll("[data-run-one]").forEach((b) =>
      b.addEventListener("click", () => {
        const i = Number(b.dataset.runOne);
        S.choice = { idx: [i], label: `Run ${cases[i].id}` };
        S.step = "where";
        paint();
      }),
    );
    el.querySelectorAll("[data-choose]").forEach((b) =>
      b.addEventListener("click", () => {
        const which = b.dataset.choose;
        const idx = which === "sel" ? [...S.sel].filter((i) => !cases[i]?.rejected).sort((a, b2) => a - b2) : cases.map((c, i) => ((which === "happy" ? c.type === "Positive" : true) && isSug(c) ? i : -1)).filter((i) => i >= 0);
        S.choice = { idx, label: which === "all" ? `Run all ${idx.length}` : which === "happy" ? `Run the positive cases (${idx.length})` : `Run the ${idx.length} ticked` };
        S.step = "where";
        paint();
      }),
    );
    el.querySelector("#prd-env")?.addEventListener("change", (e) => {
      S.where = { ...(S.where || {}), env: e.target.value };
      const f = el.querySelector("#prd-url-field");
      if (f) f.hidden = e.target.value !== "custom";
      if (e.target.value === "custom") el.querySelector("#prd-url")?.focus();
    });
    el.querySelector("#prd-client")?.addEventListener("change", (e) => (S.where = { ...(S.where || {}), clientId: e.target.value }));
    el.querySelector("#prd-url")?.addEventListener("input", (e) => (S.where = { ...(S.where || {}), url: e.target.value.trim() }));
    el.querySelector('[data-act="back"]')?.addEventListener("click", () => ((S.step = "cases"), paint()));
    el.querySelector('[data-act="go"]')?.addEventListener("click", () => {
      const clientId = el.querySelector("#prd-client")?.value;
      const env = el.querySelector("#prd-env")?.value;
      const url = (el.querySelector("#prd-url")?.value || "").trim().replace(/\/$/, "");
      if (env === "custom" && !/^https?:\/\//i.test(url)) return alert("Type the full URL, starting with https://");
      setTarget(clientId, env, url);
      run(S.choice.idx);
    });
    el.querySelectorAll("[data-x]").forEach((b) =>
      b.addEventListener("click", () => {
        const rc = window.spineRunCases;
        // The sheet itself lives in prdSheet.js (shared with scripts/prd-export.ts): whole cells, steps numbered
        // once, PRD Ref, coverage labels from the cases' types (2 Dec).
        const { name, title, rows, columns: COLS, extra } = window.spinePrdSheet.build({ ...S.cur, cases });
        if (b.dataset.x === "xlsx" && window.spineBugExport?.xlsx) window.spineBugExport.xlsx(rows, { name, sheet: "Test cases", columns: COLS, summary: rc?.summary, title, extra });
        else {
          const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
          const text = [COLS.map(([k]) => cell(k)).join(","), ...rows.map((r) => COLS.map(([, get]) => cell(get(r))).join(","))].join("\r\n");
          const url = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }));
          const a = Object.assign(document.createElement("a"), { href: url, download: `${name}.csv` });
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
        }
      }),
    );
    el.querySelector('[data-act="again"]')?.addEventListener("click", again);
    el.querySelector('[data-act="forget"]')?.addEventListener("click", forget);
  }

  // ── on arrival ────────────────────────────────────────────────────────────
  let shownOnce = false;
  async function arrive() {
    if (!/^#\/?prd\b/.test(location.hash)) return;
    if (!shownOnce) {
      shownOnce = true;
      await Promise.all([loadList(), loadClients()]);
    } else await loadList();
    // Results arrive while the cases run in the session screen: reread the open PRD on return.
    if (S.cur) await openPrd(S.cur.prd.id);
    else paint();
  }
  window.addEventListener("hashchange", arrive);
  document.addEventListener("DOMContentLoaded", arrive);
  if (document.readyState !== "loading") arrive();
})();
