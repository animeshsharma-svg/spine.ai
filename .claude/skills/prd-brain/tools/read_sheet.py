"""Print a tester's sheet (xlsx or csv) as JSON rows keyed by its header row.

    python3 read_sheet.py <file.xlsx|file.csv> [sheet name] > tester-cases.json
"""
import csv
import json
import sys


def rows_xlsx(path, sheet):
    from openpyxl import load_workbook
    wb = load_workbook(path, read_only=True, data_only=True)
    ws = wb[sheet] if sheet else wb.worksheets[0]
    it = ws.iter_rows(values_only=True)
    header = None
    for r in it:
        if r and sum(1 for v in r if v not in (None, "")) >= 3:  # first row with 3+ filled cells is the header
            header = [str(v).strip() if v is not None else f"col{i+1}" for i, v in enumerate(r)]
            break
    out = []
    for r in it:
        if not r or all(v in (None, "") for v in r):
            continue
        out.append({h: ("" if v is None else str(v).strip()) for h, v in zip(header, r)})
    return out


def rows_csv(path):
    with open(path, newline="", encoding="utf-8-sig") as f:
        return [dict(r) for r in csv.DictReader(f)]


if __name__ == "__main__":
    p = sys.argv[1]
    rows = rows_csv(p) if p.lower().endswith(".csv") else rows_xlsx(p, sys.argv[2] if len(sys.argv) > 2 else None)
    json.dump(rows, sys.stdout, indent=1, ensure_ascii=False)
    print(f"\n{len(rows)} rows", file=sys.stderr)
