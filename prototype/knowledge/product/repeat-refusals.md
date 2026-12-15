# What Procol says when something is done twice or is already happening

Read from Procol's code (no model): the server's numbered errors and the screen's messages that say something already exists, was already done, or is in progress, with the condition the server checks. A double-click, a second attempt or an at-the-same-time case expects these exact words; where none is listed, the code has no guard of its own and the case records what happens.

## Admin & Configuration
- the server refuses with "This email is already verified" when Current user is email verified?
- the server refuses with "User is already active in this company" when UserCompanyMapping active exists?
- the server refuses with "Email or Phone already present in system for different users"
- the server refuses with "Vendor Code or GST Number is already taken"
- the server refuses with "User Already exists as Vendor" when users exists? and Current user category == broker
- the server refuses with "User Already exists as Broker" when users exists?
- the server refuses with "Phone Already Registered" when users exists? and phone is given
- the server refuses with "This link has already been used to modify your password. Please re-submit the request from your account" when token issued at < password changed at and current password is given
- the server refuses with "Entity already exists" when Entity active exists?

## Approval Engine
- the server refuses with "Active delegation already present" when Delegation exists?
- the server refuses with "Delegator is already a delegatee" when not can create delegation

## Contract Module
- the server refuses with "Contract has no items to duplicate" when not contract order order items exists?

## Intake Management
- the server refuses with "Purchase Request creation retry already in progress" when intake request pr creation retry in progress?

## Integration Hub
- the server refuses with "Record already exists"

## Master Data Management
- the server refuses with "This Tax number appears to be registered with already registered firm. Please ask the manager of this firm to approve your account once you confirm details." when not existing company users exists?

## Other
- the server refuses with "Tax no. already registered with another company" when existing company is given and gst no is given
- the server refuses with "Already a connection" when connection is empty
- the server refuses with "Vendor Code has already been generated" when bsm integration status == generated
- the server refuses with "Order is already in process." when order purchase order status == requested
- the server refuses with "Order already generated." when order purchase order status == generated
- the server refuses with "Media logs for this order are already processed" when allowed media logs is empty and media log is given
- the server refuses with "PO number '<po number>' already exists. Please use a different PO number." when po number exists in workspace?
- the server refuses with "This message is already closed" when closed is given
- the server refuses with "Customer already exists" when customer is given
- the server refuses with "The invitation has already been accepted"
- the server refuses with "This email is already registered." when users is given
- the server refuses with "This email is already invited." when invitations context item mappings exists?
- the server refuses with "This email is already mapped to your network."
- the server refuses with "One or more items have already been partially closed." when items already partially closed is given
- the server refuses with "User Already exists as Buyer"
- the server refuses with "Vendor with this GST and address already exists"
- the server refuses with "A vendor with the same <fields> already exists" when tax no companies is given
- the server refuses with "Company with this <param> is already mapped with the buyer"
- the server refuses with "Invalid PR items or items already processed" when purchase request items count != pr item length
- Savings drawer (shared part): "Savings Strategy Already Present!"
- Records upload jobs screen: "In Progress"
- Add weighted params (shared part): "Duplicate"

## Sourcing Events (RFX)
- the server refuses with "Transaction in Progress" when fetch(bid identifier) is given
- the server refuses with "You cannot edit the time as proposals are already submitted." when time extension blocked? and (end time type is given or increase auction time is given)
- the server refuses with "An auction has already been made for this event." when TradeRequest where
- the server refuses with "Trade is already of auction type" when old trade auctioning?
- the server refuses with "A lot for one or more items already exists." when old lot tp & new lot tp) is given
- the server refuses with "A bid has already been placed from your team" when bid active? and params status in?
- the server refuses with "A bid has already been placed by your team" when bid company is part of subsidiary network?
- the server refuses with "You cannot remove a vendor who has already participated." when template responses is given and (trade request is rfi or rfp?)
- the server refuses with "A bid from your company is already pending approval. Only one bid per company is allowed at a time." when vendor has conflicting unregistered bid?
- Create order screen: "Column already exists"
- Sheet (shared part): "Duplicate"
- Order details screen: "This section already has the selected planner"
- Master qcs (shared part): "Download in progress..."

## Vendor Management
- the server refuses with "Company already exists" when company is empty
- the server refuses with "Invitation already sent" when already invited is given
- the server refuses with "Already a supplier" when Current workspace is allowed to trade with company
- the server refuses with "User already exists, Please check the details again." when user is given and user category == buyer
- the server refuses with "Vendor onboarding is already initiated for this email. Please contact support or use a different email." when vendor onboarding already initiated by email?
- the server refuses with "Vendor onboarding is already initiated for this phone number. Please contact support or use a different phone number." when vendor onboarding already initiated?
- the server refuses with "An active assessment already exists for this vendor and template. Close it before starting a new one." when duplicate
- the server refuses with "This response is already submitted" when parent response active?
- the server refuses with "Vendor code already exists" when duplicate
- Add vendor screen: "with the same phone number already exists. The new vendor profile will be added as a subsidiary account. Do you still want to continue?"
- src/redux/vendors/index.js: "Duplicate"
