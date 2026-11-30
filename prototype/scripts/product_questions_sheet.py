"""
The product questions as one sheet to fill in (Excel or Google Sheets) — read back by POST /api/product/questions/sheet.

  python3 scripts/product_questions_sheet.py <view.json> <out.xlsx>

view.json = GET /api/product/questions. Sheet "Questions": Module | No. | Question | Answer (dropdown) | Spine thinks | Note,
plus a hidden key column. A checklist question gets one row per choice with a Yes / No dropdown. Answers already given
are filled in, so the sheet can go round more than once.
"""
import json, sys
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

view = json.load(open(sys.argv[1]))
out = sys.argv[2]
YN = ["Yes", "No", "Depends on the company", "Not sure"]
F = "Arial"
ink, soft = "1F2A37", "5B6675"
band = PatternFill("solid", fgColor="E6EDF5")
fill_in = PatternFill("solid", fgColor="FFF6D6")
head_fill = PatternFill("solid", fgColor="23395B")
thin = Side(style="thin", color="D5DBE3")
box = Border(left=thin, right=thin, top=thin, bottom=thin)
wrap = Alignment(wrap_text=True, vertical="top")

wb = Workbook()
how = wb.active
how.title = "How to answer"
ws = wb.create_sheet("Questions")
lists = wb.create_sheet("Lists")
lists.sheet_state = "hidden"

# ── How to answer ────────────────────────────────────────────────────────────────────────────────────────────────
total = sum(len(m["questions"]) for m in view["modules"])
lines = [
    ("Spine — product questions", Font(name=F, size=15, bold=True, color=ink)),
    (f"{total} questions about how Procol works, in {len(view['modules'])} modules. Your answers become facts spine always uses.", Font(name=F, size=11, color=ink)),
    ("", None),
    ("How to answer", Font(name=F, size=12, bold=True, color=ink)),
    ("1.  Go to the tab “Questions”. Fill only the yellow Answer cells — pick from the dropdown.", None),
    ("2.  Yes / No questions: Yes, No, Depends on the company, or Not sure.", None),
    ("3.  Checklist questions: each choice has its own row — pick Yes for every one that applies, No for the rest.", None),
    ("4.  “Spine thinks” is spine's own guess. If it is right, pick the same answer.", None),
    ("5.  Note is optional — a few words when the answer needs them (for example: only when the setting is on).", None),
    ("6.  Leave a cell empty to skip it. Do not change the Question text or the hidden column.", None),
    ("7.  Upload the filled sheet on spine → Product questions → “Upload the filled sheet”.", None),
    ("", None),
    ("Example", Font(name=F, size=12, bold=True, color=ink)),
]
for i, (t, f) in enumerate(lines, 1):
    c = how.cell(row=i, column=1, value=t)
    c.font = f or Font(name=F, size=11, color=ink)
ex_row = len(lines) + 1
for j, t in enumerate(["Module", "No.", "Question", "Answer", "Spine thinks", "Note"], 1):
    c = how.cell(row=ex_row, column=j, value=t); c.font = Font(name=F, bold=True, color="FFFFFF"); c.fill = head_fill
for j, t in enumerate(["Counter offers", 3, "Can a vendor revise their bid while a counter offer is waiting?", "No", "No", "the Revise button is greyed out"], 1):
    c = how.cell(row=ex_row + 1, column=j, value=t); c.font = Font(name=F, color=ink); c.alignment = wrap; c.border = box
how.cell(row=ex_row + 1, column=4).fill = fill_in
cells_total = sum(len(q["options"]) if q["type"] == "multi" else 1 for m in view["modules"] for q in m["questions"])
r = ex_row + 3
how.cell(row=r, column=1, value="Answer cells filled").font = Font(name=F, bold=True, color=ink)
how.cell(row=r, column=3, value='=COUNTIFS(Questions!D:D,"?*",Questions!G:G,"?*")').font = Font(name=F, color=ink)
how.cell(row=r + 1, column=1, value="Answer cells in all").font = Font(name=F, bold=True, color=ink)
how.cell(row=r + 1, column=3, value=cells_total).font = Font(name=F, color=ink)
for col, w in zip("ABCDEF", (18, 6, 60, 22, 18, 34)):
    how.column_dimensions[col].width = w
how.sheet_view.showGridLines = False

# ── Lists (hidden): dropdown choices ─────────────────────────────────────────────────────────────────────────────
list_col = 0
def add_list(values):
    global list_col
    list_col += 1
    L = get_column_letter(list_col)
    for i, v in enumerate(values, 1):
        lists.cell(row=i, column=list_col, value=v)
    return f"Lists!${L}$1:${L}${len(values)}"

dv_yn = DataValidation(type="list", formula1=add_list(YN), allow_blank=True, showErrorMessage=True, errorTitle="Pick from the list", error="Pick one of the choices in the dropdown.")
dv_tick = DataValidation(type="list", formula1=add_list(["Yes", "No"]), allow_blank=True, showErrorMessage=True, errorTitle="Pick from the list", error="Yes if this choice applies, No if it does not.")
ws.add_data_validation(dv_yn); ws.add_data_validation(dv_tick)

# ── Questions ────────────────────────────────────────────────────────────────────────────────────────────────────
heads = ["Module", "No.", "Question", "Answer", "Spine thinks", "Note", "key"]
for j, t in enumerate(heads, 1):
    c = ws.cell(row=1, column=j, value=t)
    c.font = Font(name=F, bold=True, color="FFFFFF"); c.fill = head_fill; c.alignment = Alignment(vertical="center"); c.border = box
ws.row_dimensions[1].height = 22

row = 2
def cell(r, c, v, **kw):
    x = ws.cell(row=r, column=c, value=v)
    x.font = kw.get("font", Font(name=F, size=10, color=ink)); x.alignment = wrap; x.border = box
    if kw.get("fill"): x.fill = kw["fill"]
    return x

for m in view["modules"]:
    cell(row, 1, m["name"], font=Font(name=F, size=11, bold=True, color=ink), fill=band)
    for j in range(2, 8): cell(row, j, None, fill=band)
    ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=6)
    row += 1
    for q in m["questions"]:
        a = q.get("answer") or {}
        picked = a.get("picked") or []
        note = a.get("note") or None
        thinks = q.get("thinks") or None
        if q["type"] == "multi":
            cell(row, 1, m["name"]); cell(row, 2, q["n"]); cell(row, 3, q["text"], font=Font(name=F, size=10, bold=True, color=ink))
            cell(row, 4, None); cell(row, 5, thinks.replace(";", ",") if thinks else None, font=Font(name=F, size=10, italic=True, color=soft)); cell(row, 6, note, fill=fill_in); cell(row, 7, q["key"])
            row += 1
            guess = [x.strip() for x in (thinks or "").split(";")]
            for o in q["options"]:
                cell(row, 1, m["name"]); cell(row, 2, None)
                cell(row, 3, "      ☐  " + o)
                ans = ("Yes" if o in picked else "No") if a and not a.get("unsure") and (picked or note) else None
                cell(row, 4, ans, fill=fill_in); dv_tick.add(ws.cell(row=row, column=4))
                cell(row, 5, ("Yes" if o in guess else "No") if thinks else None, font=Font(name=F, size=10, italic=True, color=soft))
                cell(row, 6, None); cell(row, 7, q["key"] + "#" + o)
                row += 1
            continue
        cell(row, 1, m["name"]); cell(row, 2, q["n"]); cell(row, 3, q["text"])
        ans = "Not sure" if a.get("unsure") else (picked[0] if picked else None)
        cell(row, 4, ans, fill=fill_in)
        if q["type"] == "yn":
            dv_yn.add(ws.cell(row=row, column=4))
        elif q["type"] == "one":
            dv = DataValidation(type="list", formula1=add_list(q["options"] + ["Not sure"]), allow_blank=True, showErrorMessage=True, errorTitle="Pick from the list", error="Pick one of the choices in the dropdown.")
            ws.add_data_validation(dv); dv.add(ws.cell(row=row, column=4))
        cell(row, 5, thinks, font=Font(name=F, size=10, italic=True, color=soft))
        cell(row, 6, note, fill=fill_in); cell(row, 7, q["key"])
        row += 1

for col, w in zip("ABCDEFG", (16, 5, 66, 24, 20, 30, 14)):
    ws.column_dimensions[col].width = w
ws.column_dimensions["G"].hidden = True
ws.freeze_panes = "D2"
ws.auto_filter.ref = f"A1:F{row - 1}"
ws.sheet_view.zoomScale = 110
wb.active = 1
wb.save(out)
print(json.dumps({"rows": row - 2, "questions": total, "out": out}))
