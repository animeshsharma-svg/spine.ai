"""Show approved cases from the bank as examples for the writer (only cases a tester marked Keep are ever in it).

    python3 bank.py [--module PO] [--exclude-run <run folder name>] [--n 8] [--stats] [--bank <file>]

Same-module cases come first, then the rest, spread over case types so the examples aren't all one kind.
Always pass --exclude-run for the PRD being written, so the writer never sees its own run's cases.
"""
import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

BANK = Path(__file__).resolve().parents[4] / "prototype" / "data" / "prd-brain" / "bank" / "approved.json"


def pick(cases, n):
    """Round-robin over types so a handful of examples covers Positive, Negative, Boundary, ..."""
    groups = defaultdict(list)
    for c in cases:
        groups[c.get("type") or "?"].append(c)
    out = []
    while len(out) < n and any(groups.values()):
        for t in sorted(groups):
            if groups[t] and len(out) < n:
                out.append(groups[t].pop(0))
    return out


def show(c):
    steps = c.get("steps") or []
    steps = "\n".join(f"   {i}. {s}" for i, s in enumerate(steps, 1)) if isinstance(steps, list) else f"   {steps}"
    lines = [f"### {c.get('title')}  ({c.get('type')}, {c.get('priority')}, {c.get('module')})",
             f"From: {c.get('prd')} · {c.get('source')} · kept {c.get('approvedOn')}"
             + (" · tester edited " + ", ".join(c["editedByTester"]) if c.get("editedByTester") else "")]
    for r in c.get("ruleText") or []:
        lines.append(f"Rule: {r}")
    lines += [f"Scenario: {c.get('scenario')}", f"Preconditions: {c.get('preconditions')}", "Steps:", steps,
              f"Data: {c.get('data')}", f"Expected: {c.get('expected')}"]
    if c.get("comment"):
        lines.append(f"QA Comment: {c['comment']}")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--module")
    ap.add_argument("--exclude-run")
    ap.add_argument("--n", type=int, default=8)
    ap.add_argument("--stats", action="store_true")
    ap.add_argument("--bank", default=str(BANK))
    a = ap.parse_args()

    p = Path(a.bank)
    if not p.exists():
        print("Approved bank is empty (no reviewed sheets yet) - write from the lessons only.")
        return
    cases = json.load(open(p)).get("cases", [])
    if a.exclude_run:
        cases = [c for c in cases if c.get("run") != a.exclude_run]

    if a.stats:
        by = defaultdict(int)
        for c in cases:
            by[(c.get("module") or "?", c.get("source"))] += 1
        print(f"{len(cases)} approved cases from {len({c.get('run') for c in cases})} runs")
        for (m, s), k in sorted(by.items()):
            print(f"  {m:<20} {s:<9} {k}")
        return

    mod = (a.module or "").strip().lower()
    same = [c for c in cases if mod and (c.get("module") or "").strip().lower() == mod]
    rest = [c for c in cases if c not in same]
    chosen = pick(same, a.n)
    chosen += pick(rest, a.n - len(chosen))
    if not chosen:
        print("No approved cases to show - write from the lessons only.")
        return
    print(f"{len(chosen)} approved examples ({len(same)} in this module, {len(cases)} in the bank)."
          " They show the level of detail testers keep - never copy their facts.\n")
    print("\n\n".join(show(c) for c in chosen))


if __name__ == "__main__":
    sys.exit(main())
