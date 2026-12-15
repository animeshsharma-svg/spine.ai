#!/usr/bin/env python3
"""Can this case fail? A plain, no-model reading of a case's Expected Result.

  checkable  the result names something a tester can see and compare: the app's own
             words in quotes, a number or amount, a status, a button greyed out or not,
             an error / refusal, a count, a named field or column holding a value
  record     the case only records what happens ("Record what happens", "Note the ...")
  vague      "works correctly", "as expected", "successfully", "properly" and nothing
             a tester could compare

Usage: python3 scripts/can_fail.py <cases.xlsx | folder of sessions> [...]  [--examples N]
"""
import os, re, sys, glob, json, collections
import openpyxl

QUOTE = re.compile(r'["“”‘’\']([^"“”‘’\']{3,})["“”‘’\']')
NUM = re.compile(r'(?<![A-Za-z])(?:₹|rs\.?|inr)?\s?\d[\d,]*(?:\.\d+)?\s?(?:%|percent|days?|hours?|minutes?|mins?|units?|nos|kg|lakh|crore)?', re.I)
STATUS = re.compile(r'\b(draft|published|open|closed|live|awarded|cancel+ed|withdrawn|rejected|approved|pending|submitted|expired|paused|ended|completed|in progress|under review|on hold|disqualified|shortlisted|counter offer)\b', re.I)
STATE = re.compile(r'\b(greyed out|grayed out|disabled|enabled|read[- ]only|hidden|not shown|not visible|is shown|is visible|cannot be|can ?not|is not allowed|not allowed|refus|reject|block|error|warning|toast|message|tooltip|mandatory|required|count|total|sum|rank|L1|L2|lowest|highest|sorted|empty|blank|unchanged|same as|matches|equal|greater|less|exactly|only)\b', re.I)
RECORD = re.compile(r'^\s*(record|note|observe|capture|document|log)\b|record what happens|the document does not say|note (what|whether|the)', re.I)
VAGUE = re.compile(r'\b(works? (correctly|fine|properly)|as expected|successfully|properly|correctly|appropriate(ly)?|without (any )?(issue|error)s?|smoothly|accordingly|as per (the )?(requirement|design|prd))\b', re.I)

def classify(exp: str) -> str:
    e = (exp or "").strip()
    if not e:
        return "vague"
    if RECORD.search(e):
        # "Note what happens … Whatever happens, it must not …": it can fail, but only on that floor
        return "floor" if re.search(r"\bmust (not|never)\b|\bmay (not|never)\b|\bno \w+ may\b|\bnothing may\b|\beither\b.*\bor\b", e, re.I) else "record"
    strong = bool(QUOTE.search(e)) or bool(STATUS.search(e))
    nums = [m.group(0) for m in NUM.finditer(e) if re.search(r'\d', m.group(0))]
    if strong or nums or STATE.search(e):
        return "checkable"
    if VAGUE.search(e):
        return "vague"
    # a plain claim with no comparable thing in it ("The vendor can open the event")
    return "plain"

def rows_of(path):
    wb = openpyxl.load_workbook(path, read_only=True)
    ws = wb.worksheets[0]
    it = ws.iter_rows(values_only=True)
    head = [str(h or "").strip() for h in next(it)]
    try:
        ei = head.index("Expected Result")
    except ValueError:
        return []
    ti = head.index("Test Type") if "Test Type" in head else None
    ii = head.index("Test Case ID") if "Test Case ID" in head else 0
    out = []
    for r in it:
        if not r or not any(r):
            continue
        out.append({"id": r[ii], "exp": str(r[ei] or ""), "type": (str(r[ti] or "") if ti is not None else "")})
    return out

def main(argv):
    ex = 0
    if "--examples" in argv:
        i = argv.index("--examples"); ex = int(argv[i + 1]); del argv[i:i + 2]
    files = []
    for a in argv:
        if os.path.isdir(a):
            files += sorted(glob.glob(os.path.join(a, "*", "cases.xlsx")))
        else:
            files.append(a)
    per = {}
    allc = collections.Counter()
    samples = collections.defaultdict(list)
    for f in files:
        key = os.path.basename(os.path.dirname(f))
        c = collections.Counter()
        for r in rows_of(f):
            k = classify(r["exp"]); c[k] += 1; allc[k] += 1
            if len(samples[k]) < ex:
                samples[k].append(f"{key} {r['id']}: {r['exp'][:160]}")
        per[key] = dict(c)
    print(json.dumps({"files": len(files), "total": dict(allc)}, indent=1))
    for k, v in samples.items():
        print(f"\n== {k}"); print("\n".join(v))
    return per

if __name__ == "__main__":
    per = main(sys.argv[1:])
    if os.environ.get("CAN_FAIL_OUT"):
        json.dump(per, open(os.environ["CAN_FAIL_OUT"], "w"), indent=1)
