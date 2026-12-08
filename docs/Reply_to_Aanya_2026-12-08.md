# Reply to Aanya — 8 Dec 2026

Good progress. Answers in your order.

## 1. The scripts and knowledge files

All of them were lying untracked in four different checkouts (rca-wt, the main checkout, gap-wt, the DLF worktree). I have gathered them into rca-wt at the paths the setup brief names, so nothing in §2 of the brief has to change:

| Group | Where in rca-wt | Count |
|---|---|---|
| PO amendment helpers (`_prbuild`, `_rfp`, `_boq`, `_cur`, `_vbid`/`_vbidc`, `_award_pf`, `_submit`, `_extend`, `build-state`, `award`, `products`, …) | `prototype/scripts/poa/` | 45 |
| Console session + `poa-do` (Update PO Status, console look) | `procol-ui-tests/scripts/poa/` | 9 |
| Tie ranking (`tie-setup`, `tie-convert`, `tie-flow`, `tie-lots`, `tie-pending`, `tie-select`, `tie-withdraw`, `tie-reports`, `tie-probe`) + `_tie-template` | `prototype/scripts/` | 10 |
| Serial bidding (`serial-vendors`, `serial-vendor`, `serial-slr`, `serial-approver`, `serial-driver`) | `prototype/scripts/` | 5 |
| Email approvals (`ema-build`, `ema-flow`, `ema-flow-testuser`, `ema-flows-extra`, `ema-flow-fix`) | `procol-ui-tests/scripts/` | 5 |
| In-Principle (`ipa-owner-list`, `ipa-approvals-list`, `ipa-probe`, `ipa-flag-run`) + `_env-add`, `_approve` | `prototype/scripts/` | 6 |

Already on `demo` (you may have missed them): `aw-e2e-build.ts` and `aw-cleanup.ts` are in `procol-ui-tests/scripts/`, `matrixVendors.ts` is `prototype/src/checks/matrixVendors.ts`, `men-setup.ts` / `men-run.ts` are in `prototype/scripts/`.

The `learn` branch holds the rest: `dpo-restore-setup.ts`, `dpo-approve-pending.ts`, `dpo-login-check.ts` (in `procol-ui-tests/scripts/`), `settings_effects.py`, and the knowledge files under `prototype/knowledge/settings/` (`refusing-settings`, `config-places`, `config-ideas`) and `prototype/knowledge/product/` (`permissions`, `greyed-out`, `required-fields`). `learn` is `demo` plus 113 commits, no divergence, so it merges clean whenever we decide to.

Pushed today: `spine/demo` now ends at the commit "Set-up scripts gathered for the procol-setup skill …" (this reply and the setup brief are in `docs/` on it), and `spine/learn` is new at a6b1edf8 (8 Dec, feature packs 49 + 31 cases on it). Branch from `demo` as before; read `learn`'s knowledge files with `git show learn:<path>` as the brief says.

Scanned before pushing: no keys, no OTPs, no phone numbers, no personal emails in any of them. Every script takes its session from env or the `.auth` files, which stay untracked.

## 2. QA users on DEMO (28397–28400)

Yes, activate them. Do it as the DEMO QA buyer from the Users screen (Settings → Users → the user → Active), or through the console if the screen refuses; then add them to the QA team by name. If the team add is refused again, send the refusal's own words and the user id, not a guess at the cause. Record all four in `qa-identities.json` with `plays` filled in, so the second-person pool reads them.

## 3. Approver workflows on DEMO for EST-RND-002 and FPN-POL-005

Yes, with put-back the same day. The DEMO workflow change is compare first, change, run the two cases, put back the same day, and the diff of before/after goes in your stand-up. Never touch Amity's workflows (the QA ones were deleted on 20 Nov on purpose and stay deleted; 7145/7146 are dev's).

## 4. Embeddings and the old key

The budget is a weekly cap, $250 per 7 days, and it reset this morning (Monday 05:30 IST). Checked at 8 Dec: spend $0.02 of $250, next reset 14 Dec 00:00 UTC. So the old key is not over budget any more, the search index can leave its local backup today. Keep the chat work on the GPT-6 key as you have it; use the old key only for embeddings so the cap lasts the week. If spend reaches $100 before Thursday, say so in the stand-up and we decide what to cut. Raising the cap is Animesh's ask to the gateway owner, not something we can do.

## 5. llm.ts

Fine to commit on `aanya` as long as the key and the Astra lock come from env (no key string in the file, the lock readable as one env flag with a comment saying who may lift it). Please show the diff in the stand-up and keep the old behaviour when the env is unset.

## 6. Commits

Yes, separate commits: runner fixes (cause B stop, Invite Vendor guard, cause A build-from-own-numbers), the setup skill + recipes.json, llm.ts. Push `aanya` and I will fast-forward `demo` to it after a read.

## Two things I want to see next

- The 35 Exact baseline tally, run with the three fixes, in the same five-cause table as 1 Dec. That is the number everything else is measured against.
- `EXECUTION-CONTRACT.md` before Day 2 of the setup brief, because `needs.ts` reads the case in the contract's shape.
