# KEEP A RUN'S RESULTS SAFE ON DISK, THEN WRITE THEM TO THE TESTER'S GOOGLE SHEET IN ONE BLOCK. Writing rows one by one
# to the sheet goes wrong (an empty row shifts every row below it up — 21 Dec), so record each case here as it finishes
# and send contiguous blocks.
#   results.py set <ID> <Status> "<Actual Result>"   — Status: Pass | Fail | Blocked | Observation | Question | Not Run
#   results.py block <firstID> <lastID>               — JSON {range, values} for the sheet's Actual Result + Status columns
#   results.py tally
# Needs <W>/case-ids.json (the sheet's case ids in row order, row 2 = the first). Columns: RESULT_COLS (default Q:R),
# tab: RESULT_TAB (default Test Cases). W = the run's work folder.
import json, sys, os
W = os.environ.get("W", os.getcwd()); P = os.path.join(W, "results.json")
IDS = json.load(open(os.path.join(W, "case-ids.json")))
R = json.load(open(P)) if os.path.exists(P) else {}
A, B = os.environ.get("RESULT_COLS", "Q:R").split(":"); TAB = os.environ.get("RESULT_TAB", "Test Cases")
cmd = sys.argv[1] if len(sys.argv) > 1 else "tally"
if cmd == "set":
    cid, st, act = sys.argv[2], sys.argv[3], sys.argv[4]
    assert cid in IDS, cid; assert st in ("Not Run", "Pass", "Fail", "Blocked", "Observation", "Question"), st
    R[cid] = {"status": st, "actual": act, "row": IDS.index(cid) + 2}; json.dump(R, open(P, "w"), indent=1); print(cid, "row", IDS.index(cid) + 2, st)
elif cmd == "block":
    a, b = IDS.index(sys.argv[2]), IDS.index(sys.argv[3])
    # a case not recorded yet → None: the sheet leaves that cell as it is (an empty string would wipe the tester's text)
    print(json.dumps({"range": f"'{TAB}'!{A}{a+2}:{B}{b+2}", "values": [[R[i]["actual"], R[i]["status"]] if i in R else [None, None] for i in IDS[a:b+1]]}, ensure_ascii=False))
else:
    from collections import Counter; c = Counter(v["status"] for v in R.values()); print(dict(c), "recorded", len(R), "of", len(IDS))
