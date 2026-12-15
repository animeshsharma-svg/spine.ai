"""
HOW A SHEET OF TEST CASES IS WRITTEN — measured, so spine's writing can be held against the team's own. No model.

  python3 scripts/style_profile.py                      the team's reference sheets against spine's saved sessions
  python3 scripts/style_profile.py --sheet path.xlsx    one sheet

The reference is what the tester's "Test cases creation" chat produced by hand over Oct–Dec 2026 (PO Amendment,
Vendor Revalidation, PR Assignee, Email Approvals, In-Principle Approval, Multi-entity emails, Serial bidding,
Tie ranking, Template validations, PO Amendment tech improvements, Direct PO eligibility): "proper human language,
flow wise". Every number below is counted from the cells, per case, then averaged over the sheets.
"""
import glob, json, os, re, statistics, sys

TC = os.environ.get("SPINE_TEST_CASES", "/Users/animesh/Desktop/procol/test-cases")
REFERENCE = ["Direct_PO_Eligibility_Test_Cases.xlsx", "Email_Approvals_Test_Cases.xlsx", "In_Principle_Approval_Test_Cases.xlsx",
             "Multi_Entity_Email_Test_Cases.xlsx", "PO_Amendment_Tech_Improvements_Test_Cases.xlsx", "PO_Amendment_Test_Cases_Final.xlsx",
             "PR_Assignee_Filter_and_Notification_Test_Cases.xlsx", "Serial_Bidding_RFQ_to_Auction_Test_Cases.xlsx",
             "Template_Validation_Test_Cases.xlsx", "Tie_Ranking_Test_Cases.xlsx", "Vendor_Revalidation_Test_Cases.xlsx"]
SESSIONS = os.environ.get("SPINE_SESSIONS", os.path.join(TC, "spine-metric", "sessions"))

def rows_of(path):
    import openpyxl
    out = []
    try: wb = openpyxl.load_workbook(path, read_only=True)
    except Exception: return out
    for ws in wb.worksheets:
        if re.search(r"flow|summary|bug|read ?me|legend|how to", ws.title, re.I): continue
        head = None
        for r in ws.iter_rows(values_only=True):
            if head is None:
                if r and sum(1 for c in r if c) >= 5: head = [str(c or "").strip().lower() for c in r]
                continue
            if not r or not r[0]: continue
            row = {h: ("" if v is None else str(v)) for h, v in zip(head, r)}
            def g(*ks):
                for k in ks:
                    for h in row:
                        if h == k and row[h]: return row[h]
                for k in ks:
                    for h in row:
                        if h.startswith(k) and row[h] and not (h.endswith(" id") and not k.endswith("id")): return row[h]
                return ""
            c = {"id": g("test case id", "tc id", "id"), "module": g("module", "area"), "scenario": g("scenario"), "title": g("test case title", "test scenario", "test case", "title"),
                 "pre": g("pre-condition", "precondition", "pre condition"), "configs": g("configs"), "data": g("test data"), "steps": g("test steps", "steps"),
                 "expected": g("expected"), "type": g("test type", "type"), "priority": g("priority"), "role": g("user role", "role")}
            if c["title"] and c["steps"] and c["expected"]: out.append(c)
    return out

W = lambda t: re.findall(r"[A-Za-z0-9₹%.,:'’\-]+", t)
STEP = lambda s: [x.strip() for x in re.split(r"\n+|(?<=\S)\s+(?=\d{1,2}[.)]\s)", s) if x.strip()]
CODE = re.compile(r"\b(api|endpoint|payload|json|http|status code|[45]\d\d\b(?= (error|response))|null|boolean|backend|frontend|database|db\b|schema|enum|param(eter)?s?|request body|response body|query string|flag|toggle state)\b|(?<![A-Za-z])(?!qa_platform)[a-z]+_[a-z_]+\b", re.I)
PLACE = re.compile(r"\b(D[1-9]|X{2,}|TBD|N/A value|<[a-z ]+>|\[[a-z ]+\]|foo|bar|lorem|some (value|data|vendor|product)|any (valid|suitable) (value|data))\b")
NOT_SAID = re.compile(r"record what happens|document does not say|does not say|not specified|unclear|to be confirmed|confirm with", re.I)
VAGUE = re.compile(r"\b(works? (correctly|as expected|properly)|should work|behaves? (correctly|as expected)|is handled|as per (the )?(requirement|document|prd)|appropriately|successfully)\b", re.I)
EXACT = re.compile(r"[\"“][^\"”]{3,}[\"”]|₹\s?[\d,]+|\b\d+(\.\d+)?\s?(%|Nos|kg|m|minutes?|mins?|hours?|days?)\b|\bL[1-9]\b|\b\d{1,2}:\d{2}\b|\b\d[\d,]*\.\d{2}\b")
NUM = re.compile(r"₹\s?[\d,]+|\b\d[\d,]*(\.\d+)?\b")
QUOTED = re.compile(r"[\"“][^\"”]{2,}[\"”]")
ASSERTS = re.compile(r"\b(cannot|can not|is refused|is blocked|is not allowed|should not|must not|is hidden|is disabled|is shown|shows|are shown|is rejected|fails|succeeds|is saved|is created|is sent)\b", re.I)
CHAIN = re.compile(r"\b(continue[sd]? (from|on|with)|after (case|tc|the previous)|same (event|rfq|auction|po|pr) (as|from)|from the previous case|carry on from|following on from|[A-Z]{2,5}-[A-Z]{2,5}-\d{3})\b")
# where a module sits in the journey a buyer walks (Draft → PO); the order of a sheet's modules is checked against it
JOURNEY = [("set-up|setup|setting|config|template|master|permission|role", 0), ("intake|request", 1), ("requisition|\\bpr\\b", 2), ("creat|draft|line item|schedule|participant|invite|publish", 3),
           ("vendor|bid|quote|live|auction|serial|surrogate|tie|rank", 4), ("counter|negotiat|best offer", 5), ("terms|t&c|evaluat|technical", 6), ("qcs|award|proposal|approv", 7),
           ("\\bpo\\b|purchase order|amend|contract|order", 8), ("report|email|mail|notification|download|export|audit|regression|other flows|impact", 9)]
def place(module):
    m = module.lower()
    for rx, n in JOURNEY:
        if re.search(rx, m): return n
    return None

def profile(cases):
    if not cases: return None
    n = len(cases); f = lambda fn: sum(1 for c in cases if fn(c)) / n
    steps = [STEP(c["steps"]) for c in cases]
    mods = []
    for c in cases:
        if c["module"] and (not mods or mods[-1][0] != c["module"]): mods.append([c["module"], []])
        if mods: mods[-1][1].append(c)
    places = [p for p in (place(m) for m, _ in mods) if p is not None]
    inorder = sum(1 for a, b in zip(places, places[1:]) if b >= a) / max(1, len(places) - 1) if len(places) > 1 else 1.0
    negfirst = [1 if re.match(r"neg", cs[0]["type"], re.I) else 0 for _, cs in mods if any(re.match(r"neg", c["type"], re.I) for c in cs)]
    return {
        "cases": n, "modules": len(mods), "cases per module": n / max(1, len(mods)),
        "steps per case": statistics.mean(len(s) for s in steps), "words per step": statistics.mean(len(W(x)) for s in steps for x in s),
        "words in the title": statistics.mean(len(W(c["title"])) for c in cases), "words in the expected result": statistics.mean(len(W(c["expected"])) for c in cases),
        "words in pre-conditions": statistics.mean(len(W(c["pre"])) for c in cases), "words in test data": statistics.mean(len(W(c["data"])) for c in cases),
        "% negative": 100 * f(lambda c: re.match(r"neg", c["type"], re.I)), "% edge": 100 * f(lambda c: re.match(r"edge|bound", c["type"], re.I)),
        "% modules that open with a negative case": 100 * (sum(negfirst) / len(negfirst)) if negfirst else 0,
        "% expected results with an exact value or message": 100 * f(lambda c: EXACT.search(c["expected"])),
        "% expected results that say the document is silent": 100 * f(lambda c: NOT_SAID.search(c["expected"])),
        "% expected results that are vague": 100 * f(lambda c: VAGUE.search(c["expected"]) and not EXACT.search(c["expected"])),
        "% test data with real numbers": 100 * f(lambda c: len(NUM.findall(c["data"])) >= 2),
        "% steps cells with a screen label in quotes": 100 * f(lambda c: QUOTED.search(c["steps"])),
        "% cases with a code-like word in steps or expected": 100 * f(lambda c: CODE.search(c["steps"] + " " + c["expected"])),
        "% cases with a placeholder": 100 * f(lambda c: PLACE.search(c["steps"] + " " + c["expected"] + " " + c["data"])),
        "% titles that already give the result": 100 * f(lambda c: ASSERTS.search(c["title"])),
        "% cases that say which case they follow": 100 * f(lambda c: CHAIN.search(c["pre"])),
        "% of module steps that go forward in the journey": 100 * inorder,
        "% cases with a setting named": 100 * f(lambda c: c["configs"] and not re.match(r"^(none|n/?a|-|—)", c["configs"].strip(), re.I)),
    }

def mean_of(profiles):
    keys = profiles[0].keys()
    return {k: statistics.mean(p[k] for p in profiles) for k in keys}

if __name__ == "__main__":
    if "--sheet" in sys.argv:
        p = profile(rows_of(sys.argv[sys.argv.index("--sheet") + 1]))
        for k, v in p.items(): print(f"{k:58s} {v:8.1f}")
        sys.exit(0)
    ref = [p for p in (profile(rows_of(os.path.join(TC, f))) for f in REFERENCE) if p]
    arms = {"typed": [], "document": []}
    for d in sorted(glob.glob(os.path.join(SESSIONS, "*"))):
        p = profile(rows_of(os.path.join(d, "cases.xlsx")))
        if p: arms["typed" if "-A-" in os.path.basename(d) else "document"].append(p)
    R, A, B = mean_of(ref), mean_of(arms["typed"]) if arms["typed"] else None, mean_of(arms["document"]) if arms["document"] else None
    print(f"{'':58s} {'the team':>9s} {'spine, typed':>13s} {'spine, document':>16s}")
    print(f"{'sheets':58s} {len(ref):9d} {len(arms['typed']):13d} {len(arms['document']):16d}")
    for k in R: print(f"{k:58s} {R[k]:9.1f} {A[k] if A else 0:13.1f} {B[k] if B else 0:16.1f}")
    if "--json" in sys.argv: json.dump({"team": R, "typed": A, "document": B}, open(sys.argv[sys.argv.index("--json") + 1], "w"), indent=1)
