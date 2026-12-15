"""Read the tester's Keep / Reject column back from a cases sheet, save the review, and update the approved bank.

    python3 review.py <run>/spine-cases.xlsx [--cases <run>/spine-cases.json] [--bank <file>] [--dry]

- Writes <run>/review.json (platform-cases.xlsx -> review-platform.json): every case's decision and reason, and which
  fields the tester changed in the sheet.
- Puts this run's **Keep** cases in the approved bank (prototype/data/prd-brain/bank/approved.json, git-ignored),
  replacing whatever this run and source had there before, so changing Keep to Reject later takes the case out.
  Rejected and undecided cases never go in the bank.
- The bank keeps the sheet's text, so a case the tester fixed before keeping goes in as fixed.
- A value that is neither Keep nor Reject stops the bank update (exit 1) until it is fixed; blanks are only counted.
"""
import argparse
import datetime
import json
import os
import re
import sys
from pathlib import Path

from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[4]  # procol-qa-platform/
BANK = ROOT / "prototype" / "data" / "prd-brain" / "bank" / "approved.json"

# sheet header -> spine-cases.json field (same columns as sheet.py)
FIELDS = {"Module": "module", "Test Scenario": "scenario", "Test Case": "title", "Preconditions": "preconditions",
          "Test Steps": "steps", "Test Data": "data", "Expected Result": "expected", "Priority": "priority",
          "Type": "type", "QA Comment": "comment"}
KEEP = {"keep", "k", "yes", "y", "ok", "approve", "approved", "accept", "accepted", "✓", "✔"}
REJECT = {"reject", "rejected", "r", "no", "n", "x", "✗", "✘", "drop", "remove"}


def norm(v):
    return re.sub(r"\s+", " ", str(v or "")).strip()


def steps_text(s):
    if isinstance(s, list):
        return "\n".join(f"{i}. {t}" for i, t in enumerate(s, 1))
    return s or ""


def steps_list(text):
    lines = [l.strip() for l in str(text or "").splitlines() if l.strip()]
    return [re.sub(r"^\d+[.)]\s*", "", l) for l in lines]


def decision(v):
    t = norm(v).lower()
    if not t:
        return "undecided"
    if t in KEEP or t.startswith("keep"):
        return "keep"
    if t in REJECT or t.startswith("reject"):
        return "reject"
    return None


def read_rows(xlsx):
    wb = load_workbook(xlsx, data_only=True)
    ws = wb["Test cases"] if "Test cases" in wb.sheetnames else wb.worksheets[0]
    rows = list(ws.iter_rows(values_only=True))
    for i, r in enumerate(rows):
        hdr = [norm(v) for v in r]
        if "TC ID" in hdr:
            break
    else:
        sys.exit(f"{xlsx}: no 'TC ID' header row")
    if "Keep / Reject" not in hdr:
        sys.exit(f"{xlsx}: no 'Keep / Reject' column - rebuild the sheet with tools/sheet.py")
    out = []
    for r in rows[i + 1:]:
        d = {h: v for h, v in zip(hdr, r) if h}
        if norm(d.get("TC ID")):
            out.append(d)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("xlsx")
    ap.add_argument("--cases", help="the cases JSON the sheet was built from (default: same name, .json)")
    ap.add_argument("--bank", default=str(BANK))
    ap.add_argument("--dry", action="store_true", help="write review.json only, leave the bank alone")
    a = ap.parse_args()

    xlsx = Path(a.xlsx)
    src = Path(a.cases) if a.cases else xlsx.with_suffix(".json")
    doc = json.load(open(src))
    platform = "platform" in xlsx.name.lower()
    source = "platform" if platform else "brain"
    run = xlsx.parent.name
    rules = {r["id"]: r.get("text", "") for r in doc.get("rules", [])}
    by_id = {c["id"]: c for c in doc.get("cases", [])}

    rows = read_rows(xlsx)
    seen, review, problems, notes = set(), [], [], []
    for row in rows:
        cid = norm(row.get("TC ID"))
        dec = decision(row.get("Keep / Reject"))
        reason = norm(row.get("Why rejected"))
        orig = by_id.get(cid)
        if orig is None:
            notes.append(f"{cid}: not one of Spine's cases (a row the tester added) - left out")
            continue
        seen.add(cid)
        if dec is None:
            problems.append(f"{cid}: Keep / Reject says {norm(row.get('Keep / Reject'))!r} - use Keep or Reject")
            continue
        if dec == "reject" and not reason:
            notes.append(f"{cid}: rejected with no reason - ask the tester why (step 6 needs it)")
        sheet_case = {}
        edited = []
        for col, f in FIELDS.items():
            if col not in row:
                continue
            v = row.get(col)
            was = steps_text(orig.get(f)) if f == "steps" else orig.get(f)
            if f == "module":
                was = was or doc.get("module")
            if norm(v) != norm(was):
                edited.append(f)
            sheet_case[f] = steps_list(v) if f == "steps" else ("" if v is None else str(v).strip())
        review.append({"id": cid, "decision": dec, "reason": reason, "edited": edited, "case": sheet_case,
                       "rules": orig.get("rules") or []})
    missing = [cid for cid in by_id if cid not in seen]
    for cid in missing:
        notes.append(f"{cid}: row deleted from the sheet - counted as undecided; ask if it means Reject")
        review.append({"id": cid, "decision": "undecided", "reason": "row deleted from the sheet", "edited": [],
                       "case": None, "rules": by_id[cid].get("rules") or []})

    n = lambda d: sum(1 for r in review if r["decision"] == d)
    k, rj, ud = n("keep"), n("reject"), n("undecided")
    out = xlsx.parent / ("review-platform.json" if platform else "review.json")
    json.dump({"run": run, "source": source, "sheet": xlsx.name, "prd": doc.get("prd"), "module": doc.get("module"),
               "reviewedAt": datetime.datetime.now().isoformat(timespec="seconds"),
               "counts": {"keep": k, "reject": rj, "undecided": ud},
               "cases": [{x: r[x] for x in ("id", "decision", "reason", "edited")} for r in review]},
              open(out, "w"), indent=1, ensure_ascii=False)

    print(f"{len(review)} cases · keep {k} · reject {rj} · undecided {ud} -> {out}")
    edited = [r["id"] for r in review if r["decision"] == "keep" and r["edited"]]
    if edited:
        print("kept after the tester changed them (bank takes their text):", ", ".join(edited))
    for x in notes:
        print(" -", x)
    if problems:
        print("\nFix these in the sheet, then run again (bank not touched):")
        for x in problems:
            print(" -", x)
        sys.exit(1)
    if a.dry:
        print("dry run: bank not touched")
        return

    bank_path = Path(a.bank)
    bank = json.load(open(bank_path)) if bank_path.exists() else {"cases": []}
    before = len(bank["cases"])
    bank["cases"] = [c for c in bank["cases"] if not (c.get("run") == run and c.get("source") == source)]
    removed = before - len(bank["cases"])
    today = datetime.date.today().isoformat()
    for r in review:
        if r["decision"] != "keep":
            continue
        c = dict(r["case"])
        c.update({"run": run, "source": source, "prd": doc.get("prd"), "prdDate": doc.get("date"), "id": r["id"],
                  "ruleText": [rules[x] for x in r["rules"] if x in rules], "editedByTester": r["edited"],
                  "approvedOn": today})
        bank["cases"].append(c)
    bank["updated"] = datetime.datetime.now().isoformat(timespec="seconds")
    bank_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = bank_path.with_suffix(".tmp")
    json.dump(bank, open(tmp, "w"), indent=1, ensure_ascii=False)
    os.replace(tmp, bank_path)
    print(f"bank: {k} kept cases from {run} ({source}) in, {removed} old ones from this run replaced"
          f" · {len(bank['cases'])} approved cases in all -> {bank_path}")


if __name__ == "__main__":
    main()
