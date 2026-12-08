# Other people, mailboxes, notifications, devices

Second person → `users-roles.md` / below. Approver → `workflows.md`. Vendor → `vendors.md`.

### A second person at the same time
When a case needs it    "as Buyer 2", "in another buyer session", "the approver submits while the drawer is open", "two requesters at the same time", "select Generate in both sessions at the same time"
Read first              the identity vault: a QA identity for each person, active in the company, signed in once this run
Where it lives          an actor pool per run: Buyer 1, Buyer 2, Approver, Vendor 1…n — each a QA identity with its own browser context and saved sign-in, opened only when a step names it
How to do it            steps name who acts ("As Buyer 2: …"); "at the same time" is a real step: two contexts ready on the same button, pressed together (or two API requests sent together), then read what the app did with the pair
Needs a yes?            the QA identities must exist (→ `users-roles.md`); never a real person
Put back                close the contexts
Traps                   PROCOL DEMO has the four QA users since 3 Dec but they are inactive (cannot sign in yet) — 7 of the 35 exact bug cases wait on them (cause C); check whether one buyer signed in twice signs the first out — if so, one QA buyer per lane
Code                    `src/checks/qaIdentities.ts`; `act_as` (planner); the actor pool and the "same time" step: none yet

### The same person in a second window
When a case needs it    "click Submit again while the first submission is processing", "open the same event in two tabs"
Read first              —
Where it lives          a second page in the same browser context (identity `buyer_tab2`)
How to do it            open a second page on the same session; act in both
Needs a yes?            none
Put back                close it
Traps                   —
Code                    none yet (`buyer_tab2` is not in this repo)

### A notification seen by its recipient
When a case needs it    "the approver receives a notification", "the bell shows …"
Read first              the recipient's own session
Where it lives          DynamoDB (`GET /notification/menu_items` with the recipient's session) — never Postgres
How to do it            sign in as the recipient (a QA identity) and read the menu items
Needs a yes?            the recipient must be a QA identity
Put back                —
Traps                   without that person's session the check is Blocked with the exact expected text
Code                    `notification/menu_items` (`pra-mine.ts`, `pra-notif-probe.ts`)

### An email in a mailbox
When a case needs it    "an email is sent to …", "approve from the email", "the email shows the vendor name"
Read first              where UAT mail goes: only `procol_variables.allowed_real_emails` leaves (exact; plus-aliases one by one); the rest goes to Mailpit `mailhog-dev.procol.tech` (~45 min of mail)
Where it lives          Mailpit, or the tester's own Gmail for real-mail cases
How to do it            Mailpit with curl (not python urllib); the tester's Gmail with their consent; wait ≥20 min before calling a consult / review mail missing
Needs a yes?            the tester's own mailbox
Put back                —
Traps                   `ahoy_messages` proves rendering, not delivery; Graph-sent DLF mail is not in Mailpit; Gmail stacks same-subject threads
Code                    `menLib.ts` (Mailpit, Gulbrandsen run); none general yet

### Manual by nature
When a case needs it    phone / SMS, the mobile app, SAP / ERP screens, Sentry, server logs, a dev-forced failure, a check that needs a person's judgement
Read first              the case's steps and expected result
Where it lives          outside what spine can reach
How to do it            the case says "For a person to check"; the resolver marks it so **before** the run, never after
Needs a yes?            —
Put back                —
Traps                   discovering it after the run wastes a set-up
Code                    `session/execution.ts` (`FOR_A_PERSON`: such cases are left out of the run)
