# Which emails Procol sends

Read from Procol's server code (no model): each email, who receives it, its subject line as the code builds it (<…> is filled in from the record), and what in the server sends it, with the condition it checks. An email whose company has its own communication template may carry that template's subject and words instead. A case about an email expects this recipient and subject; an email not listed here is not sent by Procol's code.

## Admin & Configuration
- Email verification magic link — send magic link: to email, subject built from the record — sent by users helper
- Email verification — email verification: to to, subject "Email Verification Link" — sent by users controller when email verification save
- Intake share — intake share: to email, subject "Intake Request" — sent by access list
- Modify password — send change confirmation: to email, subject "Revision to your Procol account" — sent by users controller
- Modify password — send magic link: to email, subject "Reset your password" — sent by users controller
- New buyer invite — new buyer invite: to new user, subject "You have been invited to join <name> on Procol" — sent by user company mapping
- New vendor invite — new vendor invite: to user, subject built from the record — sent by user company mapping when self company category in?

## Analytics & Reporting
- Bulk report approval — email approval: to approver, subject "Approve Procol Bulk Data Report - <requested date>" — sent by reports controller when approval required?
- Buyer report — send leader ship report: to email, subject "Weekly Summary" — no caller found by name (sent from a job or a template)
- Buyer report — send report: to user, subject "Transaction report from <start date> to <end date>" — sent by buyer report worker when Rails application config send mail and email is given
- Client report — send weekly report: to user, subject "Procol Weekly Summary" — sent by weekly report worker when Rails application config send mail and (buyer is super admin or buyer has admin role) (and 1 more place)
- Daily customer report — daily customer report: to emails, subject "Daily Customer Report" — sent by daily customer report worker
- Daily customer report — daily procol stats: to emails, subject "Daily Stats" — sent by daily customer report worker
- Export report — send report email: to the people the caller passes, subject built from the record — no caller found by name (sent from a job or a template)
- User audit report — send report: to the people the caller passes, subject built from the record — sent by user audit reports controller when valid emails is given

## Approval Engine
- Approval delegation — delegation cancel: to delegator, subject built from the record — sent by delegations controller when delegation all approvals? (and 3 more places)
- Approval delegation — delegation end: to delegator, subject built from the record — sent by delegations controller (and 2 more places)
- Approval delegation — delegation schedule: to delegator, subject built from the record — sent by delegations controller when delegation all approvals? (and 3 more places)
- Approval delegation — delegation start: to delegator, subject built from the record — sent by delegations controller (and 2 more places)
- Approval status — approval status: to user, subject "<ref> | <title> | Intake Request Approval" — sent by approval request controller helper
- Daily approval — daily approval mail: to the people the caller passes, subject "Action Required: <count> Pending Approval<s if count 1> Need Your Attention" — sent by daily approval mailer worker
- Escalation — notify escalation user: to the people the caller passes, subject built from the record — sent by escalation service
- Escalation — notify original approver: to the people the caller passes, subject built from the record — sent by escalation service
- Reminder — reminder: to recipient, subject built from the record — sent by approval step when self pending? and Rails application config send mail
- Trade approval — trade approval: to email, subject built from the record — sent by trade approval all worker (and 1 more place)

## Contract Module
- Contract expire — send expire reminder: to email, subject "Contract Expiry Reminder" — sent by contracts expire reminder worker

## Intake Management
- Intake request — intake request status: to user, subject "<subject description>" — sent by pr creation service when Rails application config send mail (and 1 more place)

## Integration Hub
- Approval step addition — approval step addition initiator: to initiator, subject "Approval flow updated" — sent by fx response when not is step modified
- Approval step addition — approval step addition to approver: to additional approver, subject "You've been added to an approval step" — sent by fx response when not is step modified
- Bulk report — email report: to user, subject "Procol Data Report - <to date>" — sent by fx views controller (and 1 more place)

## Other
- App feedback — new feedback: to to, subject built from the record — sent by app feedback email worker when type == feedback
- App feedback — welcome email: to to, subject "New Registration on website" — sent by app feedback email worker
- App invite — invite via mail: to user, subject "You have been invited to use this app" — no caller found by name (sent from a job or a template)
- App invite — new invite mail: to user, subject "E-Auction, <company name>" — sent by app invite email worker
- App invite — new invite mail for procol bid: to user, subject "E-Auction, <company name>" — no caller found by name (sent from a job or a template)
- Approver invite — approver invite: to email, subject built from the record — sent by alert reminder worker when time == now (and 1 more place)
- Auction reschedule — auction reschedule auction team: to user, subject "📅 <ref> | Auction has been rescheduled by <event creator>" — sent by email notification worker
- Auction reschedule — auction reschedule buyer: to user, subject "📅 <ref> | Auction has been rescheduled by <event creator>" — sent by email notification worker when email is given
- Become buyer — become buyer: to to, subject "Become a buyer" — sent by app feedback email worker
- Bid accept — bid accept: to user, subject "Congratulations! Your bid is selected." — sent by email notification worker when user is given and email is given
- Bid rejection — bid rejection: to user, subject built from the record — sent by email notification worker
- Communication template — send template email: to recipient email, subject built from the record — sent by send (and 1 more place)
- Diwali greetings — diwali greetings: to vendor, subject "<name> wishes you a very Happy Independence Day 2023 🇮🇳" — sent by greetings controller when Time now to i < august 15 2023 9 am
- Event group withdraw — event group withdraw buyer: to email, subject "<event ref> | Project Withdrawn by <withdrawing user name>" — sent by email notification worker
- Event group withdraw — event group withdraw vendor: to email, subject built from the record — sent by email notification worker when email is given
- Event revise notification — event revise notification: to user, subject "<ref> | Event Revised" — sent by email notification worker
- Lot adjustment — lot adjustment notification: to the people the caller passes, subject built from the record — sent by additional request
- Lot adjustment — vendor lot adjustment notification: to the people the caller passes, subject built from the record — sent by additional request
- New bid — new bid: to recipient, subject "New Bid Placed by <bidder company name>" — sent by email notification worker (and 1 more place)
- New buyers and leads — new buyers and leads: to email, subject "New registered buyers and leads" — sent by new buyer and lead worker
- New communication module — chat assigned: to assignee, subject "<ref> | <query type> Query Assigned to You" — sent by new communication module worker
- New communication module — chat closed: to target user, subject "<ref> | <query type> Query marked as Resolved" — sent by new communication module worker
- New communication module — chat initiated: to target user, subject "<ref> | <query type> Query raised by <initiator name>" — sent by new communication module worker
- New communication module — chat reply: to target user, subject "<ref> | New Reply on <query type> Query" — sent by new communication module worker
- New communication module — purchase request chat update: to target user, subject "<rfq no> | Purchase request conversation update" — sent by new communication module worker
- New counter offer — counter offer reminder: to user, subject "[Reminder] Awaiting your response on counter offer" — sent by email notification worker
- New counter offer — counter offer to buyer: to user, subject "<ref>" — sent by email notification worker
- New counter offer — new counter offer: to user, subject "🚨 <ref> | Action Required: Counter Offer Sent by <company name>" — sent by email notification worker
- New device login — new device login: to email, subject "New device sign in" — sent by session when is login
- New event group — event group create: to the people the caller passes, subject built from the record — sent by email notification worker when email is given
- New trade request — auction create: to user, subject built from the record — sent by email notification worker when email is given
- New trade request — event expiry reminder buyer: to user, subject "🔔 <ref> | <rfx mode> submission is about to end" — sent by email notification worker
- New trade request — event expiry reminder vendor: to email, subject "🔔 <ref> | <rfx mode> submission is about to end" — sent by email notification worker when email is given (and 1 more place)
- New trade request — new basket event: to email, subject built from the record — sent by email notification worker when email is given and trade is basket auction?
- New trade request — new event draft buyer: to user, subject "<ref> | Action Required: Review & Publish Draft Auction" — sent by email notification worker
- New trade request — new event live buyer: to user, subject "New Event Live" — sent by email notification worker when request type == new event live to buyer
- New trade request — new event live vendor: to email, subject "<ref> | New Event Live by <name>" — sent by email notification worker (and 1 more place)
- New trade request — new event scheduled buyer: to user, subject "New Event Scheduled" — sent by email notification worker
- New trade request — trade sheet create: to email, subject "📅 <ref> | Auction is Scheduled" — sent by email notification worker when email is given
- New trade time — best offer ended to buyer: to user, subject built from the record — sent by email notification worker
- New trade time — best offer reminder to vendor: to user, subject built from the record — sent by email notification worker
- New trade time — quote best offer email vendor: to user, subject built from the record — sent by email notification worker
- Order generation — new order: to to, subject built from the record — no caller found by name (sent from a job or a template)
- Order generation — new purchase order: to to, subject built from the record — sent by order when self purchase order status == requested and purchase order is given and can send po generate email and order is given and user and user email
- Pr assignment — pr assignment: to email, subject "New PR Assignments" — sent by purchase requests controller when Current workspace send pr assignment notification?
- Pr complete deletion — pr items deletion notification: to the people the caller passes, subject built from the record — sent by purchase requests controller helper when Rails application config send mail
- Pr dormant notification — unlock notification: to recipients, subject "PR <pr no> has been unlocked and is available for sourcing events" — sent by purchase requests controller when Rails application config send mail
- Pr dormant unlock request — unlock request: to recipients, subject "Unlock requested for dormant PR <pr no>" — sent by purchase requests controller
- Pr hold notification — pr hold notification: to assignee, subject "Your <pr> is On Hold" — sent by email notification worker
- Pr rejection — pr rejection notification: to user, subject "Your PR <pr number>, created from <ir number>, has been rejected" — sent by email notification worker
- Purchase order — po failed: to the people the caller passes, subject built from the record — sent by email notification worker
- Purchase order — po generated: to the people the caller passes, subject built from the record — sent by email notification worker
- Remarks mention — awarding proposal mention mail: to email, subject built from the record — no caller found by name (sent from a job or a template)
- Remarks mention — fx response mention mail: to email, subject built from the record — no caller found by name (sent from a job or a template)
- Remarks mention — intake request mention mail: to email, subject built from the record — no caller found by name (sent from a job or a template)
- Remarks mention — technical stage proposal mention mail: to email, subject built from the record — no caller found by name (sent from a job or a template)
- Remarks mention — trade mention mail: to email, subject built from the record — no caller found by name (sent from a job or a template)
- Scheduled job — schedule created: to user, subject "<ref> | Recurring Schedule Created" — sent by scheduled job
- Scheduled job — upcoming execution: to user, subject "<ref> | Upcoming Recurring Event" — sent by upcoming email worker
- Send otpby mail — deliver otp mail: to email, subject built from the record — no caller found by name (sent from a job or a template)
- Send otpby mail — send open bids for viewing otp by mail: to email, subject "<event number> | OTP for Unlocking Bids on Procol" — no caller found by name (sent from a job or a template)
- Send otpby mail — send signup otp by mail v2: to email, subject "Code for Signup on Procol" — no caller found by name (sent from a job or a template)
- Send otpby mail — send verification otp by mail v2: to email, subject "Code for mail Verification on Procol" — no caller found by name (sent from a job or a template)
- Templated — generic email: to to, subject built from the record — sent by ask ai chats controller helper when ocr data is a? and ocr data error is given
- Test otpmailer — send otp mail test: to email, subject "OTP for Login to Procol" — no caller found by name (sent from a job or a template)
- Trade time extend — best offer time extension email vendor: to user, subject "Best Offer Submission Extended For <title> Event" — sent by email notification worker
- Trade time extend — trade time extend: to buyer email, subject built from the record — sent by email notification worker when email is given
- Trade withdraw — trade withdraw auction team: to user, subject "<ref> [Auction Withdrawn] <trade name>" — sent by email notification worker
- Trade withdraw — trade withdraw vendor: to email, subject "<ref> | Lot-<lot number> | <rfx mode> has been withdrawn" — sent by email notification worker when email is given (and 1 more place)
- Vendor assessment — capa issued: to user, subject "Action required: corrective and preventive action plan <ref>" — sent by create service
- Vendor assessment — capa outcome: to user, subject "<ref> has been <decision>" — sent by outcome service
- Vendor assessment — capa submitted: to user, subject "<name> has submitted <ref> for review" — sent by submit service
- Vendor onboarding — new prospect added to vendor management team: to vendor management client email, subject "New Vendor Prospect Added: <vendor name> - Action Required" — sent by invitations when not stopping invite for onboarding team and inviter company vendor onboarding version v2? and not skip vendor onboarding?
- Weekly automated — weekly automated: to user email, subject "Your Weekly Procurement Updates" — no caller found by name (sent from a job or a template)

## Purchase Requisition
- Clara pr to po report — scheduled report: to the people the caller passes, subject built from the record — sent by clara pr to po report worker
- Daily pr assignee reminder — daily pr reminder: to the people the caller passes, subject built from the record — sent by daily pr assignee reminder worker
- Pr dormant notification — dormant notification: to recipients, subject "PR <pr no> is overdue and has been locked from sourcing events" — sent by pr dormant notification job
- Pr line item clara report — scheduled report: to the people the caller passes, subject built from the record — sent by pr line item clara report worker
- Pr line item timeline report — pr timeline scheduled report: to the people the caller passes, subject built from the record — sent by pr line item timeline report worker
- Requisitioner notification — po released: to the people the caller passes, subject built from the record — sent by requisitioner notification worker
- Requisitioner notification — pr assigned: to the people the caller passes, subject built from the record — sent by requisitioner notification worker
- Requisitioner notification — rfq floated: to the people the caller passes, subject built from the record — sent by requisitioner notification worker

## RFP / Technical
- Daily pending evaluation — technical evaluation pending: to the people the caller passes, subject built from the record — sent by daily pending evaluation mailer worker
- Rfi evaluator — incomplete evaluation mail: to the people the caller passes, subject "<title> is pending for evaluation." — no caller found by name (sent from a job or a template)
- Rfi evaluator — reminder mail: to the people the caller passes, subject "Reminder - Evaluation Scheduled" — no caller found by name (sent from a job or a template)
- Rfi evaluator — stage live mail: to the people the caller passes, subject "<title> is LIVE for evaluation." — no caller found by name (sent from a job or a template)
- Rfp evaluator — notify buyer on technical evaluation submission: to event initiator, subject built from the record — sent by evaluations helper when add evaluators is given
- Rfp evaluator — notify evaluators on technical evaluation start: to evaluator, subject built from the record — sent by evaluations helper when add evaluators is given (and 1 more place)
- Tr reevaluation — reevaluation accept: to requested by, subject "<rfx no> Reevaluation Accept" — sent by tr reevaluation notification worker
- Tr reevaluation — reevaluation reject: to requested by, subject "<rfx no> Reevaluation Reject" — sent by tr reevaluation notification worker
- Tr reevaluation — reevaluation revoke: to requested from, subject "<rfx no> Reevaluation Revoke" — sent by tr reevaluation notification worker
- Tr reevaluation — reevaluation trigger: to requested from, subject "<rfx no> Reevaluation Trigger" — sent by tr reevaluation notification worker

## Reverse Auction
- Auction reschedule — deliver vendor mail: to email, subject built from the record — no caller found by name (sent from a job or a template)

## Sourcing Events (RFX)
- Auction reminder — auction reminder: to email, subject "<ref> | <event title> is scheduled" — sent by trade request when self bid start time - 24 hours > Time current (and 2 more places)
- Email bid — error submission: to user email, subject "Bid Submission Failure - <ref>" — sent by bids controller when error code is given or error message is given
- Email bid — successful submission: to vendor user, subject "Successful Bid Submission - <ref>" — sent by bids controller
- Event ownership transfer — event assigned: to new owner, subject "<rfx> | Event assigned to you" — sent by transfer ownership service
- Event ownership transfer — event unassigned: to previous owner, subject "<rfx> | You are no longer the owner of <rfx>" — sent by transfer ownership service
- Loa — send loa: to the people the caller passes, subject built from the record — sent by proposal when pending loa dispatch
- Lot split — lot split: to email, subject "<ref> | Lot <lot no> | Line Items Split to New Lot" — sent by event group
- New bid — surrogate bid notification: to vendor user, subject built from the record — sent by bid when self is surrogate bid?
- New trade request — event expiry buyer: to user, subject "<ref> | Ready for Evaluation" — sent by trade request when not self config send event mails to buyer == disable for buyer
- New trade request — new multi request: to user, subject "<title> - <new order request>" — no caller found by name (sent from a job or a template)
- New trade request — new request: to user, subject "<name> - <new order request>" — no caller found by name (sent from a job or a template)
- Scheduled job — schedule updated: to user, subject "<ref> | Recurring Schedule Updated" — sent by update service
- Vendor onboarding — onboarding process resolved to inviter: to email, subject "Vendor Successfully Onboarded: <vendor name>" — sent by template response
- Vendor onboarding — vendor onboarding submitted to initiator: to email, subject "Vendor Response Submitted: <vendor name>" — sent by template response
- Vendor stage submission — notify submission: to user, subject "<vendor name> has submitted their <stage name> response — <event title>" — sent by template response

## Vendor Management
- Invite — vendor invite: to invite info, subject "Reminder to join <name> on Procol." — sent by amns vendor invite reminder worker when invitations size == BATCH SIZE (and 2 more places)
- Rfi vendor — invitation mail: to the people the caller passes, subject built from the record — no caller found by name (sent from a job or a template)
- Rfi vendor — rfi incomplete mail: to the people the caller passes, subject "<title> 📄 Pending" — no caller found by name (sent from a job or a template)
- Rfi vendor — stage live mail: to the people the caller passes, subject "<title> 🔴 LIVE" — no caller found by name (sent from a job or a template)
- Seller report — send report: to user, subject "Transaction report from <start date> to <end date>" — sent by seller report worker when Rails application config send mail and email is given
- Vendor assessment — assessment resolution: to user, subject built from the record — sent by resolve service
- Vendor assessment — self assessment invite: to user, subject "<name> - Assessment requested" — sent by create service
- Vendor blacklist — send blacklist email to vendor: to user email, subject "Your company has been blacklisted" — sent by buyer seller company mapping when config value == enabled with communication to vendor
- Vendor discovery — vendor discovery email: to to, subject "Invitation" — sent by vendor friend request
- Vendor onboarding — onboarding event creation: to email, subject built from the record — sent by create service when start time > DateTime now (and 2 more places)
- Vendor onboarding — onboarding event creation to inviter: to email, subject "Vendor Onboarding Initiated: <vendor name>" — sent by create service when start time > DateTime now
- Vendor onboarding — vendor form submission: to vendor management client email, subject "Vendor Form Submission: <vendor name> - Action Required" — sent by vendor onboarding mailer worker (and 1 more place)
- Vendors missing phone number — phone reminder: to the people the caller passes, subject built from the record — sent by vendors missing phone number mailer worker
