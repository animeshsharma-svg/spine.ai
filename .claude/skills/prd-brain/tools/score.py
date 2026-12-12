"""compare.json -> counts, coverage / precision / F1, pairing problems, and the row for the PRD Case Accuracy page.

    python3 score.py <compare.json>
"""
import json
import sys

SPINE = {"matched", "partial", "extra", "wrong"}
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
    used = {}
    for t in tester:
        if t.get("label") in ("found", "partial"):
            s = by_id.get(t.get("spine"))
            want = "matched" if t["label"] == "found" else "partial"
            if not s:
                problems.append(f"Tester {t['id']} is {t['label']} but names no Spine case")
            elif s.get("label") != want and t["id"] not in (s.get("alsoCovers") or []):
                problems.append(f"Tester {t['id']} is {t['label']} but Spine {s['id']} is {s.get('label')}")
            elif t["id"] not in (s.get("alsoCovers") or []):
                if s["id"] in used:
                    problems.append(f"Spine {s['id']} is paired with both {used[s['id']]} and {t['id']} (one to one)")
                used[s["id"]] = t["id"]

    count = lambda xs, lab: sum(1 for x in xs if x.get("label") == lab)
    m, p, ev, w = (count(spine, k) for k in ("matched", "partial", "extra", "wrong"))
    tt = len(tester)
    sp = m + p + ev + w
    recall = (m + 0.5 * p) / tt if tt else None
    prec = (m + 0.5 * p + ev) / sp if sp else None
    f1 = None if recall is None or prec is None else (0 if recall + prec == 0 else 2 * recall * prec / (recall + prec))
    pc = lambda v: "—" if v is None else f"{v * 100:.1f}%"

    print(f"Tester cases {tt} · Spine cases {sp}")
    print(f"Matched {m} · Partly {p} · Missed {max(0, tt - m - p)} · Extra useful {ev} · Wrong {w}")
    print(f"Coverage {pc(recall)} · Precision {pc(prec)} · F1 {pc(f1)}")
    if problems:
        print("\nFix these before saving the score:")
        for x in problems:
            print(" -", x)
    row = {"date": d.get("date"), "prd": d.get("prd"), "module": d.get("module", ""), "tag": d.get("tag", "Aanya"),
           "tester_total": tt, "matched": m, "partial": p, "extra_valid": ev, "wrong": w,
           "lessons": len(d.get("newLessons", [])), "notes": d.get("notes", "")}
    print("\nRow for data/team/prd_runs:")
    print(json.dumps(row, ensure_ascii=False))
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main(sys.argv[1])
