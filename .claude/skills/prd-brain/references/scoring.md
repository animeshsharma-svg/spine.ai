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
| `found` | One Spine case is `matched` to it. |
| `partial` | One Spine case is `partial` to it. |
| `missed` | No Spine case covers it. |

## Pairing rules
- **One to one.** A tester case pairs with at most one Spine case, and the other way round. Pick the closest.
- One Spine case that covers **two** tester cases (Spine merged them, e.g. all surfaces in one case): `matched` to the
  closer one; the other tester case is `partial` if the merged case fully checks it too — record it in `alsoCovers` so
  the tester can see it. (Merging is the method; it should not be punished as a miss.)
- Two Spine cases that together cover one tester case: the better one is `matched` or `partial`; the other is `extra` if it
  adds a real check, else `wrong` (duplicate).
- When unsure between two labels, take the lower one and say why.
- The tester approves the labels. Their correction wins and becomes a lesson if it shows a pattern.

## The numbers
- Tester cases = all tester cases. Spine cases = matched + partial + extra + wrong.
- Missed = tester cases − matched − partial.
- **Coverage** (recall) = (matched + ½ partial) ÷ tester cases — how much of the tester's work Spine also did.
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
`tools/score.py` checks the pairing (every `found` has a `matched` partner, every `partial` a `partial` one) and prints the
page row.
