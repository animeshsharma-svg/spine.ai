/**
 * THE PRD TEST-CASE SHEET — what the PRD screen's Excel / CSV export holds, in one place, so the page and
 * scripts/prd-export.ts build exactly the same file (2 Dec: the a client sheet was checked by reading the xlsx back).
 *
 * The tester's sheet, columns in this order (Aanya, 12 Nov; PRD Ref added 2 Dec; Page, Component, User, Description 15 Dec):
 * TC ID | Module | Page | Component | User | Test Scenario | Test Case | Description | PRD Ref | Preconditions | Test Steps | Test Data | Expected Result | Priority | Type | Actual Result |
 * QA Comment — then a Coverage map tab (requirement → the cases that assert it, their types, a label made from
 * those types) and an Open questions tab.
 *
 * Every cell is whole text: nothing is cut, an object is "Key: value" lines (never "[object Object]"), and steps
 * are numbered once (a step that already starts "1." loses that number first). The server keeps cases the same
 * way (src/prd/caseText.ts); this is the last line of defence for a case saved before 2 Dec.
 *
 * window.spinePrdSheet = { build(cur) → { name, title, rows, columns, extra }, cellText, numberSteps }
 */
(function (root) {
  const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const keyLabel = (k) => {
    const s = String(k).replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim();
    return s ? s[0].toUpperCase() + s.slice(1) : String(k);
  };
  const lineText = (v) => cellText(v).replace(/\s+/g, " ").trim();
  const inlineObject = (o) =>
    Object.entries(o)
      .map(([k, x]) => {
        const val = isObj(x) ? inlineObject(x) : Array.isArray(x) ? x.map(lineText).filter(Boolean).join(", ") : lineText(x);
        return val ? `${keyLabel(k)}: ${val}` : "";
      })
      .filter(Boolean)
      .join("; ");
  /** Any value as whole, readable text (same rules as src/prd/caseText.ts cellText). */
  function cellText(v) {
    if (v === null || v === undefined) return "";
    if (typeof v === "string")
      return v
        .replace(/\r/g, "")
        .split("\n")
        .map((l) => l.replace(/[ \t\f\v ]+/g, " ").trim())
        .filter(Boolean)
        .join("\n");
    if (typeof v === "number" || typeof v === "boolean" || typeof v === "bigint") return String(v);
    if (Array.isArray(v)) return v.map((x) => (isObj(x) ? inlineObject(x) : cellText(x))).filter(Boolean).join("\n");
    if (isObj(v))
      return Object.entries(v)
        .map(([k, x]) => {
          const val = isObj(x) ? inlineObject(x) : Array.isArray(x) ? x.map((y) => (isObj(y) ? inlineObject(y) : lineText(y))).filter(Boolean).join("; ") : lineText(x);
          return val ? `${keyLabel(k)}: ${val}` : "";
        })
        .filter(Boolean)
        .join("\n");
    return String(v);
  }
  const LEADING_NUMBER = /^\s*(?:(?:step\s*)?\d{1,3}\s*[.):](?!\d)\s*)+/i;
  const stepText = (v) => lineText(v).replace(LEADING_NUMBER, "").trim();
  /** "1. a\n2. b" — numbered once, whatever the steps already carried. */
  function numberSteps(steps) {
    const list = Array.isArray(steps) ? steps : steps == null ? [] : [steps];
    return list.map(stepText).filter(Boolean).map((s, i) => `${i + 1}. ${s}`).join("\n");
  }

  const TYPE_CHIPS = { Positive: "mint", Negative: "pink", Boundary: "yellow", Edge: "yellow", Integration: "blue", Security: "pink", Performance: "yellow", Regression: "blue", "Bug-confirm": "pink", Observation: "grey" };
  const COVERAGE_CHIPS = { "Covered (has a negative/boundary)": "mint", "Covered (positive only)": "yellow", "NOT COVERED": "red", "Precondition / N/A": "grey" };
  /** "PRD ref: DM_008 · §6.2. [known-behaviour] …" — never the ref twice. */
  const qaCell = (c) => {
    const qa = cellText(c.qaComment);
    const ref = cellText(c.prdRef);
    return ref && !qa.includes(`PRD ref: ${ref}`) ? `PRD ref: ${ref}.${qa ? ` ${qa}` : ""}` : qa;
  };
  /** an older answer said "Covered" / "Partly covered" */
  const OLD_STATE = { Covered: "Covered (has a negative/boundary)", "Partly covered": "Covered (positive only)" };

  /** The sheet for the PRD on show: `cur` is GET /api/prd?id=… ({ prd, cases, coverage }). */
  function build(cur, { date = new Date() } = {}) {
    const prd = cur.prd;
    const rows = (cur.cases || []).filter((c) => c.keep !== false);
    const name = `spine-test-cases-prd-${String(prd.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)}-${date.toISOString().slice(0, 10)}`;
    const columns = [
      ["TC ID", (c) => c.id, 11, { center: true, bold: true }],
      // the team's columns (15 Dec): Module | Page | Component | User | Test Scenario | Description …, with the
      // case title, PRD Ref, Actual Result and QA Comment kept beside them
      ["Module", (c) => c.module || prd.module, 16, { center: true }],
      ["Page", (c) => c.page || "", 18, {}],
      ["Component", (c) => c.component || "", 20, {}],
      // who runs it; a case written before the column had only its side ("Vendor portal" → Vendor)
      ["User", (c) => c.user || (c.side ? (/vendor|supplier/i.test(c.side) ? "Vendor" : "Buyer") : ""), 11, { center: true }],
      ["Test Scenario", (c) => [c.scenarioId, c.scenarioTitle].filter(Boolean).join(" · "), 30, {}],
      ["Test Case", (c) => c.scenario, 40, { tint: true }],
      ["Description", (c) => c.description || "", 34, {}],
      ["PRD Ref", (c) => c.prdRef || "", 14, { center: true }],
      ["Preconditions", (c) => cellText(c.preconditions), 30, {}],
      ["Test Steps", (c) => numberSteps(c.steps), 52, {}],
      ["Test Data", (c) => cellText(c.testData), 26, {}],
      ["Expected Result", (c) => cellText(c.expected), 44, {}],
      ["Priority", (c) => c.priority, 9, { chips: { P0: "red", P1: "pink", P2: "yellow" }, list: ["P0", "P1", "P2"] }],
      ["Type", (c) => c.type, 13, { chips: TYPE_CHIPS, list: Object.keys(TYPE_CHIPS) }],
      ["Actual Result", (c) => (/^(pass|fail|stopped|not tested)/i.test(c.status || "") ? `${c.status}${c.why ? ` — ${cellText(c.why)}` : ""}` : ""), 30, {}],
      // a reviewer who knows the PRD maps every case back from here too (11 Dec)
      ["QA Comment", (c) => qaCell(c), 36, {}],
    ];
    // The label comes from the server (types of the cases that assert the rule); an older answer had only `negative`.
    const stateOf = (x) => OLD_STATE[x.state] || x.state || (x.cases.length ? (x.negative ? "Covered (has a negative/boundary)" : "Covered (positive only)") : "NOT COVERED");
    const mapRows = (cur.coverage || []).map((x) => ({
      section: x.rule.feature,
      rule: `${x.rule.id} · ${x.rule.text}`,
      kind: x.rule.kind,
      cases: (x.cases || []).join(", "),
      types: (x.types || []).join(" + "),
      state: stateOf(x),
      label: x.label || stateOf(x),
    }));
    const map = [
      ["PRD section", (r) => r.section, 28, {}],
      ["Requirement", (r) => r.rule, 70, {}],
      ["Kind", (r) => r.kind, 10, { center: true }],
      ["Case IDs", (r) => r.cases, 24, {}],
      ["Case types", (r) => r.types, 20, { center: true }],
      ["Coverage", (r) => r.state, 26, { chips: COVERAGE_CHIPS, list: [] }],
      ["Why", (r) => r.label, 40, {}],
    ];
    const oqRows = [
      ...(prd.openQuestions || []).map((q) => ({ kind: "Open question / untestable", text: q })),
      ...(prd.known || []).map((q) => ({ kind: "Known behaviour", text: q })),
    ];
    const oq = [["Kind", (r) => r.kind, 24, { center: true }], ["Item", (r) => r.text, 110, {}]];
    return {
      name,
      title: `Test cases · PRD ${prd.name}`,
      rows,
      columns,
      extra: [{ name: "Coverage map", rows: mapRows, columns: map }, { name: "Open questions", rows: oqRows, columns: oq }],
    };
  }

  root.spinePrdSheet = { build, cellText, numberSteps, stepText, qaCell };
})(typeof window !== "undefined" ? window : globalThis);
