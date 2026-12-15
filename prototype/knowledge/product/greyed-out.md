# What Procol's screens grey out, and while what

Read from the screen code (no model): each control that can be greyed out, its own label, and the condition in
plain words (the names in the code, made readable). A greyed-out control is a gate: a positive case must make the
condition false first; a negative case can check the control stays greyed out while it holds.

## Add weighted params (shared part)
- "Name your weight criteria here" is greyed out while: weighted param status is view

## Approval requests screen
- "Cancel" is greyed out while: not dirty

## Approvals drawer screen
- "Remarks" is greyed out while: loading

## Audience list (shared part)
- "Blocked" is greyed out while: blocked from bidding
- "Name" is greyed out while: not allowed to modify participants

## Bulk upload (shared part)
- "You can download sample excel template here 👇" is greyed out while: job type is PURCHASE_REQUEST and not sheet type
- "Download Template" is greyed out while: job type is PURCHASE_REQUEST and not sheet type

## Communication drawer (shared part)
- "Enter your message here" is greyed out while: disabled or loading or disable new message
- "Message Regarding" is greyed out while: planner
- "Select assignee" is greyed out while: closed by

## Controls screen
- "Enter company gst number" is greyed out while: gst entered
- "Select IDs" is greyed out while: fetching

## Create order screen
- "Name" is greyed out while: not allowed to modify participants
- "Back" is greyed out while: loading
- "Create Order" is greyed out while: save button disabled
- "Make Event Live At" is greyed out while: not schedule
- "Please enter price in {{ value }}" is greyed out while: not base currency
- "Event End Time Duration" is greyed out while: serial auction
- "Mandatory" is greyed out while: read mode

## Create user form (shared part)
- "Select Key" is greyed out while: entities loading
- "Select Value" is greyed out while: entities loading
- "Submit" is greyed out while: not dirty

## Custom views (shared part)
- "Choose a date" is greyed out while: not negotiable; counter offer; mode is read; disable global field
- "Enter field" is greyed out while: not negotiable; counter offer; mode is read; disable global field

## Data grid (shared part)
- "Yes" is greyed out while: awarding with excel or vendor black listed
- "Disabled during Bidding time." is greyed out while: (reject bid disabled and order status is live) or (not (latest bid) or not (bid status is active) or (vendor accepted or vendor rejected) or bid under approval or view only dashboard enabled)
- "Skip Vendor Review" is greyed out while: action loading or bid loading
- "Select All" is greyed out while: select all loading
- "Yes" is greyed out while: evaluation value is TNA or deleted item or value is regretted or blocked from bidding

## Dowload report drawer (shared part)
- "Choose Report Format" is greyed out while: report category is BOQ_REPORT

## Escalation matrix screen
- "Search users or teams" is greyed out while: not editing rule
- "Cancel" is greyed out while: not (escalate from count > 0; escalate to count > 0; escalation type is ALL; approval types count > 0)

## Event creation screen
- "Basket Event" is greyed out while: serial auction
- "Savings" is greyed out while: (for mode rfi: no rfi template data; otherwise: not product added) and not (mode is rfp)
- "Terms & Conditions" is greyed out while: (for mode rfi: no rfi template data; otherwise: not product added) and not (mode is rfp)
- "Edit" is greyed out while: disable footer; rfq to auction
- "Publish Event" is greyed out while: (for mode rfi: no rfi template data; otherwise: not product added) and not (mode is rfp)
- "Clear" is greyed out while: disable participant selection
- "Add New" is greyed out while: some length === global mapped widgets

## Hierarchy screen
- "Category" is greyed out while: change mode is edit
- "Parent" is greyed out while: change mode is edit

## Intake request creation screen
- "Select a currency" is greyed out while: contains contract

## Ldc certificates screen
- "Save certificate" is greyed out while: uploading

## Locations screen
- "Refresh Locations" is greyed out while: sync ftp loading

## Login screen
- "Search" is greyed out while: editable
- "Send Reset Link" is greyed out while: not dirty
- "Send Verification Code" is greyed out while: not phone
- "Login" is greyed out while: not otp
- "Resend via WhatsApp" is greyed out while: timer

## Manage configurations screen
- "Enter a number" is greyed out while: disable edit number

## Master qcs (shared part)
- "Upload filled sheet" is greyed out while: not event group uuid
- "Click here to choose excel file to upload" is greyed out while: file loading

## News feed screen
- "Share mandi charcha here..." is greyed out while: new post loading

## Order details screen
- "Cancel" is greyed out while: (surrogate bid reference mandatory and not trim); value is not null; value is not undefined
- "Best Price" is greyed out while: seal bid enabled
- "Rank" is greyed out while: seal bid enabled
- "Sealed Bid Strategy" is greyed out while: not sealed bid option or seal bid enabled
- "Enable English Auction" is greyed out while: seal bid enabled
- "Number of best prices you want to show?" is greyed out while: best price till temp is 0
- "Smart Suggest" is greyed out while: all values filled
- "Accepted" is greyed out while: selected index is length - 1 or counter offer additional request count <= 1
- "Title" is greyed out while: edit title
- "Order Configurations" is greyed out while: edit config
- "Product Sheet" is greyed out while: edit sheet
- "Terms and Conditions" is greyed out while: edit tnc
- "The default currency for the event is {{baseCurrencyCode}}." is greyed out while: edit currencies
- "Savings Summary" is greyed out while: edit savings
- "Add Savings Reference" is greyed out while: view only dashboard enabled
- "Use RFQ quotes as initial bids" is greyed out while: bid count is 0
- "Edit Best Offer Request" is greyed out while: (project versions count > 1 and not latest version) or project on hold
- "Recreate Order" is greyed out while: event created from pr or (project versions count > 1 and not latest version) or project on hold
- "Reschedule Event" is greyed out while: view only dashboard enabled
- " Rejected Bids" is greyed out while: view only dashboard enabled or disabled
- "Disable Auto Awarding" is greyed out while: (project versions count > 1 and not latest version) or project on hold
- "Bulk Skip Vendor Review" is greyed out while: (project versions count > 1 and not latest version) or project on hold
- "Settings" is greyed out while: convert to auction pop over
- "Choose a date" is greyed out while: not negotiable; counter offer; mode is read; disable global field
- "Show Quantity To Vendors" is greyed out while: view only dashboard enabled
- "Show Remaining Quantity" is greyed out while: view only dashboard enabled
- "Save" is greyed out while: not save
- "Back" is greyed out while: not invoice in valid
- "Download Invoice" is greyed out while: downloading logs
- "Save" is greyed out while: not invoice in valid
- "Allow seller to bid again" is greyed out while: (visible and uuid is rejectBidId) and blocked from placing bids
- "Enable Line Item Selection" is greyed out while: award line item wise

## Product approval flow modal (shared part)
- "Select Approval Flow" is greyed out while: submitting approval

## Product form (shared part)
- "Done" is greyed out while: not on form submit

## Products list screen
- "Refresh Products" is greyed out while: sync ftp loading

## Project creation screen
- "Quantity" is greyed out while: disabled; not quantity change enabled; sourcing po amendment
- "Are you sure to delete this line item?" is greyed out while: disabled or sourcing po amendment
- "Not applicable" is greyed out while: eval time custom duration open
- "Add Stages" is greyed out while: editing title or current project stages count === 2 or not project id
- "Enter the title of the project" is greyed out while: project title disabled

## Project details screen
- "Reject" is greyed out while: uuid] is rejected
- "Template Actions" is greyed out while: transition loading

## Purchase orderlist screen
- "Manage Integrations" is greyed out while: sync ftp loading

## Purchase requisition screen
- "Click here to choose excel file to upload" is greyed out while: file loading
- "Add PO & Close" is greyed out while: not (offline pr closure enabled)
- "Map to Existing Event" is greyed out while: not (pr linking enabled)
- "Issues with PR" is greyed out while: not (pr reject and send back enabled and not removed or removal in progress pr and all line items open)
- "Issues with PR" is greyed out while: not (pr deletion enabled)
- "Unlock PR" is greyed out while: no dormant locked
- "Request to Unlock PR" is greyed out while: no dormant locked
- "Cancel" is greyed out while: not form valid or create po loading

## Rich text editor (shared part)
- "Undo" is greyed out while: not undo
- "Redo" is greyed out while: not redo

## Savings drawer (shared part)
- "Save" is greyed out while: not create custom strategy or disabled
- "Column to calculate savings" is greyed out while: disabled or current strategy frozen

## Spend analytics details screen
- "Data calculation on" is greyed out while: v2 pinboard and not chart data on
- "Choose metric" is greyed out while: v2 pinboard and not chart data on
- "Choose entity" is greyed out while: v2 pinboard and not chart data on
- "Select group by" is greyed out while: v2 pinboard and not chart data on
- "Visualization type" is greyed out while: v2 pinboard and not chart data on

## Teams screen
- "Assign Role" is greyed out while: no selected team uuids

## Templates auction screen
- "Hide from participant" is greyed out while: selected widget; not name; mode type is hidden
- "Autofill" is greyed out while: not buyer allowed to edit bid
- "Allow Zero Value" is greyed out while: fast widget already present

## User approval flow modal (shared part)
- "Select Approval Flow" is greyed out while: submitting approval

## User profile drawer (shared part)
- "Email" is greyed out while: not editable
- "Change Password" is greyed out while: not password dirty

## Users screen
- "Assign Role" is greyed out while: no selected row keys

## Vendor bulk upload screen
- "Confirm" is greyed out while: not excel template or not file error or excel loading

## Vendor details screen
- "Back" is greyed out while: not new primary user id
- "Back" is greyed out while: not new primary user id and not new primary email
- "Save" is greyed out while: not dirty
- "Invite Member" is greyed out while: not dirty
- "View Updates" is greyed out while: status is not live
- "Cancel" is greyed out while: current editable field and current editable field is not fieldKey

## Vendor profile screen
- "Established Year" is greyed out while: joined on
- "Annual Turnover" is greyed out while: gst no

## Vendors screen
- "Back" is greyed out while: (tax flow and gst addresses count > 0) and not selected address
- "Refresh Vendors" is greyed out while: sync ftp loading
