# The support console (admin panel)

`console.ag-ri.in` (backend `sec-api.ag-ri.in`, build 9.4.x). Admin Controls open at `/controls` (the sidebar hides
some). Every API call from it carries `client_company_uuid=<client uuid>` (else 422 code 2 "Insufficient parameters").
Company list `GET /admin_configurations`. Switch company = localStorage `procol_support_dashboard_company`.

**Sign-in:** a colleague's or staff session — the tester signs in on the pane once; spine reuses it (saved in
`procol-ui-tests/.auth/console.json`, git-ignored, never printed; advise rotation after). `openConsoleAs` for the
client-side console (→ `sign-in.md`); for the staff console, the tester's own sign-in.

The console's templates#duplicate / update_po_status / orders#update have weak company checks (bugs PB-31, PB-55) —
never rely on them to "fix" another client's record.

| The case or PRD says | Console step | How |
|---|---|---|
| "the PO is generated / amend a generated PO" (M3M, any ERP-declining company) | Admin Controls → last item → **Update PO Status** | PO Number + Invoice Number = the PO's sourcing order id ("Sourcing Order" on the PO / `orders.invoice_no`); check `invoice_no` is unique first |
| "a hidden / Procol-only setting is on" | Admin Controls → company → the switch, or the staff-tab fetch | read first; restore after (→ `settings.md`) |
| "a new template / Template Studio / onboarding template" | Admin Controls → **Manage Templates** (Template Studio) | QA copies only; delete after (→ `templates.md`) |
| "copy a template" | `POST /templates/:id/duplicate` from the console session | from the client app it signs you out |
| "switch the company" (support accounts) | the company switch | only in support-company mode for a real CSM |
| "vendor onboarding / revalidation review" | the console's vendor screens | approvals go through the workflow — "Continue" SENDS |

### A PO marked generated (Update PO Status)
When a case needs it    "the PO is generated", "amend a generated PO", any amendment on a company whose ERP declines every PO
Read first              the order's `purchase_order_status` (0 not_requested / 1 requested / 2 generated / 3 declined) and `invoice_no` (must be unique)
Where it lives          the order
How to do it            console → Admin Controls → last item → Update PO Status: PO Number + Invoice Number = the sourcing order id
Needs a yes?            a console session the tester opened
Put back                — (list it)
Traps                   M3M declines every new PO ("Order Failed") — set the status before amending; never on another client's order
Code                    none yet

### Manage Templates (Template Studio)
When a case needs it    Template Studio, buyer-form / onboarding / intake templates
Read first              the company's templates (our QA ones start with the QA tag)
Where it lives          console → Admin Controls → Manage Templates
How to do it            every call carries `client_company_uuid`; runners `ts-api-run.ts`, `ts-ui-run.ts`
Needs a yes?            a console session; a yes for anything that becomes the company's ACTIVE template
Put back                delete our own after
Traps                   creating a buyer-form template makes it the company's active one
Code                    `ts-api-run.ts`, `ts-ui-run.ts` (on demo since 8 Dec)

### The console's company switch
When a case needs it    a support account that must act on a client
Read first              is the account a real CSM (support-company mode) or an ordinary mapped user?
Where it lives          localStorage `procol_support_dashboard_company`
How to do it            set it to the client's uuid in the staff / CSM tab only
Needs a yes?            the tester's console session
Put back                switch back
Traps                   set for an ordinary mapped user → every call in support-company mode → 101 on Save / Publish / End Submission (M3M, 1 Dec)
Code                    `consoleSession.ts` (on demo since 8 Dec)
