# Approval workflows

**A workflow is not a setting.** "No PO approval", "approval required", "the approver rejects" need a workflow that
exists, **applies** to this case, and **ends on a QA person or the login itself** — never a real one.

How one applies: team flows apply only to projects the TEAM owns (team buyer_hub / category scope); the pop-up auto-picks
the ONE that applies by the initiator's team role × product category × value; company flows come after team flows;
condition values are ids as strings (a uuid is accepted silently and never matches). A company's catch-all "test" flows
(rule true) catch every PO — know them before predicting "no match". Types: Bid Proposal (`close_event_group`), PR
removal, Material Creation, In-Principle, p2p_create_po…

Never touch: the dev's (Amity 7145 / 7146; DLF company flows 6815–6817; dev RFX-2376 request); Amity's QA workflows
(deleted by someone on 20 Nov — never re-create); never re-enable a workflow someone switched off.

### An approval workflow that applies and ends on a QA approver
When a case needs it    "approval required", "the approver approves / rejects", "PO approval", "award approval", In-Principle cases
Read first              the company's workflows of that type (`GET /approval_workflow/approval_flows?page=1&initiator_type=company`), their conditions and steps; which one the pop-up would pick for this case's initiator × category × value
Where it lives          `approval_workflow` flows (team or company)
How to do it            use an existing flow whose approver is the login itself or a QA identity; else create our own: names start `QA_Platform AW …` (or `QA_Platform IPA …`), `POST /approval_workflow/approval_flows/create_approval_flows {approval_flows:[{name, approval_type, config:{}, initiators, conditions, steps}]}`; "all must approve" = `no_of_approvals_required`; read it back (`GET …/approval_flows/<uuid>`)
Needs a yes?            the tester's / Animesh's yes for each workflow change on a company (Animesh, 3 Dec: "ask me first for each one and put it back afterwards"); our own QA flows on approved companies after that yes
Put back                delete only our own (`aw-cleanup.ts`; delete wants `{uuids:[…]}`)
Traps                   the workflow edit page is per TEAM and Save PATCHes every workflow of the team — block the PATCH on shared teams; Amity routes by team role × category × value — only "It hardware/software b" (7292, approver = the Support login) is safe; DLF rules 7285–7287 "wsadzx" → Shivlok (needs a team membership); PROCOL DEMO's QA approver 28398 exists but is inactive (3 Dec)
Code                    `prototype/scripts/ipa-setup.ts` (flow-read / flow / `--team`); `procol-ui-tests/scripts/aw-cleanup.ts`; `ema-flow.ts` (on demo since 8 Dec)

### No approval workflow applies ("approval absent")
When a case needs it    "PO approval = Absent", "award approval absent", "no approval", "the dedicated no-approval PO path"
Read first              every flow of that type and whether one applies to this case (catch-all "test" flows apply to everything)
Where it lives          the company's workflows (not a setting — a case that names it as a setting is sent back to the writer)
How to do it            run where no flow of that type applies to the case's initiator / category / value; never switch a client's flow off
Needs a yes?            switching off our own QA flow: none; anyone else's: never
Put back                our own flow back on
Traps                   1 Dec bug metric: "po approval absent" was read as a company setting and refused ("no setting in the catalogue clearly means that")
Code                    none yet

### Approve or reject as the approver
When a case needs it    "the approver approves", "reject with a remark", "approval request appears for the approver"
Read first              the pending task for this approver (`GET …/get_pending_approvals` with the approver's session); the TAT (an overdue step is useless)
Where it lives          the approver's Approvals screen
How to do it            screen: `/approvals?viewType=approver` → tick the "[RFX-…] title" row (`click{role:"checkbox", name:"row N"}`) → "Add Response" → popover "Approval Remarks *" → Approve / Reject (greyed until a remark; "Remark is necessary for approval"). API: `POST resolve_approval {approver_uuid: task.uuid, resolution: accepted|not_accepted}`; `resolve_additional_request` needs top-level `resolution`
Needs a yes?            none as the login itself or a QA approver; never as a real person
Put back                —
Traps                   approvals expire (TAT) — build and approve promptly (B20/B25; DEMO award TAT 1 min → "Overdue"); drawer cards are newest first and carry no project name → confirm in the DB after each card action
Code                    `resolve_approval` (`src/ui/ipaStates.ts`); `_approve.ts` (on demo since 8 Dec)

### Guard every Submit
When a case needs it    every "Submit Proposal" / "Submit for approval" a run presses
Read first              the workflow name and the approver(s) shown in the Submit window
Where it lives          the Submit window
How to do it            before pressing, read who it goes to; if it is not a QA person or the login itself, STOP
Needs a yes?            never send to a real person
Put back                —
Traps                   the Submit window on SLR listed real approvers; Amity "R&D b" routes to placeholder gmail users; never "Send for Validation" on GMMCO (it is a SAP test run)
Code                    none yet (the submit guard is Day 3–5 work)

### Withdraw an approval, or discard a failed award's draft
When a case needs it    "the initiator withdraws", "recall the approval", Start Awarding missing after a failed award
Read first              the proposal's state (SELECT)
Where it lives          the project page / proposal page
How to do it            withdraw approval: the unlabelled ⋮ beside "Go back to project" → Withdraw Approval (reason required); proposal page ⋮ right of Report → Withdraw Proposal; a failed API award leaves an empty DRAFT proposal that hides Start Awarding → `POST /proposal/discard_draft_proposal {proposal_id}`
Needs a yes?            none on our own event
Put back                —
Traps                   the empty draft proposal is invisible on screen but hides Start Awarding
Code                    `discard_draft_proposal` (`prototype/scripts/run-deep3.ts`, `send.ts`)

### Approval by email
When a case needs it    "approve from the email", "the approval email shows …"
Read first              where the mail goes on UAT: only `procol_variables.allowed_real_emails` (exact, plus-aliases one by one) leaves; the rest goes to Mailpit
Where it lives          the approver's mailbox (→ `other-people.md`)
How to do it            the buttons go to `company.email`; read the mail in Mailpit or the tester's own Gmail
Needs a yes?            the tester's own mailbox
Put back                —
Traps                   `ahoy_messages` proves rendering, not delivery; Graph-sent DLF mail is not even in Mailpit; ~45 min of mail kept
Code                    `menLib.ts` (Mailpit reader, Gulbrandsen run); none general yet
