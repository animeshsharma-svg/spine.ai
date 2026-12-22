# Lessons

Read every lesson before writing cases. Each is a general rule; none holds PRD text or client data.
Format: `L-n · rule` / why / seen in (runs) / added (date, by).
New lessons go at the bottom with the next number. Merge, don't duplicate.

## Seeded from Aanya's reviews (10 and 12 Nov 2026)

**L-1 · The expected result is a concrete consequence you can see, never "works" or "is applied".**
Why: review of the credit-note set found cases that only confirmed. Seen in: credit-note PRD (Nov). Added 12 Dec, Aanya.

**L-2 · A change and what must stay unchanged go in the same case: the lines you didn't touch, and a matching record shown beside the mismatched one.**
Why: a freeze rule was split into two one-sided cases, so neither proved it. Seen in: credit-note PRD; PRD 1 (untouched lines, matched-vs-mismatched contrast). Added 12 Dec, Aanya.

**L-3 · A value that shows on several surfaces (detail, list, PDF, Excel, email, API) is checked on all of them in one case.**
Why: no cross-surface case in the credit-note set. Seen in: credit-note PRD; PRD 2 (vendor portal view skipped). Added 12 Dec, Aanya.

**L-4 · Never write a case that assumes something the PRD forbids; no two cases may contradict each other.**
Why: a case added a line to a closed PO. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-5 · Anything you can't measure gets a method and a threshold, or the type Observation.**
Why: "about 10× faster" with no way to check it. Seen in: credit-note PRD. Added 12 Dec, Aanya.

**L-6 · For every master record the PRD touches, test rename, deactivate and delete (and merge only if the product has a merge), and what happens to records already using it — only the actions a tester can do on screen.**
Why: deactivate / delete / merge edges were missing. Seen in: credit-note PRD; narrowed after PRD 3, where it produced an invented vendor merge. Added 12 Dec, Aanya.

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

**L-12 · A settings-driven feature gets cases with the setting on, off, and switched back — when a tester can switch it. A developer rollback script is never a case (L-29).**
Why: configuration and rollback were in the brief's coverage list but often skipped. Seen in: brief, 12 Nov. Added 12 Dec, Aanya.

## Learned from scored PRDs

**L-13 · Every control the PRD names (a field, button, drawer, menu item) gets a case that uses it: set it, change it, clear it, put it back.**
Why: a re-link field, a re-run button and an upload drawer were named but never pressed. Seen in: PRD 1 (brain 6, platform 7). Added 12 Dec, Aanya.

**L-14 · After every change or refusal, check the way back: undo it and see the old state return; fix the cause and see the refused action now go through.**
Why: set-back, fix-and-retry and restore steps were skipped. Seen in: PRD 1 (brain 4, platform 7). Added 12 Dec, Aanya.

**L-15 · When the PRD gives exact words (an error, a toast, a drawer row), the expected result quotes them word for word.**
Why: cases checked "refused" but not the message the PRD names. Seen in: PRD 1 (brain 3, platform 4). Added 12 Dec, Aanya.

**L-16 · Keep every visible consequence the PRD lists for a step in that step's expected result: status, header, icon, drawer row, counts.**
Why: split cases kept the status and dropped the icon or the drawer row. Seen in: PRD 1 (platform 12). Added 12 Dec, Aanya.

**L-17 · When a rule runs on two sides or roles, check the second side where its screen or trigger differs; when the steps are the same, list both sides in one case instead of writing a twin.**
Why: the brain skipped the second side twice; the platform wrote 13 near-identical twins. Seen in: PRD 1 (brain 2, platform 13). Added 12 Dec, Aanya.

**L-18 · Every input value gets its variants: equal to the limit, just over, a different format of the same value, and blank.**
Why: format and blank variants of a code field were not tried. Seen in: PRD 1 (brain 2, platform 1). Added 12 Dec, Aanya.

**L-19 · On an end state (cancelled, closed, rejected) try the action that must be refused and check the message, not just the status.**
Why: end states were checked without trying a change on them. Seen in: PRD 1 (brain 2, platform 2). Added 12 Dec, Aanya.

**L-20 · Every expected result must be able to fail. Never "A or B", "as before" or "equals the baseline"; never a case that reads developer config instead of doing the action (see L-26 for the check the PRD itself names).**
Why: cases that pass whatever happens, and cases built from the setup / rollback notes. Seen in: PRD 1 (platform 10). Added 12 Dec, Aanya.

**L-21 · Respect the PRD's "don't test this by hand" list: no cases for those statuses or flows; put the doubt in Open questions.**
Why: cases for approval and automation statuses the PRD said to leave alone. Seen in: PRD 1 (platform 3); PRD 2 (platform 3: a "separate fix", a status UAT never had, a record only a developer can make). Same for data the PRD says can't be set up: use the substitute it names. Added 12 Dec, Aanya.

**L-22 · For anything the PRD calls "not built yet / later phase", one case still runs the real action end to end (submit, release) and records what happens — the live build can already differ from the document.**
Why: the tester found three "not checked yet" items blocking live; the case only confirmed the fields were ignored. Seen in: PRD 1 (brain 3). Added 12 Dec, Aanya.

**L-23 · If the PRD states the result, or its rule lets you work the result out, that is the expected result — never an Observation, "record what you find" or an open question.**
Why: a case asked what happens when the PRD says it. Seen in: PRD 1 (brain 1); PRD 3 (brain 4 "record which one" cases where the closing-time rule gave the answer). Added 12 Dec, Aanya.

**L-24 · After the main check, carry the flow one step further: open and edit what was created, look at it from the other party's side (vendor portal, approver), retry from the page you left.**
Why: cases stopped at the status and dropped the tester's follow-through step. Seen in: PRD 2 (brain 3). Added 12 Dec, Aanya.

**L-25 · When the PRD gives a list (statuses, roles, document types), one case walks the whole list and checks each item.**
Why: a six-status list was spread over three cases, so none checked it whole. Seen in: PRD 2 (brain 2). Added 12 Dec, Aanya.

**L-26 · When the PRD names a check that proves the result (a versions-list rule, a developer query, a sign-off check), write it as a case with that check and its pass rule.**
Why: the PRD's own proof check was treated as a "tell the developer" fallback, not a case. Seen in: PRD 2 (brain 1). Added 12 Dec, Aanya.

**L-27 · Setup steps (approve, reject, release, create the record) go in the preconditions, never as cases of their own; a case must contain the check the feature is about.**
Why: approve / reject / release steps with no guard check were written as test cases. Seen in: PRD 2 (platform 5). Added 12 Dec, Aanya.

## Guard rails (12 Dec, after three PRDs)
Checklists in the lessons above apply only to what the PRD and the product really offer. When a lesson and the PRD pull
different ways, the PRD wins.

**L-28 · Never invent a feature, control or expected value the PRD doesn't state. A checklist item the product doesn't have (a merge, a toggle, a role) becomes an open question, not a case.**
Why: vendor merge and "open lines go blank" were made up to satisfy checklists. Seen in: PRD 3 (brain 2). Added 12 Dec, Aanya.

**L-29 · Never write a case that runs a destructive or environment-wide operation on shared UAT (reset, rollback script, delete-all, re-enable for everyone). Put it in Open questions for the developer.**
Why: a case ran the snapshot `--reset`, which would wipe every snapshot on shared UAT. Seen in: PRD 3 (brain 2). Added 12 Dec, Aanya.

**L-30 · When the PRD offers the same check through something the tester can change on screen and something only a developer can change, use the tester's one (the PRD's named login tells you which).**
Why: cases renamed the vendor (developer-only) where the tester renames a cost center. Seen in: PRD 3 (brain 5). Added 12 Dec, Aanya.

## Permission features (18 Dec 2026, from the execution side)

**L-31 · For a permission feature, every role gets at least one allowed and one blocked case, each checked on the screen AND through the API, and every blocked case also checks that nothing was saved.**
Why: a hidden button is not a block and a shown one is not permission; refusals were counted without reading the record. Seen in: sourcing roles run (306 cases, Dec). Added 18 Dec, Animesh.

**L-32 · Write one case per permission on its own (only that permission held) plus one for a sibling permission of the same group that must stay blocked.**
Why: role-level cases hid which permission actually opened an action. Seen in: sourcing roles V2 test plan. Added 18 Dec, Animesh.

**L-33 · A permission never replaces another rule: write cases where the user HOLDS the permission and must still be blocked (not visible, not the owner, someone else's draft, not assigned).**
Why: a permission check can be added in place of a visibility or ownership check by mistake. Seen in: sourcing roles V2 test plan. Added 18 Dec, Animesh.

**L-34 · For every blocked action, try each other way in: the API directly, the mobile app, an Excel upload, and another record's id.**
Why: a block on one path left the same action open on another. Seen in: sourcing roles V2 test plan. Added 18 Dec, Animesh.

**L-35 · The expected result of a permission case comes from the requirement or the client's matrix, never from what a role holds today; a difference is an open question.**
Why: roles on the test company drifted from the client's matrix. Seen in: sourcing roles run. Added 18 Dec, Animesh.

