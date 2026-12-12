# Comparing Spine's cases with the tester's, and the score

The tester's cases are the answer key. Each case is labelled once.

## Labels on Spine's cases
| Label | When |
|---|---|
| `matched` | Checks the same thing as one tester case: same situation, same action, same expected consequence. Wording, ids and step count don't matter. |
| `partial` | Same feature and situation as a tester case, but misses a key part of its check (a surface, one side of a contrast, the boundary value, the role). |
| `extra` | Not in the tester's list, but a real, correct test of this PRD that a senior QA would keep. |
| `wrong` | Not true to the PRD, contradicts another case, untestable or unmeasurable, or a duplicate of another Spine case. |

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
- Tester cases = all tester cases. Spine cases = matched + partial + extra + wrong.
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
