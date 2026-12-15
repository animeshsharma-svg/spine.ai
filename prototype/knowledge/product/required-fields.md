# What Procol makes a person fill in (mandatory fields), by module

Read from Procol's code (screen forms and server checks), no model. Use it to know which fields a flow cannot
go past empty, the exact words the person sees when something is missing, and therefore which negative cases
(leave it empty → the message) and which steps a positive case must not skip. A setting can add more
(see settings/mandatory-settings.json); this page is what the code asks for whatever the settings.

## MOD-00 — Other
**On the screen** (the form will not go on, or this message shows):
- Communication drawer (shared part): "Please fill all the values and try again"
- Controls screen: email: "Email is required"; reason: "Reason is required"
- Ldc certificates screen: vendor: "Vendor is required"; certificate number: "Certificate Number is required"; rate: "LDC Rate is required"; limit amount: "Limit Amount is required"; valid from: "Valid From is required"; valid to: "Valid To is required"; "LDC Rate is required"; "Limit Amount is required"
- Procol variables screen: "Please enter key name first"
- Rfi builder screen: "Invalid file type. Please upload a supported file."
- Widget data mapping screen: "Please enter a widget key"; "Please enter a value"; "Please enter a display value"
**The server refuses with**:
- "%{component_name} is missing at section %{section}, Please add the required component" — when not section key?
- "Cannot close more than 20 PR items at once. Please select up to 20 items." — when pr item length > 20; pr item length > MAX ITEMS PER REQUEST
- "File data is blank" — when file data is empty; file data is empty and encodedFile is given
- "File type is missing" — when content type param is empty and encoded file is given and content type param is empty
- "Key parameter is missing" — when key is empty
- "Please Select all items" — when removal action == reject and send back
- "Please choose a timeframe of maximum 90 days" — when time duration > 92
- "Please select Broker instead of Manufacturer for the vendor profile category." — when not dual role allowed? and conflicting broker invitation exists
- "Please select Manufacturer instead of Broker for the vendor profile category." — when not dual role allowed? and conflicting manufacturer invitation exists
- "Symbol is required" — when unit symbol is empty
- "Unit Name is required" — when unit name is empty
- "Uploaded file is blank" — when encoded file is empty and encoded file is given and content type param is empty; uploaded file is empty and encoded file is empty
- "Vendor code is required" — when Current workspace vendor code mandatory on vendor create? and vendor code to s strip is empty
- "company_id is required" — when company is empty
- "company_id, tenant and domains are required" — when company is empty or tenant is empty or domains is empty
**A record is not saved without**:
- bulk upload: job, job type
- buyer hub: name
- custom attribute: attribute for, company, identifier key, input type, name, options (when -> { input type == dropdown })
- external request: request data, request type, status
- form: name
- inbox attachment: company, file url
- inbox email: company, received at, source message
- inbox thread: company, last message at, source thread
- ldc certificate: certificate number, currency, valid from, valid to
- ldc consumption: amount, credit date
- procurement tracker base: company, job name, job number, material code, material gp, parent code
- procurement tracker execution: procurement tracker
- purchase price record: price
- purchase request: rfq no
- rule: configuration, name, rule group, rule type
- rule attribute: attribute name, data type, rule, source config, source type
- rule group: name, scope
- rule group mapping: company, context type, expression
- rule group mapping action: action type, parameters, sequence, trigger
- scheduled job: job type, next execution at (when active?), schedule config (when once?), schedule type
- third party communication client workspace: company, status, workspace token, workspace type

## MOD-01 — Vendor Management
Fields that must be filled to add or invite a vendor (supplier) and save its details, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Add vendor screen: "Please enter valid details"
- Vendor bulk upload screen: "File is empty"
- Vendor details screen: name: "Name is a required field"; email: "Email is a required field"; "required"; company name: "Company Name is required"; address: "Address is required"; contact number: "Contact Number is required"; email: "Email is required"; name: "Email is a required field"; "Please select an entity"; "${missingField.name} is required"; "Please fill at least one field"; "Phone number is a required field"; "Please enter a valid phone number"
- Vendor tagging form (shared part): name: "vendorTagging.addEditForm.nameValidation"; visibility type: "vendorTagging.addEditForm.visibilityValidation"; team: "vendorTagging.addEditForm.teamValdiation"
- Vendors screen: name: "POC name is required"; email: "Email is required"; business location: "Business Location is required"; "Tax ID is required"; company name: "Company Name is required"; address: "Address is required"; "${field.name} is required"; invite via: "required"; business location: "Please select a business location"; "Please enter / select a valid Tax ID"; legal business name: "Legal Business Name is required"
**A record is not saved without**:
- p2p deferred vendor sync: document type, primary fx response, workflow key
- vendor entity mapping: entity key, entity name
- vendor payment: amount, company, currency, event, fee type, paid at, payment status, vendor, verified by user
- vendor validation history: client company, doc type, run, run scheduled on, vendor company

## MOD-02 — Purchase Requisition
Fields that must be filled to raise, reorder or close a purchase requisition (PR), and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Purchase requisition screen: "Please fill in all required fields and upload a file"; "Please select a closure reason"; "Please provide remarks for partially closing the items"; "Please enter quantity and select a contract for all line items."; "Please fill in reason"
- Purchase requsition details screen: "Please select at least one item to reorder"; "Please fill in remarks"; "Please select approvers in all approval steps"
- Reorder details screen: "Please select an approval flow"; "Please fill quantity for all line items"; "Please select Event for all line items"; "All line items must have the same vendor"

## MOD-04 — RFP / Technical
Fields that must be filled to build a technical (RFP) evaluation, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Order details screen: "Please enter remarks"; "This is required field"; "Please fill all required fields"

## MOD-05 — Reverse Auction
Fields that must be filled to set up a reverse auction, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Event creation screen: "Please select a valid auction strategy"; "Please choose event mode"

## MOD-08 — Analytics & Reporting
**On the screen** (the form will not go on, or this message shows):
- Spend analytics details screen: "Please enter a valid name"

## MOD-09 — Approval Engine
Fields that must be filled to set up or act on an approval, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Approval requests screen: key: "Select a user to delegate approvals"; "required"
- Order details screen: "Please add a reason for accepting this"; "Please add a reason for rejecting this bid"
- User approval flow modal (shared part): "Please select an approval flow"; "User UUID is missing. Please try again."
- Vendor details screen: "Please select approvers in all approval steps"; "Remarks are mandatory"
- src/hooks/useProductApprovalFlow.js: "Please select an approval flow"; "Product UUID is missing. Please try again."
**The server refuses with**:
- "Invalid resolution value. Please choose either Approve or Reject." — when CONSULT REVIEW ACTION TYPES exclude?; POSSIBLE RESOLUTION exclude? resolution; VALID ACTION TYPES exclude?
**A record is not saved without**:
- approval condition: key, name, source config (when reference?)
- approval escalation: escalate from identifiers, escalate to user
- approval flow: approval flow steps, approval identifiers
- approval flow step: approvers
- workflow: flow data

## MOD-10 — Admin & Configuration
Fields that must be filled to add users, teams and roles or sign in, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Add entity drawer (shared part): "Please select at least one item to add."
- Assign role drawer (shared part): "Please add or remove at least one role."
- Create user form (shared part): "required"; name: "Name is a required field"; email: "Email is a required field"; phone: "Phone number is a required field"; "Role is a required field"; "Please enter a valid phone number"
- Entities screen: key: "Key is required"; values: "Values are required"
- Header screen: "Please enter your feedback..."
- Login screen: email: "Please enter your email"; password: "Please enter your password"; "OTP is required"; contact name: "Contact Name is required"; phone: "Phone Number is required"; "Please enter a new password"; "Please confirm your password"; "Please enter a valid number"; "Please enter a valid OTP"
- Manage configurations screen: "Please enter a valid number"; "Please enter a valid time"
- Roles screen: "Please enter a role name"
- Team drawer (shared part): name: "Name is a required field"; "Team type is a required field"
- User profile drawer (shared part): "Please enter your current password"; password: "Please enter a new password"; confirm password: "Please confirm your new password"; name: "Please enter your name"; email: "Please enter your email"; phone: "Please enter your phone"; "Please enter a stronger password"
- Verify email screen: password: "Please enter your password"; confirm password: "Please confirm your password"
**The server refuses with**:
- "Feedback cannot be empty. Please try again." — when message is empty
- "Please enter a valid name" — when query is empty
**A record is not saved without**:
- password: password
- role: company, name

## MOD-11 — Integration Hub
Fields that must be filled to set up an integration, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Integration configurations screen: key: "Key is required"; value: "Value is required"; key: "Report Type is required"; format: "Format is required"; file name: "File Name is required"; path: "Path is required"; "${field.label}  is a required field"; "${field.label} is a required field"
- Integration connection screen: connection name: "Connection Name is required"; direction: "Type is required"; entity type: "Entity is required"; entity variant: "Entity Type is required"; method: "Method is required"; endpoint: "Endpoint is required"; partner: "Provider is required"; auth type: "Authentication is required"; "Please fill all the required fields"
**The server refuses with**:
- "Datasource id is missing in input" — when datasource is empty; fx response is empty; not child datasource
**A record is not saved without**:
- fx datasource relation: name, relation type
- fx mapping template: key attribute, name, target datasource
- fx report: description, report category, report path, report type
- fx validation: configuration, error message, operator, rule type
- fx workflow template: configuration, key attribute, name
- integration credential: auth type, encrypted data, partner
- integration instance: company, integration credential (when requires credential?), integration template (when draft?)
- integration template: connection name, entity type, partner, template json, trigger (when direction inbound?)
- report template: name

## MOD-12 — Master Data Management
Fields that must be filled to add products, units, locations, tax codes, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Locations screen: "Please enter location city"; "Please enter location name"; "Please enter location type"
- Product form (shared part): "Please fill this field first"; "Please enter a name for your product."; "Please choose your product's category."; "Please add atleast one variant."; "Please select your product's family."; "You must select a category first to see it's associated families."; "Please enter a unique name for your product variant."; "Please fill all the fields of quality params correctly."
- Tariff codes module (shared part): code: "required"; duty rate: "required"
- Tds sections module (shared part): section code: "required"; tds rate: "required"; threshold amount: "required"
- Unit picker (shared part): name: "required"; symbol: "required"
**The server refuses with**:
- "%{field} is required" — when row value(row, key) is empty
- "%{field} is required for %{material_type}" — when row value(row, key) is empty
- "Article Code is required" — when Current workspace article code mandatory on product create? and product code to s strip is empty
- "Material Type is required" — when material type is empty
**A record is not saved without**:
- product: name
- unit: name, symbol

## MOD-13 — Intake Management
Fields that must be filled to raise an intake request, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Intake request creation screen: "Please select approvers in all approval steps"; title: "Title is a required field"; company name: "Name is a required field"; company email: "Email is a required field"; "Phone is a required field"
- Intake request details screen: title: "Title is a required field"
- Rfi builder screen: mapping type: "Please select a mapping type"; mapping name: "Please enter a mapping name"
**A record is not saved without**:
- intake request: title

## MOD-14 — Sourcing Events (RFX)
Fields that must be filled to create and publish an event (RFQ / auction), bid, send a counter offer, reject or award, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Awarding flow screen: "Please award for at least one Vendor"
- Create order screen: "Please enter valid time"; "Mark all Terms & Conditions mandatory"; "Please enter price in {{ currency }}"; "Please select atleast one currency."; "Please enter price in {{ value }}"; "*Please fill at least one value in every column"; "Note: Select atleast one participant in order to continue."
- Event creation screen: payment terms: "Payment Terms is mandatory"; incoterms: "Incoterms is mandatory"; "Traffic light type is required"; "Please enter a valid number"; "Please choose event mode"; "Please choose event closing mode"; "Please enter base price"; "Please enter valid base price"; "Please enter a delivery date"; "Enter number of revisions required"; "Please enter valid end price"; "Please enter valid time"; " Please choose a template and add a product"; "Please select atleast one participant"; "Please enter a valid name"; "Please enter a valid user name"; "Please enter a valid phone number"
- Master qcs (shared part): "Please upload a file before submitting"
- Order details screen: "Please enter a reason for ending ${modalState}"; "Please select approvers in all approval steps"; "is a required field"; "Please select atleast one product to send counter offer"; "You must change atleast one column to send counter offer"; " Minimum revisions required"; "Please select here"; "Please enter here"; "Please enter valid time"; "Please enter valid responses for product sheet."; "Surrogate bid reference is required. Add a remark or an attachment."; "Please select atmost {{ number }}  bidders."; "Please add a reason for rejecting this bid"; "Please enter the reason for not closing the lowest bid"; "Please enter vendor codes for all products"
- Order recreation (shared part): "Please choose event schedule time"
- Project creation screen: "Please enter a valid time"; "Evaluation time is required"; "Evaluation time is required for serial bidding event"
- Project proposal screen: "Please fill all the required fields"
- Sheet (shared part): "At least one product is required, so the last one can't be removed."; "This is a required field."; "Column name cannot be empty"
- Vendors screen: "Please select a Purchase Group"
**The server refuses with**:
- "CBD mode requires at least two active line items. Please add more line items to continue." — when not active closed tp count > 1 and configurations is given and params dig
- "Fill all the Mandatory Fields" — when required field and header config field type in? and data is empty
- "Operations parameter is required" — when operations is empty
- "Please award for at least one Vendor" — when po template configured? and po forms is empty
- "Please enter a valid discount" — when discount is given or discount to f negative? or discount to f > 100 0
- "Please enter a valid price" — when price is given and params price to f negative?; product price is given and product price to f negative?
- "Please enter remarks to reject the participant." — when remarks is empty
- "Please enter remarks to reject the vendor." — when reject vendor remarks missing?; reject vendor remarks missing? and is allowed to reject without submission
- "Please enter valid GST" — when gst is given and params gst to f negative?; product gst is given and product gst to f negative?
- "Please fill %{fields}" — when missing is given and require complete
- "Please fill all the required fields" — when not is valid
- "Proposal cannot be empty. Please award the vendors again." — when response hash data is empty; responses hash is empty
- "Supplier Bid Reference is mandatory for surrogate bids. Please add remarks or an attachment" — when surrogate bid reference missing?
**A record is not saved without**:
- event group: company, user

## MOD-15 — PO Management
Fields that must be filled to create a purchase order (PO), and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Controls screen: "Please enter Invoice Number"; po number: "PO Number is required"; invoice no: "Invoice Number is required"
- Custom po screen: "Please select an approval flow"

## MOD-22 — Contract Module
Fields that must be filled to make a contract or a PO from it, and what Procol says when one is left empty.
**On the screen** (the form will not go on, or this message shows):
- Po form page screen: "Contract ID is missing."
**The server refuses with**:
- "Datasource id is missing in input" — when not datasource or not line item datasource
