# The statuses Procol's records move through

Read from Procol's code (no model): each record's statuses as the server stores them, what the screen calls a status where its English file names it ("shown as"), and what in the server sets it, with the condition it checks. A case about "the status after …" expects the shown word; a status with no setter listed is set elsewhere (a job, a migration) or by a shared method.

## Admin & Configuration
### company (status)
- in active — set by companies controller — remove vendor for broker; create service — update user when user category != category user wants to create; companies helper — link phone with email
- active
- signup pending — set by create service — execute
### company lead (status)
- invited
- joined
- registered
- not registered
### team invitation (status)
- pending
- complete
### team member (status)
- in active
- active
- blocked
### user intent (status)
- in active
- active
- converted

## Analytics & Reporting
### report (status)
- in active
- active — set by awarding sheet report worker — perform when report; po report worker — generate and deliver
- draft

## Approval Engine
### approval request (status)
- in active
- pending
- completed
- rejected
- expired
- withdrawn — set by fx automation engine service — withdraw approval when approval request is given; has approval methods — withdraw approval request
- modified — set by has approval methods — create modified approval request
- superseded — set by has approval methods — supersede approval request
### approval step (status)
- in active
- scheduled
- pending
- completed
- rejected
- expired
- withdrawn — set by has approval methods — withdraw approval request
- modified
- superseded — set by has approval methods — supersede approval request
### approver (status)
- in active
- scheduled
- pending
- completed
- rejected
- expired
- delegatee in active
- withdrawn — set by has approval methods — withdraw approval request when approver pending? or approver scheduled?
- modified
- superseded
### approver trail (status)
- in active
- scheduled
- pending
- completed
- rejected
- modified
### delegation (status)
- in active
- active
- expired
- cancelled
- scheduled
### team delegations mapping (status)
- in active
- active
- expired
- cancelled
- scheduled
### workflow run (status)
- in active
- stopped — set by workflow run step — reject intake request
- succeeded — set by workflow run step — handle approval completion afterflow; approval service — create approval request
- quota exceeded
- internal error
- timeout
- failed
- paused
- running
- active
- error
- not started
- withdrawn — set by intake controller helper — withdraw intake request
### workflow run step (status)
- in active
- stopped
- succeeded
- quota exceeded
- internal error
- timeout
- failed
- paused
- running
- active
- error
- not started
- withdrawn

## Contract Module
### contract (status)
- in active
- active
- completed
- cancelled
- draft

## Intake Management
### intake product (status)
- in active — shown as "Inactive"
- active — shown as "Active"
- draft
### intake request (status)
- in active — set by intake requests controller — destroy; intake requests controller — run non flexi budget check
- active
- withdrawn — set by intake controller helper — withdraw intake request
- rejected — set by workflow run — trigger child workflow run when pr& rejected? and intake resubmit allowed; workflow run step — reject intake request
- completed — set by intake requests controller — issue request; workflow run — trigger child workflow run when intake request auto completion?
- to be completed — set by workflow run — trigger child workflow run
- draft
- deleted — set by workflow run — trigger child workflow run
- in approval

## Integration Hub
### fx field response (status)
- in active
- active
- rejected
### fx response (status)
- in active — set by fx response service — delete record when not fx response update
- active
- draft
- rejected
- requested — set by additional requests helper — mark fx response as requested
### integration instance (status)
- draft
- active
- inactive
- error
- deleted
### integration template (status)
- draft
- active
- inactive
- deleted

## Master Data Management
### invitations context item mapping (status)
- in active
- active
- accepted
- rejected
- revoked
### product (status)
- in active — shown as "Inactive"
- active — shown as "Active" — set by products controller when approval workflows is empty
- deleted — set by products controller — destroy
- draft — set by products controller — create; products controller
- in review — set by products controller — submit for approval when approval response is given
- rejected
### product bulk upload job (status)
- in progress — shown as "In Progress"
- success
- failed — shown as "Failed"
### product category (status)
- in active
- active
- deleted
- void
### product sample (status)
- requested
- seller denied
- seller dispatched
- buyer received
- buyer not received
### purchase request item (status)
- in active
- active — set by update service pr parent service — call when not purchase request item active?
- completed
- in progress
- deleted — set by bulk pr item status worker
- hold — set by bulk pr item status worker when api response message is given and api response message in?
- approval in progress
- rejected
### tariff code bulk upload job (status)
- in progress — shown as "In Progress"
- success
- failed — shown as "Failed"
### tds section bulk upload job (status)
- in progress — shown as "In Progress"
- success
- failed — shown as "Failed"

## Other
### additional request (status)
- in active
- active
- revoke
- draft
### bulk upload (status)
- in progress — shown as "In Progress"
- success
- failed — shown as "Failed"
### delivery schedule (status)
- in active
- active
- requested
- rejected
- dispatched — set by delivery tracking — update delivery schedule when self item type == Order
- void — set by trade controller helper — edit delivery schedules when delivery schedule is given
### delivery tracking (status)
- in active
- active
- dispatched
### document (status)
- in active — set by documents controller — reference forms
- active
- draft
- deleted
### document response (status)
- in active
- active
- draft
- deleted
- amended
### download zip task (status)
- in active
- in progress
- success
- failed
### draft (status)
- in active — set by trade controller helper — set product details after edit
- active — set by document — make draft document response active
- closed
### email verification (status)
- pending
- verified
- expired
### external request (status)
- pending
- processing
- completed
- failed
### form mapping (status)
- in active
- active
- revised
### form page response (status)
- in active
- active
- draft
- rejected
### form response (status)
- in active
- active
- draft
- rejected — set by reject participant worker — reject template responses
### inbox attachment (status)
- pending
- completed
- failed
- rejected
- duplicate
### inbox email (status)
- accepted
- rejected
- failed
### invitations (status)
- in active
- active
- accepted — set by companies helper — link phone with email when invitations is given
- rejected
- revoked — set by user — revoke invitation for buyer
- in progress
- blacklisted
### ldc certificate (status)
- in active — shown as "Inactive"
- active — shown as "Active"
- cancelled — shown as "Cancelled"
### order (status)
- active — set by order item — update order status when active , dispatched include? order status and quantity approved > 0
- dispatched
- partially received
- fully received
- payment complete
- in active
### pinboard chart filter mapping (status)
- in active
- active
- abstract
### purchase request (status)
- in active — shown as "Inactive"
- active — shown as "Active" — set by purchase request item — restore when purchase request items is given
- completed — set by purchase requests controller — sync pr and line item statuses when purchase request all items closed?
- in progress — shown as "In Progress"
- deleted
- approval in progress — set by purchase requests controller — delete or reject items
- rejected
### response mapping (status)
- in active
- active
- rejected
### scheduled job (status)
- in active
- active — set by scheduled jobs controller — handle resume
- paused — set by scheduled jobs controller — handle pause
- finished
- cancelled — set by scheduled jobs controller — handle terminate
### scheduled job execution (status)
- in progress
- completed
- failed
### task (status)
- in active
- pending
- completed
- missed
### third party communication client workspace (status)
- in active
- active
- pending

## Purchase Requisition
### pr creation job (status)
- pending
- processing
- successful
- failed — shown as "Failed"

## RFP / Technical
### evaluation (status)
- in active — set by evaluations helper — remove evaluators for eglitm when other scores is empty; reject participant worker — reject evaluations
- active — set by vendor onboarding prefill score worker — perform
- draft — set by proposal helper — create new evaluation score when new evaluation new record?
- requested
- revised
- peer review
- reevaluated
### evaluation score (status)
- in active
- active — set by additional request resolution helper — resolve additional request for reevaluation; additional requests helper — revoke pending requests for reevaluation; additional requests helper — update pending reevaluation requested evaluation scores
- draft
- requested
- revised
- peer review
- rejected
- reevaluation requested
- reevaluated

## Sourcing Events (RFX)
### bid (status)
- in active — set by bids controller — delete draft bid when bid update columns
- active
- selected
- revised
- rejected
- revoke
- requested
- pending
- anomaly detected — set by additional requests helper — create addition request for anomaly bid
- draft
- approval requested
### bid trade (status)
- in active
- active
- selected
- revised — set by forms helper — remove commercial bid for regretted items
- rejected
- revoke
- requested
- pending
### bid trade product (status)
- in active — shown as "Inactive"
- active — shown as "Active"
- selected
- revised — set by bids controller helper — create or revise line items when revised product status == in active
- rejected
- revoke — set by bids controller helper — create or revise line items
- requested
- pending
- anomaly detected
- draft
- negotiated — set by bids controller helper — create or revise line items
- surrogate btp withdrawn
### communication template (status)
- in active
- active
- draft
### event group (status)
- in active — set by resolve service — supersede parent event when event group trade requests where not; resolve service — discard update event when event group trade requests where not; create service — deactivate old trade when event group trade requests where not
- active
- draft — shown as "draft"
- withdrawn — shown as "withdrawn"
### event group line item (status)
- in active
- active
- draft
- deleted
### proposal (status)
- in active — set by proposal controller — discard draft proposal; transfer ownership service — transfer proposals when draft proposal is given; pr item hold worker — mark proposals in active for hold
- active
- selected
- draft — set by amendment service — restore proposals in actived by hold
- requested — set by purchase requests controller — start reorder approval
- rejected
- withdrawn — set by update service — withdraw event group
- reevaluated — set by additional request resolution helper — handle reevaluation for evaluation score
### template response (status)
- in active
- active — set by forms helper — create draft form response when skip draft response is given and skip draft response
- revised
- draft — set by forms helper — make template response draft from active; trade controller — create custom buyer form when template response is given and is retry flow
- accepted
- rejected — set by reject participant worker — reject template responses
- requested
- edit in review
### trade flexi mapping (status)
- in active
- active
- rejected
### trade product (status)
- in active — shown as "Inactive"
- active — shown as "Active"
- closed
- void
- cancelled
### trade request (status)
- in active — set by create service — deactivate old trade
- active
- closed — shown as "closed" — set by resolve service — close trade
- scheduled
- void — set by trade controller helper — check duplicate stages in draft event group
- withdrawn — shown as "withdrawn" — set by resolve approval — resolve create trade approval
- requested — shown as "requested"
- draft — shown as "draft"
- cancelled
### trade round (status)
- scheduled
- active
- executed
- void
### trade schedule (status)
- in active
- active
- closed
- withdrawn
- requested
- void

## Vendor Management
### buyer seller company mapping (status)
- in active
- active — set by users helper — update primary member details to company when buyer seller company mapping& status in?; accept service — accept invitation for vendor invite when not invitation inviter company vendor onboarding version
- invited
- onboarding in progress
- in review
- rejected
- in approval
- blacklisted
### p2p deferred vendor sync (status)
- pending
- synced
- failed
### vendor bulk upload job (status)
- in progress — shown as "In Progress"
- success
- failed — shown as "Failed"
- already mapped
### vendor detail update (state)
- initiated
- editing
- pending approval
- approved
- rejected
- expired
### vendor friend request (status)
- pending
- accepted
- rejected
### vendor validation history (status)
- pending
- passed
- failed
- skipped
- system error
- in active
