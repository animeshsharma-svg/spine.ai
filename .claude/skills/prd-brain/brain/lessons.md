# Lessons

Read every lesson before writing cases. Each is a general rule; none holds PRD text or client data.
Format: `L-n · rule` / why / seen in (runs) / added (date, by).
New lessons go at the bottom with the next number. Merge, don't duplicate.

## Seeded from Aanya's reviews (10 and 12 Nov 2026)

**L-1 · The expected result is a concrete consequence you can see, never "works" or "is applied".**
Why: review of the credit-note set found cases that only confirmed. Seen in: credit-note PRD (Nov). Added 12 Dec, Aanya.

**L-2 · A change and what must stay unchanged go in the same case.**
Why: a freeze rule was split into two one-sided cases, so neither proved it. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-3 · A value that shows on several surfaces (detail, list, PDF, Excel, email, API) is checked on all of them in one case.**
Why: no cross-surface case in the credit-note set. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-4 · Never write a case that assumes something the PRD forbids; no two cases may contradict each other.**
Why: a case added a line to a closed PO. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-5 · Anything you can't measure gets a method and a threshold, or the type Observation.**
Why: "about 10× faster" with no way to check it. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-6 · For every master record the PRD touches, test rename, deactivate, delete and merge separately, and what happens to records already using it.**
Why: deactivate / delete / merge edges were missing. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-7 · Add a timing case for each action two people can do at once or one person can press twice.**
Why: races were missing. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-8 · A known bug or "current behaviour" is a Bug-confirm case with `[BUG-CONFIRM]` / `[KNOWN BEHAVIOUR]` and its cause in the QA Comment, never a silent pass.**
Why: a bug-confirming case passed silently. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-9 · Titles say what the tester does and what happens, in 12 everyday words or fewer; no PRD phrasing, no "the system".**
Why: first real PRD's cases read like the document. Seen in: first PRD (10 Nov). Added 12 Dec, Aanya.

**L-10 · Fewer, denser cases: 1–4 per scenario, each proving a lot.**
Why: thin cases padded the set. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-11 · Every assumption is written in the QA Comment; anything the PRD leaves open goes to Open questions.**
Why: hidden assumptions made cases look wrong to the reviewer. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-12 · A settings-driven feature gets cases with the setting on, off, and switched back.**
Why: configuration and rollback were in the brief's coverage list but often skipped. Seen in: brief, 12 Nov. Added 12 Dec, Aanya.

## Learned from scored PRDs
(none yet)
