"""compare.json -> counts, coverage / precision / F1, pairing problems, and the row for the PRD Case Accuracy page.

    python3 score.py <compare.json>
"""
import json
import sys
from pathlib import Path

SPINE = {"matched", "partial", "extra", "not_needed", "wrong"}
TESTER = {"found", "partial", "missed"}


def main(path):
    d = json.load(open(path))
    spine, tester = d.get("spine", []), d.get("tester", [])
    problems = []
    for c in spine:
        if c.get("label") not in SPINE:
            problems.append(f"Spine {c.get('id')}: label {c.get('label')!r} is not one of {sorted(SPINE)}")
    for t in tester:
        if t.get("label") not in TESTER:
            problems.append(f"Tester {t.get('id')}: label {t.get('label')!r} is not one of {sorted(TESTER)}")

    by_id = {c["id"]: c for c in spine}
    for t_ in tester:
        if t_.get("label") in ("found", "partial"):
            s = by_id.get(t_.get("spine"))
            if not s:
                problems.append(f"Tester {t_['id']} is {t_['label']} but names no Spine case")
            elif s.get("label") not in ("matched", "partial") or (s.get("tester") != t_["id"] and t_["id"] not in (s.get("alsoCovers") or [])):
                problems.append(f"Tester {t_['id']} names Spine {s['id']}, which does not claim it (tester / alsoCovers) or is {s.get('label')}")
            elif t_["label"] == "found" and s.get("label") == "partial" and s.get("tester") == t_["id"]:
                problems.append(f"Tester {t_['id']} is found but its paired Spine {s['id']} is only partial")

    # The tester's Keep / Reject (review.json from tools/review.py) wins over a label.
    rv = Path(path).parent / ("review-platform.json" if "platform" in (Path(path).name + str(d.get("source", ""))).lower()
                              else "review.json")
    if rv.exists():
        dec = {c["id"]: c["decision"] for c in json.load(open(rv)).get("cases", [])}
        for c in spine:
            k = dec.get(c.get("id"))
            if k == "reject" and c.get("label") in ("matched", "partial", "extra"):  # reject = wrong or not_needed
                problems.append(f"Spine {c['id']} is {c['label']} but the tester rejected it - label it wrong, or ask")
            elif k == "keep" and c.get("label") in ("wrong", "not_needed"):
                problems.append(f"Spine {c['id']} is {c['label']} but the tester kept it - ask which is right")
    else:
        print(f"(no {rv.name} yet - Keep / Reject not checked)")

    count = lambda xs, lab: sum(1 for x in xs if x.get("label") == lab)
    m, p, ev, nn, w = (count(spine, k) for k in ("matched", "partial", "extra", "not_needed", "wrong"))
    tt = len(tester)
    tf, tp = count(tester, "found"), count(tester, "partial")
    sp = m + p + ev + nn + w
    recall = (tf + 0.5 * tp) / tt if tt else None
    prec = (m + 0.5 * p + ev) / sp if sp else None
    f1 = None if recall is None or prec is None else (0 if recall + prec == 0 else 2 * recall * prec / (recall + prec))
    pc = lambda v: "—" if v is None else f"{v * 100:.1f}%"

    print(f"Tester cases {tt} · Spine cases {sp}")
    print(f"Tester side: found {tf} · partly {tp} · missed {tt - tf - tp}")
    print(f"Spine side:  matched {m} · partly {p} · extra useful {ev} · not needed {nn} · wrong {w}")
    print(f"Coverage {pc(recall)} · Precision {pc(prec)} · F1 {pc(f1)}")
    good = m + p + ev
    print(f"4 tags:      Good {good} · Not needed {nn} · Wrong {w} · Not generated {tt - tf - tp} (+{tp} partly)"
          f" · Accuracy {pc(good / sp if sp else None)} · Bugs covered {pc(recall)}")
    if problems:
        print("\nFix these before saving the score:")
        for x in problems:
            print(" -", x)
    row = {"date": d.get("date"), "prd": d.get("prd"), "module": d.get("module", ""), "tag": d.get("tag", "Aanya"),
           "writer": "Platform" if "platform" in str(d.get("source", "")).lower() else "Brain",
           "tester_total": tt, "found": tf, "tester_partial": tp, "matched": m, "partial": p, "extra_valid": ev, "not_needed": nn, "wrong": w,
           "lessons": len(d.get("newLessons", [])), "notes": d.get("notes", "")}
    print("\nRow for data/team/prd_runs:")
    print(json.dumps(row, ensure_ascii=False))
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main(sys.argv[1])
