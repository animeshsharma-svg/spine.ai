/**
 * "How I'm going to test it" — the running case's written steps and the agent's own plan, side by side, on the Test
 * sheets run screen, with "Correct the steps" (21 Dec 2026, Aanya: "while you test a scenario i should see the test
 * steps … so that if it's the wrong way i can correct you … gimme a button along with the test steps to correct them").
 * Server: /api/sheets/live (plan, written), POST /api/sheets/correct (src/routes/stepCorrections.ts).
 * It lives in its own box under the run panels, so the page's own refreshes never wipe what is being typed.
 */
(() => {
  const q = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const P = { live: null, edit: false, draft: "", note: "", saving: false, msg: "", shape: "" };

  function box() {
    if (!location.hash.startsWith("#/sheets")) return null;
    let el = q("#plan-card");
    const anchor = q("#sht-run") || q(".sht-actions");
    if (!anchor) return null;
    if (!el) { el = document.createElement("section"); el.id = "plan-card"; el.className = "plan-card"; }
    if (el.previousElementSibling !== anchor) anchor.after(el);
    return el;
  }

  // 22 Dec ("keep ticking the steps u have done"): the agent starts each sentence with its plan step ("[3] …"),
  // so steps before the one it is on are done; at the end, everything up to its last step is done
  function ticked(plan, L) {
    const at = Number(L.planAt) || 0;
    return `<ol class="plan-ticks">${plan.map((s, i) => {
      const n = i + 1;
      const st = !at ? "" : n < at || (L.planEnd && n <= at) ? "done" : n === at && !L.planEnd ? "now" : "";
      return `<li class="${st}">${st === "done" ? `<span class="plan-tick">✓</span>` : st === "now" ? `<span class="plan-spin"></span>` : ""}${esc(s)}</li>`;
    }).join("")}</ol>`;
  }

  function html(L) {
    const written = L.written || [], plan = L.plan || [];
    const list = (a) => `<ol>${a.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`;
    if (P.edit) return `
      <div class="plan-head"><b>Correct the steps of ${esc(L.caseId)}</b><span class="plan-sub">One step per line. They replace the sheet's steps, so every later run uses them.</span></div>
      <div class="plan-cols">
        <div><h4>Right steps</h4><textarea id="plan-draft" rows="${Math.max(6, P.draft.split("\n").length + 1)}">${esc(P.draft)}</textarea></div>
        <div><h4>What was wrong? <span class="plan-sub">(it remembers this for this client)</span></h4><textarea id="plan-note" rows="4" placeholder="e.g. The vendor acknowledges the PO from the PO list's ⋮ menu, not from inside the PO.">${esc(P.note)}</textarea>
          ${plan.length ? `<h4 style="margin-top:12px">Its plan was</h4>${list(plan)}` : ""}</div>
      </div>
      <div class="plan-foot"><button class="plan-btn primary" id="plan-save-restart" ${P.saving ? "disabled" : ""}>Save and restart this case</button><button class="plan-btn" id="plan-save" ${P.saving ? "disabled" : ""}>Save for next time</button><button class="plan-btn ghost" id="plan-cancel">Cancel</button><span class="plan-msg">${esc(P.msg)}</span></div>`;
    return `
      <div class="plan-head"><b>How I'm testing ${esc(L.caseId)}</b><span class="plan-sub">${L.restarting ? "Starting again with your steps…" : "Check the plan. If it's the wrong way, correct it — the case starts again your way."}</span>
        <button class="plan-btn" id="plan-correct">Correct the steps</button></div>
      <div class="plan-cols">
        <div><h4>Steps in the sheet</h4>${written.length ? list(written) : `<p class="plan-sub">No written steps.</p>`}</div>
        <div><h4>My plan${plan.length && L.planAt ? ` <span class="plan-count">${L.planEnd ? Math.min(L.planAt, plan.length) : Math.max(0, L.planAt - 1)} of ${plan.length} done</span>` : ""}</h4>${plan.length ? ticked(plan, L) : `<p class="plan-wait"><span class="plan-spin"></span>Writing the plan — it shows here before the first click.</p>`}</div>
      </div>${P.msg ? `<div class="plan-foot"><span class="plan-msg ok">${esc(P.msg)}</span></div>` : ""}`;
  }

  function paint() {
    const L = P.live;
    const el = box();
    if (!el) return;
    const show = L && L.runId && L.caseId && ((L.written || []).length || (L.plan || []).length || P.edit);
    el.hidden = !show;
    if (!show) return;
    // repaint only when something changed, and never while the tester is typing
    const shape = JSON.stringify([L.caseId, L.written, L.plan, L.planAt, L.planEnd, L.restarting, P.edit, P.msg, P.saving]);
    if (shape === P.shape && el.innerHTML) return;
    if (P.edit && el.contains(document.activeElement) && el.innerHTML) return;
    P.shape = shape;
    el.innerHTML = html(L);
    wire(L);
  }

  async function save(L, restart) {
    const steps = P.draft.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!steps.length) { P.msg = "Write at least one step."; P.shape = ""; paint(); return; }
    P.saving = true; P.msg = "Saving…"; P.shape = ""; paint();
    const r = await fetch("/api/sheets/correct", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sheet: L.sheet, caseId: L.caseId, companyId: L.companyId, steps, note: P.note, restart }) }).then((x) => x.json()).catch(() => ({ ok: false, error: "The server did not answer." }));
    P.saving = false;
    if (!r.ok) { P.msg = r.error || "Not saved."; P.shape = ""; paint(); return; }
    P.edit = false; P.note = ""; P.draft = "";
    P.msg = restart ? (r.restarted ? "Saved. The case is starting again with your steps." : "Saved. The case had already finished — your steps are used next time it runs.") : "Saved. Your steps are used next time this case runs.";
    P.shape = ""; paint();
    setTimeout(() => { P.msg = ""; P.shape = ""; paint(); }, 8000);
  }

  function wire(L) {
    q("#plan-correct")?.addEventListener("click", () => { P.edit = true; P.draft = (L.written || []).join("\n"); P.note = ""; P.msg = ""; P.shape = ""; paint(); q("#plan-draft")?.focus(); });
    q("#plan-draft")?.addEventListener("input", (e) => (P.draft = e.target.value));
    q("#plan-note")?.addEventListener("input", (e) => (P.note = e.target.value));
    q("#plan-cancel")?.addEventListener("click", () => { P.edit = false; P.msg = ""; P.shape = ""; paint(); });
    q("#plan-save")?.addEventListener("click", () => save(L, false));
    q("#plan-save-restart")?.addEventListener("click", () => save(L, true));
  }

  setInterval(async () => {
    if (!location.hash.startsWith("#/sheets")) return;
    const L = await fetch("/api/sheets/live", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
    if (!L) return;
    // a new case started while the tester was not editing: forget the old one's message
    if (P.live && L.caseId !== P.live.caseId && !P.edit) P.msg = "";
    if (!P.edit || (P.live && L.caseId === P.live.caseId)) P.live = { ...L, frame: undefined, side: undefined };
    paint();
  }, 2000);
})();
