"""In-Principle Approval & Price Recovery: the test-case report as ONE plain sheet, laid out like the tester's own
sheets (Arial 10, blue 4285F4 bold header, thin grey borders, Status dropdown), with the screenshots embedded in the
sheet itself (the tester, 18 Nov 2026: "I want the screenshots to be visible in the sheet, I don't want their file
names").

Sources:
  In_Principle_Approval_Test_Cases.xlsx     the 194 cases (columns copied as written)
  spine sheet runs                          prototype/data/sheet-runs/*.json, sheet "in-principle-approval" (newest per case)
  ipa-review.json                           the tester-checked verdict per case: status, actual, remarks, rfx, shots
                                            (a case reviewed by hand wins over the raw spine verdict)

    python3 -I build-ipa-report.py
"""
import glob
import json
import os
import re

import openpyxl
from openpyxl.drawing.image import Image as XLImage
from openpyxl.drawing.spreadsheet_drawing import AnchorMarker, OneCellAnchor
from openpyxl.drawing.xdr import XDRPositiveSize2D
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils.units import pixels_to_EMU
from openpyxl.worksheet.datavalidation import DataValidation
from PIL import Image
import sys as _sys
# the in-cell picture writer (place_pictures_in_cells) lives in the main checkout's bug_sheet.py; use it when present
_MAIN = "/Users/animesh/Desktop/procol/test-cases"
if os.path.exists(os.path.join(_MAIN, "bug_sheet.py")):
    _sys.path.insert(0, _MAIN)
import bug_sheet

HERE = os.path.dirname(os.path.abspath(__file__))
CASES = os.path.join(HERE, "In_Principle_Approval_Test_Cases.xlsx")
REVIEW = os.path.join(HERE, "ipa-review.json")
EXTRA = os.path.join(HERE, "ipa-extra.json")
RUNS = os.path.join(HERE, "..", "prototype", "data", "sheet-runs")
OUT = os.path.join(HERE, "In-Principle Approval - Test Case Report.xlsx")
IMG_DIR = os.path.join(HERE, ".ipa-report-img")
SHEET_ID = "in-principle-approval"

CHOICES = ["Pass", "Fail", "Blocked", "Not Run", "Couldn't Tell", "Observation"]
SPINE_STATUS = {"Pass": "Pass", "Fail": "Fail", "Partly checked": "Couldn't Tell", "Couldn't tell": "Couldn't Tell", "Not run": "Not Run"}
SHOT_W = 820  # px a screenshot is shown at (the full-size picture is embedded)
SHOT_MAX_H = 536  # px; Excel caps a row at 409 pt
SHOTS_ROW_W = 1740  # px the screenshot column is wide; 3 pictures in a row share it
MAX_SHOTS = 3

COMMON_PRE = ("Logged in to the buyer portal of the test company (Amity University on UAT). An In-Principle Approval "
              "workflow exists (set up in IPA-SET-002): Step 1 = Rohan Mehta (Head of Procurement), Step 2 = Anita Rao (CFO), 1 day per step.")


def module(m):
    m = str(m or "")
    return m.split(". ", 1)[1] if m[:1].isdigit() and ". " in m else m


def latest_runs():
    """Newest spine result per case of this sheet."""
    best = {}
    for f in glob.glob(os.path.join(RUNS, "*.json")):
        try:
            r = json.load(open(f))
        except Exception:
            continue
        if r.get("sheet") != SHEET_ID:
            continue
        for c in r.get("cases", []):
            at = r.get("startedAt", "")
            if c["id"] not in best or best[c["id"]][0] < at:
                best[c["id"]] = (at, c)
    return {k: v[1] for k, v in best.items()}


def prd_note(expected):
    m = re.search(r"(PRD difference:.*)$", expected or "", re.S)
    return m.group(1).strip() if m else ""


def product_q(expected):
    m = re.search(r"(Product question:[^.]*\.?)", expected or "")
    return m.group(1).strip() if m else ""


def embed(ws, row, col, paths, key):
    """Screenshots side by side at full resolution (shown up to SHOT_W wide, so zooming stays sharp); returns the
    tallest one's bottom in px. Side by side because Excel caps a row at 409 pt (19 Nov: 'not visible clearly')."""
    # 27 Nov: the tester opens reports in Google Sheets, which drops floating pictures — so the screenshots become ONE
    # picture placed IN the cell (bug_sheet._CELL_PICS + place_pictures_in_cells after save, as the serial report does),
    # and the same picture floats over the cell for Excel / Numbers.
    os.makedirs(IMG_DIR, exist_ok=True)
    shots = [p for p in paths if p and os.path.exists(p)][:MAX_SHOTS]
    if not shots:
        return 0
    each = (SHOTS_ROW_W - 8 * (len(shots) - 1)) // len(shots) if len(shots) > 1 else SHOT_W
    ims = []
    for p in shots:
        im = Image.open(p).convert("RGB")
        im = im.resize((each, int(im.height * each / im.width)))
        ims.append(im.crop((0, 0, each, min(im.height, SHOT_MAX_H * 2))))
    tallest = max(im.height for im in ims)
    out = Image.new("RGB", (sum(im.width for im in ims) + 8 * (len(ims) - 1), tallest), "white")
    x = 0
    for im in ims:
        out.paste(im, (x, 0))
        x += im.width + 8
    dst = os.path.join(IMG_DIR, f"{key}-cell.jpg")
    out.save(dst, quality=88)
    from openpyxl.utils import get_column_letter
    bug_sheet._CELL_PICS.setdefault(ws.title, {})[f"{get_column_letter(col)}{row}"] = dst
    # floating copy, scaled to the row's 409 pt cap
    scale = min(1.0, SHOT_MAX_H / out.height, SHOTS_ROW_W / out.width)
    w, h = int(out.width * scale), int(out.height * scale)
    pic = XLImage(dst)
    pic.anchor = OneCellAnchor(_from=AnchorMarker(col=col - 1, colOff=pixels_to_EMU(4), row=row - 1, rowOff=pixels_to_EMU(4)),
                               ext=XDRPositiveSize2D(pixels_to_EMU(w), pixels_to_EMU(h)))
    ws.add_image(pic)
    return h + 8


def main():
    src = openpyxl.load_workbook(CASES).active
    head = [c.value for c in src[1]]
    rows = [dict(zip(head, r)) for r in src.iter_rows(min_row=2, values_only=True) if r[0]]
    review = json.load(open(REVIEW)) if os.path.exists(REVIEW) else {}
    runs = latest_runs()

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "In-Principle Approval"
    cols = [("Test ID", 14), ("Module", 18), ("Scenario", 20), ("Test Case", 34), ("Preconditions", 30), ("Test Steps", 45),
            ("Test Data", 28), ("Expected Result", 42), ("Priority", 10), ("Actual Result", 50), ("Status", 13),
            ("RFX No.", 12), ("Remarks", 36), ("Screenshots", 250)]
    head_font, body_font = Font(name="Arial", bold=True, size=10), Font(name="Arial", size=10)
    fill = PatternFill("solid", fgColor="4285F4")
    thin = Side(style="thin", color="BFBFBF")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    for i, (name, w) in enumerate(cols, 1):
        c = ws.cell(row=1, column=i, value=name)
        c.font, c.fill, c.border = head_font, fill, border
        c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        ws.column_dimensions[c.column_letter].width = w
    ws.row_dimensions[1].height = 22

    for n, d in enumerate(rows, 2):
        cid = d["Test Case ID"]
        rv = review.get(cid, {})
        run = runs.get(cid)
        status = rv.get("status") or (SPINE_STATUS.get(run["status"], "Not Run") if run else "Not Run")
        why = re.sub(r"\s+", " ", str(run.get("why", "")) if run else "").strip()
        if not rv.get("status") and run and why.startswith("Blocked"):
            status = "Blocked"
        # not reviewed by hand: spine's own words for what happened (trimmed), never blank
        actual = rv.get("actual") or (("Spine: " + why[:420]) if why else ("Not run in this round." if not run else ""))
        pre = str(d["Pre-conditions"] or "")
        pre = pre.replace(COMMON_PRE, "Logged in as Procol Support on Amity University (UAT). Workflow 'QA_Platform IPA 2-step' exists (Approver A, then Approver B, 1 day each).").strip()
        remarks = [x for x in [rv.get("remarks", ""), prd_note(d["Expected Result"]), product_q(d["Expected Result"])] if x]
        vals = [cid, module(d["Module"]), d["Scenario"], d["Test Case Title"], pre, d["Test Steps"], d["Test Data"],
                d["Expected Result"], d["Priority"], actual, status, rv.get("rfx", ""), "\n".join(dict.fromkeys(remarks))]
        for i, v in enumerate(vals, 1):
            c = ws.cell(row=n, column=i, value=v)
            c.font, c.border = body_font, border
            c.alignment = Alignment(vertical="top", wrap_text=True, horizontal="center" if i in (9, 11, 12) else None)
        shot_cell = ws.cell(row=n, column=14)
        shot_cell.border = border
        shots = rv.get("shots") or ([s["file"] for s in run.get("shots", [])] if run else [])
        y = embed(ws, n, 14, shots, cid)
        ws.row_dimensions[n].height = min(409, max(110, y * 0.75 + 6))

    # Extra checks asked for after the case sheet (19 Nov round 2): same columns, appended after the 194 cases.
    extra = json.load(open(EXTRA)) if os.path.exists(EXTRA) else []
    for k, x in enumerate(extra, len(rows) + 2):
        vals = [x["id"], x["module"], x["scenario"], x["title"], "Logged in as Procol Support on Amity University (UAT).",
                x["steps"], "", x["expected"], "", x["actual"], x["status"], x.get("rfx", ""), x.get("remarks", "")]
        for i, v in enumerate(vals, 1):
            c = ws.cell(row=k, column=i, value=v)
            c.font, c.border = body_font, border
            c.alignment = Alignment(vertical="top", wrap_text=True, horizontal="center" if i in (9, 11, 12) else None)
        ws.cell(row=k, column=14).border = border
        y = embed(ws, k, 14, x.get("shots", []), x["id"])
        ws.row_dimensions[k].height = min(409, max(110, y * 0.75 + 6))
    rows = rows + extra

    last = len(rows) + 1
    dv = DataValidation(type="list", formula1='"' + ",".join(CHOICES) + '"', allow_blank=True, showDropDown=False)
    dv.error, dv.errorTitle = "Pick a status from the list", "Status"
    ws.add_data_validation(dv)
    dv.add(f"K2:K{last}")
    for word, colour in (("Pass", "B7E1CD"), ("Fail", "F4C7C3"), ("Blocked", "FCE8B2"), ("Not Run", "E0E0E0"),
                         ("Couldn't Tell", "D9D2E9"), ("Observation", "C9DAF8")):
        ws.conditional_formatting.add(f"K2:K{last}", FormulaRule(formula=[f'$K2="{word}"'], fill=PatternFill("solid", fgColor=colour)))
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:N{last}"
    wb.save(OUT)
    bug_sheet.place_pictures_in_cells(OUT)
    counts = {}
    for r in range(2, last + 1):
        counts[ws.cell(r, 11).value] = counts.get(ws.cell(r, 11).value, 0) + 1
    print(f"wrote {OUT}: {len(rows)} cases, {counts}")


if __name__ == "__main__":
    main()
