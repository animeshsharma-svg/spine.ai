"""The test-case sheet of a Home guide session: ONE sheet, laid out the way the team writes them by hand.

    python3 -P test-cases/guide_sheet.py <payload.json> <out.xlsx>

The payload is written by prototype/src/session/guide.ts (guideSheet):
  {feature, cases: [{id, module, scenario, title, pre, steps: [str], data, expected, priority, actual, status, remarks}]}

Layout (the tester's own, 17 Nov 2026): Test ID | Module | Scenario | Test Case | Preconditions | Test Steps |
Test Data | Expected Result | Priority | Actual Result | Status | Remarks. Arial 10, bold header on blue, thin grey
borders, wrapped text, the header frozen with a filter, Status as a dropdown with its colours. No other tab.
"""
import json
import sys

from openpyxl import Workbook
from openpyxl.formatting.rule import CellIsRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

HEADERS = ["Test ID", "Module", "Scenario", "Test Case", "Preconditions", "Test Steps", "Test Data", "Expected Result", "Priority", "Actual Result", "Status", "Remarks"]
WIDTHS = [11, 24, 30, 42, 36, 56, 22, 46, 10, 46, 14, 30]
STATUSES = ["Pass", "Fail", "Blocked", "Not Run", "Couldn't Tell", "Observation"]
COLOURS = {"Pass": "D9EAD3", "Fail": "F4CCCC", "Blocked": "FFF2CC", "Not Run": "EFEFEF", "Couldn't Tell": "EAD1DC", "Observation": "CFE2F3"}

THIN = Side(style="thin", color="BFBFBF")
BORDER = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
HEAD_FONT = Font(name="Arial", size=10, bold=True, color="FFFFFF")
HEAD_FILL = PatternFill("solid", fgColor="4285F4")
BODY_FONT = Font(name="Arial", size=10)
WRAP = Alignment(wrap_text=True, vertical="top")


def plain(v):
    """A tester's sentence: no long dashes, no doubled spaces."""
    return " ".join(str(v or "").replace("—", "-").replace("–", "-").split(" ")).strip()


def main(src, out):
    p = json.load(open(src))
    wb = Workbook()
    ws = wb.active
    ws.title = "Test Cases"
    for i, (h, w) in enumerate(zip(HEADERS, WIDTHS), 1):
        c = ws.cell(1, i, h)
        c.font, c.fill, c.border = HEAD_FONT, HEAD_FILL, BORDER
        c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center")
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.row_dimensions[1].height = 22
    for r, case in enumerate(p.get("cases", []), 2):
        steps = "\n".join(f"{n}. {plain(s)}" for n, s in enumerate(case.get("steps") or [], 1))
        row = [case.get("id"), case.get("module"), case.get("scenario"), case.get("title"), case.get("pre"), steps, case.get("data"), case.get("expected"), case.get("priority"), case.get("actual"), case.get("status") or "Not Run", case.get("remarks")]
        for i, v in enumerate(row, 1):
            c = ws.cell(r, i, v if i == 6 else plain(v))
            c.font, c.alignment, c.border = BODY_FONT, WRAP, BORDER
    last = max(2, len(p.get("cases", [])) + 1)
    status_col = get_column_letter(HEADERS.index("Status") + 1)
    dv = DataValidation(type="list", formula1='"' + ",".join(STATUSES) + '"', allow_blank=True)
    dv.error, dv.errorTitle = "Pick one of the listed statuses.", "Status"
    ws.add_data_validation(dv)
    dv.add(f"{status_col}2:{status_col}{last + 200}")
    for word, colour in COLOURS.items():
        ws.conditional_formatting.add(f"{status_col}2:{status_col}{last + 200}", CellIsRule(operator="equal", formula=[f'"{word}"'], fill=PatternFill("solid", bgColor=colour, fgColor=colour)))
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(HEADERS))}{last}"
    wb.save(out)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
