# Writing cases from a PRD (the senior-QA method)

Aanya's brief, 12 Nov 2026, plus her plain-words rule of 10 Nov. `brain/lessons.md` adds to this and wins where they differ.

## Steps
1. **Rules.** Read the PRD into numbered rules R1, R2… — one testable statement each, in the PRD's meaning but plain words.
   Note what the PRD forbids or limits (constraints), what it leaves open (→ open questions) and anything known to be
   broken or "current behaviour" (→ Bug-confirm).
2. **Scenarios.** Group rules into scenarios. Walk this list for every feature so nothing is skipped:
   happy flow · lifecycle (create → edit → submit → approve → close, and back) · negative and boundary (empty, max,
   zero, decimals, wrong type, duplicates) · data integrity (rename vs deactivate vs delete vs merge; what happens to
   records that already use it) · timing and races (two people at once, double submit, expiry) · permissions (who can,
   who can't, who sees) · integration (ERP, email, PDF, Excel, API) · configuration (setting on / off, and switching it
   back) · non-functional, only when measurable.
3. **Cases.** 1–4 dense cases per scenario, not many thin ones.
4. **Self-review** of the whole set before handing over (below).

## What every case must do
- **Prove, don't confirm.** The expected result is a concrete consequence you can see ("the PO total shows ₹1,180"),
  never "works as expected" or "the rule is applied".
- **Self-contained.** Its own preconditions and data; it doesn't need another case to have run.
- **Contrast in one case.** When something changes and something else must stay, both sides are in the same case
  ("line 1 changes to 90; line 2 stays 100").
- **All surfaces in one case.** If a value shows on the detail page, the list, the PDF, the Excel export, the email or
  the API, one case checks them all.
- **Concrete data** (numbers, names, dates) or a clear `<PLACEHOLDER>`.
- **Objective.** Anything that can't be measured gets a method and a threshold, or the type Observation.
- **Respect the PRD.** Never a case that assumes something the PRD forbids; if a case can't run because of a constraint,
  it is written as blocked, not bent. No two cases may contradict each other.
- **Known issues** get type Bug-confirm, and the QA Comment starts `[BUG-CONFIRM]` or `[KNOWN BEHAVIOUR]` with the cause.
- **Assumptions** are written in the QA Comment, never hidden.

## Plain words
- Title: what the tester does and what happens, 12 words or fewer.
- Expected result: one sentence on what the screen shows.
- No PRD phrasing ("vendor-favouring", "actionable", "satisfies R3"), no "the system", no "as the document states".

## Self-review checklist
Contradictions between cases · one-sided contrasts · a value checked on only one surface · anything unmeasurable ·
known items not tagged Bug-confirm · a rule with no case (coverage map) · duplicate cases · cases that assume the
impossible.

## `spine-cases.json`
```json
{
  "prd": "Several POs from one award", "module": "PO", "date": "2026-12-12", "writtenBy": "prd-brain",
  "lessonsApplied": 14,
  "rules": [{"id": "R1", "text": "…"}],
  "openQuestions": ["…"],
  "cases": [{
    "id": "TC-01", "module": "PO", "scenario": "…", "title": "…", "preconditions": "…",
    "steps": ["…", "…"], "data": "…", "expected": "…", "priority": "High|Medium|Low",
    "type": "Positive|Negative|Boundary|Regression|Bug-confirm|Observation", "rules": ["R1", "R3"], "comment": "…"
  }]
}
```

## Excel columns (exactly, in this order)
TC ID | Module | Test Scenario | Test Case | Preconditions | Test Steps | Test Data | Expected Result | Priority | Type |
Actual Result | QA Comment, then the tester's two yellow columns **Keep / Reject** (drop-down) | **Why rejected**,
plus a **Coverage map** tab (each rule → its cases) and an **Open questions** tab.
`tools/sheet.py` builds this from `spine-cases.json`.
