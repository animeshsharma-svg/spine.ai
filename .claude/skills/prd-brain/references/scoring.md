# Comparing Spine's cases with the tester's, and the score

The tester's cases are the answer key. Each case is labelled once.

## Labels on Spine's cases
| Label | When |
|---|---|
| `matched` | Checks the same thing as one tester case: same situation, same action, same expected consequence. Wording, ids and step count don't matter. |
| `partial` | Same feature and situation as a tester case, but misses a key part of its check (a surface, one side of a contrast, the boundary value, the role). |
| `extra` | Not in the tester's list, but a real, correct test of this PRD that a senior QA would keep. |
| `not_needed` | Not false, but a senior QA would drop it: a duplicate or near-duplicate of another Spine case, a fragment of one, a set-up / prep step written as a case, a config or report read with no user action, or something the PRD says not to test. |
| `wrong` | Not true to the PRD or can't work: contradicts the PRD or another case, assumes something the PRD rules out, needs invented data or a harness that doesn't exist, an expected result that can't fail (either-or, "to confirm"), unmeasurable, or harmful on a shared setup. When a case is both, `wrong` wins. |

## Labels on the tester's cases
| Label | When |
|---|---|
| `found` | Some Spine case fully checks it — its paired case, or a dense case that lists it in `alsoCovers`. |
| `partial` | The best Spine case only partly checks it. |
| `missed` | No Spine case covers it. |

## Pairing rules (changed 12 Dec, before any platform score was seen)
- Coverage is counted **from the tester's side**, precision **from Spine's side**. A dense Spine case that fully checks
  three tester cases earns all three as `found` (list the extra ones in `alsoCovers`): writing fewer, denser cases is the
  method and must not cost coverage.
- A Spine case is `matched` if it fully checks at least one tester case, `partial` if it only partly checks one.
- Two Spine cases that fully check the same tester case: the second is `extra` if it adds a real check, else `wrong`
  (duplicate).
- The record or field the tester's case names is part of its check: the same check done on a different record (vendor
  instead of cost center) is `partial`, not `found` (12 Dec, PRD 3).
- When unsure between two labels, take the lower one and say why.
- The tester approves the labels. Their correction wins and becomes a lesson if it shows a pattern.

## The numbers
- Tester cases = all tester cases. Spine cases = matched + partial + extra + not_needed + wrong.
- Missed = tester cases − found − partly (tester side).
- **Coverage** (recall) = (found + ½ partly) ÷ tester cases — how much of the tester's work Spine also did.
- **Precision** = (matched + ½ partial + extra) ÷ Spine cases — how much of what Spine wrote is worth keeping.
- **F1** = 2 × coverage × precision ÷ (coverage + precision).
- The page adds all PRDs' counts together before dividing (so a big PRD weighs more than a small one).

## `compare.json`
```json
{
  "prd": "Several POs from one award", "module": "PO", "date": "2026-12-12", "tag": "Aanya", "source": "prd-brain",
  "spine":  [{"id": "TC-01", "label": "matched", "tester": "T-03", "alsoCovers": [], "why": "same split-by-vendor check, PDF included"}],
  "tester": [{"id": "T-03", "label": "found", "spine": "TC-01", "why": ""}],
  "newLessons": ["L-15"],
  "notes": "missed both permission cases; wrote 2 duplicates on the PDF"
}
```
`tools/score.py` checks that every `found` / `partial` tester case names a Spine case that really claims it (paired or
in `alsoCovers`) and prints the page row.

## The 4 tags in the accuracy report (Aanya, 15 Dec 2026)
The report speaks in four tags only:
| Report tag | Labels | Counted on |
|---|---|---|
| **Good** | `matched` + `partial` + `extra` (a correct case a QA would keep, in the human set or not) | generated cases |
| **Not needed** | `not_needed` | generated cases |
| **Wrong** | `wrong` | generated cases |
| **Not generated** | tester `missed` (tester `partial` shows as "partly generated") | human cases |

- **Accuracy** = Good ÷ generated cases.
- **Bugs covered** = (found + ½ partly) ÷ human cases — every human case is one bug check; a half-right case earns half.
- **Overall score** = F1 of bugs covered and precision (precision still counts a `partial` as ½).
- Report: `python3 tools/report.py` → one light HTML page over every run folder with a `compare-platform.json`.
- The 3 PRDs of 12 Dec were re-tagged on 15 Dec (old `wrong` split into `wrong` / `not_needed`); the old labels are in
  `compare-platform.v1.json`. Aanya approves the split like any other label.
