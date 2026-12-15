# Screen: purchase-orders (/home)

Captured 2026-12-02 on company 47053. 19 controls, 18 with a known effect, 0 test cases written from it.

## How to reach the purchase-orders screen

Plan steps: go_to {"screen":"path","path":"/products"} → go_to {"screen":"path","path":"/products/add"} → go_to {"screen":"path","path":"/product/bulk-upload"} → go_to {"screen":"path","path":"/purchase-requisitions"} → go_to {"screen":"path","path":"/purchase-orders"}. Path: `/home`.
Headings on it: What can I help you with?.

## What each control on purchase-orders does

- **New chat** (button): It starts a new chat. Affects: It creates or resets the current chat context without changing sourcing or purchase-request records.. Leads to: A blank chat view. Check: Click it and verify that a new empty chat is displayed.
- **Find PET Cup Suppliers** (button): It opens the saved chat named Find PET Cup Suppliers. Affects: It changes only the displayed chat context.. Leads to: The Find PET Cup Suppliers chat. Check: Click it and verify that the chat title and messages for Find PET Cup Suppliers appear.
- **Auto eRFX: RFX-21901** (button): It opens the saved chat named Auto eRFX: RFX-21901. Affects: It changes only the displayed chat context and may expose the referenced RFX discussion.. Leads to: The Auto eRFX: RFX-21901 chat. Check: Click it and verify that the saved chat for RFX-21901 appears.
- **Procurement Assistance** (button): It opens the saved chat named Procurement Assistance. Affects: It changes only the displayed chat context.. Leads to: The Procurement Assistance chat. Check: Click it and verify that the Procurement Assistance conversation appears.
- **SAG ROD ERFX Creation** (button): It opens the saved chat named SAG ROD ERFX Creation. Affects: It changes only the displayed chat context and may show the referenced eRFX creation discussion.. Leads to: The SAG ROD ERFX Creation chat. Check: Click it and verify that the saved SAG ROD ERFX Creation conversation appears.
- **Rice Paper RFQ Creation** (button): It opens the saved chat named Rice Paper RFQ Creation. Affects: It changes only the displayed chat context and may show the referenced RFQ creation discussion.. Leads to: The Rice Paper RFQ Creation chat. Check: Click it and verify that the saved Rice Paper RFQ Creation conversation appears.
- **Latest 10 PR Details** (button): It opens the saved chat named Latest 10 PR Details. Affects: It changes only the displayed chat context and may show purchase-request details.. Leads to: The Latest 10 PR Details chat. Check: Click it and verify that the saved Latest 10 PR Details conversation appears.
- **Vendor Participation Report** (button): It opens the saved chat named Vendor Participation Report. Affects: It changes only the displayed chat context and may show vendor participation information.. Leads to: The Vendor Participation Report chat. Check: Click it and verify that the saved Vendor Participation Report conversation appears.
- **Group PRs by Category** (button): It opens the saved chat named Group PRs by Category. Affects: It changes only the displayed chat context and may show grouped purchase-request results.. Leads to: The Group PRs by Category chat. Check: Click it and verify that the saved Group PRs by Category conversation appears.
- **Latest Purchase Requests** (button): It opens the saved chat named Latest Purchase Requests. Affects: It changes only the displayed chat context and may show recent purchase requests.. Leads to: The Latest Purchase Requests chat. Check: Click it and verify that the saved Latest Purchase Requests conversation appears.
- **PR-1205 Technical RFQ** (button): It opens the saved chat named PR-1205 Technical RFQ. Affects: It changes only the displayed chat context and may show the referenced RFQ discussion.. Leads to: The PR-1205 Technical RFQ chat. Check: Click it and verify that the saved PR-1205 Technical RFQ conversation appears.
- **Create Sourcing Event** (button): It starts the flow to create a sourcing event. Affects: It begins creating a new RFQ, RFP, or auction record but does not create the event until the flow is completed.. Leads to: Sourcing-event creation screen or dialog. Check: Click it and verify that the sourcing-event setup flow opens.
- **Group PRs by Common Vendors** (button): It opens the saved chat named Group PRs by Common Vendors. Affects: It changes only the displayed chat context and may show purchase requests grouped by vendor.. Leads to: The Group PRs by Common Vendors chat. Check: Click it and verify that the saved Group PRs by Common Vendors conversation appears.
- **New Chat** (button): It starts a new chat. Affects: It creates or resets the current chat context without changing sourcing or purchase-request records.. Leads to: A blank chat view. Check: Click it and verify that a new empty chat is displayed.
- **View Invited Vendors** (button): It opens the saved chat named View Invited Vendors. Affects: It changes only the displayed chat context and may show vendors invited to an event.. Leads to: The View Invited Vendors chat. Check: Click it and verify that the saved View Invited Vendors conversation appears.
- **Automations** (button): It opens the automations area. Affects: It changes only the displayed area unless an automation is later created or edited.. Leads to: Automations screen. Check: Click it and verify that the automations screen or panel opens.
- **Search chats** (field): It filters the displayed chats using the entered search text. Affects: It changes only which saved chats are shown in the chat list.. Leads to: Stays here with filtered chat results. Check: Enter a chat name or partial name and verify that nonmatching chats are hidden.
- **Ask anything...** (field): It accepts a question or instruction for the assistant. Affects: It prepares a chat message that can query or act on procurement data after submission.. Leads to: Stays here until the message is submitted. Check: Enter text and verify that the Submit button becomes enabled.

Not yet described: "Submit".

## Test cases written from the purchase-orders screen
