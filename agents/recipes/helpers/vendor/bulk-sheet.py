# FILL A COMPANY'S VENDOR BULK-UPLOAD SHEET WITH TEST ROWS: download the company's own format from Vendors > Bulk Upload,
# then this writes your rows under the header row (the format's example row and old rows are cleared first). Upload the
# result on the screen and judge each row by the status the screen gives it.
#   python3 bulk-sheet.py <format.xlsx> <rows.json> <out.xlsx> [sheet name] [header row]
# rows.json: [{"<exact column header>": value, ...}, ...]. A column that is not in the format is refused, unless its name
# starts "QA Extra" (then it is added — to test what the upload does with an unknown column).
import json, sys, openpyxl
fmt, rows_path, out = sys.argv[1:4]
sheet = sys.argv[4] if len(sys.argv) > 4 else "Vendor Bulk Upload Sheet"
head = int(sys.argv[5]) if len(sys.argv) > 5 else 3
wb = openpyxl.load_workbook(fmt); ws = wb[sheet]
hdr = {}
for i, c in enumerate(ws[head], 1):
    if c.value and c.value not in hdr: hdr[c.value] = i
for r in range(head + 1, max(ws.max_row, head + 1) + 1):
    for c in range(1, ws.max_column + 1): ws.cell(r, c).value = None
rows = json.load(open(rows_path))
for n, row in enumerate(rows):
    for k, v in row.items():
        if k not in hdr:
            if not k.startswith("QA Extra"): raise SystemExit(f"no column {k!r} in the format")
            last = max(i for i, c in enumerate(ws[head], 1) if c.value); ws.cell(head, last + 1).value = k; hdr[k] = last + 1
        ws.cell(head + 1 + n, hdr[k]).value = v
wb.save(out); print(f"wrote {len(rows)} row(s) to {out}")
