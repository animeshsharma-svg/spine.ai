"""spine-cases.json -> Excel with the exact columns, a Coverage map tab and an Open questions tab.

    python3 sheet.py <spine-cases.json> <out.xlsx>
"""
import json
import sys

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill

COLS = ["TC ID", "Module", "Test Scenario", "Test Case", "Preconditions", "Test Steps", "Test Data",
        "Expected Result", "Priority", "Type", "Actual Result", "QA Comment"]
WIDTH = [9, 14, 28, 40, 34, 50, 28, 44, 10, 13, 18, 36]


def steps(s):
    if isinstance(s, list):
        return "\n".join(f"{i}. {t}" for i, t in enumerate(s, 1))
    return s or ""


def head(ws, cols, widths):
    ws.append(cols)
    for i, w in enumerate(widths, 1):
        c = ws.cell(row=1, column=i)
        c.font = Font(bold=True)
        c.fill = PatternFill("solid", fgColor="E8EEF4")
        ws.column_dimensions[c.column_letter].width = w
    ws.freeze_panes = "A2"


def main(src, out):
    doc = json.load(open(src))
    cases = doc.get("cases", [])
    wb = Workbook()
    ws = wb.active
    ws.title = "Test cases"
    head(ws, COLS, WIDTH)
    for c in cases:
        ws.append([c.get("id"), c.get("module") or doc.get("module"), c.get("scenario"), c.get("title"),
                   c.get("preconditions"), steps(c.get("steps")), c.get("data"), c.get("expected"),
                   c.get("priority"), c.get("type"), "", c.get("comment")])
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(wrap_text=True, vertical="top")

    cov = wb.create_sheet("Coverage map")
    head(cov, ["Rule", "What it says", "Cases", "Types"], [8, 70, 24, 30])
    for r in doc.get("rules", []):
        hits = [c for c in cases if r["id"] in (c.get("rules") or [])]
        cov.append([r["id"], r.get("text"), ", ".join(c["id"] for c in hits) or "NOT COVERED",
                    ", ".join(sorted({c.get("type") or "" for c in hits}))])

    oq = wb.create_sheet("Open questions")
    head(oq, ["#", "Question"], [5, 100])
    for i, q in enumerate(doc.get("openQuestions", []), 1):
        oq.append([i, q])

    wb.save(out)
    uncovered = [r["id"] for r in doc.get("rules", []) if not any(r["id"] in (c.get("rules") or []) for c in cases)]
    print(f"{len(cases)} cases, {len(doc.get('rules', []))} rules, {len(doc.get('openQuestions', []))} open questions -> {out}")
    if uncovered:
        print("rules with no case:", ", ".join(uncovered))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
