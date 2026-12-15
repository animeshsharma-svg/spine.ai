"""spine-cases.json -> Excel with the exact columns, a Coverage map tab and an Open questions tab.

The last two columns are for the tester: "Keep / Reject" (drop-down) and "Why rejected". tools/review.py reads them
back; only Keep cases go into the approved bank.

    python3 sheet.py <spine-cases.json> <out.xlsx>
"""
import json
import sys

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

COLS = ["TC ID", "Module", "Test Scenario", "Test Case", "Preconditions", "Test Steps", "Test Data",
        "Expected Result", "Priority", "Type", "Actual Result", "QA Comment"]
WIDTH = [9, 14, 28, 40, 34, 50, 28, 44, 10, 13, 18, 36]
REVIEW_COLS = ["Keep / Reject", "Why rejected"]  # filled by the tester; read by review.py
REVIEW_WIDTH = [14, 36]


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
    head(ws, COLS + REVIEW_COLS, WIDTH + REVIEW_WIDTH)
    for c in cases:
        ws.append([c.get("id"), c.get("module") or doc.get("module"), c.get("scenario"), c.get("title"),
                   c.get("preconditions"), steps(c.get("steps")), c.get("data"), c.get("expected"),
                   c.get("priority"), c.get("type"), "", c.get("comment"), "", ""])
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(wrap_text=True, vertical="top")
    keep_col = ws.cell(row=1, column=len(COLS) + 1).column_letter
    for i in range(len(COLS) + 1, len(COLS) + len(REVIEW_COLS) + 1):
        ws.cell(row=1, column=i).fill = PatternFill("solid", fgColor="FFF2CC")  # the tester's columns
    if cases:
        dv = DataValidation(type="list", formula1='"Keep,Reject"', allow_blank=True,
                            errorTitle="Keep or Reject", error="Pick Keep or Reject.")
        dv.add(f"{keep_col}2:{keep_col}{len(cases) + 1}")
        ws.add_data_validation(dv)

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
