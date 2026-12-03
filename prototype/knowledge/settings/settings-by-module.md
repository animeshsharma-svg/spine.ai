# Procol company and template settings — what each one is, and where it acts

Every active setting in Procol's settings table (master_configurations), grouped by product module. A setting is read per company (or per template) and overrides Procol's default. "Acts on screens" lists the web app files that read it; "acts on the server" lists the backend rules that read it. A setting used only by the server changes what is saved or refused, not what is shown. A case that depends on a setting names it under "Configs Needed" with the value it needs. Template settings (e.g. Allow tie bid, Lock quote after submission, Increase auction time) are changed in Configurations → Template configurations → the template, where each switch saves on the click (seen 4 Dec 2026; knowledge/product/25-templates.md).

## MOD-01 — Vendor Management
### Auto Accept Invite (`auto_accept_invite`)
- Kind: Company setting · feature FEAT-VM-002 Buyer-Initiated Vendor Invitation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Accepts vendor invitations automatically, skipping the vendor's acceptance step.
- Acts on screens: none found by name
- Acts on the server: Invitation service; Vpc network service
- With it ON, the server skips a step; changes what is saved (in Invitation service, Vpc network service)
- With it OFF, the server skips a step (in Invitation service)

### Extra fields for invite vendor form (`extra_fields_for_vendor_invite`)
- Kind: Company setting · feature FEAT-VM-002 Buyer-Initiated Vendor Invitation
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Additional fields shown on the invite vendor form.
- Acts on screens: Vendor details screen; Vendors screen
- Acts on the server: Invitations API; Users API; Vendor registrations API
- What a person sees change: Vendors screen: makes a field required and changes a column or list (near "Subsidiary Created Successfully"); Vendors screen: changes what is sent; Vendors screen: changes a column or list (near "Company Name")
- With it ON, the server makes it read-only; narrows what is listed; adds columns, fields or rows (in Company rules)

### Mandatory fields for vendor invite form (`mandatory_fields_for_vendor_invite`)
- Kind: Company setting · feature FEAT-VM-002 Buyer-Initiated Vendor Invitation
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Which fields must be filled before a vendor invitation can be sent.
- Acts on screens: Vendors screen
- Acts on the server: Users API
- What a person sees change: Vendors screen: makes a field required

### Resend Vendor Invite Enabled (`resend_vendor_invite_enabled`)
- Kind: Company setting · feature FEAT-VM-002 Buyer-Initiated Vendor Invitation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers resend an invitation email from the vendor list.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Invitations API; Users API; Company rules
- With it OFF, the server refuses with: "Resending vendor invites is not enabled for your organization"

### Restricted PAN email domains (`restricted_pan_email_domains`)
- Kind: Company setting · feature FEAT-VM-002 Buyer-Initiated Vendor Invitation
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Maps email domains to the vendor PANs that may be invited from them.
- Acts on screens: none found by name
- Acts on the server: Validations service

### Restricted Vendor Email Domains (`restricted_vendor_email_domains`)
- Kind: Company setting · feature FEAT-VM-002 Buyer-Initiated Vendor Invitation
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Email domains that cannot be used when adding vendor or subsidiary contacts.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show New Vendor Invite Flow (`new_vendor_invite_flow`)
- Kind: Company setting · feature FEAT-VM-002 Buyer-Initiated Vendor Invitation
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shows buyers the redesigned vendor invitation flow.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Event creation screen: changes what is shown (near "Please select atleast one participant"); Vendor bulk upload screen: changes what is sent; Vendor details screen: changes what is shown (near "Category unmapped from vendor", "Are you sure you want to remove this vendor from blacklist ?", "Vendor removed from blacklist successfully", "Members", "Invite")

### Vendor Invitation V2 (`vendor_invitation_v2`)
- Kind: Company setting · feature FEAT-VM-002 Buyer-Initiated Vendor Invitation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on the newer, PAN-based vendor invitation process.
- Acts on screens: read at sign-in for the whole app; utils/hooks.js; Vendors screen
- Acts on the server: Countries API; Trade API; Users API
- What a person sees change: Vendor bulk upload screen: hides or shows part of the screen and changes what is sent
- With it ON, the server refuses with: "Incorrect details"
- With it ON, the server narrows what is listed (in Countries API)

### Expire Vendor onboarding events on first submissions (`expire_onboarding_event_on_first_submission`)
- Kind: Company setting · feature FEAT-VM-004 Multiple Onboarding Templates
- Default: false · a super admin can change it
- What it does (Procol's words): Closes the vendor's onboarding submission window once they submit, without ending evaluation.
- Acts on screens: none found by name
- Acts on the server: Fx response rules

### Show Purchase Group While Onboarding Vendor (`show_purchase_group_while_onboarding_vendor`)
- Kind: Company setting · feature FEAT-VM-004 Multiple Onboarding Templates
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the purchase group field during vendor onboarding.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Tax Type Country Mapping Vs Onboarding Template (`tax_type_country_mapping_vs_onboarding_template`)
- Kind: Company setting · feature FEAT-VM-004 Multiple Onboarding Templates
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Picks the onboarding template from the vendor's country tax type at invite.
- Acts on screens: none found by name
- Acts on the server: Vendor onboarding service

### Turnover Ranges and Options (`turnover_ranges_options`)
- Kind: Company setting · feature FEAT-VM-004 Multiple Onboarding Templates
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Turnover bands offered on vendor onboarding forms.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Vendor Onboarding (`vendor_onboarding_version`)
- Kind: Company setting · feature FEAT-VM-004 Multiple Onboarding Templates
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on vendor onboarding, the vetting process before you trade with a supplier.
- Acts on screens: Prospect icon (shared part); Event creation screen; Vendor details screen
- Acts on the server: Companies API; Users API; Companies controller filter rules
- What a person sees change: Prospect icon (shared part): hides or shows part of the screen (near "Prospect - Onboarding pending for this vendor"); Event creation screen: hides or shows part of the screen and changes a column or list (near "Tags", "Country"); Vendors screen: hides or shows part of the screen; Vendor details screen: changes a column or list
- With it ON, these words appear (a column, field or label it adds): "Score"
- With it ON, the server narrows what is listed; skips a step (in Companies controller filter rules, Template response rules)

### Vendor Score Config (`vendor_score_widget_config`)
- Kind: Company setting · feature FEAT-VM-006 Section Weightage and Prequalification Scoring
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Defines the vendor scorecard: what vendors are rated on and how it shows.
- Acts on screens: none found by name
- Acts on the server: Template responses rules; Company rules; Widget rules

### Allow same GST multiple addresses vendor invite (`allow_same_gst_multiple_addresses_vendor_invite`)
- Kind: Company setting · feature FEAT-VM-009 Multi-GSTIN-per-PAN Selection
- Default: false · a super admin can change it
- What it does (Procol's words): Lets vendors sharing one GST number but different addresses be invited separately.
- Acts on screens: Vendors screen; read at sign-in for the whole app
- Acts on the server: Users API; Tax type rules; Company rules
- With it ON, the server refuses with: "Vendor with this GST and address already exists"; "Incorrect details"; "Tax no. already registered with another company"

### Vendor Signup - Contact Number Required (`vendor_signup_contact_number_required`)
- Kind: Company setting · feature FEAT-VM-010 Vendor Self-Registration (OTP)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Makes a contact number mandatory on the vendor signup form.
- Acts on screens: none found by name
- Acts on the server: Users API; Invitations rules; Invitation service

### Document OCR field rules (`document_ocr_field_rules`)
- Kind: Company setting · feature FEAT-VM-011 Document OCR and Auto-Fill
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Per-company rules applied to fields read by OCR, set per document type.
- Acts on screens: none found by name
- Acts on the server: Validations service

### Block Vendor Onboarding If Validation Fails At Final Approval (`block_vendor_onboarding_if_validation_fails_at_final_approval`)
- Kind: Company setting · feature FEAT-VM-012 Automated Identity and Bank Verification
- Default: false · a super admin can change it
- What it does (Procol's words): Blocks onboarding if the external validation check fails at final approval.
- Acts on screens: none found by name
- Acts on the server: Trade request rules

### Vendor duplicate check fields (`vendor_duplicate_check_fields`)
- Kind: Company setting · feature FEAT-VM-015 Duplicate Detection
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Fields that together identify a duplicate vendor; all must match, GST included.
- Acts on screens: none found by name
- Acts on the server: Vendors service

### Extra Category Types options (`extra_category_types`)
- Kind: Company setting · feature FEAT-VM-018 Per-Category Vendor Typing
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Extra category type options available on vendor records.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Extra Category Types options (`extra_vendor_category_types`)
- Kind: Company setting · feature FEAT-VM-018 Per-Category Vendor Typing
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Additional category types available on vendor profiles.
- Acts on screens: none found by name
- Acts on the server: Companies controller filter rules

### Vendor Category Type Mapping Config (`vendor_category_type_mapping`)
- Kind: Company setting · feature FEAT-VM-018 Per-Category Vendor Typing
- Default: [{"key": "manufacturer_trader", "label": "Manufacturer/Trader", "category": "manufacturer"}, {"key": "broker", "label": "Broker", "category": "broker"}] · only Procol staff can change it
- What it does (Procol's words): Maps your vendor category types onto the platform's structure.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Companies API; Users API; Vendor registrations API
- What a person sees change: Vendors screen: changes a column or list (near "Choose vendor profile"); Vendors screen: changes a column or list; Vendors screen: makes a field required

### Site Visit History (`site_visit_history`)
- Kind: Company setting · feature FEAT-VM-021 Site Visit and Assessment
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers record repeat site visits, averaging the vendor's site visit score.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow Vendor Onboarding Team to send vendor for approval (`allow_vendor_onboarding_team_send_for_approval`)
- Kind: Company setting · feature FEAT-VM-022 Onboarding Approval Workflow
- Default: false · a super admin can change it
- What it does (Procol's words): Lets any onboarding team member send a vendor for approval, not just the inviter.
- Acts on screens: none found by name
- Acts on the server: Company rules; app/policies/template_response_policy.rb

### Allow Vendor Sync (`allow_flexi_vendor_sync`)
- Kind: Company setting · feature FEAT-VM-024 SAP Vendor Master Creation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Uses the flexi upsert path when syncing vendors from the ERP.
- Requires: {"config_key": "vendor_sync_enabled"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show Vendor Integration Status (`show_vendor_integration_status`)
- Kind: Company setting · feature FEAT-VM-024 SAP Vendor Master Creation
- Default: false · a super admin can change it
- What it does (Procol's words): Shows whether each vendor has synced successfully to the ERP.
- Acts on screens: read at sign-in for the whole app; Vendor details screen
- Acts on the server: app/views/api/companies/_company.json.jbuilder
- What a person sees change: Vendor details screen: hides or shows part of the screen (near "Integration Logs")

### Vendor Code mandatory on Vendor create (`vendor_code_mandatory_on_vendor_create`)
- Kind: Company setting · feature FEAT-VM-024 SAP Vendor Master Creation
- Default: false · a super admin can change it
- What it does (Procol's words): Requires a vendor's ERP code before the record can be saved.
- Acts on screens: none found by name
- Acts on the server: Companies API; Users API; Company rules
- With it ON, the server refuses a request (no message text found next to the check)

### Vendor Sync Enabled (`vendor_sync_enabled`)
- Kind: Company setting · feature FEAT-VM-024 SAP Vendor Master Creation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Keeps vendor records in step with the connected ERP.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; app/policies/company_policy.rb
- What a person sees change: Vendors screen: hides or shows part of the screen (near "Invite Vendor", "Refresh Vendors"); Vendors screen: hides or shows part of the screen (near "You'll complete the sign up process for vendor plus extra info here", "Invite Vendor", "Refresh Vendors")

### Vendor Syncing V2 Primary Key (`vendor_syncing_v2_primary_key`)
- Kind: Company setting · feature FEAT-VM-024 SAP Vendor Master Creation
- Default: {"display_value": "VRP Code"} · only Procol staff can change it
- What it does (Procol's words): Which field is used to match vendor records during sync.
- Acts on screens: none found by name
- Acts on the server: app/views/api/companies/_company.json.jbuilder

### Vendor Entity Mapping Enabled (`is_vendor_entity_mapping_enabled`)
- Kind: Company setting · feature FEAT-VM-027 Vendor Extension
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets one vendor hold a different ERP code for each of your legal entities.
- Acts on screens: read at sign-in for the whole app; Vendor details screen
- Acts on the server: Companies API; Users API; app/policies/vendor_entity_mapping_policy.rb
- What a person sees change: Vendor details screen: hides or shows part of the screen; Order details screen: makes a field required (near "Approve")
- With it ON, the server skips a step; narrows what is listed; changes what is saved (in Vendor onboarding service)

### Vendor Entity Mapping Table Columns (`vendor_entity_mapping_columns`)
- Kind: Company setting · feature FEAT-VM-027 Vendor Extension
- Default: [{"key": "serial", "type": "serial", "title": "S. NO", "width": 80}, {"key": "entity_name", "type": "text", "title": "Entity"}, {"key": "vendor_code", "type": "text", "title": "Entity Vendor Code", "fallback": "\u2014"}, {"key": "erp_synced", "type": "boolean", "title": "ERP Synced", "trueLabel": "Yes", "falseLabel": "No"}] · only Procol staff can change it
- What it does (Procol's words): Which columns appear in the vendor entity mapping table.
- Depends on: {"value": true, "config_key": "is_vendor_entity_mapping_enabled"}
- Acts on screens: none found by name
- Acts on the server: Vendor entity mappings API

### Vendor code distribution (`vendor_code_distribution_allowed`)
- Kind: Template setting · feature FEAT-VM-027 Vendor Extension
- Default: false · a super admin can change it
- What it does (Procol's words): Allows a vendor's codes to be distributed across entities or plants.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: none found by name
- What a person sees change: Audience list (shared part): changes what is shown (near "Rating", "Update audience"); Data grid (shared part): changes what is shown (near "Reject Vendor", "Revoke Counter Offer"); Vendor list item (shared part): hides or shows part of the screen (near "Edit Price Cap", "Add Price Cap"); Order details screen: hides or shows part of the screen (near "View by")

### Vendor mirror target accounts (`vendor_mirror_target_company_ids`)
- Kind: Company setting · feature FEAT-VM-027 Vendor Extension
- Default: [] · a super admin can change it
- What it does (Procol's words): Peer Procol accounts that mirror this account's vendor changes.Configure both accounts to point at each other for bidirectional sync. Empty disables mirroring.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow vendor blacklisting (`is_vendor_blacklisting_allowed`)
- Kind: Company setting · feature FEAT-VM-028 Vendor Blocking and Inactive Lifecycle
- Default: false · a super admin can change it
- What it does (Procol's words): Allows vendors to be blacklisted.
- Acts on screens: Vendor details screen; Vendors screen; read at sign-in for the whole app
- Acts on the server: Users API

### Restrict Vendor Deletion (`restrict_vendor_deletion`)
- Kind: Company setting · feature FEAT-VM-028 Vendor Blocking and Inactive Lifecycle
- Default: false · a super admin can change it
- What it does (Procol's words): Prevents non-admin users from deleting vendor records.
- Acts on screens: Vendor details screen; read at sign-in for the whole app
- Acts on the server: Users API

### Skip Vendor Review for Blacklisted Vendor Bid Update (`skip_vendor_review_blacklisted`)
- Kind: Company setting · feature FEAT-VM-028 Vendor Blocking and Inactive Lifecycle
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets a blacklisted vendor still update their bid by sheet upload.
- Acts on screens: none found by name
- Acts on the server: Bids rules

### GST Details Refresh Days (`gst_details_refresh_days`)
- Kind: Company setting · feature FEAT-VM-029 Periodic Re-Validation Scheduler
- Default: 90 · only Procol staff can change it
- What it does (Procol's words): How many days before stored GST details are refreshed from the provider.
- Acts on screens: none found by name
- Acts on the server: Tax type rules; Company gst verification worker background job

### Vendor Onboarding Validation Recheck Config (`vendor_onboarding_validation_recheck_config`)
- Kind: Company setting · feature FEAT-VM-029 Periodic Re-Validation Scheduler
- Default: {"max_attempts": 60, "interval_seconds": 300} · only Procol staff can change it
- What it does (Procol's words): How often failed vendor validation checks are retried, and how many times.
- Acts on screens: none found by name
- Acts on the server: Vendor onboarding validation recheck worker background job

### Vendor Revalidation Fields Config (`vendor_revalidation_fields_config`)
- Kind: Company setting · feature FEAT-VM-029 Periodic Re-Validation Scheduler
- Default: null · only Procol staff can change it
- What it does (Procol's words): Which vendor documents are revalidated and where their values are stored.
- Requires: {"config_key": "vendor_revalidation_config"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Vendor Revalidation Schedule Config (`vendor_revalidation_schedule_config`)
- Kind: Company setting · feature FEAT-VM-029 Periodic Re-Validation Scheduler
- Default: null · only Procol staff can change it
- What it does (Procol's words): When vendor documents are revalidated: frequency, start date or fixed dates.
- Requires: {"config_key": "vendor_revalidation_config"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Vendor revalidation config (`vendor_revalidation_config`)
- Kind: Company setting · feature FEAT-VM-029 Periodic Re-Validation Scheduler
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Which vendor documents are revalidated, for which statuses, and how often.
- Acts on screens: none found by name
- Acts on the server: Company rules; Vendor revalidation service

### Provides Vendor Recommendation on Product (`vendor_recommendation_on_product`)
- Kind: Company setting · feature FEAT-VM-031 Vendor Discovery and EOI
- Default: false · only Procol staff can change it
- What it does (Procol's words): Bases vendor recommendations on specific products rather than category.
- Acts on screens: Sidebar (shared part); Vendors screen; read at sign-in for the whole app
- Acts on the server: Companies API; Users API; Common rules
- With it ON, these words appear (a column, field or label it adds): "Products"

### Vendor Recommendation By Intersection (`vendor_recommendation_by_intersection`)
- Kind: Company setting · feature FEAT-VM-031 Vendor Discovery and EOI
- Default: false · only Procol staff can change it
- What it does (Procol's words): Suggests vendors covering the intersection of the requested product identifiers.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Vendor Recommendation Require All Products (`is_vendors_with_full_product_coverage_enabled`)
- Kind: Company setting · feature FEAT-VM-031 Vendor Discovery and EOI
- Default: false · only Procol staff can change it
- What it does (Procol's words): Recommends only vendors who can supply every product in the request.
- Acts on screens: none found by name
- Acts on the server: Recommendation engine service
- With it ON, the server narrows what is listed (in Recommendation engine service)

### Allow contactless vendor upload (`allow_contactless_vendor_upload`)
- Kind: Company setting · feature FEAT-VM-032 Bulk Vendor Upload
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets vendors be bulk uploaded without a contact; they are created as prospects only.
- Acts on screens: none found by name
- Acts on the server: Company rules; Invitation service; Procol excel service
- With it OFF, these words appear (a column, field or label it adds): "Invalid City Name"

### Custom content in vendor invite email (`show_custom_content_vendor_invite_mailer`)
- Kind: Company setting · feature FEAT-VM-034 Multi-Channel and Broadcast Notifications
- Default: false · only Procol staff can change it
- What it does (Procol's words): Adds your own content to the vendor invitation email.
- Acts on screens: none found by name
- Acts on the server: app/mailers/invite_mailer.rb

### Disable Vendor Missing Phone Reminder (`disable_vendor_missing_phone_reminder`)
- Kind: Company setting · feature FEAT-VM-034 Multi-Channel and Broadcast Notifications
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns off the weekly email chasing vendors with no phone number.
- Acts on screens: none found by name
- Acts on the server: Vendors missing phone number service service

### Send Vendor Form Submission Mail (`send_vendor_form_submission_mail`)
- Kind: Company setting · feature FEAT-VM-034 Multi-Channel and Broadcast Notifications
- Default: false · a super admin can change it
- What it does (Procol's words): Notifies the vendor management team when a self-registered vendor submits a form.
- Acts on screens: none found by name
- Acts on the server: Vendor onboarding mailer worker background job

### Show Broadcast Inbox (`show_broadcast_inbox`)
- Kind: Company setting · feature FEAT-VM-034 Multi-Channel and Broadcast Notifications
- Default: false · a super admin can change it
- What it does (Procol's words): Shows the broadcast notification inbox and banner for the company.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Vendor Invite Email Recipients (`send_vendor_invite_emails_to`)
- Kind: Company setting · feature FEAT-VM-034 Multi-Channel and Broadcast Notifications
- Default: "vendor_management_users" · a super admin can change it
- What it does (Procol's words): Who receives vendor invitation emails for this company.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Vendor Management Location Based Routing (`vendor_management_location_based_routing`)
- Kind: Company setting · feature FEAT-VM-034 Multi-Channel and Broadcast Notifications
- Default: false · only Procol staff can change it
- What it does (Procol's words): Routes vendor onboarding notifications by location instead of to the central team.
- Acts on screens: none found by name
- Acts on the server: Company rules; Invitations rules; Template response rules
- With it ON, the server skips a step (in Template response rules)
- With it OFF, the server skips a step (in Invitations rules)

### Vendor Onboarding Reminder Config (`vendor_onboarding_reminder_config`)
- Kind: Company setting · feature FEAT-VM-034 Multi-Channel and Broadcast Notifications
- Default: {"enabled": false, "reminder_interval_days": 3, "first_reminder_after_days": 3, "final_reminder_before_days": 1} · only Procol staff can change it
- What it does (Procol's words): When onboarding reminder emails start, how often they repeat, and when they stop.
- Acts on screens: none found by name
- Acts on the server: Vendor onboarding service

### Vendor invite attachment URLs (`vendor_invite_attachment_urls`)
- Kind: Company setting · feature FEAT-VM-034 Multi-Channel and Broadcast Notifications
- Default: [] · only Procol staff can change it
- What it does (Procol's words): PDFs included with vendor invitation emails.
- Acts on screens: none found by name
- Acts on the server: app/mailers/invite_mailer.rb

### Vendor onboarding email attachment URLs (`vendor_onboarding_email_attachments_url`)
- Kind: Company setting · feature FEAT-VM-034 Multi-Channel and Broadcast Notifications
- Default: [] · a super admin can change it
- What it does (Procol's words): PDFs sent with the vendor onboarding invitation email.
- Acts on screens: none found by name
- Acts on the server: app/mailers/vendor_onboarding_mailer.rb

### Allow Broker Manufacturer Dual Role (`allow_broker_manufacturer_dual_role`)
- Kind: Company setting · feature FEAT-VM-035 Broker / Sub-Vendor Flow
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets one vendor be onboarded as both broker and manufacturer.
- Acts on screens: none found by name
- Acts on the server: Company rules; Invitation service

### Bill to broker Integration (`bill_to_broker`)
- Kind: Company setting · feature FEAT-VM-035 Broker / Sub-Vendor Flow
- Default: false · only Procol staff can change it
- What it does (Procol's words): Finds the vendor code by GST number and city, then assigns it to the PO.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Bids rules; Trade template rules; app/helpers/api/v1/bids_controller_helper.rb
- What a person sees change: Data grid (shared part): hides or shows part of the screen (near "Broker detail"); Order details screen: hides or shows part of the screen (near "Broker")
- With it ON, the server narrows what is listed (in Bid rules)

### Allow Update Vendor (`allow_update_vendor`)
- Kind: Company setting · feature FEAT-VM-036 Buyer-Side Vendor Profile Editing
- Default: false · a super admin can change it
- What it does (Procol's words): Lets vendor details be updated after the record is created.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API

### Other fields for vendor profile (`other_fields_for_vendor_profile`)
- Kind: Company setting · feature FEAT-VM-036 Buyer-Side Vendor Profile Editing
- Default: none · only Procol staff can change it
- What it does (Procol's words): Which company fields are exposed on the vendor profile.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Vendor Overview Sections (`vendor_overview_sections`)
- Kind: Company setting · feature FEAT-VM-036 Buyer-Side Vendor Profile Editing
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Sections shown on the vendor detail page, with their labels, order and columns.
- Acts on screens: none found by name
- Acts on the server: Users API

### Default-initiate onboarding for prospects (`default_initiate_onboarding_for_prospects`)
- Kind: Company setting · feature FEAT-VM-037 Prospect-to-Vendor Promotion
- Default: false · only Procol staff can change it
- What it does (Procol's words): Starts onboarding automatically when a vendor is added as a prospect.
- Acts on screens: Vendor bulk upload screen; Vendors screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Vendor bulk upload screen: hides or shows part of the screen and changes what is sent

### Can skip vendor onboarding (`can_skip_vendor_onboarding`)
- Kind: Company setting · feature FEAT-VM-038 PQ vs Non-PQ Onboarding Paths
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers trade with a vendor before onboarding is complete.
- Acts on screens: read at sign-in for the whole app; Vendors screen
- Acts on the server: Users API; app/controllers/concerns/utils.rb; Company rules
- What a person sees change: Vendors screen: changes what is shown (near "Subsidiary Created Successfully"); Vendors screen: changes what is sent; Vendors screen: hides or shows part of the screen (near "Bulk Upload")
- With it ON, these words appear (a column, field or label it adds): "Please use the dropdown selector to choose the value"; "Invalid Value for Vendor Code."
- With it ON, the server adds columns, fields or rows; skips a step; changes what is saved (in Procol excel service, Vendor bulk upload worker v2 background job)
- With it OFF, the server skips a step (in Vendor bulk upload worker v2 background job)

### Auto Onboarding For Self Registered Vendors (`auto_onboarding_for_self_registered_vendors`)
- Kind: Company setting · feature FEAT-VM-039 Public Self-Registration Link
- Default: true · only Procol staff can change it
- What it does (Procol's words): Creates an onboarding form automatically for vendors who self-register.
- Acts on screens: none found by name
- Acts on the server: Vendor registrations API

### Self Vendor Registration Initiator Email (`self_vendor_registration_initiator_email`)
- Kind: Company setting · feature FEAT-VM-039 Public Self-Registration Link
- Default: null · only Procol staff can change it
- What it does (Procol's words): Buyer account used as initiator for public vendor self-registrations.
- Acts on screens: none found by name
- Acts on the server: Vendor registrations API
- With it ON, the server narrows what is listed (in Vendor registrations API)

### Show only categories in vendor self-registration (`self_registration_category_only`)
- Kind: Company setting · feature FEAT-VM-039 Public Self-Registration Link
- Default: false · a super admin can change it
- What it does (Procol's words): Shows only categories, not sub-categories, during vendor self-registration.
- Acts on screens: none found by name
- Acts on the server: Vendor registrations API
- With it ON, the server narrows what is listed (in Vendor registrations API)

### Block Document Share if Vendor Not Onboarded (`block_unboarded_vendor_share`)
- Kind: Company setting · feature FEAT-VM-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Raises an error if a document is shared with a vendor who is not onboarded.
- Acts on screens: none found by name
- Acts on the server: Flexi module service
- With it ON, the server refuses with: "Vendor is not onboarded on the platform. Document cannot be shared."

## MOD-02 — Purchase Requisition
### Allow Free Text Material PR Over Integration (`allow_free_text_material_pr`)
- Kind: Company setting · feature FEAT-PR-001 ERP PR Ingestion
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets integrated PRs be raised as free text, without a material code.
- Acts on screens: none found by name
- Acts on the server: Purchase request rules

### Allow PR Delete and Short closing Over Integration (`allow_pr_delete_and_short_close_over_integration`)
- Kind: Company setting · feature FEAT-PR-001 ERP PR Ingestion
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets the ERP delete or short-close a PR item without holding it first.
- Acts on screens: none found by name
- Acts on the server: Pr creation worker background job

### ERP Project BOM Enabled (`erp_project_bom_enabled`)
- Kind: Company setting · feature FEAT-PR-001 ERP PR Ingestion
- Default: false · a super admin can change it
- What it does (Procol's words): Enables ERP project BOM integration for PR creation during dark periods.
- Acts on screens: none found by name
- Acts on the server: none found by name

### PR Item Number (`pr_item_number`)
- Kind: Company setting · feature FEAT-PR-001 ERP PR Ingestion
- Default: false · only Procol staff can change it
- What it does (Procol's words): Numbers PR items in multiples of ten, as SAP-integrated setups expect.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: Users API; Bulk upload engine service; Params generator service
- What a person sees change: Order details screen: changes a column or list; Purchase requisition screen: changes what is shown (near "Item Number")

### Custom PR Filters Config (`custom_pr_filter_options`)
- Kind: Company setting · feature FEAT-PR-002 Configurable PR Dashboard
- Default: {"purchase_request_item": [{"label": "Product Code", "search_key": "product_code", "key_attribute": "material"}, {"label": "Product Name", "search_key": "product_name", "key_attribute": "shortText"}]} · only Procol staff can change it
- What it does (Procol's words): Defines the extra filters shown on the Purchase Request list.
- Acts on screens: none found by name
- Acts on the server: Purchase requests API; Pr filters schema rules; Company rules

### PR Page View Columns (`pr_page_table_columns`)
- Kind: Company setting · feature FEAT-PR-002 Configurable PR Dashboard
- Default: ["item_type", "product", "location", "material", "prNo", "prLno", "createdAt", "quantity_open", "quantity_requested", "quantity_in_progress", "quantity_closed", "uom", "materialSubcategoryName", "stage", "longText", "materialCategoryName", "plant", "requisitionerName", "delivery_date", "release_date", "assignee", "status", "events", "purchGrp"] · only Procol staff can change it
- What it does (Procol's words): Controls which columns appear on the Purchase Request list, and their order.
- Acts on screens: none found by name
- Acts on the server: Purchase requests rules; Mcp service; Purchase requests service
- With it ON, the server adds columns, fields or rows (in Mcp service)

### PRs are filtered on teams (`is_pr_teams_filtering_enabled`)
- Kind: Company setting · feature FEAT-PR-002 Configurable PR Dashboard
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shows users only their own team's Purchase Requests.
- Acts on screens: none found by name
- Acts on the server: Purchase requests rules; Users controller filter rules; Purchase request rules
- With it ON, the server narrows what is listed (in Purchase requests rules, Purchase request rules, Purchase requests service)
- With it OFF, the server skips a step (in Purchase request rules)

### Restrict Purchase Request list to assigned buyer (`restrict_pr_list_to_assignee`)
- Kind: Company setting · feature FEAT-PR-002 Configurable PR Dashboard
- Default: false · a super admin can change it
- What it does (Procol's words): Limits non-admin buyers to the PR items assigned to them. Admins see all.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Use Flexi PR (`use_flexi_pr`)
- Kind: Company setting · feature FEAT-PR-002 Configurable PR Dashboard
- Default: false · only Procol staff can change it
- What it does (Procol's words): Switches PR screens to the newer layout with configurable columns and views.
- Acts on screens: none found by name
- Acts on the server: Company rules; Intake request rules; app/serializers/intake/intake_run_steps_serializer.rb
- With it ON, the server adds columns, fields or rows (in app/serializers/intake/intake_run_steps_serializer.rb)

### Enable PR Hold on Procol (`is_pr_hold_enabled`)
- Kind: Company setting · feature FEAT-PR-004 PR Hold and ERP Send-Back
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers hold a PR item so it cannot be sourced, and release it later.
- Acts on screens: read at sign-in for the whole app; Purchase requisition screen
- Acts on the server: Users API; Purchase requests rules; Company rules
- What a person sees change: Purchase requisition screen: changes what is shown (near "No line items selected"); Purchase requisition screen: changes a column or list

### Allow Edit Custom Field in Buffer (`allow_edit_custom_field_in_buffer`)
- Kind: Company setting · feature FEAT-PR-005 PR Detail View
- Default: false · a super admin can change it
- What it does (Procol's words): Lets buyers edit custom fields on PRs still in buffer state.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow Reference Price and Specification Text in Service PR (`allow_reference_price_and_spec_text`)
- Kind: Company setting · feature FEAT-PR-005 PR Detail View
- Default: false · only Procol staff can change it
- What it does (Procol's words): Allows a reference price and free-text specification on Service PRs.
- Acts on screens: none found by name
- Acts on the server: Service pr creation worker background job

### PR Audit Trail (`is_pr_audit_trail_available`)
- Kind: Company setting · feature FEAT-PR-005 PR Detail View
- Default: true · a super admin can change it
- What it does (Procol's words): Shows the activity history on purchase requests and their line items.
- Acts on screens: read at sign-in for the whole app; Purchase requisition screen
- Acts on the server: Users API; Company rules; Purchase request rules
- What a person sees change: Purchase requisition screen: hides or shows part of the screen
- With it OFF, the server skips a step (in Purchase request rules)

### PR Header Visibility (`pr_header_visibility`)
- Kind: Company setting · feature FEAT-PR-005 PR Detail View
- Default: [{"key": "line_items_count", "label": "No. of Line Items", "visible": true}, {"key": "requisitioner_name", "label": "Requisitioner Name", "visible": true}, {"key": "raised_on", "label": "Raised on", "visible": true}, {"key": "completion", "label": "Completion", "visible": true}] · only Procol staff can change it
- What it does (Procol's words): Which fields appear in the PR header.
- Acts on screens: none found by name
- Acts on the server: Users API

### PR Item Additional Fields (`pr_item_additional_fields`)
- Kind: Company setting · feature FEAT-PR-005 PR Detail View
- Default: {"make": {"type": "direct", "source": "make"}, "dimension": {"type": "lookup", "model": "ProductCategory", "find_by": {"field": "id", "source": "l6_category"}, "return_field": "category_code", "decode_before_lookup": true}} · only Procol staff can change it
- What it does (Procol's words): Chooses which extra product master fields are copied onto PR line items.
- Acts on screens: none found by name
- Acts on the server: Pr creation worker background job

### Enable PRTSS Sync (`prtss_enabled`)
- Kind: ? setting · feature FEAT-PR-006 PR Sync Modes (Real-time / Batch)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on the PRTSS SAP sync for purchase requisition data.
- Acts on screens: none found by name
- Acts on the server: Procurement tracker service

### Enable/Disable PR Sync (`pr_sync_enabled`)
- Kind: Company setting · feature FEAT-PR-006 PR Sync Modes (Real-time / Batch)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Syncs Purchase Requests between the platform and the ERP.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; app/policies/purchase_request_policy.rb
- What a person sees change: Locations screen: hides or shows part of the screen (near "Create Location", "Refresh Locations"); Products list screen: hides or shows part of the screen (near "Refresh Products"); Purchase orderlist screen: hides or shows part of the screen

### Allow Planners to Assign PRs (`planner_pr_assignment_enabled`)
- Kind: Company setting · feature FEAT-PR-007 Line-Item Assignment Rule Engine
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets planning-team members assign PRs from the PR list.
- Acts on screens: none found by name
- Acts on the server: Users API

### Auto Assign PR Rules (`auto_assign_pr_rules`)
- Kind: Company setting · feature FEAT-PR-007 Line-Item Assignment Rule Engine
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Holds the rules deciding which buyer each PR item is auto-assigned to.
- Acts on screens: none found by name
- Acts on the server: Purchase request items service; Purchase requests service

### Auto PR Assignment Enabled (`is_auto_pr_assignment_enabled`)
- Kind: Company setting · feature FEAT-PR-007 Line-Item Assignment Rule Engine
- Default: {"rules": [], "fields": [], "enabled": false, "filters": {}, "strategy": "config_driven", "memberships": []} · only Procol staff can change it
- What it does (Procol's words): Master switch for automatically assigning PR items to buyers by rule.
- Acts on screens: none found by name
- Acts on the server: app/poro_classes/purchase_request_items/auto_assignment_config.rb

### PR Assignee Email (`pr_assignee_email`)
- Kind: Company setting · feature FEAT-PR-007 Line-Item Assignment Rule Engine
- Default: false · only Procol staff can change it
- What it does (Procol's words): Emails users when a Purchase Request item is assigned to them.
- Acts on screens: none found by name
- Acts on the server: Company rules

### PR Assignee Remarks (`pr_assignee_remarks`)
- Kind: Company setting · feature FEAT-PR-007 Line-Item Assignment Rule Engine
- Default: false · a super admin can change it
- What it does (Procol's words): Makes a remark mandatory when a PR is assigned to a user.
- Acts on screens: none found by name
- Acts on the server: Purchase requests API; Users API; Company rules
- With it ON, the server refuses a request (no message text found next to the check)

### Show PR Assignee in PR assignment email (`show_pr_assignee`)
- Kind: Company setting · feature FEAT-PR-007 Line-Item Assignment Rule Engine
- Default: false · a super admin can change it
- What it does (Procol's words): Shows the assignee's name in the PR assignment email.
- Acts on screens: none found by name
- Acts on the server: app/mailers/requisitioner_notification_mailer.rb; Company rules

### Auto Assign PR Items By Product Category (`is_auto_assign_pr_by_product_category_enabled`)
- Kind: Company setting · feature FEAT-PR-008 ERP Assignee Auto-Mapping
- Default: false · only Procol staff can change it
- What it does (Procol's words): Assigns integrated PR items to a buyer tagged with that product category.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enforce Plant Check for PR Reorder (`is_plant_check_required_in_reorder`)
- Kind: Company setting · feature FEAT-PR-014 Reorder Flow
- Default: true · only Procol staff can change it
- What it does (Procol's words): Limits PR reorder to the same plant as the original order.
- Acts on screens: none found by name
- Acts on the server: none found by name

### PR Reordering Enabled (`pr_reordering_enabled`)
- Kind: Company setting · feature FEAT-PR-014 Reorder Flow
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers raise a PO by repeating a past order, skipping the event.
- Acts on screens: none found by name
- Acts on the server: Purchase requests API; Users API; app/policies/purchase_request_policy.rb

### Purchase Request Reorder Time Window (Days) (`pr_reorder_time_window_days`)
- Kind: Company setting · feature FEAT-PR-014 Reorder Flow
- Default: 30 · a super admin can change it
- What it does (Procol's words): How far back the system looks for a previous order when offering reorder.
- Acts on screens: none found by name
- Acts on the server: Purchase requests API; Purchase requests rules

### Remove location match for reorder (`remove_location_match_for_reorder`)
- Kind: Company setting · feature FEAT-PR-014 Reorder Flow
- Default: false · a super admin can change it
- What it does (Procol's words): Lets a PR be reordered from a location other than the original order's.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Restrict Max Reorder Quantity (`restrict_max_reorder_quantity`)
- Kind: Company setting · feature FEAT-PR-014 Reorder Flow
- Default: false · a super admin can change it
- What it does (Procol's words): Caps the quantity that can be reordered on old pricing.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Restrict Reorder Qty To Previous Order Qty (`restrict_reorder_qty_to_previous_order_qty`)
- Kind: Company setting · feature FEAT-PR-014 Reorder Flow
- Default: false · only Procol staff can change it
- What it does (Procol's words): Stops a reorder exceeding the quantity on the previous order.
- Acts on screens: Reorder details screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Reorder details screen: changes what is shown (near "Please fill quantity for all line items", "Please select Event for all line items"); Purchase requsition details screen: hides or shows part of the screen

### Disable Create Event Button in PR (`disable_create_event_button_in_pr`)
- Kind: Company setting · feature FEAT-PR-016 Add to Draft RFX from PR
- Default: false · a super admin can change it
- What it does (Procol's words): Removes the Create Event button from the PR screen.
- Acts on screens: none found by name
- Acts on the server: none found by name

### PR Attachments In Event Disabled (`pr_attachments_in_event_disabled`)
- Kind: Company setting · feature FEAT-PR-016 Add to Draft RFX from PR
- Default: false · a super admin can change it
- What it does (Procol's words): Stops PR attachments being carried into the event, where vendors could see them.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API

### PR Dormant Lock Threshold (Days) (`pr_dormant_threshold_days`)
- Kind: Company setting · feature FEAT-PR-017 PR Ageing Auto-Lock
- Default: 0 · only Procol staff can change it
- What it does (Procol's words): Days an open PR can sit untouched before it is locked from sourcing.
- Acts on screens: none found by name
- Acts on the server: Purchase request rules; Pr dormant notification job background job

### Purchase Request Ageing (`purchase_request_ageing_enabled`)
- Kind: Company setting · feature FEAT-PR-017 PR Ageing Auto-Lock
- Default: false · a super admin can change it
- What it does (Procol's words): Tracks and shows how long each Purchase Request has been open.
- Acts on screens: none found by name
- Acts on the server: Purchase request rules

### Enabling Pr linking to event (`pr_linking_enabled`)
- Kind: Company setting · feature FEAT-PR-018 PR Linkage to Non-PR Event
- Default: false · a super admin can change it
- What it does (Procol's words): Links a sourcing event back to the PRs it came from, for tracking and reporting.
- Acts on screens: Purchase requisition screen; read at sign-in for the whole app
- Acts on the server: Event groups API; Users API
- What a person sees change: Purchase requisition screen: greys it out and hides or shows part of the screen
- With it OFF, the server refuses a request (no message text found next to the check)

### Allow PR Amendment (`is_pr_amendment_enabled`)
- Kind: Company setting · feature FEAT-PR-019 PR Amendment Flow
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets a PR be amended after creation instead of cancelled and re-raised.
- Acts on screens: read at sign-in for the whole app; Purchase requisition screen
- Acts on the server: Users API; Purchase requests rules; Company rules
- What a person sees change: Purchase requisition screen: changes a column or list
- With it ON, the server refuses with: "This line item cannot be reopened because it is currently in progress within an active event."; "This item cannot be put on hold because a Purchase Order is already present for the event."; "This item cannot be put on hold because the event is split into lots."; "This item cannot be put on hold because this line item is a part of multiple events."
- With it ON, the server narrows what is listed; adds columns, fields or rows; skips a step (in Purchase requests rules, Service pr creation worker background job)

### Enable PR Bulk Upload (`enable_pr_bulk_upload`)
- Kind: Company setting · feature FEAT-PR-020 Bulk PR Upload
- Default: false · a super admin can change it
- What it does (Procol's words): Lets buyers create many PRs at once by uploading an Excel file.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; Company rules

### Enable Offline Purchase Request Closure (`offline_pr_closure_enabled`)
- Kind: Company setting · feature FEAT-PR-021 Off-Platform & Partial PR Closure
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers close PR items bought outside the platform by recording PO details.
- Acts on screens: Purchase requisition screen; read at sign-in for the whole app
- Acts on the server: Purchase requests API; Users API
- With it OFF, the server refuses a request (no message text found next to the check)

### PR Partial Closure (`is_pr_partial_closure_enabled`)
- Kind: Company setting · feature FEAT-PR-021 Off-Platform & Partial PR Closure
- Default: {"enabled": false, "closure_label": "Partially Closed", "closure_reasons": [{"key": "senior_management_instruction", "label": "Senior Management Instruction"}, {"key": "demand_reduced", "label": "Demand Reduced"}, {"key": "budget_constraint", "label": "Budget Constraint"}, {"key": "other", "label": "Other"}]} · only Procol staff can change it
- What it does (Procol's words): Lets a PR close for part of its quantity, with a reason recorded.
- Acts on screens: none found by name
- Acts on the server: Purchase requests API; Purchase requests rules; app/serializers/purchase_request_details_serializer.rb

### Reopen remaining PR quantity in case of partial order closer (`open_pr_quantity_on_partial_order`)
- Kind: Company setting · feature FEAT-PR-021 Off-Platform & Partial PR Closure
- Default: false · a super admin can change it
- What it does (Procol's words): Returns unfulfilled quantity to the PR when an event closes only partly.
- Acts on screens: none found by name
- Acts on the server: Purchase requests API; Event group rules; Purchase requests rules
- With it ON, the server refuses with: "This Line item is already in Progress for some quantity"
- With it ON, the server skips a step (in Purchase requests rules)

### PR Collation Enabled (`pr_collation_enabled`)
- Kind: Company setting · feature FEAT-PR-022 PR Collator
- Default: false · only Procol staff can change it
- What it does (Procol's words): Groups demand for the same item from several PRs into one sourcing event.
- Acts on screens: none found by name
- Acts on the server: Users API

### Create MPR Seed Data (`create_mpr`)
- Kind: Company setting · feature FEAT-PR-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the Create MPR seed data button on the PR page. Demo use only.
- Acts on screens: none found by name
- Acts on the server: Mpr seed data worker background job

### Mask PR Creator Details For Vendor (`mask_pr_creator_details_for_vendor`)
- Kind: Company setting · feature FEAT-PR-MISC
- Default: false · a super admin can change it
- What it does (Procol's words): Hides the PR creator's name, email and phone from vendors.
- Acts on screens: none found by name
- Acts on the server: Event groups API; app/data_models/project_details_vendor_report_data_model.rb

### Pr attachment username password (`pr_attachment_username_password`)
- Kind: Company setting · feature FEAT-PR-MISC
- Default: "" · only Procol staff can change it
- What it does (Procol's words): Credentials used to fetch access-controlled PR attachments.
- Acts on screens: none found by name
- Acts on the server: Purchase requests API; Purchase requests service

### Purchase Request Delete Enabled (`pr_deletion_enabled`)
- Kind: Company setting · feature FEAT-PR-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Allows Purchase Requests to be deleted.
- Acts on screens: Purchase requsition details screen
- Acts on the server: Users API; Purchase requests rules; app/helpers/approval_workflow/approval_flow_helper.rb
- What a person sees change: Purchase requsition details screen: hides or shows part of the screen

### Purchase Request Delete Enabled (`pr_restore_enabled`)
- Kind: Company setting · feature FEAT-PR-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Allows restoring deleted purchase requests.
- Acts on screens: none found by name
- Acts on the server: Users API; app/policies/purchase_request_policy.rb

### Purchase Request Reject and Send Back Enabled (`pr_reject_enabled`)
- Kind: Company setting · feature FEAT-PR-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers reject a PR or send it back to the requester for correction.
- Acts on screens: none found by name
- Acts on the server: Users API; Purchase requests rules; app/helpers/approval_workflow/approval_flow_helper.rb

### Send Requisitioner Notifications (`send_requisitioner_notifications`)
- Kind: Company setting · feature FEAT-PR-MISC
- Default: false · a super admin can change it
- What it does (Procol's words): Emails the requester at PR assignment, event float and PO release.
- Acts on screens: none found by name
- Acts on the server: Company rules; Order rules; Trade request rules
- With it ON, the server sends a mail or message (in Trade request rules)
- With it OFF, the server sends a mail or message (in Requisitioner notification worker background job)

### Skip PR Attachment Presigning (`skip_pr_attachment_presigning`)
- Kind: Company setting · feature FEAT-PR-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Skips generating secure download links for PR attachments. A performance setting.
- Acts on screens: none found by name
- Acts on the server: app/serializers/purchase_request_details_serializer.rb; app/serializers/purchase_request_line_items_serializer.rb

## MOD-03 — RFQ
### Allow Edit Weight params in Request for Quotation (`allow_edit_weight_param_rfq`)
- Kind: Company setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: false · a super admin can change it
- What it does (Procol's words): Lets users change evaluation parameter weightages during an RFQ.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade API; Trade request model helper rules
- With it OFF, the server refuses a request (no message text found next to the check)

### Allow zero value in widgets (`allow_zero_value_in_widgets`)
- Kind: Company setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: false · a super admin can change it
- What it does (Procol's words): Allows zero in number and percentage fields instead of treating it as blank.
- Acts on screens: Templates auction screen; read at sign-in for the whole app
- Acts on the server: Users API

### Disable Quantity/UOM Related Widgets (`disable_quantity_widgets`)
- Kind: Company setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Hides quantity and unit-of-measure fields from vendors across all events.
- Acts on screens: none found by name
- Acts on the server: Event groups API; Event group rules; Trade template rules

### Disable Quantity/UOM Related Widgets (`disable_quantity_widgets_template`)
- Kind: Template setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: false · a super admin can change it
- What it does (Procol's words): Hides quantity and unit-of-measure fields from vendors for this template.
- Acts on screens: none found by name
- Acts on the server: Trade template rules

### Hide Widgets from Participants (`hide_participants_widgets`)
- Kind: Template setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Hides chosen sheet columns from vendors, keeping them internal.
- Acts on screens: read at sign-in for the whole app; Templates auction screen
- Acts on the server: Trade rules; Trade template rules; app/serializers/bid_template_serializer.rb
- With it ON, the server refuses with: "Update your app to view this"
- With it ON, the server hides it from the person (in Trade template rules)

### Multi Make Enabled (`multi_make_enabled`)
- Kind: Company setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets a vendor quote several makes or brands against the same line item.
- Acts on screens: none found by name
- Acts on the server: Event group rules

### Show bid template download button on buyer dashboard (`show_bid_template_download_button_on_client_side`)
- Kind: Company setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows buyers a button to download the bid template vendors receive.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: none found by name

### Sticky Columns in sheet (`sticky_widgets`)
- Kind: Template setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Freezes chosen columns so they stay visible when scrolling a wide sheet.
- Acts on screens: none found by name
- Acts on the server: none found by name

### show variant widget (`show_variant_widget`)
- Kind: Company setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shows the variant column so vendors can quote against item variants.
- Acts on screens: none found by name
- Acts on the server: Trade template rules; Trade request model helper rules; Trade requests service
- With it OFF, the server hides it from the person (in Trade template rules)

### widget precision (`widget_precision`)
- Kind: Company setting · feature FEAT-RFQ-001 RFQ Templates (Line/Global/Formula)
- Default: 2 · a super admin can change it
- What it does (Procol's words): Sets how many decimal places the sheet's number fields show and accept.
- Acts on screens: read at sign-in for the whole app; Create order screen
- Acts on the server: Templates API; Trade template rules; app/controllers/concerns/utils.rb
- With it OFF, the server changes an amount or limit (in Trade template rules)

### Allow fixed quantity for bidding (`allow_fixed_quantity_for_bidding`)
- Kind: Template setting · feature FEAT-RFQ-002 Bidding Scope Rule
- Default: false · a super admin can change it
- What it does (Procol's words): Requires vendors to quote for exactly the quantity asked for.
- Acts on screens: none found by name
- Acts on the server: Bids rules; Trade rules; Trade template rules
- With it ON, the server refuses with: "Bid Quantity should be equal to the Auction Quantity"; "Offer Quantity should be equal to the Auction Quantity"

### Is over quantity allowed (`is_over_quantity_allowed`)
- Kind: Template setting · feature FEAT-RFQ-002 Bidding Scope Rule
- Default: true · a super admin can change it
- What it does (Procol's words): Lets vendors quote for more than the requested quantity, for fixed pack sizes.
- Acts on screens: none found by name
- Acts on the server: Bids rules; Trade rules; Trade template rules
- With it ON, the server skips a step (in Bids rules, Trade rules, Trade template rules)
- With it OFF, the server refuses with: "Quantity cannot be greater than the mentioned quantity."; "Quantity cannot be more than the allowed quantity"

### Price action type (`price_action_type`)
- Kind: Company setting · feature FEAT-RFQ-002 Bidding Scope Rule
- Default: ["optional"] · only Procol staff can change it
- What it does (Procol's words): Sets the direction prices should move: down for buying, up for selling.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Designations blocked from viewing bids (`designations_blocked_from_viewing_bids`)
- Kind: Company setting · feature FEAT-RFQ-003 Commercial Masking and RFQ Opening
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Designations that can never see bid values, even after bids are unlocked.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable closed envelope RFQs (`closed_envelope_bidding_for_rfqs`)
- Kind: Template setting · feature FEAT-RFQ-003 Commercial Masking and RFQ Opening
- Default: false · a super admin can change it
- What it does (Procol's words): Hides RFQ quotes from everyone, including admins, until the RFQ ends.
- Acts on screens: Order recreation (shared part); read at sign-in for the whole app
- Acts on the server: Trade rules; Trade request model helper rules

### Enable event masking on rfqs (`event_masking_on_rfqs`)
- Kind: Template setting · feature FEAT-RFQ-003 Commercial Masking and RFQ Opening
- Default: false · a super admin can change it
- What it does (Procol's words): Hides RFQ quotes from team members until the RFQ is over.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

### Lock Bid By Default (`lock_bid_by_default`)
- Kind: Company setting · feature FEAT-RFQ-003 Commercial Masking and RFQ Opening
- Default: false · only Procol staff can change it
- What it does (Procol's words): Locks bids on arrival, so they must be deliberately unlocked to view.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: Trade API; Trade rules
- With it ON, the server changes what is saved (in Trade rules)
- With it OFF, the server refuses a request (no message text found next to the check)

### Restrict bid unlocking before evaluation (`restrict_unlock_bid_before_evaluation`)
- Kind: Company setting · feature FEAT-RFQ-003 Commercial Masking and RFQ Opening
- Default: false · only Procol staff can change it
- What it does (Procol's words): Stops bids being unlocked until technical evaluation is complete.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

### Unlock bids restriction options (`unlock_bids_restriction_options`)
- Kind: Company setting · feature FEAT-RFQ-003 Commercial Masking and RFQ Opening
- Default: [{"key": "everyone", "label": "Everyone"}] · a super admin can change it
- What it does (Procol's words): Sets the reasons a user must choose from when unlocking bids.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: Trade request model helper rules; app/serializers/trade_template_serializer.rb
- What a person sees change: Order details screen: hides or shows part of the screen and changes a column or list (near "Send OTP to :", "Select User")

### Allow Counter Offer Modification (`counter_offer_modification_enabled`)
- Kind: Company setting · feature FEAT-RFQ-004 Counter Offers
- Default: false · a super admin can change it
- What it does (Procol's words): Lets vendors propose a change to the buyer's counter offer, enabling negotiation.
- Acts on screens: none found by name
- Acts on the server: Bids rules; app/helpers/api/v1/bids_controller_helper.rb; Trade request model helper rules

### Allow price reversal in RFQ counter offer (`allow_price_reversal_in_counter_offer_in_rfq`)
- Kind: Template setting · feature FEAT-RFQ-004 Counter Offers
- Default: true · a super admin can change it
- What it does (Procol's words): Lets buyers move price the opposite way in an RFQ counter offer.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

### Counter Offer As Percentage(%) Bid Allowed (`is_counter_offer_percent_bid_allowed`)
- Kind: Company setting · feature FEAT-RFQ-004 Counter Offers
- Default: false · a super admin can change it
- What it does (Procol's words): Lets a counter offer be given as a percentage rather than a price.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: none found by name

### Editable counter offer widgets (`editable_counter_offer_widgets`)
- Kind: Template setting · feature FEAT-RFQ-004 Counter Offers
- Default: ["price", "participant_quantity"] · only Procol staff can change it
- What it does (Procol's words): Lists which fields can be edited when raising a counter offer.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: Trade rules; app/helpers/api/additional_requests_helper.rb

### Hide Counter Offer RFQ (`hide_counter_offer_rfq`)
- Kind: Company setting · feature FEAT-RFQ-004 Counter Offers
- Default: false · a super admin can change it
- What it does (Procol's words): Hides the counter offer option on RFQs.
- Acts on screens: Data grid (shared part); read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Data grid (shared part): changes a column or list

### Allow price decrease (`is_price_decrease_allowed`)
- Kind: Template setting · feature FEAT-RFQ-006 Bid Revisions and History
- Default: true · a super admin can change it
- What it does (Procol's words): Lets vendors lower their price during a selling event, such as scrap sales.
- Acts on screens: none found by name
- Acts on the server: Bids rules; Trade rules; Trade template rules
- With it ON, the server refuses with: "You cannot decrease the price from last valid price, Please resolve error prices first."
- With it ON, the server skips a step (in Trade request model helper rules)
- With it OFF, the server refuses with: "You cannot decrease the price from last valid price, Please resolve error prices first."; "Operation failed"

### Allow price increase (`is_price_increase_allowed`)
- Kind: Template setting · feature FEAT-RFQ-006 Bid Revisions and History
- Default: true · a super admin can change it
- What it does (Procol's words): Lets vendors raise their price during a buying event.
- Acts on screens: none found by name
- Acts on the server: Bids rules; Trade rules; Trade template rules
- With it ON, the server refuses with: "You cannot increase the price from last valid price, Please resolve error prices first."
- With it ON, the server skips a step (in Trade request model helper rules)
- With it OFF, the server refuses with: "You cannot increase the price from last valid price, Please resolve error prices first."; "Operation failed"
- With it OFF, the server changes an amount or limit (in app/helpers/api/bids_helper.rb)

### Lock Quote After Submission (`lock_quote_after_submission`)
- Kind: Template setting · feature FEAT-RFQ-006 Bid Revisions and History
- Default: false · a super admin can change it
- What it does (Procol's words): Stops vendors changing a submitted quote, even while the event is open.
- Acts on screens: none found by name
- Acts on the server: Bids rules; app/helpers/api/v1/bids_controller_helper.rb; Trade request model helper rules

### Price decrease approval (`is_price_decrease_approval_required`)
- Kind: Template setting · feature FEAT-RFQ-006 Bid Revisions and History
- Default: true · a super admin can change it
- What it does (Procol's words): Requires buyer approval when a vendor lowers price in a selling event.
- Acts on screens: none found by name
- Acts on the server: Bids rules; Trade rules; app/helpers/additional_request_resolution_helper.rb
- With it ON, the server changes what is saved (in Bids rules)

### Price increase approval (`is_price_increase_approval_required`)
- Kind: Template setting · feature FEAT-RFQ-006 Bid Revisions and History
- Default: true · a super admin can change it
- What it does (Procol's words): Requires buyer approval when a vendor raises price in a buying event.
- Acts on screens: none found by name
- Acts on the server: Bids rules; Trade rules; app/helpers/additional_request_resolution_helper.rb
- With it ON, the server changes what is saved (in Bids rules)

### Price increase approval in RFQ (`is_price_increase_approval_required_in_rfq`)
- Kind: Template setting · feature FEAT-RFQ-006 Bid Revisions and History
- Default: false · a super admin can change it
- What it does (Procol's words): Requires buyer approval when a vendor raises price in a buying RFQ.
- Acts on screens: none found by name
- Acts on the server: Trade rules

### Run Price Anomaly Detection (`run_price_anomaly_detection`)
- Kind: Company setting · feature FEAT-RFQ-006 Bid Revisions and History
- Default: true · only Procol staff can change it
- What it does (Procol's words): Flags bids whose prices look anomalous.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Save Bid Context Labels (`should_save_bid_context`)
- Kind: Company setting · feature FEAT-RFQ-006 Bid Revisions and History
- Default: true · only Procol staff can change it
- What it does (Procol's words): Stores the labels behind each bid for reports and audit trails.
- Acts on screens: none found by name
- Acts on the server: Trade request rules; Bid context label service service

### Suspicious User (`is_suspicious_bid_indicator_enabled`)
- Kind: Company setting · feature FEAT-RFQ-006 Bid Revisions and History
- Default: false · only Procol staff can change it
- What it does (Procol's words): Flags unusual or outlier bids for the buyer to review.
- Acts on screens: none found by name
- Acts on the server: Bid rules; Trade request model helper rules

### Allow tie bid (`is_tie_bid_allowed`)
- Kind: Template setting · feature FEAT-RFQ-007 QCS Ranking and L1 Highlighting
- Default: true · a super admin can change it
- What it does (Procol's words): Lets two vendors hold the same price; both get the better rank.
- Acts on screens: none found by name
- Acts on the server: Bids rules; app/helpers/api/v1/bids_controller_helper.rb
- With it OFF, the server refuses with: "A bid at this price already exists, please quote a different price."
- With it OFF, the server narrows what is listed; changes an amount or limit (in Bids rules)

### Display Vendor Rank In Auction QCs (`display_vendor_rank_in_auction_qcs`)
- Kind: Company setting · feature FEAT-RFQ-007 QCS Ranking and L1 Highlighting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows vendor ranks, not just prices, in the auction quote comparison sheet.
- Acts on screens: none found by name
- Acts on the server: Trade API; Trade template rules

### Show Best Price in line item based rank events (`show_best_price_in_all_event`)
- Kind: Company setting · feature FEAT-RFQ-007 QCS Ranking and L1 Highlighting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the current best price by default in line-item ranked events.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules; Trade request rules
- With it ON, the server skips a step (in Trade request rules)

### Show lot rank in line item based events (`show_rank_on_lot`)
- Kind: Company setting · feature FEAT-RFQ-007 QCS Ranking and L1 Highlighting
- Default: false · a super admin can change it
- What it does (Procol's words): Shows vendors their rank at lot level in line-item ranked events.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade template rules

### ranking on base price (`ranking_on_base_price`)
- Kind: Template setting · feature FEAT-RFQ-007 QCS Ranking and L1 Highlighting
- Default: true · a super admin can change it
- What it does (Procol's words): Ranks vendors on base price alone, before taxes, freight and other charges.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/trade_helper.rb; Bids group rules; Bid rank helper rules
- With it OFF, the server skips a step (in Trade request model helper rules)

### Allow Email Bid From Unregistered POC (`allow_email_bid_from_unregistered_poc`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Accepts an email bid from a contact not yet registered on the platform.
- Acts on screens: none found by name
- Acts on the server: Users API; app/mailers/new_event_group_mailer.rb; Email bid creation trigger ai worker background job

### Allow Surrogate bidding post event expiry (`is_allowed_to_add_surrogate_bid_post_expiry`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers enter bids on a vendor's behalf after the event has expired.
- Acts on screens: Vendor list item (shared part); read at sign-in for the whole app
- Acts on the server: Bids API; Template responses rules; Trade request model helper rules
- What a person sees change: Vendor list item (shared part): changes what is shown (near "Remove Bid"); src/redux/orders/selectors.js: changes a column or list
- With it ON, the server refuses a request (no message text found next to the check)
- With it ON, the server skips a step (in app/serializers/trade_template_serializer.rb)

### Allow buyers to edit bidding fields (`can_buyer_edit_bid`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers edit the bidding fields on an event.
- Acts on screens: Templates auction screen; Data grid (shared part); read at sign-in for the whole app
- Acts on the server: Users API; Bids rules; Trade request model helper rules
- What a person sees change: Templates auction screen: greys it out (near "Buyer Editable Field", "Autofill"); Order details screen: hides or shows part of the screen (near "Counter Offer")

### Allow vendors to download the RFQ/Auction sheet (`allow_vendors_to_download_sheet`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets vendors download the RFQ or auction sheet to prepare offline.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allowed Surrogate Bid Even After Bid (`allowed_surrogate_bid_even_after_bid`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers bid for a vendor who has already bid; the existing bid is revised.
- Acts on screens: Order details screen; Audience list (shared part); Vendor list item (shared part)
- Acts on the server: Bids rules; Template responses rules

### Autofill In Sheet Enabled (`autofill_in_sheet_enabled`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · a super admin can change it
- What it does (Procol's words): Lets values auto-fill down a column in the bidding sheet, like Excel.
- Acts on screens: Sheet (shared part); read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Sheet (shared part): hides or shows part of the screen

### Disable Reject Bid during Bidding Time (`disable_reject_bid_in_bidding_time`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Stops buyers rejecting bids while bidding is still open.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade request model helper rules

### Email Bidding Enabled (`email_bidding_enabled`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets vendors bid by email instead of logging into the platform.
- Acts on screens: none found by name
- Acts on the server: app/mailers/new_event_group_mailer.rb; Company rules

### Enable Vendor Bidding V2 (`enable_vendor_bidding_v2`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Switches vendors to the redesigned bidding screen.
- Acts on screens: none found by name
- Acts on the server: Event group rules

### Enable revise surrogate bid (`enable_revise_bid`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets a surrogate bid be revised after it is placed.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable surrogate revision (`enable_surrogate_revise_bid`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · a super admin can change it
- What it does (Procol's words): Lets a buyer revise a bid they placed on a vendor's behalf.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Is Bid Sheet Upload Enabled (`is_bid_sheet_upload_enabled`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · a super admin can change it
- What it does (Procol's words): Lets buyers upload a bid sheet to enter a vendor's offline quote.
- Acts on screens: Order details screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Order details screen: hides or shows part of the screen

### Is bid quantity edit allowed for buyer (`is_bid_quantity_edit_allowed_for_buyer`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: true · only Procol staff can change it
- What it does (Procol's words): Lets buyers change the quantity on a vendor's bid.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/trade_helper.rb; lib/modules/activity_display_formatter.rb

### Make horizontal QCS default (`horizontal_qcs_default`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Make horizontal QCS default
- Acts on screens: Master qcs (shared part); read at sign-in for the whole app; Awarding flow screen
- Acts on the server: Event group rules; Company rules

### Prefill quantity for sellers (`is_prefilled_value`)
- Kind: Template setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: true · a super admin can change it
- What it does (Procol's words): Pre-fills the requested quantity into the vendor's available quantity field.
- Acts on screens: none found by name
- Acts on the server: Trade rules; Trade template rules; app/serializers/trade_template_serializer.rb

### Surrogate Bid Reference Mandatory (`is_surrogate_bid_reference_mandatory`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · only Procol staff can change it
- What it does (Procol's words): Requires a remark or attachment when a buyer bids on a vendor's behalf.
- Acts on screens: Order details screen; read at sign-in for the whole app
- Acts on the server: Users API; Bids rules; Trade request model helper rules
- What a person sees change: Order details screen: hides or shows part of the screen (near "Surrogate Bid Reference")

### Surrogate Bidding in Masked Events (`is_surrogate_bidding_in_masked_events_allowed`)
- Kind: Template setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · a super admin can change it
- What it does (Procol's words): Allows bids on a vendor's behalf in masked events.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules; app/serializers/trade_template_serializer.rb

### disable surrogate bids (`is_buyer_not_allowed_to_add_surrogate_bid`)
- Kind: Template setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: false · a super admin can change it
- What it does (Procol's words): Removes the option for buyers to bid on a vendor's behalf.
- Acts on screens: read at sign-in for the whole app; Create order screen
- Acts on the server: Bids rules; Custom configuration rules; Trade request model helper rules
- What a person sees change: Order details screen: changes what is shown (near "Split line items into lots", "Shared With")

### is alternate bidding allowed (`is_alternate_bidding_allowed`)
- Kind: Company setting · feature FEAT-RFQ-008 Vendor Bid Submission
- Default: true · only Procol staff can change it
- What it does (Procol's words): Allows alternate bidding, where vendors quote against an alternative option.
- Acts on screens: Data grid (shared part); Order recreation (shared part)
- Acts on the server: Trade rules; Trade template rules; Trade request model helper rules
- What a person sees change: Data grid (shared part): hides or shows part of the screen; Order details screen: changes a column or list

### Don't show bidding stats (`show_bidding_stats`)
- Kind: Template setting · feature FEAT-RFQ-012 Participation Status Tracking
- Default: false · a super admin can change it
- What it does (Procol's words): Hides bidding statistics from members while an event is running.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: Trade request model helper rules; app/serializers/trade_serializer.rb; app/serializers/trade_template_serializer.rb
- With it ON, the server narrows what is listed (in Trade request model helper rules)

### show placed bids stats (`show_placed_bids_stats`)
- Kind: Company setting · feature FEAT-RFQ-012 Participation Status Tracking
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows statistics on how many bids have been placed.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules; app/serializers/trade_serializer.rb; app/serializers/trade_template_serializer.rb

### Fix cash discount (`is_cash_discount_fixed`)
- Kind: Company setting · feature FEAT-RFQ-013 Quote Mode (Discount % or Price)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Fixes the cash discount at the buyer's value so vendors cannot change it.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Is cash discount required (`is_cash_discount_required`)
- Kind: Company setting · feature FEAT-RFQ-013 Quote Mode (Discount % or Price)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Makes cash discount, the early-payment discount, a required bid field.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/trade_helper.rb

### Show cash discount (`show_cash_discount`)
- Kind: Company setting · feature FEAT-RFQ-013 Quote Mode (Discount % or Price)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the cash discount column on the event.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: none found by name

### Bid Tolerance reference key (`bid_tolerance_reference_key`)
- Kind: Company setting · feature FEAT-RFQ-014 Baseline / Historical Price
- Default: [] · a super admin can change it
- What it does (Procol's words): Which reference price on the PR the bid tolerance check is measured against.
- Acts on screens: none found by name
- Acts on the server: Trade rules; app/helpers/api/proposal_helper.rb
- With it ON, the server refuses with: "Bid price exceeds the budget tolerance limit"
- With it ON, the server narrows what is listed; skips a step; changes an amount or limit (in Trade rules)

### Budget Tolerance Limit (`budget_tolerance_limit`)
- Kind: Company setting · feature FEAT-RFQ-014 Baseline / Historical Price
- Default: null · a super admin can change it
- What it does (Procol's words): How far above the reference price a bid may go before it is rejected.
- Acts on screens: none found by name
- Acts on the server: Trade rules; app/helpers/api/proposal_helper.rb
- With it ON, the server refuses with: "Bid price exceeds the budget tolerance limit"
- With it ON, the server narrows what is listed; skips a step; changes an amount or limit (in Trade rules)

### Enable Historical Price Integration (`historical_price_integration_enabled`)
- Kind: Company setting · feature FEAT-RFQ-014 Baseline / Historical Price
- Default: false · only Procol staff can change it
- What it does (Procol's words): Adds the historical price fetched through integration, by product and unit.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable Last Purchase Price Savings (`last_purchase_price_savings_configuration_enabled`)
- Kind: Company setting · feature FEAT-RFQ-014 Baseline / Historical Price
- Default: "off" · a super admin can change it
- What it does (Procol's words): Measures savings against the last purchase price for that product and location.
- Acts on screens: none found by name
- Acts on the server: Trade rules; Trade request model helper rules; Trade request rules

### Freeze PR Savings Reference (`freeze_pr_savings_reference`)
- Kind: Company setting · feature FEAT-RFQ-014 Baseline / Historical Price
- Default: false · a super admin can change it
- What it does (Procol's words): Locks the savings baseline and columns when an event is created from a PR.
- Acts on screens: read at sign-in for the whole app; Event creation screen
- Acts on the server: Users API
- What a person sees change: Event creation screen: changes what is shown (near "Please choose a template and add a product", "Add Savings")

### Last PO widget keys (`last_po_widget_keys`)
- Kind: Company setting · feature FEAT-RFQ-014 Baseline / Historical Price
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Which last-PO details appear in the quote comparison sheet as a price reference.
- Acts on screens: none found by name
- Acts on the server: Company rules; Event group rules; Trade request rules

### Product Baseline Price (Last Purchase Price) (`product_baseline_price_enabled`)
- Kind: Company setting · feature FEAT-RFQ-014 Baseline / Historical Price
- Default: false · a super admin can change it
- What it does (Procol's words): Pre-fills Last Purchase Price at event creation from awards in the last six months.
- Acts on screens: none found by name
- Acts on the server: Event groups API; Users API

### Show LPP PO Reference (`show_lpp_po_reference`)
- Kind: Company setting · feature FEAT-RFQ-014 Baseline / Historical Price
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the event and PO behind the Last Purchase Price on the RFQ overview.
- Requires: {"config_key": "product_baseline_price_enabled"}
- Acts on screens: none found by name
- Acts on the server: Event group rules; Trade rules; Company rules

### Show Best Ranking Widget in Order Details (`show_best_ranking_widget_in_order_details`)
- Kind: Company setting · feature FEAT-RFQ-016 Bulk / Line-wise Counter Offer
- Default: false · a super admin can change it
- What it does (Procol's words): Shows the best-ranking column that bulk counter offers are filled from.
- Acts on screens: none found by name
- Acts on the server: Trade template rules

## MOD-04 — RFP / Technical
### Default RFP awarding type (`default_rfp_evaluation_mode`)
- Kind: Company setting · feature FEAT-RFP-001 Technical Evaluation Modes
- Default: "line_item_based" · only Procol staff can change it
- What it does (Procol's words): Sets the default way technical and commercial scores are combined on RFPs.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade API; Trade rules; Trade requests service

### Evaluate based on conditional service (`evaluation_condition_service`)
- Kind: Company setting · feature FEAT-RFP-001 Technical Evaluation Modes
- Default: false · a super admin can change it
- What it does (Procol's words): Evaluates service line items conditionally rather than all together.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show line and lot evaluation (`show_line_lot_evaluation`)
- Kind: Company setting · feature FEAT-RFP-001 Technical Evaluation Modes
- Default: false · only Procol staff can change it
- What it does (Procol's words): Chooses whether RFP evaluation happens at line item or lot level.
- Acts on screens: none found by name
- Acts on the server: Users API; Company rules

### Edit template in Techincal Stage during stage creation (`is_rfp_template_edit_allowed_during_creation`)
- Kind: Company setting · feature FEAT-RFP-002 Configurable Questionnaire Templates
- Default: true · a super admin can change it
- What it does (Procol's words): Lets users edit the chosen template while creating an RFP technical stage.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade rules; app/views/api/trade/trade_configurations.json.jbuilder
- What a person sees change: src/redux/orders/selectors.js: makes a field required; Event creation screen: changes what is shown (near "Please select a valid auction strategy")

### Mandatory RFP Form Widgets (`mandatory_rfp_form_widgets`)
- Kind: Company setting · feature FEAT-RFP-002 Configurable Questionnaire Templates
- Default: none · only Procol staff can change it
- What it does (Procol's words): Lists the RFP form fields vendors must fill before they can submit.
- Acts on screens: none found by name
- Acts on the server: Company rules; Trade request model helper rules
- With it ON, the server narrows what is listed (in Trade request model helper rules)
- With it OFF, the server skips a step (in Trade request model helper rules)

### Disable rank updates in evaluation (`update_only_creator_scores_in_evaluation`)
- Kind: Company setting · feature FEAT-RFP-007 Weighted Technical Scoring
- Default: false · a super admin can change it
- What it does (Procol's words): Freezes vendor ranks during evaluation so counter offers do not reshuffle them.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules
- With it OFF, the server skips a step (in Trade request model helper rules)

### Labels for evaluation scores for RFP (`evaluation_score_label_mapping`)
- Kind: Company setting · feature FEAT-RFP-008 Configurable Rating Scale
- Default: [{"band": "not_accepted", "label": "TNA", "order": 5, "score": 0, "is_hidden": false, "description": "Technically Not Accepted - TNA"}, {"band": "not_accepted", "label": "Regret", "order": 4, "score": 1, "is_hidden": true, "description": "Regret"}, {"band": "moderate", "label": "Trial", "order": 3, "score": 2, "is_hidden": false, "description": "On Trial"}, {"band": "moderate", "label": "T3", "order": 2, "score": 3, "is_hidden": false, "description": "Technically T3"}, {"band": "fair", "label": "T2", "order": 1, "score": 4, "is_hidden": false, "description": "Technically T2"}, {"band": "accepted", "label": "T1", "order": 0, "score": 5, "is_hidden": false, "description": "Technically T1"}] · only Procol staff can change it
- What it does (Procol's words): Replaces numeric RFP scores with labels such as Good, Average or Poor.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Event group rules; app/data_models/awarding_proposal_report_data_model.rb; Company rules
- What a person sees change: src/redux/orders/selectors.js: changes a column or list

### All line items/forms are required to be filled in RFP and RFI events (`is_rfip_all_line_items_required`)
- Kind: Company setting · feature FEAT-RFP-009 Vendor Technical Response
- Default: false · only Procol staff can change it
- What it does (Procol's words): Requires vendors to complete every line item and form in RFP and RFI events.
- Acts on screens: none found by name
- Acts on the server: Template responses service

### Allow Evaluation in Submission Time (`allow_evaluation_in_submission_time`)
- Kind: Company setting · feature FEAT-RFP-011 Technical Evaluation Approval and Re-evaluation
- Default: false · a super admin can change it
- What it does (Procol's words): Lets technical evaluation start while vendors are still submitting.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow Re-Evaluation without Challenge (`allow_reevaluation_without_challenge`)
- Kind: Company setting · feature FEAT-RFP-011 Technical Evaluation Approval and Re-evaluation
- Default: false · a super admin can change it
- What it does (Procol's words): Allows a technical stage to be re-evaluated without raising a challenge.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Is admin allowed to reopen evaluation (`is_super_admin_allowed_to_reopen_evaluation`)
- Kind: Company setting · feature FEAT-RFP-011 Technical Evaluation Approval and Re-evaluation
- Default: true · only Procol staff can change it
- What it does (Procol's words): Lets super admins reopen a completed evaluation.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: Trade request model helper rules

### Reopen Evaluation for every user. (`allow_event_evaluation_reopen_for_everyone`)
- Kind: Company setting · feature FEAT-RFP-011 Technical Evaluation Approval and Re-evaluation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets any user reopen or extend an event's evaluation, not just admins.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade request model helper rules

### Techincal Stages are sent to evluation manually (`send_rfp_to_evaluation_manually`)
- Kind: Company setting · feature FEAT-RFP-011 Technical Evaluation Approval and Re-evaluation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Requires a click to send a technical stage to evaluation instead of automatic.
- Acts on screens: none found by name
- Acts on the server: Pr event statuses rules; Trade rules; Trade request model helper rules
- With it ON, the server skips a step (in Trade request model helper rules)

### Allow Evaluator change in active RFP (`allow_evaluator_change_in_active_rfp`)
- Kind: Company setting · feature FEAT-RFP-013 Change Evaluator During Event
- Default: false · a super admin can change it
- What it does (Procol's words): Lets evaluators be changed after an RFP is published, before any scores are submitted.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Update Planner Enabled (`update_planner_enabled`)
- Kind: Company setting · feature FEAT-RFP-013 Change Evaluator During Event
- Default: false · a super admin can change it
- What it does (Procol's words): Lets a super admin reassign the planner on a live RFP.
- Acts on screens: none found by name
- Acts on the server: Company rules

## MOD-05 — Reverse Auction
### Hide TNA Bid From QCs (`hide_tna_bid_from_qcs`)
- Kind: Company setting · feature FEAT-RA-002 TNA and Regret Gating
- Default: false · only Procol staff can change it
- What it does (Procol's words): Removes technically rejected bids from every quote comparison sheet.
- Acts on screens: none found by name
- Acts on the server: Trade request rules

### Restrict Awarding For TNA Vendors (`restrict_awarding_for_tna_vendors`)
- Kind: Company setting · feature FEAT-RA-002 TNA and Regret Gating
- Default: false · only Procol staff can change it
- What it does (Procol's words): Blocks awarding to vendors or lines marked technically not accepted.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/proposal_helper.rb

### TNA Vendors Filtering Allowed in Auction (`tna_vendors_filtering_allowed_in_auction`)
- Kind: Company setting · feature FEAT-RA-002 TNA and Regret Gating
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers filter out TNA (technically not accepted) vendors in auctions.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: none found by name

### Allow Edit Weight params in Auction (`allow_edit_weight_param_auction`)
- Kind: Company setting · feature FEAT-RA-003 Loading Factors
- Default: false · a super admin can change it
- What it does (Procol's words): Lets users change evaluation parameter weightages while an auction runs.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade API; Trade request model helper rules
- With it OFF, the server refuses a request (no message text found next to the check)

### Display Loading factor on line items (`is_baseline_cost_adjustment_enabled`)
- Kind: Company setting · feature FEAT-RA-003 Loading Factors
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows a loading factor per line item to normalise costs before comparing.
- Acts on screens: none found by name
- Acts on the server: Trade request rules

### Enable loading factor for auction (`loading_factor_enabled`)
- Kind: Company setting · feature FEAT-RA-003 Loading Factors
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on the loading factor, which balances bids where vendors regret items.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules; Reports service
- With it ON, the server skips a step (in Trade request model helper rules)

### Allow dutch auction (`is_allowed_to_create_dutch_auction`)
- Kind: Template setting · feature FEAT-RA-004 Multiple Auction Strategies
- Default: true · a super admin can change it
- What it does (Procol's words): Allows Dutch auctions, where price steps until a vendor accepts.
- Acts on screens: read at sign-in for the whole app; Create order screen
- Acts on the server: none found by name

### Allow knockout auction (`is_allowed_to_create_knockout_auction`)
- Kind: Template setting · feature FEAT-RA-004 Multiple Auction Strategies
- Default: true · a super admin can change it
- What it does (Procol's words): Allows knockout auctions, where weakest vendors are eliminated each round.
- Acts on screens: read at sign-in for the whole app; Create order screen
- Acts on the server: none found by name
- What a person sees change: Create order screen: hides or shows part of the screen

### Default Auction Config Type (`default_auction_config`)
- Kind: Company setting · feature FEAT-RA-004 Multiple Auction Strategies
- Default: "rank" · a super admin can change it
- What it does (Procol's words): Sets the default auction configuration used by Clara-created auctions.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Show best price by default in English auction (`show_best_price_by_default_in_english_auction`)
- Kind: Company setting · feature FEAT-RA-004 Multiple Auction Strategies
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shows vendors the current best price by default in English auctions.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API

### allow quantity less auction (`allow_quantity_less_auction`)
- Kind: Company setting · feature FEAT-RA-004 Multiple Auction Strategies
- Default: false · only Procol staff can change it
- What it does (Procol's words): Allows auctions with no quantity, where vendors compete on rate alone.
- Acts on screens: none found by name
- Acts on the server: Trade rules

### Allow users to create RFQ lots (`is_lot_creation_enabled`)
- Kind: Company setting · feature FEAT-RA-005 Auction Scope (Line/Lot)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets users group line items into lots that vendors bid on as a bundle.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: app/serializers/trade_template_serializer.rb
- What a person sees change: Order details screen: hides or shows part of the screen (near "Recreate Order", "Split line items into lots")

### Enable Smart Lot Generation (`is_smart_lots_enabled`)
- Kind: Company setting · feature FEAT-RA-005 Auction Scope (Line/Lot)
- Default: true · only Procol staff can change it
- What it does (Procol's words): Suggests lots automatically by grouping similar line items.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: Lots service
- What a person sees change: Order details screen: greys it out and hides or shows part of the screen

### Add RFQ Price as Price Cap in Auction (`add_rfq_price_as_price_cap_in_auction`)
- Kind: Company setting · feature FEAT-RA-007 Price Caps and Tick Size
- Default: false · a super admin can change it
- What it does (Procol's words): Uses the RFQ price as the price cap when the event moves to auction.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow to add floor price (`can_add_floor_price`)
- Kind: Template setting · feature FEAT-RA-007 Price Caps and Tick Size
- Default: true · a super admin can change it
- What it does (Procol's words): Lets the buyer set a floor price, the lowest price a vendor may quote.
- Acts on screens: none found by name
- Acts on the server: lib/modules/trade_validation.rb
- With it OFF, the server refuses with: "You are not allowed to use this functionality"

### Allow to add price cap (`can_add_ceil_price`)
- Kind: Template setting · feature FEAT-RA-007 Price Caps and Tick Size
- Default: true · a super admin can change it
- What it does (Procol's words): Lets the buyer set a price cap, the highest price a vendor may quote.
- Acts on screens: none found by name
- Acts on the server: lib/modules/trade_validation.rb
- With it OFF, the server refuses with: "You are not allowed to use this functionality"

### restrict tick price (`restrict_tick_price`)
- Kind: Template setting · feature FEAT-RA-007 Price Caps and Tick Size
- Default: false · a super admin can change it
- What it does (Procol's words): Enforces the tick size, the minimum amount by which a bid must improve.
- Acts on screens: none found by name
- Acts on the server: Trade rules; app/helpers/api/trade_helper.rb

### Default auction awarding type (`default_closing_mode`)
- Kind: Company setting · feature FEAT-RA-009 Auction Time Controls
- Default: "lot_based" · a super admin can change it
- What it does (Procol's words): Sets the default awarding method used when an auction closes.
- Acts on screens: read at sign-in for the whole app; Event creation screen; Project creation screen
- Acts on the server: Trade API; Trade rules; Trade requests service

### Increase auction time (`increase_auction_time`)
- Kind: Template setting · feature FEAT-RA-009 Auction Time Controls
- Default: [900, 1800, 3600] · a super admin can change it
- What it does (Procol's words): The time blocks by which a buyer can extend a live event.
- Acts on screens: read at sign-in for the whole app; Order details screen; Vendor details screen
- Acts on the server: Trade API; Trade rules
- What a person sees change: Order details screen: changes what is shown (near "Order time updated"); Vendor details screen: changes what is shown (near "Extend Submission Time")
- With it ON, the server refuses a request (no message text found next to the check)
- With it ON, the server changes what is saved; sends a mail or message (in Trade rules)

### allow to close order in extra time only (`is_order_allowed_to_close_in_extra_closing_time_only`)
- Kind: Template setting · feature FEAT-RA-009 Auction Time Controls
- Default: false · a super admin can change it
- What it does (Procol's words): Allows bid selection only in the extra time, not the main bidding window.
- Acts on screens: none found by name
- Acts on the server: Event group rules; Trade rules; app/helpers/api/trade_helper.rb
- With it ON, the server skips a step (in Trade rules)

### Allow Auction Route To Auction Team (`route_auctions_to_auction_team`)
- Kind: Company setting · feature FEAT-RA-010 Auction Team Permissions
- Default: false · only Procol staff can change it
- What it does (Procol's words): Sends auctions to a dedicated auction team instead of the creating buyer.
- Acts on screens: read at sign-in for the whole app; Event creation screen; Orders screen
- Acts on the server: Trade API; Company rules; app/serializers/event_group/card_serializer.rb
- What a person sees change: src/redux/orders/selectors.js: greys it out

### Allow lot creation and scheduling on auctions (`is_lot_scheduling_and_split_on_auction_enabled`)
- Kind: Company setting · feature FEAT-RA-012 Serial / Sequential Lot Auctions
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets lots be created on an auction and scheduled to open in sequence.
- Requires: {"config_key": "is_lot_creation_enabled"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow Request for Best Offer on Auction (`allow_request_for_best_offer_on_auction`)
- Kind: Company setting · feature FEAT-RA-013 Request for Best Offer in Auction
- Default: true · a super admin can change it
- What it does (Procol's words): Lets buyers ask shortlisted vendors for one final best offer after an auction.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: none found by name
- What a person sees change: Order details screen: hides or shows part of the screen (near "Extend Submission Time")

### Enable Upload Bid During Best Offer (`enable_upload_bid_during_best_offer`)
- Kind: Company setting · feature FEAT-RA-013 Request for Best Offer in Auction
- Default: false · a super admin can change it
- What it does (Procol's words): Lets vendors upload a revised bid sheet during the best-offer window.
- Acts on screens: none found by name
- Acts on the server: Users API

### Is Take Lead Enabled (`is_take_lead_enabled`)
- Kind: Company setting · feature FEAT-RA-015 Enhanced Rank-Based Auction Logic
- Default: false · a super admin can change it
- What it does (Procol's words): Gives vendors a button that auto-revises their price just below the best bid.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API

### Leaderboard columns in Alternate Bidding (`alternate_bidding_leader_board_widgets`)
- Kind: Template setting · feature FEAT-RA-015 Enhanced Rank-Based Auction Logic
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Sets which columns vendors see on the alternate bidding leaderboard.
- Acts on screens: none found by name
- Acts on the server: Trade rules

## MOD-08 — Analytics & Reporting
### Allow Custom Savings Configuration Array Config (`custom_savings_array_config`)
- Kind: Company setting · feature FEAT-ANL-002 Savings & Spend Analytics
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Defines a custom savings method instead of the standard calculation.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Enable mandatory savings configuration (`is_saving_configuration_mandatory`)
- Kind: Company setting · feature FEAT-ANL-002 Savings & Spend Analytics
- Default: false · only Procol staff can change it
- What it does (Procol's words): Requires a savings configuration before an event can proceed.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade rules; Trade template rules; app/views/api/trade/trade_configurations.json.jbuilder
- What a person sees change: src/redux/orders/selectors.js: greys it out and makes a field required; Sheet (shared part): greys it out

### Show Autogenerated Aggregate Lot Savings (`show_autogenerated_aggregate_lot_savings`)
- Kind: Company setting · feature FEAT-ANL-002 Savings & Spend Analytics
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shows automatically calculated total savings at lot level.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

### Show Default Savings (`show_default_savings`)
- Kind: Template setting · feature FEAT-ANL-002 Savings & Spend Analytics
- Default: true · a super admin can change it
- What it does (Procol's words): Shows the standard savings calculation on events.
- Acts on screens: none found by name
- Acts on the server: Trade rules; Trade template rules; Trade request model helper rules
- With it ON, the server changes what is saved (in Reporting engine service)
- With it OFF, the server skips a step (in Trade rules, Trade template rules)

### Show total amount (`show_awarded_amount`)
- Kind: Company setting · feature FEAT-ANL-002 Savings & Spend Analytics
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the awarded value inside the savings summary.
- Acts on screens: none found by name
- Acts on the server: Event group rules
- With it ON, the server adds columns, fields or rows (in Event group rules)

### Spend Analytics Version (`munger_version`)
- Kind: Company setting · feature FEAT-ANL-002 Savings & Spend Analytics
- Default: "v1" · only Procol staff can change it
- What it does (Procol's words): Which version of spend analytics the company runs on.
- Acts on screens: none found by name
- Acts on the server: Chart visualization API; Pinboard API
- With it ON, the server refuses a request (no message text found next to the check)

### Use Rank L1 For Savings (`use_rank_l1_for_savings`)
- Kind: Company setting · feature FEAT-ANL-002 Savings & Spend Analytics
- Default: false · only Procol staff can change it
- What it does (Procol's words): Measures savings against the L1 vendor on rank, not the best raw price.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

## MOD-09 — Approval Engine
### Approval Bulk Upload (`approval_bulk_upload`)
- Kind: Company setting · feature FEAT-AE-001 Modular Approval Setup
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets approval flows be set up in bulk through a file upload.
- Acts on screens: app/routes/routeKeys.js
- Acts on the server: Company rules

### Approval Flow version (`approval_flow_version`)
- Kind: Company setting · feature FEAT-AE-001 Modular Approval Setup
- Default: "v2" · only Procol staff can change it
- What it does (Procol's words): Which version of the approval engine the company runs on.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; app/mailers/weekly_automated_mailer.rb; Company rules
- What a person sees change: Home screen: hides or shows part of the screen

### Company Level Approvals (`company_level_approval_workflows_allowed`)
- Kind: Company setting · feature FEAT-AE-001 Modular Approval Setup
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets approval workflows run company-wide rather than only within a team.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API

### Approval Selection Enabled (`approval_selection_enabled`)
- Kind: Company setting · feature FEAT-AE-002 Condition-Based Triggering
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets the user pick the route when more than one approval flow could apply.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Order details screen: changes what is shown (near "Next", "Save", "Request Approval", "Select Bid")

### Dynamic Approval Flow Creation Allowed (`dynamic_approval_flow_creation_allowed`)
- Kind: Company setting · feature FEAT-AE-005 Dynamic Approvals
- Default: false · only Procol staff can change it
- What it does (Procol's words): Builds approval chains from rules on value or category, not one fixed chain.
- Acts on screens: Create approval screen; read at sign-in for the whole app
- Acts on the server: Users API; Company rules

### Allow Additional Approval Steps (`allow_additional_approval_steps`)
- Kind: Company setting · feature FEAT-AE-006 Initiator-Added Approvers
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets users add extra approval steps beyond the standard chain.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Is Admins Allowed To Add Approval Steps (`is_admins_allowed_to_add_approval_steps`)
- Kind: Company setting · feature FEAT-AE-006 Initiator-Added Approvers
- Default: false · only Procol staff can change it
- What it does (Procol's words): Restricts adding approval steps to Procol staff and super admins.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Max Additional Steps Allowed In Approval (`max_additional_steps_allowed_in_approval`)
- Kind: Company setting · feature FEAT-AE-006 Initiator-Added Approvers
- Default: 20 · only Procol staff can change it
- What it does (Procol's words): Caps how many extra approval steps can be added to a flow.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Edit Approver (`is_editing_approver_allowed`)
- Kind: Company setting · feature FEAT-AE-007 Delegation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets the approver on a pending request be changed.
- Acts on screens: Order details screen; read at sign-in for the whole app
- Acts on the server: Users API; Company rules
- What a person sees change: Order details screen: changes what is shown (near "No Approval Found")

### Compulsory remarks whenever approvals are accepted (`is_remark_required_to_accept_approval`)
- Kind: Template setting · feature FEAT-AE-009 Approver Actions
- Default: false · a super admin can change it
- What it does (Procol's words): Requires a written remark when approving, not just when rejecting.
- Acts on screens: read at sign-in for the whole app; Approvals drawer screen
- Acts on the server: Additional requests API; Trade request model helper rules; app/serializers/trade_template_serializer.rb

### Enable Email Approval Channel (`email_approvals_enabled`)
- Kind: Company setting · feature FEAT-AE-009 Approver Actions
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets approvers act straight from the email, without logging in.
- Acts on screens: none found by name
- Acts on the server: Approval requests API; Users API; app/mailers/approver_invite_mailer.rb
- With it ON, the server adds columns, fields or rows (in Reports service)
- With it OFF, the server refuses a request (no message text found next to the check)
- With it OFF, the server changes the approval route (in Approval step rules)

### Mandatory Approval Remarks (`mandatory_approval_remarks`)
- Kind: Company setting · feature FEAT-AE-009 Approver Actions
- Default: true · only Procol staff can change it
- What it does (Procol's words): Controls whether remarks are mandatory on approval actions.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: Users API; Screens service
- What a person sees change: Order details screen: makes a field required (near "Approve")

### Show Approval Clauses (`show_approval_clauses`)
- Kind: Company setting · feature FEAT-AE-009 Approver Actions
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shows approval clauses on the record; off hides them for this company.
- Acts on screens: Order details screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Order details screen: hides or shows part of the screen

### Allow Flexi Views For Approvals (`allow_flexi_views_for_approvals`)
- Kind: Company setting · feature FEAT-AE-010 Approvals Dashboard
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows approvals in the configurable view with selectable columns and filters.
- Acts on screens: none found by name
- Acts on the server: Users API

### NFA alert timers (`approval_flow_alert_timers`)
- Kind: Company setting · feature FEAT-AE-011 TAT & Step-Time Enforcement
- Default: false · only Procol staff can change it
- What it does (Procol's words): When reminder alerts fire on approval requests that are sitting idle.
- Acts on screens: none found by name
- Acts on the server: Alert reminder worker background job

### Approval Types Enabled on Mobile (`mobile_enabled_approval_types`)
- Kind: Company setting · feature FEAT-AE-014 Mobile Approvals
- Default: ["create_trade", "close_trade"] · only Procol staff can change it
- What it does (Procol's words): Which approval types can be actioned from the mobile app.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable peer review (`peer_review_enabled`)
- Kind: Company setting · feature FEAT-AE-015 Techno-Commercial Peer Review
- Default: false · only Procol staff can change it
- What it does (Procol's words): Adds a colleague's peer review as the first step of an approval.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; Trade rules; app/helpers/api/proposal_approval_helper.rb
- With it ON, the server narrows what is listed (in Trade rules, app/helpers/api/proposal_approval_helper.rb)

### Send Back in Approval Flow (`send_back_in_approval_flow_enabled`)
- Kind: Company setting · feature FEAT-AE-016 Reject & Send-Back Logging
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets approvers send a request back to an earlier step, recreating later steps.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Trigger Approval Chain on Rejection of Vendor Onboarding (`trigger_chain_on_vendor_onboarding_rejection`)
- Kind: Company setting · feature FEAT-AE-018 Vendor Lifecycle Approval Hooks
- Default: false · a super admin can change it
- What it does (Procol's words): Starts an approval chain when a vendor onboarding request is rejected.
- Acts on screens: Vendor details screen
- Acts on the server: Trade request rules

## MOD-10 — Admin & Configuration
### SSO Role Assignment Enabled (`is_sso_user_role_assignment_enabled`)
- Kind: Company setting · feature FEAT-ADM-001 SSO Authentication
- Default: false · only Procol staff can change it
- What it does (Procol's words): Takes the user's role from your single sign-on provider at every login.
- Acts on screens: none found by name
- Acts on the server: Users API

### Custom Communication Templates Allowed (`custom_communication_templates_allowed`)
- Kind: Company setting · feature FEAT-ADM-002 Template Management & Versioning
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets the company use its own email and notification templates.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Hide Default Templates (`hide_default_templates`)
- Kind: Company setting · feature FEAT-ADM-002 Template Management & Versioning
- Default: false · only Procol staff can change it
- What it does (Procol's words): Hides Procol's standard templates so only your company's templates show.
- Acts on screens: none found by name
- Acts on the server: app/helpers/templates_helper.rb
- With it OFF, the server hides it from the person; narrows what is listed (in app/helpers/templates_helper.rb)

### Is integration Template (`is_integration_template`)
- Kind: Template setting · feature FEAT-ADM-002 Template Management & Versioning
- Default: false · only Procol staff can change it
- What it does (Procol's words): Marks this event template as connected to an external system.
- Acts on screens: none found by name
- Acts on the server: Trade rules; Trade request model helper rules
- With it ON, the server refuses with: "Unable to create order, Vendor Code is not present."

### Apply Team Identifiers for RFI or RFQ (`apply_team_identifiers_for_rfi_or_rfp`)
- Kind: Company setting · feature FEAT-ADM-004 Data-Visibility Scoping
- Default: false · a super admin can change it
- What it does (Procol's words): Lets team identifiers be applied to RFI and RFQ events.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Force User's Own Requests View (`requests_force_self_filter`)
- Kind: Company setting · feature FEAT-ADM-004 Data-Visibility Scoping
- Default: false · a super admin can change it
- What it does (Procol's words): Forces the events list to show only the user's own events, whatever filters they pick.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Orders screen: hides or shows part of the screen (near "Filters", "My Events")

### Restrict Event Visibility To Owner (`restrict_event_visibility_to_owner`)
- Kind: Company setting · feature FEAT-ADM-004 Data-Visibility Scoping
- Default: false · only Procol staff can change it
- What it does (Procol's words): Makes an event visible only to its owner and super admins.
- Acts on screens: none found by name
- Acts on the server: Event groups API; Users API; Event group rules
- With it ON, the server refuses a request (no message text found next to the check)
- With it ON, the server narrows what is listed (in Trade rules)
- With it OFF, the server skips a step (in Event group rules)

### Restrict RFP Visibility By Team (`restrict_rfp_visibility_by_team`)
- Kind: Company setting · feature FEAT-ADM-004 Data-Visibility Scoping
- Default: false · only Procol staff can change it
- What it does (Procol's words): Limits technical stage events to the creator's team and super admins.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Restrict Technical Stage Visibility By Team (`restrict_technical_stage_visibility_by_team`)
- Kind: Company setting · feature FEAT-ADM-004 Data-Visibility Scoping
- Default: false · only Procol staff can change it
- What it does (Procol's words): Hides an uncategorised technical stage event from outside the creator's team.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show Team Events For Manager (`show_team_events_for_manager`)
- Kind: Company setting · feature FEAT-ADM-004 Data-Visibility Scoping
- Default: false · a super admin can change it
- What it does (Procol's words): Lets managers see every event created by their team members.
- Acts on screens: Orders screen; read at sign-in for the whole app
- Acts on the server: none found by name
- What a person sees change: Orders screen: changes a column or list

### Remove Sourcing Access for Team Types (`remove_sourcing_access_for_team_types`)
- Kind: Company setting · feature FEAT-ADM-008 Role-Based Data Restrictions
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Which team types are blocked from creating or running sourcing events.
- Acts on screens: none found by name
- Acts on the server: Company rules; User rules

### Restrict Vendor Bulk Upload (`restrict_vendor_bulk_download`)
- Kind: Company setting · feature FEAT-ADM-008 Role-Based Data Restrictions
- Default: false · a super admin can change it
- What it does (Procol's words): Stops users exporting the vendor list in bulk.
- Acts on screens: Vendors screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Vendors screen: hides or shows part of the screen (near "Add Tag"); Vendors screen: hides or shows part of the screen

### allowed team types (`allowed_team_types`)
- Kind: Template setting · feature FEAT-ADM-008 Role-Based Data Restrictions
- Default: ["purchase", "payment", "finance", "quality_check"] · a super admin can change it
- What it does (Procol's words): Which team types exist for the company, such as purchase, payment or finance.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable Multi-Company User Onboarding (`enable_multi_company_user_onboarding`)
- Kind: Company setting · feature FEAT-ADM-MISC
- Default: false · a super admin can change it
- What it does (Procol's words): Lets an existing buyer join this company using their current login.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Super Admin Edit User Contact (`super_admin_edit_user_contact_enabled`)
- Kind: Company setting · feature FEAT-ADM-MISC
- Default: false · a super admin can change it
- What it does (Procol's words): Lets super admins change a user's email and phone from user management.
- Acts on screens: none found by name
- Acts on the server: Users rules; app/helpers/users_helper.rb

## MOD-11 — Integration Hub
### Purchase Order Sync Enabled (`po_sync_enabled`)
- Kind: Company setting · feature FEAT-INTG-001 MQCS to SAP PO Integration
- Default: false · only Procol staff can change it
- What it does (Procol's words): Syncs Purchase Orders between the platform and the ERP.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; app/policies/order_policy.rb
- What a person sees change: Locations screen: hides or shows part of the screen (near "Create Location", "Refresh Locations"); Products list screen: hides or shows part of the screen (near "Refresh Products"); Purchase orderlist screen: hides or shows part of the screen

### GST Validation Provider (`gst_validation_provider`)
- Kind: Company setting · feature FEAT-INTG-002 Statutory Verification APIs
- Default: "master_india" · a super admin can change it
- What it does (Procol's words): Which third-party service verifies a vendor's GST tax registration number.
- Acts on screens: none found by name
- Acts on the server: lib/external_api/validation.rb

### Enable FxResponse Sequence Lock per Datasource (`fx_response_sequence_advisory_lock_enabled`)
- Kind: Company setting · feature FEAT-INTG-MISC
- Default: true · only Procol staff can change it
- What it does (Procol's words): Processes integration responses one at a time to avoid duplicate errors.
- Acts on screens: none found by name
- Acts on the server: Fx response rules

### Enable FxResponses V2 Backend (`fx_v2_enabled`)
- Kind: Company setting · feature FEAT-INTG-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Routes this company's integration responses through the V2 backend pipeline.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Evaluate based on conditional service (`evaluate_only_auto_fetch_hash_data`)
- Kind: Company setting · feature FEAT-INTG-MISC
- Default: false · a super admin can change it
- What it does (Procol's words): Uses only auto-fetched integration data, skipping other sources.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/forms_helper.rb

## MOD-12 — Master Data Management
### Buyer Hub Sync Enabled (`buyer_hub_sync_enabled`)
- Kind: Company setting · feature FEAT-MDM-004 ERP-Driven Master Creation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Keeps buyer hubs, your plants and sites, in step with the ERP.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; app/policies/buyer_hub_policy.rb
- What a person sees change: Locations screen: hides or shows part of the screen (near "Create Location", "Refresh Locations"); Products list screen: hides or shows part of the screen (near "Refresh Products"); Purchase orderlist screen: hides or shows part of the screen

### Create Default SubCategory for Product Creation from Integration (`create_default_product_subcategory_from_integrations`)
- Kind: Company setting · feature FEAT-MDM-004 ERP-Driven Master Creation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Adds a default sub-category when integrated products arrive without one.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/integrations/products_controller_helper.rb

### Material as Family via Integration (`material_as_family_integration`)
- Kind: Company setting · feature FEAT-MDM-004 ERP-Driven Master Creation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Creates integrated materials as a family of related items, not standalone.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/integrations/products_controller_helper.rb

### Product Sync Enabled (`product_sync_enabled`)
- Kind: Company setting · feature FEAT-MDM-004 ERP-Driven Master Creation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Keeps the product catalogue in step with the connected ERP.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; app/policies/product_policy.rb
- What a person sees change: Products list screen: hides or shows part of the screen (near "Refresh Products")

### Show Product Integration Status (`show_product_integration_status`)
- Kind: Company setting · feature FEAT-MDM-004 ERP-Driven Master Creation
- Default: false · a super admin can change it
- What it does (Procol's words): Shows whether each product has synced successfully to the ERP.
- Acts on screens: Product details (shared part); Product approvals screen
- Acts on the server: Products API; app/views/api/products/_app_product.json.jbuilder
- What a person sees change: Product details (shared part): hides or shows part of the screen (near "Updated at", "Integration Status"); Product approvals screen: hides or shows part of the screen (near "Integration Status")
- With it ON, the server adds columns, fields or rows (in Products API)

### integrated data keys vs path (`integrated_data_keys_vs_path`)
- Kind: Company setting · feature FEAT-MDM-004 ERP-Driven Master Creation
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Maps fields from the connected system to where they sit on the platform.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Article Code mandatory on Product create (`article_code_mandatory_on_product_create`)
- Kind: Company setting · feature FEAT-MDM-005 Material Codification & Validations
- Default: false · a super admin can change it
- What it does (Procol's words): Requires an article code before a new product can be saved.
- Acts on screens: none found by name
- Acts on the server: Products API; Users API; Company rules
- With it ON, the server refuses a request (no message text found next to the check)

### Material Code Config (`material_code_config`)
- Kind: Company setting · feature FEAT-MDM-005 Material Codification & Validations
- Default: {"types": {"oem": ["{{oem_part_number}}", "{{supplier_type}}"], "non_oem": ["{{l1}}", "{{l2}}", "{{l3}}", "{{l4}}", "{{l5}}", "{{l6}}"], "services": ["{{l1}}", "{{l2}}", "{{l3}}", "{{l4}}"], "project_based_materials": ["{{l1}}", "{{l2}}", "{{l3}}", "{{l4}}", "{{l5}}", "P"]}, "levels": {"1": {"length": 2, "auto_generate": false}, "2": {"length": 2, "auto_generate": true}, "3": {"length": 2, "auto_generate": true}, "4": {"length": 3, "auto_generate": true}, "5": {"length": 3, "auto_generate": true}, "6": {"length": 3, "auto_generate": true}}, "field_mappings": {"l1": {"type": "lookup", "model": "ProductCategory", "find_by": {"field": "id", "source": "l1_category"}, "return_field": "category_code", "decode_before_lookup": true}, "l2": {"type": "lookup", "model": "ProductCategory", "find_by": {"field": "id", "source": "l2_category"}, "return_field": "category_code", "decode_before_lookup": true}, "l3": {"type": "lookup", "model": "ProductCategory", "find_by": {"field": "id", "source": "l3_category"}, "return_field": "category_code", "decode_before_lookup": true}, "l4": {"type": "lookup", "model": "ProductCategory", "find_by": {"field": "id", "source": "l4_category"}, "return_field": "category_code", "decode_before_lookup": true}, "l5": {"type": "lookup", "model": "ProductCategory", "find_by": {"field": "id", "source": "l5_category"}, "return_field": "category_code", "decode_before_lookup": true}, "l6": {"type": "lookup", "model": "ProductCategory", "find_by": {"field": "id", "source": "l6_category"}, "return_field": "category_code", "decode_before_lookup": true}, "supplier_type": {"type": "conditional", "source": "type_of_supplier", "default": null, "conditions": [{"value": "O", "output": "O", "operator": "equals"}, {"value": "L", "output": "L", "operator": "equals"}, {"value": "R", "output": "R", "operator": "equals"}]}, "oem_part_number": {"type": "direct", "source": "oem_part_number"}}} · only Procol staff can change it
- What it does (Procol's words): The codification rules: code length per level and pattern per material type.
- Depends on: {"material_codification": true}
- Acts on screens: none found by name
- Acts on the server: Product category rules; Material codification service

### Material Codification (`material_codification`)
- Kind: Company setting · feature FEAT-MDM-005 Material Codification & Validations
- Default: false · only Procol staff can change it
- What it does (Procol's words): Generates structured article codes for new materials automatically.
- Acts on screens: none found by name
- Acts on the server: Products API; Users API; Products populate rules
- With it ON, these words appear (a column, field or label it adds): "Material creation template not configured"; "Could not resolve product category"; "Material Type is required"; "%{field} is required"
- With it OFF, these words appear (a column, field or label it adds): "Failed to generate material code"

### Material Creation Template ID (`material_creation_template_id`)
- Kind: Company setting · feature FEAT-MDM-005 Material Codification & Validations
- Default: null · only Procol staff can change it
- What it does (Procol's words): Which template creates products when material codification is on.
- Depends on: "material_codification"
- Acts on screens: none found by name
- Acts on the server: Users API; Products rules; Products service

### Allow Duplicate Product Code By Product Type  (`allow_duplicate_product_code_by_product_type`)
- Kind: Company setting · feature FEAT-MDM-006 Product Catalog & Bulk Product Upload
- Default: false · only Procol staff can change it
- What it does (Procol's words): Allows the same product code across different product types.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow duplicate product code in Products (`allow_duplicate_product_code`)
- Kind: Company setting · feature FEAT-MDM-006 Product Catalog & Bulk Product Upload
- Default: false · only Procol staff can change it
- What it does (Procol's words): Allows the same product code to be used more than once in the catalogue.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/integrations/products_controller_helper.rb; Product rules
- With it ON, the server refuses with: "The Article Code %{product_code} is already taken under the category %{category_name}!"

### Category Additional Columns (`category_additional_columns`)
- Kind: Company setting · feature FEAT-MDM-006 Product Catalog & Bulk Product Upload
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Extra custom fields on the product category record.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Prevent duplicate product categories within a company (`prevent_duplicate_product_categories`)
- Kind: Company setting · feature FEAT-MDM-006 Product Catalog & Bulk Product Upload
- Default: false · only Procol staff can change it
- What it does (Procol's words): Rejects a category whose name already exists at the same level.
- Acts on screens: none found by name
- Acts on the server: Product category rules

### Product Additional Columns (`product_additional_columns`)
- Kind: Company setting · feature FEAT-MDM-006 Product Catalog & Bulk Product Upload
- Default: [{"name": "HSN Code", "input_type": "string", "configuration": {"mode_type": "write", "show_in_auction_qcs": false}, "key_attribute": "hsn_code"}] · only Procol staff can change it
- What it does (Procol's words): Extra custom fields on the product record.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Products API; Users API; Products rules
- What a person sees change: Product details (shared part): changes a column or list; Product form (shared part): makes a field required and changes a column or list
- With it ON, the server adds columns, fields or rows (in Trade template rules)

### Product Category Per Page Limit (`product_category_per_page_limit`)
- Kind: Company setting · feature FEAT-MDM-006 Product Catalog & Bulk Product Upload
- Default: 20 · only Procol staff can change it
- What it does (Procol's words): How many product categories are returned per page.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Product Category/Subcategory Autopopulate (`product_category_subcategory_autopopulate`)
- Kind: Company setting · feature FEAT-MDM-006 Product Catalog & Bulk Product Upload
- Default: null · only Procol staff can change it
- What it does (Procol's words): Maps category and sub-category to company fields so they fill in automatically.
- Acts on screens: Intake request creation screen
- Acts on the server: Template rules

### Restrict Product Bulk Download (`restrict_product_bulk_download`)
- Kind: Company setting · feature FEAT-MDM-006 Product Catalog & Bulk Product Upload
- Default: false · a super admin can change it
- What it does (Procol's words): Stops users exporting the product catalogue in bulk.
- Acts on screens: Products list screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Products list screen: hides or shows part of the screen (near "Refresh Products", "Bulk Upload")

### Additional fields for buyer hub (`additional_fields_for_buyer_hub`)
- Kind: Company setting · feature FEAT-MDM-007 Geo & Tax Mapping Master
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Extra fields on the buyer hub (location) form.
- Acts on screens: Locations screen; read at sign-in for the whole app
- Acts on the server: Users API; Buyer hub rules
- What a person sees change: Locations screen: changes what is shown (near "Name", "Additional fields", "Action", "Location code", "Enter location code")

### Dedupe City Autocomplete (`dedupe_city_autocomplete`)
- Kind: Company setting · feature FEAT-MDM-007 Geo & Tax Mapping Master
- Default: false · a super admin can change it
- What it does (Procol's words): Removes duplicate city suggestions in address search.
- Acts on screens: none found by name
- Acts on the server: Cities API

### Disable UOM change during project creation (`disable_uom_change_event_creation`)
- Kind: Company setting · feature FEAT-MDM-008 UOM Standardization
- Default: false · only Procol staff can change it
- What it does (Procol's words): Stops the unit of measure being changed while creating a project.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Freeze Default UOM (`freeze_default_uom`)
- Kind: Company setting · feature FEAT-MDM-008 UOM Standardization
- Default: false · only Procol staff can change it
- What it does (Procol's words): Stops users changing an item's default unit of measure.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade rules; app/views/api/trade/trade_configurations.json.jbuilder
- What a person sees change: src/redux/orders/selectors.js: greys it out and makes a field required; Sheet (shared part): greys it out

### Get Company Only Units (`get_company_only_units`)
- Kind: Company setting · feature FEAT-MDM-008 UOM Standardization
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows only your company's units of measure, hiding the global list.
- Acts on screens: none found by name
- Acts on the server: Company rules; Unit rules
- With it ON, the server narrows what is listed (in Unit rules)

## MOD-13 — Intake Management
### Create Free Text Product On Intake (`create_free_text_product_on_intake`)
- Kind: Company setting · feature FEAT-INTK-001 Intake Demand Generation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets free-text products be created when an intake request is raised or updated.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; Intake request rules

### Email Intake Enabled (`email_intake_enabled`)
- Kind: Company setting · feature FEAT-INTK-001 Intake Demand Generation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns emails sent to Clara's inbox into intake request drafts.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Email Intake Settings (`email_intake_settings`)
- Kind: Company setting · feature FEAT-INTK-001 Intake Demand Generation
- Default: {"auto_send_for_approval": false} · only Procol staff can change it
- What it does (Procol's words): Settings for email intake, including whether a mail can go straight for approval.
- Requires: {"config_key": "email_intake_enabled"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Intake AI Configuration (`intake_ai_enabled`)
- Kind: Company setting · feature FEAT-INTK-001 Intake Demand Generation
- Default: false · a super admin can change it
- What it does (Procol's words): Turns on AI assistance for raising intake requests.
- Acts on screens: none found by name
- Acts on the server: Company rules; app/policies/intake_request_policy.rb

### Intake Free Text Products (`intake_free_text_products_enabled`)
- Kind: Company setting · feature FEAT-INTK-001 Intake Demand Generation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets free-text items on intake requests create catalogue products.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Intake Request Edit Allowed (`is_intake_edit_allowed`)
- Kind: Company setting · feature FEAT-INTK-001 Intake Demand Generation
- Default: true · a super admin can change it
- What it does (Procol's words): Lets users edit an intake request after submitting it.
- Acts on screens: none found by name
- Acts on the server: Intake requests API; Intake rules; Company rules
- With it ON, the server refuses a request (no message text found next to the check)

### Intake Request Resubmit Allowed (`is_intake_resubmit_allowed`)
- Kind: Company setting · feature FEAT-INTK-001 Intake Demand Generation
- Default: false · a super admin can change it
- What it does (Procol's words): Lets users fix and resubmit a rejected intake request instead of raising a new one.
- Acts on screens: none found by name
- Acts on the server: Intake requests API; Intake rules; Company rules
- With it ON, the server changes what is saved (in Workflow run rules)
- With it OFF, the server refuses a request (no message text found next to the check)

### Carry Intake Variant To PR (`carry_intake_variant_to_pr`)
- Kind: Company setting · feature FEAT-INTK-005 Approved-Intake Outcomes
- Default: false · only Procol staff can change it
- What it does (Procol's words): Carries the variant chosen on an intake line item onto the PR item.
- Acts on screens: read at sign-in for the whole app; Purchase requisition screen
- Acts on the server: Users API; Company rules; Intake request rules
- What a person sees change: Purchase requisition screen: changes what is sent and changes a column or list
- With it ON, the server narrows what is listed; adds columns, fields or rows (in Pr creation worker v1 background job)

### Intake PR Creation Notification (`intake_pr_creation_notification`)
- Kind: Company setting · feature FEAT-INTK-005 Approved-Intake Outcomes
- Default: {"enabled": false, "channels": ["email"], "recipients": [{"type": "pr_team", "roles": ["manager", "admin"]}]} · only Procol staff can change it
- What it does (Procol's words): Emails the team when a PR is created from an approved intake request.
- Acts on screens: none found by name
- Acts on the server: Intake requests service

### Move Intake Data to PR (`move_intake_data_to_pr`)
- Kind: Company setting · feature FEAT-INTK-005 Approved-Intake Outcomes
- Default: false · a super admin can change it
- What it does (Procol's words): Copies all intake form answers onto the PR when it is created.
- Acts on screens: none found by name
- Acts on the server: Company rules; Intake requests service

### PR Creation from intake allowed (`intake_to_pr_allowed`)
- Kind: Company setting · feature FEAT-INTK-005 Approved-Intake Outcomes
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets an approved intake request be converted into a formal Purchase Request.
- Acts on screens: none found by name
- Acts on the server: app/helpers/approval_workflow/approval_flow_helper.rb; Intake request rules; Reporting engine service
- With it ON, these words appear (a column, field or label it adds): "Purchase Request Number"

### Send new bid mail to intake creator (`send_new_bid_mail_to_intake_creator`)
- Kind: Company setting · feature FEAT-INTK-005 Approved-Intake Outcomes
- Default: false · a super admin can change it
- What it does (Procol's words): Copies the intake creator on RFP and RFQ submission emails.
- Acts on screens: none found by name
- Acts on the server: Bid rules; Company rules; Template response rules
- With it OFF, the server sends a mail or message (in Template response rules)

### Set Intake Creator As Evaluator (`set_intake_creator_as_evaluator`)
- Kind: Company setting · feature FEAT-INTK-005 Approved-Intake Outcomes
- Default: false · a super admin can change it
- What it does (Procol's words): Makes the intake creator the evaluator on PR items, if they are a planner.
- Acts on screens: none found by name
- Acts on the server: Company rules; Intake requests service

### Hide Withdraw In Intake And Event (`hide_withdraw_in_intake_and_event`)
- Kind: Company setting · feature FEAT-INTK-007 Withdraw Intake Request
- Default: false · a super admin can change it
- What it does (Procol's words): Removes the Withdraw option from intake requests and events.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/users_helper.rb

## MOD-14 — Sourcing Events (RFX)
### Allow Draft Project Creation (`allow_draft_project_creation`)
- Kind: Company setting · feature FEAT-RFX-001 RFX Project Creation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets users save a sourcing project as a draft and finish it later.
- Acts on screens: Order details screen; Project creation screen; Purchase requisition screen
- Acts on the server: Users API; Company rules

### PR Number in Project Title (`use_pr_number_in_title`)
- Kind: Company setting · feature FEAT-RFX-001 RFX Project Creation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Puts the PR number into the project title automatically.
- Acts on screens: read at sign-in for the whole app; utils/index.js; Project creation screen
- Acts on the server: Trade rules; app/views/api/trade/trade_configurations.json.jbuilder
- What a person sees change: src/utils/index.js: changes a column or list

### RFX project Enabled (`rfx_project_enabled`)
- Kind: Company setting · feature FEAT-RFX-001 RFX Project Creation
- Default: false · a super admin can change it
- What it does (Procol's words): Turns on RFX projects, which hold a multi-stage sourcing exercise under one umbrella.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Orders API; Trade API
- What a person sees change: Event creation screen: changes what is shown (near "Save"); Order details screen: hides or shows part of the screen
- With it ON, the server refuses a request (no message text found next to the check)
- With it ON, the server changes an amount or limit; skips a step; narrows what is listed (in Trade API, Purchase requests rules, Trade rules)

### Show PO Number in Event Group Title (`show_po_number_in_title`)
- Kind: Company setting · feature FEAT-RFX-001 RFX Project Creation
- Default: false · a super admin can change it
- What it does (Procol's words): Adds the PO number to the event title for buyers. Vendors never see it.
- Acts on screens: none found by name
- Acts on the server: Event group rules; app/serializers/event_group/card_serializer.rb; app/serializers/event_group/show_serializer.rb

### Add New Stage In Live Event (`is_add_new_stage_allowed`)
- Kind: Company setting · feature FEAT-RFX-004 Stage Selection and Configuration
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets a new stage, usually an extra RFQ, be added to a live event group.
- Acts on screens: none found by name
- Acts on the server: Trade API; Event group rules; Add new stage service
- With it ON, the server hides it from the person; skips a step (in Event group rules, Add new stage service)

### Allowed ERFX stages for creation (`allowed_erfx_stages`)
- Kind: Company setting · feature FEAT-RFX-004 Stage Selection and Configuration
- Default: ["rfp", "rfq", "auction"] · only Procol staff can change it
- What it does (Procol's words): Which stages — RFP, RFQ, auction — may be used when creating an event.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Default Event Type (`default_event_type`)
- Kind: Company setting · feature FEAT-RFX-004 Stage Selection and Configuration
- Default: "auction" · a super admin can change it
- What it does (Procol's words): Sets which event type is pre-selected when a user creates an event.
- Acts on screens: read at sign-in for the whole app; Project creation screen
- Acts on the server: Trade rules; app/views/api/trade/trade_configurations.json.jbuilder
- What a person sees change: src/redux/orders/selectors.js: makes a field required

### Default Project Stages (`default_project_stages`)
- Kind: Company setting · feature FEAT-RFX-004 Stage Selection and Configuration
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Sets the stages a new sourcing project starts with, such as RFI, RFP, auction.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Purchase requisition screen: greys it out

### Enable Technical Stage (RFP) in ERFX (`erfx_rfp_stage_enabled`)
- Kind: Company setting · feature FEAT-RFX-004 Stage Selection and Configuration
- Default: true · a super admin can change it
- What it does (Procol's words): Lets buyers add the technical stage (RFP) to eRFX events.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow User to Reopen events (`is_user_allowed_to_reopen_event`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets ordinary users reopen a closed event.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

### Close technical stage with RFQ (`close_rfp_with_rfq`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: false · only Procol staff can change it
- What it does (Procol's words): Ending RFQ submission also ends the technical stage submission.
- Requires: {"config_key": "erfx_rfp_stage_enabled"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Disable Withdraw During Submission Time (`disable_withdraw_during_submission_time`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: false · only Procol staff can change it
- What it does (Procol's words): Stops buyers withdrawing a live event while vendors are still bidding.
- Acts on screens: none found by name
- Acts on the server: app/serializers/trade_template_serializer.rb

### Event/Evaluation Durations predefined values (`event_duration_predefined_values`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: {"rfi": {"event_duration": [1800, 3600, 14400, 86400], "default_duration": 1800, "default_evaluation": 1800, "evaluation_duration": [1800, 3600, 14400, 86400]}, "rfp": {"event_duration": [1800, 3600, 14400, 86400], "default_duration": 1800, "default_evaluation": 1800, "evaluation_duration": [1800, 3600, 14400, 86400]}, "rfq": {"event_duration": [1800, 3600, 14400, 86400], "default_duration": 1800, "default_evaluation": 1800, "evaluation_duration": [1800, 3600, 14400, 86400]}, "auction": {"event_duration": [1800, 3600, 14400, 86400], "default_duration": 1800, "default_evaluation": 1800, "evaluation_duration": [1800, 3600, 14400, 86400]}} · a super admin can change it
- What it does (Procol's words): The durations buyers can choose for an event or its evaluation.
- Acts on screens: read at sign-in for the whole app; Event creation screen; Project creation screen
- Acts on the server: Trade rules; Company rules; Create event lots service
- What a person sees change: src/redux/orders/selectors.js: makes a field required

### Is admin allowed to reopen event (`is_admin_allowed_to_reopen_event`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets super admins reopen a closed event.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Is admin allowed to reopen event (`is_super_admin_allowed_to_reopen_event`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: true · only Procol staff can change it
- What it does (Procol's words): Lets super admins reopen a closed event.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade request model helper rules
- What a person sees change: src/redux/orders/selectors.js: makes a field required; Create order screen: makes a field required and changes what is sent and changes a column or list (near "Default Terms", "Mark all Terms & Conditions mandatory"); Create order screen: changes what is shown (near "Terms and Conditions"); Order details screen: hides or shows part of the screen (near "Add Terms And Conditions", "Vendors who have placed the bid, have accepted the Terms and Conditions.", "Payment Terms")

### Operating days (`operating_days`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: [0, 1, 2, 3, 4, 5, 6] · a super admin can change it
- What it does (Procol's words): Days of the week on which events may be started.
- Acts on screens: read at sign-in for the whole app; translations/en.json; translations/id.json
- Acts on the server: Office hours rules; App configuration rules; Master configuration rules
- What a person sees change: Manage configurations screen: changes what is shown (near "Please enter a valid time", "Set Operating days", "This will ensure that events can only be started on specified days.")

### Operating time (`office_end_time`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: "09:00 PM" · a super admin can change it
- What it does (Procol's words): Latest time of day an event may be started.
- Acts on screens: read at sign-in for the whole app; Manage configurations screen
- Acts on the server: Office hours rules; App configuration rules

### Operating time (`office_start_time`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: "08:00 AM" · a super admin can change it
- What it does (Procol's words): Earliest time of day an event may be started.
- Acts on screens: read at sign-in for the whole app; Manage configurations screen
- Acts on the server: Office hours rules; App configuration rules
- What a person sees change: Manage configurations screen: changes what is shown (near "Set Operating time", "This will ensure that event can only be started between specified hours.")

### Trade force close (`trade_force_close`)
- Kind: Company setting · feature FEAT-RFX-005 Parallel/Sequential Flow and Scheduling
- Default: false · only Procol staff can change it
- What it does (Procol's words): Allows a live event to be force-closed before its scheduled end time.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade request model helper rules; app/serializers/trade_template_serializer.rb
- What a person sees change: Order details screen: hides or shows part of the screen (near "Extend Submission Time")

### Default Company TnC (`default_company_tnc`)
- Kind: Company setting · feature FEAT-RFX-006 Terms and Conditions
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Terms and conditions pre-selected on new events.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable T&Cs as mandatory button (`enable_tnc_mandatory_button`)
- Kind: Company setting · feature FEAT-RFX-006 Terms and Conditions
- Default: false · only Procol staff can change it
- What it does (Procol's words): Pre-selects terms and conditions as mandatory when creating an event.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade rules; app/views/api/trade/trade_configurations.json.jbuilder
- What a person sees change: src/redux/orders/selectors.js: makes a field required

### Enable payment terms and condition (`is_payment_tnc_enabled`)
- Kind: Company setting · feature FEAT-RFX-006 Terms and Conditions
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers attach payment terms and conditions to the event.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade rules; app/views/api/trade/trade_configurations.json.jbuilder
- What a person sees change: src/redux/orders/selectors.js: makes a field required; Event creation screen: hides or shows part of the screen

### T&C Popup (`tnc_popup`)
- Kind: Company setting · feature FEAT-RFX-006 Terms and Conditions
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Shows vendors a terms pop-up they must accept before bidding.
- Acts on screens: none found by name
- Acts on the server: Trade request rules

### Allow Vendor Search in Event Participants Screen (`allow_other_vendors_to_participate`)
- Kind: Company setting · feature FEAT-RFX-007 Vendor Invitation and Auto-Suggestion
- Default: false · only Procol staff can change it
- What it does (Procol's words): Adds a vendor search so buyers can invite vendors beyond the original list.
- Acts on screens: Audience list (shared part); read at sign-in for the whole app
- Acts on the server: none found by name

### Allow participant removal without event participation (`allow_participant_removal`)
- Kind: Company setting · feature FEAT-RFX-007 Vendor Invitation and Auto-Suggestion
- Default: false · a super admin can change it
- What it does (Procol's words): Lets participants be removed even when they have not taken part in any event.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allowed statuses for vendor (`allowed_statuses_for_vendor`)
- Kind: Company setting · feature FEAT-RFX-007 Vendor Invitation and Auto-Suggestion
- Default: ["active", "invited"] · only Procol staff can change it
- What it does (Procol's words): Which vendor statuses are allowed to take part in an event.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Automatically Add PO Generated Vendors to Event (`automatically_add_po_generated_vendors_to_event`)
- Kind: Company setting · feature FEAT-RFX-007 Vendor Invitation and Auto-Suggestion
- Default: false · only Procol staff can change it
- What it does (Procol's words): Automatically invites vendors you have previously raised POs with.
- Acts on screens: none found by name
- Acts on the server: Users API; Companies rules

### Enable Audience Snapshot for Proposal (`enable_audience_snapshot_for_proposal`)
- Kind: Company setting · feature FEAT-RFX-007 Vendor Invitation and Auto-Suggestion
- Default: false · a super admin can change it
- What it does (Procol's words): Saves an auditable record of the suggested vendor list at proposal submission.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/proposal_helper.rb

### Make PO Generated Vendors Visible (`make_po_generated_vendors_visible`)
- Kind: Company setting · feature FEAT-RFX-007 Vendor Invitation and Auto-Suggestion
- Default: false · only Procol staff can change it
- What it does (Procol's words): Tags vendors you have previously ordered from during event creation.
- Acts on screens: none found by name
- Acts on the server: Companies rules

### Show participants page (`trade_audience_flow`)
- Kind: Template setting · feature FEAT-RFX-007 Vendor Invitation and Auto-Suggestion
- Default: true · a super admin can change it
- What it does (Procol's words): Shows the participants step where vendors are selected and invited.
- Acts on screens: read at sign-in for the whole app; Create order screen
- Acts on the server: App configuration rules; Custom configuration rules; app/views/api/trade/trade_configurations.json.jbuilder
- What a person sees change: Create order screen: hides or shows part of the screen

### Clara AI Access Enabled (`clara_ai_access_enabled`)
- Kind: Company setting · feature FEAT-RFX-008 Clara AI Sourcing Assistant
- Default: false · only Procol staff can change it
- What it does (Procol's words): Gives access to Clara, the AI agent that can run parts of sourcing.
- Acts on screens: none found by name
- Acts on the server: Event groups API; Company rules; Event group rules

### Clara Company Policies (`clara_company_policies`)
- Kind: Company setting · feature FEAT-RFX-008 Clara AI Sourcing Assistant
- Default: none · only Procol staff can change it
- What it does (Procol's words): The procurement policies Clara must follow when acting for you.
- Acts on screens: none found by name
- Acts on the server: Company rules; Trade request rules; Mcp service
- With it ON, the server adds columns, fields or rows (in Mcp service)

### Clara PR to PO Report (`clara_pr_to_po_report`)
- Kind: Company setting · feature FEAT-RFX-008 Clara AI Sourcing Assistant
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Who receives the weekly Clara report on PRs converting into POs.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service; Clara pr to po report company worker background job; Clara pr to po report worker background job

### Enable AI Features (`ai_features`)
- Kind: Company setting · feature FEAT-RFX-008 Clara AI Sourcing Assistant
- Default: false · only Procol staff can change it
- What it does (Procol's words): Master switch for the platform's AI features for this company.
- Acts on screens: Data grid (shared part); Master qcs (shared part); Event creation screen
- Acts on the server: Users API; Company rules; app/policies/ap_inbox_policy.rb
- What a person sees change: Data grid (shared part): changes a column or list; Event creation screen: changes what is shown (near "Save")

### Restricted Clara Access Tools (`restricted_clara_access_tools`)
- Kind: Company setting · feature FEAT-RFX-008 Clara AI Sourcing Assistant
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Which tools Clara is not allowed to use.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; Company rules
- With it OFF, the server refuses a request (no message text found next to the check)

### Receive mail for User Intent (`receive_mail_for_user_intent`)
- Kind: Company setting · feature FEAT-RFX-009 Participation Consent and Decline Capture
- Default: false · only Procol staff can change it
- What it does (Procol's words): Emails the buyer when a vendor accepts or declines an invitation.
- Acts on screens: none found by name
- Acts on the server: none found by name

### User intent trade reasons (`user_intent_trade_reasons`)
- Kind: Template setting · feature FEAT-RFX-009 Participation Consent and Decline Capture
- Default: ["I do not have the quality", "I can not deliver on the given delivery dates", "I do not want to participate in the competiton", "I stopped dealing with this company", "I stopped dealing in this product"] · a super admin can change it
- What it does (Procol's words): The reasons vendors can pick when declining to take part in an auction.
- Acts on screens: none found by name
- Acts on the server: Trade API; Event group rules

### Enable event expiry reminder emails to buyers (`send_event_expiry_reminder_to_buyer`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: "disable_for_buyer" · a super admin can change it
- What it does (Procol's words): Emails buyers before an event closes that bidding is about to end.
- Acts on screens: none found by name
- Acts on the server: Trade request rules; Email notification worker background job
- With it OFF, the server narrows what is listed (in Trade request rules)

### Enable event expiry reminder emails to vendors (`send_event_expiry_reminder_to_vendor`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: false · a super admin can change it
- What it does (Procol's words): Emails vendors before an event closes, prompting those yet to bid.
- Acts on screens: none found by name
- Acts on the server: Trade request rules
- With it ON, the server sends a mail or message (in Trade request rules)

### Event Expiry Reminder Durations (`event_expiry_reminder_times`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: [0.8] · only Procol staff can change it
- What it does (Procol's words): How long before an event closes reminder emails go out to vendors.
- Acts on screens: none found by name
- Acts on the server: Trade request rules

### Is allowed to resend event notification (`is_allowed_to_resend_event_notification`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers resend event notification emails to vendors.
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: none found by name

### Let vendors know if bid gets selected (`select_bid_notification`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: true · a super admin can change it
- What it does (Procol's words): Tells vendors by email and on platform when their bid is selected.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules; app/serializers/event_group/card_serializer.rb; app/serializers/history_serializer.rb

### Send Auction Bid Report in Bid Selection Mail (`enable_auction_report_in_bid_selection_mail`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: false · only Procol staff can change it
- What it does (Procol's words): Attaches the auction bid report to the bid selection email.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

### Send Event mails to Buyer (`send_event_mails_to_buyer`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: "disable_for_buyer" · a super admin can change it
- What it does (Procol's words): Emails buyers at event creation, scheduling and expiry.
- Acts on screens: none found by name
- Acts on the server: Trade request rules; Approval status worker background job; Email notification worker background job
- With it ON, the server sends a mail or message (in Approval status worker background job)

### Send mail to vendors (`send_mail_to_vendors`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: true · a super admin can change it
- What it does (Procol's words): Emails vendors about bid selection, counter offers and reminders.
- Acts on screens: none found by name
- Acts on the server: Email notification worker background job
- With it OFF, the server skips a step; sends a mail or message (in Email notification worker background job)

### Send new bid mail to buyer (`send_new_bid_mail`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: false · only Procol staff can change it
- What it does (Procol's words): Emails the buyer each time a new bid arrives.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

### Send web bidding mail (`send_web_bidding_mail`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: true · a super admin can change it
- What it does (Procol's words): Sends the notification email raised when a web bidding order is created.
- Acts on screens: none found by name
- Acts on the server: Trade rules; Trade request model helper rules; Trade request rules
- With it ON, the server narrows what is listed; sends a mail or message (in Trade rules, Trade request rules)
- With it OFF, the server sends a mail or message (in Vendor mail worker background job, Vendors mail trigger worker background job)

### Show shared with stats (`show_participants_list`)
- Kind: Template setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: true · a super admin can change it
- What it does (Procol's words): Shows delivery stats for who received the event and who opened it.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade rules; App configuration rules
- What a person sees change: Order details screen: changes what is shown (near "Split line items into lots", "Shared With")

### enable bid revision notification (`enable_bid_revision_notification`)
- Kind: Template setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: true · a super admin can change it
- What it does (Procol's words): Notifies the buyer whenever a vendor revises a bid.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/trade_helper.rb; Bid rules; Bid trade rules

### keep buyer in new order email notification cc (`keep_buyer_in_new_order_email_notification_cc`)
- Kind: Company setting · feature FEAT-RFX-010 Multi-Channel Invitation and Reminders
- Default: true · a super admin can change it
- What it does (Procol's words): Copies the buyer on new order emails sent to vendors.
- Acts on screens: none found by name
- Acts on the server: app/mailers/new_event_group_mailer.rb; app/mailers/new_trade_request_mailer.rb; Company rules
- With it ON, the server sends a mail or message; adds columns, fields or rows (in app/mailers/new_event_group_mailer.rb, app/mailers/new_trade_request_mailer.rb)

### Block Messages During Proposal Approval (`enable_block_message`)
- Kind: Company setting · feature FEAT-RFX-011 Embedded Communication Module
- Default: false · only Procol staff can change it
- What it does (Procol's words): Blocks buyer-vendor messages while a proposal is going through approval.
- Acts on screens: none found by name
- Acts on the server: app/serializers/event_group/show_serializer.rb

### Buyer User Chat (`buyer_user_chat_enabled`)
- Kind: Company setting · feature FEAT-RFX-011 Embedded Communication Module
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on chat between buyer users.
- Requires: {"config_key": "show_communication_module"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Communication Module V2 (`communication_module_v2_enabled`)
- Kind: Company setting · feature FEAT-RFX-011 Embedded Communication Module
- Default: false · only Procol staff can change it
- What it does (Procol's words): Gives each vendor chat its own thread instead of one shared thread.
- Requires: {"config_key": "show_communication_module"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Global Chat Icon Visibility in Top Bar (`global_chat_icon_visibility`)
- Kind: Company setting · feature FEAT-RFX-011 Embedded Communication Module
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shows the chat icon in the top bar for messaging from anywhere.
- Acts on screens: read at sign-in for the whole app; Header screen
- Acts on the server: Users API
- What a person sees change: Header screen: hides or shows part of the screen

### Show Communication Module (`show_communication_module`)
- Kind: Company setting · feature FEAT-RFX-011 Embedded Communication Module
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on in-context messaging on projects, PRs and other screens.
- Acts on screens: read at sign-in for the whole app; Vendor details screen
- Acts on the server: Users API; Event group rules
- What a person sees change: Vendor details screen: hides or shows part of the screen; Order details screen: hides or shows part of the screen; Project details screen: hides or shows part of the screen

### Show PR Communication Module (`show_pr_communication_module`)
- Kind: Company setting · feature FEAT-RFX-011 Embedded Communication Module
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the messaging module on the Purchase Request screen.
- Acts on screens: Purchase requsition details screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Purchase requsition details screen: hides or shows part of the screen

### Currencies (`currencies`)
- Kind: Company setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: {"AED": {"code": "AED", "name": "Dirham", "symbol": "\u062f.\u0625", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "AUD": {"code": "AUD", "name": "Australian Dollar (AUD)", "symbol": "A$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "BDT": {"code": "BDT", "name": "Bangladeshi Taka (BDT)", "symbol": "\u09f3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "BGN": {"code": "BGN", "name": "Bulgarian Lev (BGN)", "symbol": "\u043b\u0432", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "CAD": {"code": "CAD", "name": "Canadian Dollar (CAD)", "symbol": "C$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "CHF": {"code": "CHF", "name": "Swiss Franc (CHF)", "symbol": "CHF", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "CNY": {"code": "CNY", "name": "Chinese Yuan (CNY)", "symbol": "\u00a5", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "EGP": {"code": "EGP", "name": "Egyptian Pound (EGP)", "symbol": "E\u00a3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "EUR": {"code": "EUR", "name": "Euro (EUR)", "symbol": "\u20ac", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "GBP": {"code": "GBP", "name": "Great Britain Pound (GBP)", "symbol": "\u00a3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "HKD": {"code": "HKD", "name": "Hong Kong Dollar (HKD)", "symbol": "HK$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "IDR": {"code": "IDR", "name": "Indonesian Rupiah (IDR)", "symbol": "Rp", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "INR": {"code": "INR", "name": "Indian Rupees (INR)", "symbol": "\u20b9", "rate_in_base": 1, "number_system": "INDIAN", "default_precision": 2, "number_system_locale": "en-IN"}, "JPY": {"code": "JPY", "name": "Japanese Yen (JPY)", "symbol": "\u00a5", "number_system": "INTERNATIONAL", "default_precision": 0, "number_system_locale": "en-US"}, "LKR": {"code": "LKR", "name": "Sri Lankan Rupee (LKR)", "symbol": "SL/Rs", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "SAR": {"code": "SAR", "name": "Saudi Riyal (SAR)", "symbol": "SAR", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "SGD": {"code": "SGD", "name": "Singapore Dollar (SGD)", "symbol": "SGD", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "THB": {"code": "THB", "name": "Thai Baht (THB)", "symbol": "\u0e3f", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, "USD": {"code": "USD", "name": "United States Dollar (USD)", "symbol": "$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}} · only Procol staff can change it
- What it does (Procol's words): The currencies available to the company, with symbol, precision and number format.
- Acts on screens: Order recreation (shared part); read at sign-in for the whole app
- Acts on the server: Users API; Company rules; Ldc certificate rules
- What a person sees change: Order recreation (shared part): changes what is shown (near "Auction Configurations"); src/redux/orders/helpers.js: changes a column or list; Create order screen: greys it out and hides or shows part of the screen and changes a column or list (near "Select Currencies"); Event creation screen: changes what is shown (near "Edit", "Currencies")

### Currency Catalogue (`currency_catalogue`)
- Kind: Company setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: [{"code": "INR", "name": "Indian Rupees (INR)", "symbol": "\u20b9", "rate_in_base": 1, "number_system": "INDIAN", "default_precision": 2, "number_system_locale": "en-IN"}, {"code": "USD", "name": "United States Dollar (USD)", "symbol": "$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "GBP", "name": "Great Britain Pound (GBP)", "symbol": "\u00a3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "CNY", "name": "Chinese Yuan (CNY)", "symbol": "\u00a5", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "EUR", "name": "Euro (EUR)", "symbol": "\u20ac", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "JPY", "name": "Japanese Yen (JPY)", "symbol": "\u00a5", "number_system": "INTERNATIONAL", "default_precision": 0, "number_system_locale": "en-US"}, {"code": "AUD", "name": "Australian Dollar (AUD)", "symbol": "A$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "CAD", "name": "Canadian Dollar (CAD)", "symbol": "C$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BDT", "name": "Bangladeshi Taka (BDT)", "symbol": "\u09f3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "LKR", "name": "Sri Lankan Rupee (LKR)", "symbol": "SL/Rs", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SAR", "name": "Saudi Riyal (SAR)", "symbol": "SAR", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "AED", "name": "Dirham", "symbol": "\u062f.\u0625", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "HKD", "name": "Hong Kong Dollar (HKD)", "symbol": "HK$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "IDR", "name": "Indonesian Rupiah (IDR)", "symbol": "Rp", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "EGP", "name": "Egyptian Pound (EGP)", "symbol": "E\u00a3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BGN", "name": "Bulgarian Lev (BGN)", "symbol": "\u043b\u0432", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "CHF", "name": "Swiss Franc (CHF)", "symbol": "CHF", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SGD", "name": "Singapore Dollar (SGD)", "symbol": "SGD", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "THB", "name": "Thai Baht (THB)", "symbol": "\u0e3f", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MYR", "name": "Malaysian Ringgit (MYR)", "symbol": "RM", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "DZD", "name": "Algerian Dinar (DZD)", "symbol": "\u062f.\u062c", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "AOA", "name": "Kwanza (AOA)", "symbol": "Kz", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "XCD", "name": "East Caribbean dollar (XCD)", "symbol": "EC$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "ARS", "name": "Argentine Peso (ARS)", "symbol": "$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "AMD", "name": "Armenian Dram (AMD)", "symbol": "\u058f", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "AWG", "name": "Aruban Guilder (AWG)", "symbol": "\u0192", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "AZN", "name": "Azerbaijanian Manat (AZN)", "symbol": "\u20bc", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BSD", "name": "Bahamian dollar (BSD)", "symbol": "B$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BBD", "name": "Barbados dollar (BBD)", "symbol": "Bds$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BZD", "name": "Belize Dollar (BZD)", "symbol": "BZ$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "XOF", "name": "CFA Franc BCEAO (XOF)", "symbol": "CFA", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BMD", "name": "Bermudian Dollar (BMD)", "symbol": "BD$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BTN", "name": "Ngultrum (BTN)", "symbol": "Nu.", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BAM", "name": "Convertible Marks (BAM)", "symbol": "KM", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BWP", "name": "Pula (BWP)", "symbol": "P", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "NOK", "name": "Norwegian Krone (NOK)", "symbol": "kr", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BRL", "name": "Brazilian Real (BRL)", "symbol": "R$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BND", "name": "Brunei Dollar (BND)", "symbol": "B$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BIF", "name": "Burundi franc (BIF)", "symbol": "FBu", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "KHR", "name": "Riel (KHR)", "symbol": "\u17db", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "XAF", "name": "CFA Franc BEAC (XAF)", "symbol": "CFA", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "CVE", "name": "Cape Verde Escudo (CVE)", "symbol": "$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "KYD", "name": "Cayman Islands Dollar (KYD)", "symbol": "CI$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "CLP", "name": "Chilean Peso (CLP)", "symbol": "$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "COP", "name": "Colombian Peso (COP)", "symbol": "$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "KMF", "name": "Comoro Franc (KMF)", "symbol": "CF", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "NZD", "name": "New Zealand Dollar (NZD)", "symbol": "NZ$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "CRC", "name": "Costa Rican Colon (CRC)", "symbol": "\u20a1", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "CUP", "name": "Cuban Peso (CUP)", "symbol": "\u20b1", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "CZK", "name": "Czech Koruna (CZK)", "symbol": "K\u010d", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "CDF", "name": "Congolese Franc (CDF)", "symbol": "FC", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "DKK", "name": "Danish Krone (DKK)", "symbol": "kr", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "DJF", "name": "Djibouti franc (DJF)", "symbol": "Fdj", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "DOP", "name": "Dominican Peso (DOP)", "symbol": "RD$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SVC", "name": "El Salvador Colon (SVC)", "symbol": "\u20a1", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "ERN", "name": "Nakfa (ERN)", "symbol": "Nfk", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "ETB", "name": "Ethiopian Birr (ETB)", "symbol": "Br", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "FKP", "name": "Falkland Islands Pound (FKP)", "symbol": "\u00a3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "FJD", "name": "Fiji dollar (FJD)", "symbol": "FJ$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "GMD", "name": "Dalasi (GMD)", "symbol": "D", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "GEL", "name": "Lari (GEL)", "symbol": "\u20be", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "GHS", "name": "Cedi (GHS)", "symbol": "\u20b5", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "GIP", "name": "Gibraltar Pound (GIP)", "symbol": "\u00a3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "GTQ", "name": "Quetzal (GTQ)", "symbol": "Q", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "GNF", "name": "Guinea Franc (GNF)", "symbol": "FG", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "GYD", "name": "Guyana Dollar (GYD)", "symbol": "G$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "HTG", "name": "Gourde (HTG)", "symbol": "G", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "HNL", "name": "Lempira (HNL)", "symbol": "L", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "HUF", "name": "Forint (HUF)", "symbol": "Ft", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "ISK", "name": "Iceland Krona (ISK)", "symbol": "kr", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "IRR", "name": "Iranian Rial (IRR)", "symbol": "\ufdfc", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "IQD", "name": "Iraqi Dinar (IQD)", "symbol": "\u0639.\u062f", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "ILS", "name": "New Israeli Sheqel (ILS)", "symbol": "\u20aa", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "JMD", "name": "Jamaican Dollar (JMD)", "symbol": "J$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "JOD", "name": "Jordanian Dinar (JOD)", "symbol": "\u062f.\u0627", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "KZT", "name": "Tenge (KZT)", "symbol": "\u20b8", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "KES", "name": "Kenyan Shilling (KES)", "symbol": "KSh", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "KWD", "name": "Kuwaiti Dinar (KWD)", "symbol": "\u062f.\u0643", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "KGS", "name": "Som (KGS)", "symbol": "\u0441\u043e\u043c", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "LAK", "name": "Kip (LAK)", "symbol": "\u20ad", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "LBP", "name": "Lebanese Pound (LBP)", "symbol": "\u0644.\u0644", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "LSL", "name": "Loti (LSL)", "symbol": "L", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "LRD", "name": "Liberian Dollar (LRD)", "symbol": "L$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "LYD", "name": "Libyan Dinar (LYD)", "symbol": "\u0644.\u062f", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MKD", "name": "Denar (MKD)", "symbol": "\u0434\u0435\u043d", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MGA", "name": "Malagasy Ariary (MGA)", "symbol": "Ar", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MWK", "name": "Kwacha (MWK)", "symbol": "MK", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MUR", "name": "Mauritius Rupee (MUR)", "symbol": "\u20a8", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MXN", "name": "Mexican peso (MXN)", "symbol": "Mex$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MDL", "name": "Moldovan Leu (MDL)", "symbol": "L", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MNT", "name": "Tugrik (MNT)", "symbol": "\u20ae", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MAD", "name": "Moroccan Dirham (MAD)", "symbol": "\u062f.\u0645.", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MZN", "name": "Metical (MZN)", "symbol": "MT", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MMK", "name": "Kyat (MMK)", "symbol": "K", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "NAD", "name": "Namibia dollar (NAD)", "symbol": "N$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "NPR", "name": "Nepalese rupee (NPR)", "symbol": "\u20a8", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "XPF", "name": "CFP Franc (XPF)", "symbol": "\u20a3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "NIO", "name": "Cordoba Oro (NIO)", "symbol": "C$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "NGN", "name": "Naira (NGN)", "symbol": "\u20a6", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "KPW", "name": "North Korean Won (KPW)", "symbol": "\u20a9", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "OMR", "name": "Rial Omani (OMR)", "symbol": "\ufdfc", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "PKR", "name": "Pakistan rupee (PKR)", "symbol": "\u20a8", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "PAB", "name": "Balboa (PAB)", "symbol": "B/.", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "PGK", "name": "Kina (PGK)", "symbol": "K", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "PYG", "name": "Guarani (PYG)", "symbol": "\u20b2", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "PEN", "name": "Nuevo Sol (PEN)", "symbol": "S/", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "PHP", "name": "Philippine Peso (PHP)", "symbol": "\u20b1", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "PLN", "name": "Zloty (PLN)", "symbol": "z\u0142", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "RON", "name": "New Leu (RON)", "symbol": "L", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "RUB", "name": "Russian Ruble (RUB)", "symbol": "\u20bd", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "RWF", "name": "Rwanda franc (RWF)", "symbol": "FRw", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SHP", "name": "Saint Helena Pound (SHP)", "symbol": "\u00a3", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "WST", "name": "Tala (WST)", "symbol": "WS$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "RSD", "name": "Serbian Dinar (RSD)", "symbol": "\u0434\u0438\u043d", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SCR", "name": "Seychelles rupee (SCR)", "symbol": "\u20a8", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SLL", "name": "Leone (SLL)", "symbol": "Le", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SBD", "name": "Solomon Islands dollar (SBD)", "symbol": "SI$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SOS", "name": "Somali shilling (SOS)", "symbol": "Sh", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "ZAR", "name": "Rand (ZAR)", "symbol": "R", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "KRW", "name": "Won (KRW)", "symbol": "\u20a9", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SDG", "name": "Sudanese Pound (SDG)", "symbol": "SDG", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SRD", "name": "Surinam Dollar (SRD)", "symbol": "SRD$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SZL", "name": "Lilangeni (SZL)", "symbol": "E", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SEK", "name": "Swedish Krona (SEK)", "symbol": "kr", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "SYP", "name": "Syrian pound (SYP)", "symbol": "\u00a3S", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "TWD", "name": "New Taiwan Dollar (TWD)", "symbol": "NT$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "TJS", "name": "Somoni (TJS)", "symbol": "SM", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "TZS", "name": "Tanzanian Shilling (TZS)", "symbol": "TSh", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "TOP", "name": "Pa'anga (TOP)", "symbol": "T$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "TTD", "name": "Trinidad and Tobago Dollar (TTD)", "symbol": "TT$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "TND", "name": "Tunisian Dinar (TND)", "symbol": "\u062f.\u062a", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "TRY", "name": "Turkish Lira (TRY)", "symbol": "\u20ba", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "TMT", "name": "Manat (TMT)", "symbol": "m", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "UGX", "name": "Uganda Shilling (UGX)", "symbol": "USh", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "UAH", "name": "Hryvnia (UAH)", "symbol": "\u20b4", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "UYU", "name": "Peso Uruguayo (UYU)", "symbol": "$U", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "UZS", "name": "Uzbekistan Sum (UZS)", "symbol": "so'm", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "VUV", "name": "Vatu (VUV)", "symbol": "VT", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "VND", "name": "Dong (VND)", "symbol": "\u20ab", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "YER", "name": "Yemeni Rial (YER)", "symbol": "\ufdfc", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BYN", "name": "Belarusian Ruble (BYN)", "symbol": "Br", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MRU", "name": "Ouguiya (MRU)", "symbol": "UM", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "STN", "name": "Dobra (STN)", "symbol": "Db", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "ZMW", "name": "Zambian Kwacha (ZMW)", "symbol": "ZK", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "ZWG", "name": "Zimbabwe Gold (ZWG)", "symbol": "ZiG", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "MOP", "name": "Macanese Pataca (MOP)", "symbol": "MOP$", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "AFN", "name": "Afghani (AFN)", "symbol": "\u060b", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "ALL", "name": "Lek (ALL)", "symbol": "L", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}, {"code": "BOB", "name": "Boliviano (BOB)", "symbol": "Bs.", "number_system": "INTERNATIONAL", "default_precision": 2, "number_system_locale": "en-US"}] · only Procol staff can change it
- What it does (Procol's words): The list of currencies available to the company.
- Acts on screens: none found by name
- Acts on the server: app/controllers/concerns/utils.rb; app/helpers/api/currency_helper.rb; Company rules
- With it OFF, the server skips a step (in app/helpers/api/currency_helper.rb)

### Default Currency (`default_currency`)
- Kind: Company setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: "\u20b9" · only Procol staff can change it
- What it does (Procol's words): The company's default currency symbol.
- Acts on screens: utils/charting.js; utils/index.js
- Acts on the server: Trade API; Users API; Common rules

### Default Currency Code (`default_currency_code`)
- Kind: Company setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: "INR" · a super admin can change it
- What it does (Procol's words): The currency the company works in by default.
- Acts on screens: none found by name
- Acts on the server: app/controllers/concerns/utils.rb; app/helpers/api/currency_helper.rb; app/mailers/weekly_automated_mailer.rb
- With it OFF, the server skips a step (in app/helpers/api/currency_helper.rb)

### Default Currency Symbol (`default_currency_symbol`)
- Kind: Company setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: "\u20b9" · only Procol staff can change it
- What it does (Procol's words): The currency symbol shown across the platform.
- Acts on screens: Custom filter (shared part); Order recreation (shared part); read at sign-in for the whole app
- Acts on the server: Trade API; Users API; Awarded quantity widgets rules
- What a person sees change: Order recreation (shared part): changes what is shown (near "Starting Price", "Enter starting offer", "Ending Price", "Enter ending offer", "Add Tick Size"); Create contracts screen: changes what is shown (near "Enter price", "GST (%)"); Data grid (shared part): changes a column or list; Order details screen: changes what is shown (near "Please enter valid responses for product sheet.", "Gross", "Sum")
- With it ON, the server adds columns, fields or rows (in Event group rules)

### Default Precision For Multi Currency Events (`default_multi_currency_precision`)
- Kind: Company setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: null · only Procol staff can change it
- What it does (Procol's words): Decimal places used in multi-currency events, overriding the standard.
- Acts on screens: Create order screen; read at sign-in for the whole app
- Acts on the server: Users API

### Default currency label type (`default_currency_label_type`)
- Kind: Company setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: "symbol" · only Procol staff can change it
- What it does (Procol's words): How currency is labelled on screen: symbol or three-letter code.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; Trade template rules; app/controllers/concerns/utils.rb
- What a person sees change: Data grid (shared part): changes a column or list; Order details screen: changes what is shown (near "Please enter valid responses for product sheet.", "Gross", "Sum"); Order details screen: changes what is shown (near "Bulk Counter Offer", "Total"); Order details screen: greys it out

### Enable multicurrency flow (`enable_multi_currency_flow`)
- Kind: Template setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets vendors quote in different currencies within one event.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade rules; Trade requests service

### Multi Currency Exchange Rate Auto Fetch (`auto_fetch_currency_exchange_rates`)
- Kind: Company setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: false · only Procol staff can change it
- What it does (Procol's words): Pulls exchange rates in automatically instead of entering them by hand.
- Acts on screens: none found by name
- Acts on the server: Trade rules

### Show Proposal Value in Base Currency (`show_proposal_value_in_base_currency`)
- Kind: Company setting · feature FEAT-RFX-012 Multi-Currency Bidding
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows proposal totals in the event's currency, not the company default.
- Acts on screens: none found by name
- Acts on the server: Company rules; app/serializers/proposal_serializer.rb; Screens service

### Show all widgets in comparision view (`show_all_widgets_comparison_view`)
- Kind: Template setting · feature FEAT-RFX-013 Master QCS (MQCS)
- Default: false · a super admin can change it
- What it does (Procol's words): Shows every available column in the comparison view.
- Acts on screens: none found by name
- Acts on the server: Trade template rules; Trade request model helper rules
- With it ON, the server narrows what is listed (in Trade template rules)

### Enable Reference IDs (`show_reference_id`)
- Kind: Company setting · feature FEAT-RFX-015 Project Overview Page
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shows a short, readable reference ID on every event.
- Acts on screens: read at sign-in for the whole app; Orders screen
- Acts on the server: Additional requests API; Users API; app/data_models/approved_proposal_report_data_model.rb
- What a person sees change: Orders screen: changes what is shown (near "Ending at", "or Reference ID", "Enter event title"); Orders screen: hides or shows part of the screen
- With it ON, the server narrows what is listed (in Trade request rules)

### Enable template filter on events list (`enable_template_filter`)
- Kind: Company setting · feature FEAT-RFX-015 Project Overview Page
- Default: false · a super admin can change it
- What it does (Procol's words): Adds a Template filter to the events list, showing which template each event used.
- Acts on screens: none found by name
- Acts on the server: Event group rules

### Event Groups Index Shadow Compare (`event_groups_index_shadow`)
- Kind: Company setting · feature FEAT-RFX-015 Project Overview Page
- Default: true · only Procol staff can change it
- What it does (Procol's words): Compares the old and new events list in the background; users still see the old one.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Groups Index Shadow Sample Percent (`event_groups_index_shadow_sample_pct`)
- Kind: Company setting · feature FEAT-RFX-015 Project Overview Page
- Default: 100 · only Procol staff can change it
- What it does (Procol's words): Percentage of events list requests compared in the background, 0 to 100.
- Requires: {"config_key": "event_groups_index_shadow"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Groups Index V2 (`event_groups_index_v2`)
- Kind: Company setting · feature FEAT-RFX-015 Project Overview Page
- Default: false · only Procol staff can change it
- What it does (Procol's words): Serves the events list from V2, falling back to V1 on error.
- Acts on screens: none found by name
- Acts on the server: Event groups service

### Event Groups Tab Counts Enabled (`event_groups_tab_counts_enabled`)
- Kind: Company setting · feature FEAT-RFX-015 Project Overview Page
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shows event counts on each list tab. Turn off to speed up high-volume accounts.
- Acts on screens: none found by name
- Acts on the server: Event groups API; Company rules

### Show Project Cards (`show_project_cards`)
- Kind: Company setting · feature FEAT-RFX-015 Project Overview Page
- Default: false · a super admin can change it
- What it does (Procol's words): Shows sourcing projects as visual cards instead of plain list rows.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Orders screen: greys it out
- With it OFF, the server narrows what is listed (in Users API)

### Template view for line items in project details (`template_view_line_items`)
- Kind: Company setting · feature FEAT-RFX-015 Project Overview Page
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Which line item columns appear in the project details view.
- Acts on screens: none found by name
- Acts on the server: none found by name

### visible history for days (`visible_history_of_days`)
- Kind: Company setting · feature FEAT-RFX-015 Project Overview Page
- Default: 15 · a super admin can change it
- What it does (Procol's words): How many days of past events users can see in history.
- Acts on screens: none found by name
- Acts on the server: User rules

### Enable Select All Items For Awarding (`enable_select_all_items_for_awarding`)
- Kind: Company setting · feature FEAT-RFX-017 Award via Master QCS
- Default: false · a super admin can change it
- What it does (Procol's words): Adds a select-all control so every item can be awarded at once.
- Acts on screens: Data grid (shared part); read at sign-in for the whole app
- Acts on the server: Users API

### Allow Bid Selection for Unverified Vendor (`allow_bid_selection_for_unverified_vendor`)
- Kind: Company setting · feature FEAT-RFX-018 Award Decision Metrics & Allocation
- Default: true · only Procol staff can change it
- What it does (Procol's words): Lets a bid be selected from a vendor who has not completed verification.
- Acts on screens: none found by name
- Acts on the server: Bids rules; Trade rules; Trade request rules
- With it OFF, the server refuses with: "You cannot select bid for an unverified vendor."
- With it OFF, the server skips a step (in Trade rules)

### Allow Partial Awarding (`is_partial_awarding_enabled`)
- Kind: Company setting · feature FEAT-RFX-018 Award Decision Metrics & Allocation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets an event be awarded for part of the requested quantity.
- Acts on screens: read at sign-in for the whole app; Awarding flow screen; Order details screen
- Acts on the server: Ask ai chats rules; Event group rules; Trade rules
- What a person sees change: src/redux/orders/selectors.js: greys it out; Order details screen: changes what is shown (near "Please enter the reason for not closing the lowest bid")
- With it ON, the server refuses with: "You cannot select bid with more than requested quantity."
- With it ON, the server changes an amount or limit (in Ask ai chats rules, app/helpers/api/proposal_helper.rb)
- With it OFF, the server refuses with: "You cannot select bid with more than requested quantity."
- With it OFF, the server adds columns, fields or rows (in Event group rules)

### Allow to close bid (`is_allowed_to_close_bid`)
- Kind: Template setting · feature FEAT-RFX-018 Award Decision Metrics & Allocation
- Default: true · a super admin can change it
- What it does (Procol's words): Lets team members, not just admins, close a bid and move to awarding.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade API; Trade rules
- What a person sees change: Order details screen: hides or shows part of the screen (near "Select", "Quote", "Bid")
- With it OFF, the server refuses with: "You are not allowed to perform this action"

### Awarded quantity to order (`is_awarded_quantity_to_order_enabled`)
- Kind: Company setting · feature FEAT-RFX-018 Award Decision Metrics & Allocation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Uses the awarded quantity, not the vendor's bid quantity, on the resulting order.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Awarding line item wise in lot based event (`award_line_item_wise_lot_based_event`)
- Kind: Company setting · feature FEAT-RFX-018 Award Decision Metrics & Allocation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets lot-based events be awarded line item by line item.
- Requires: {"config_key": "is_lot_creation_enabled"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Disallow partial line item awarding (`disallow_partial_line_item_awarding`)
- Kind: Company setting · feature FEAT-RFX-018 Award Decision Metrics & Allocation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Requires each line item to be awarded in full or not at all.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/proposal_helper.rb
- With it ON, the server refuses with: "Please ensure all line items are awarded before continuing."
- With it ON, the server narrows what is listed (in app/helpers/api/proposal_helper.rb)

### Editable partial closing widgets (`editable_partial_closing_widgets`)
- Kind: Template setting · feature FEAT-RFX-018 Award Decision Metrics & Allocation
- Default: ["price", "participant_quantity"] · only Procol staff can change it
- What it does (Procol's words): Lists which fields can be edited when closing an event partially.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade rules; Trade request model helper rules
- What a person sees change: Order details screen: hides or shows part of the screen and makes a field required

### Participant approval during partial closing (`is_participant_approval_required_partial_closing`)
- Kind: Template setting · feature FEAT-RFX-018 Award Decision Metrics & Allocation
- Default: true · a super admin can change it
- What it does (Procol's words): Asks vendors to confirm when only some of their products are selected.
- Acts on screens: none found by name
- Acts on the server: Trade rules; Trade request model helper rules
- With it ON, the server refuses with: "You cannot close this bid as final quantity exceeds the original quantity"
- With it ON, the server adds columns, fields or rows; changes an amount or limit (in Trade rules)

### Allow Over Quantity Bid Approval on a Line item (`allow_over_quantity_bid_approval`)
- Kind: Company setting · feature FEAT-RFX-019 Over-Ordering Config
- Default: true · only Procol staff can change it
- What it does (Procol's words): Lets several quotes be selected on a line item already fully awarded.
- Acts on screens: none found by name
- Acts on the server: Bids rules; Trade request model helper rules

### Over awarding (`is_over_awarding_allowed`)
- Kind: Company setting · feature FEAT-RFX-019 Over-Ordering Config
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets more quantity be awarded than the linked Purchase Request asked for.
- Acts on screens: Awarding flow screen
- Acts on the server: Event group rules; app/helpers/api/proposal_helper.rb; Bid trade product rules
- With it ON, the server refuses with: "You cannot select bid with more than requested quantity."
- With it ON, the server adds columns, fields or rows; changes an amount or limit; skips a step (in Event group rules, app/helpers/api/proposal_helper.rb)

### Over quantity awarding to multiple vendors (`over_quantity_awarding_to_multiple_vendors`)
- Kind: Template setting · feature FEAT-RFX-019 Over-Ordering Config
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets excess quantity be awarded across several vendors.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

### Allow Awarding Through Sheet (`allow_sheet_awarding`)
- Kind: Company setting · feature FEAT-RFX-020 Share-of-Business / Award via Sheet
- Default: false · a super admin can change it
- What it does (Procol's words): Lets buyers award through a sheet instead of item by item on screen.
- Acts on screens: Master qcs (shared part); Awarding flow screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Master qcs (shared part): hides or shows part of the screen (near "Download Report"); Awarding flow screen: hides or shows part of the screen

### Default Share of Business Enabled (`default_share_of_business_enabled`)
- Kind: Company setting · feature FEAT-RFX-020 Share-of-Business / Award via Sheet
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on splitting an award across vendors by percentage, by default.
- Acts on screens: none found by name
- Acts on the server: Event group rules; Company rules
- With it ON, the server adds columns, fields or rows (in Event group rules)

### Allow Tab collation in BOQ (`tab_collation_enabled`)
- Kind: Company setting · feature FEAT-RFX-022 BOQ Events
- Default: false · only Procol staff can change it
- What it does (Procol's words): Rolls individual BOQ tabs into one combined summary with a single total.
- Acts on screens: none found by name
- Acts on the server: Bid rules; Trade request model helper rules; Trade request rules

### Allow Trade Request Closure on Partial BOQ Fulfillment (`trade_request_close_on_partial_boq`)
- Kind: Company setting · feature FEAT-RFX-022 BOQ Events
- Default: false · a super admin can change it
- What it does (Procol's words): Lets a request close even when some BOQ line items are still unfulfilled.
- Acts on screens: none found by name
- Acts on the server: Bids rules

### BOQ Item wise awarding (`is_awarding_items_wise_in_boq_allowed`)
- Kind: Company setting · feature FEAT-RFX-022 BOQ Events
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets BOQ events be awarded line by line, so vendors can split the schedule.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/proposal_helper.rb

### BOQ in eRFX (`boq_in_erfx_allowed`)
- Kind: Company setting · feature FEAT-RFX-022 BOQ Events
- Default: false · only Procol staff can change it
- What it does (Procol's words): Enables BOQ events, where a detailed schedule of work is priced line by line.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Event groups API; Users API; Company rules
- What a person sees change: Orders screen: hides or shows part of the screen (near "eRFX Project", "Manage sourcing via a project approach", "BOQ based RFX Project", "Source BOQ via a project approach")
- With it OFF, the server refuses a request (no message text found next to the check)

### Enable BOQ Revision for RFX Client (`is_rfx_boq_edit_enabled`)
- Kind: Company setting · feature FEAT-RFX-022 BOQ Events
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Lets the BOQ be revised until bid submission closes.
- Requires: {"config_key": "boq_in_erfx_allowed"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Freeze boq columns (`freeze_boq_columns`)
- Kind: Company setting · feature FEAT-RFX-022 BOQ Events
- Default: false · only Procol staff can change it
- What it does (Procol's words): Freezes BOQ columns so they stay visible while scrolling sideways.
- Requires: {"config_key": "boq_in_erfx_allowed"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Group Service Activities In RFP (`group_service_activities_in_rfp`)
- Kind: Company setting · feature FEAT-RFX-023 Service & Hierarchical Events
- Default: false · only Procol staff can change it
- What it does (Procol's words): Groups a service item's activities so vendors respond at service level.
- Acts on screens: Master qcs (shared part); Awarding flow screen; Event creation screen
- Acts on the server: Users API; Event group rules
- What a person sees change: Purchase requisition screen: changes what is sent and changes a column or list; Purchase requisition screen: changes what is shown (near "Purchase Item"); Purchase requisition screen: hides or shows part of the screen

### Service PR Item Fields to Distribute to Activities (`service_pr_item_fields_to_distribute`)
- Kind: Company setting · feature FEAT-RFX-023 Service & Hierarchical Events
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Lists item fields whose values are split across the service activities beneath them.
- Acts on screens: none found by name
- Acts on the server: Service pr creation worker background job

### Scheduled Events (`scheduled_events_enabled`)
- Kind: Company setting · feature FEAT-RFX-024 Recurring Events
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets events be created and published automatically on a set schedule.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Event groups API; Scheduled jobs API; Trade API
- What a person sees change: Orders screen: hides or shows part of the screen (near "Recurring", "Search Title", "No Drafts Found")
- With it ON, the server refuses a request (no message text found next to the check)
- With it OFF, the server refuses a request (no message text found next to the check)

### Allowed to Clone Project (`allowed_to_clone_project`)
- Kind: Company setting · feature FEAT-RFX-025 Project Clone / Recreate
- Default: false · a super admin can change it
- What it does (Procol's words): Lets users copy an existing project, with its setup, to start a similar one.
- Acts on screens: Project details screen
- Acts on the server: Event group rules

### Enable Open Tender Events (`enable_open_tender_events`)
- Kind: Company setting · feature FEAT-RFX-026 Open / Public Tender
- Default: false · only Procol staff can change it
- What it does (Procol's words): Allows open tenders, visible to every vendor linked to the company.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Company rules

### Allow users to update audience (`is_user_allowed_to_modify_audience`)
- Kind: Company setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: true · a super admin can change it
- What it does (Procol's words): Lets ordinary users change the vendor list during and after event creation.
- Acts on screens: none found by name
- Acts on the server: Trade rules; Trade request model helper rules
- With it OFF, the server skips a step (in Trade request model helper rules)

### Can't Add Vendors While Creating Event (`cant_add_vendors_while_creating_event`)
- Kind: Company setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: false · only Procol staff can change it
- What it does (Procol's words): Stops vendors being added while an event is being created.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable Bid Masking For Event (`enable_bid_masking_for_event`)
- Kind: Company setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: false · a super admin can change it
- What it does (Procol's words): Allows bid values to be concealed from selected users during an event.
- Acts on screens: Event creation screen; Project creation screen; read at sign-in for the whole app
- Acts on the server: Users API; Trade rules
- What a person sees change: Event creation screen: hides or shows part of the screen; Project creation screen: changes what is sent

### Enable closed envelope auctions (`closed_envelope_bidding_for_auctions`)
- Kind: Template setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: false · a super admin can change it
- What it does (Procol's words): Hides auction bids from everyone, including admins, until the auction ends.
- Acts on screens: Order recreation (shared part); read at sign-in for the whole app
- Acts on the server: Trade rules; Trade request model helper rules
- What a person sees change: Order details screen: changes what is sent

### Enable event masking on auctions (`event_masking_on_auctions`)
- Kind: Template setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: false · a super admin can change it
- What it does (Procol's words): Hides auction bids from team members until the auction is over.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules

### Lock Vendors Addition in Event Creation (`lock_vendors_addition_in_event_creation`)
- Kind: Company setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: false · a super admin can change it
- What it does (Procol's words): Prevents vendors being added while an event is being created.
- Acts on screens: Event creation screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Event creation screen: blocks typing or clicking (near "Participants")

### Show Bidding Stats in Masked Events (`show_bidding_stats_in_masked_events`)
- Kind: Company setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows bid statistics even while the bid values stay masked.
- Acts on screens: read at sign-in for the whole app; Sellers list modal screen
- Acts on the server: Trade request model helper rules
- What a person sees change: Sellers list modal screen: greys it out; Order details screen: hides or shows part of the screen (near "Bidders", "Show Quantity To Vendors"); Order details screen: hides or shows part of the screen (near "No bids placed yet.")
- With it ON, the server skips a step (in Trade request model helper rules)

### Show sellers name to admin only (`show_sellers_name_to_admin_only`)
- Kind: Template setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: false · a super admin can change it
- What it does (Procol's words): Limits vendor names to admins, hiding them from other team members.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show toggle to mask vendor names(for everyone except super admin) in actions tab (`is_vendor_masking_allowed_for_everyone_except_super_admin`)
- Kind: Company setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: false · a super admin can change it
- What it does (Procol's words): Adds a toggle hiding vendor names from all users except super admins.
- Acts on screens: none found by name
- Acts on the server: Trade rules; Trade request model helper rules; app/serializers/trade_template_serializer.rb

### Show toggle to mask vendor names(for everyone including super admins) in actions tab (`is_vendor_masking_allowed_for_everyone`)
- Kind: Company setting · feature FEAT-RFX-027 Lock Vendor Addition & Per-Event Masking
- Default: false · a super admin can change it
- What it does (Procol's words): Adds a toggle hiding vendor names from everyone, including super admins.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade request model helper rules; app/serializers/trade_template_serializer.rb

### Allow ERFX events on mobile view (`erfx_events_allowed_on_mobile`)
- Kind: Company setting · feature FEAT-RFX-028 Mobile Vendor Bidding
- Default: false · a super admin can change it
- What it does (Procol's words): Shows eRFX events on the mobile app during bidding and evaluation.
- Acts on screens: none found by name
- Acts on the server: Trade rules; Company rules

### Filter Sections Enabled on Mobile (`mobile_enabled_filter_fields`)
- Kind: Company setting · feature FEAT-RFX-028 Mobile Vendor Bidding
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Which filter sections are available in the mobile app.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable Event Versioning (`is_event_versioning_enabled`)
- Kind: Company setting · feature FEAT-RFX-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Makes every amendment create a new version, leaving an audit trail of changes.
- Acts on screens: none found by name
- Acts on the server: Event group rules

### Enable Event Versioning Post Auction (`allow_versioning_post_auction`)
- Kind: Company setting · feature FEAT-RFX-MISC
- Default: false · a super admin can change it
- What it does (Procol's words): Allows versioned amendments after the event reaches the auction stage.
- Acts on screens: none found by name
- Acts on the server: Event group rules
- With it OFF, the server skips a step (in Event group rules)

### Mandatory Bid Fee for Sourcing Events (`is_sourcing_mandatory_bid_fee_enabled`)
- Kind: Company setting · feature FEAT-RFX-MISC
- Default: false · a super admin can change it
- What it does (Procol's words): Requires vendors to pay a bid fee before they can access the bid sheet.
- Acts on screens: none found by name
- Acts on the server: Event group rules; Vendor payments form checks
- With it ON, these words appear (a column, field or label it adds): "Action Required: Mandatory Bid Fee"; "This tender requires a Mandatory Bid Registration Fee. Your access will be granted once the client confirms receipt of payment"
- With it OFF, the server refuses a request (no message text found next to the check)

### Maximum Line Items Allowed (`allowed_maximum_line_items`)
- Kind: Company setting · feature FEAT-RFX-MISC
- Default: {"boq": 500, "non_boq": 65} · only Procol staff can change it
- What it does (Procol's words): The maximum number of line items an event can hold.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API

### Set Global Delivery Location to Line Items (`set_global_delivery_location_to_line_items`)
- Kind: Company setting · feature FEAT-RFX-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Applies the event's delivery location to every line item automatically.
- Acts on screens: none found by name
- Acts on the server: Intake request rules

## MOD-15 — PO Management
### is po enabled (`is_po_enabled`)
- Kind: Company setting · feature FEAT-PO-001 Three-Source PO Assembly
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on Purchase Orders, so an awarded event can become a formal order.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow PO Form Edit (`is_allow_po_form_edit_enabled`)
- Kind: Company setting · feature FEAT-PO-002 Configurable PO Form / Template
- Default: false · a super admin can change it
- What it does (Procol's words): Lets users edit the PO form before it is issued.
- Acts on screens: none found by name
- Acts on the server: Template response rules

### Custom PO (`custom_po_enabled`)
- Kind: Company setting · feature FEAT-PO-002 Configurable PO Form / Template
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets the company use its own PO format instead of the standard layout.
- Acts on screens: Data grid (shared part); read at sign-in for the whole app; Order details screen
- Acts on the server: lib/generators/templates/custom_attributes_script_template.erb
- What a person sees change: src/redux/orders/selectors.js: makes a field required

### Skip Custom PO (`skip_custom_po`)
- Kind: Company setting · feature FEAT-PO-002 Configurable PO Form / Template
- Default: false · only Procol staff can change it
- What it does (Procol's words): Skips the custom PO format for this company.
- Requires: {"config_key": "custom_po_enabled"}
- Acts on screens: Awarding flow screen; Project proposal screen
- Acts on the server: Event group rules

### Skip PO Form (`skip_po_form`)
- Kind: Template setting · feature FEAT-PO-002 Configurable PO Form / Template
- Default: false · a super admin can change it
- What it does (Procol's words): Skips the PO form step, for flows where order details come from elsewhere.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Trade request model helper rules
- What a person sees change: src/redux/orders/selectors.js: makes a field required

### Proposal Control Rules (`proposal_control_rules`)
- Kind: Company setting · feature FEAT-PO-003 Award Proposal for Approval
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Rules controlling when a proposal is blocked: triggers, match fields, windows, caps.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Proposal Controls - Soft Blocks (`proposal_control_soft_blocks`)
- Kind: Company setting · feature FEAT-PO-003 Award Proposal for Approval
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Which proposal controls the submitter may acknowledge and proceed past.
- Requires: {"config_key": "proposal_control_rules"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Proposal Dataset Fields (`proposal_dataset_fields`)
- Kind: Company setting · feature FEAT-PO-003 Award Proposal for Approval
- Default: {"material_code": {"type": "direct", "source": "product.product_code"}} · only Procol staff can change it
- What it does (Procol's words): Field mappings used to build the proposal dataset for each line item.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow LPO Update (`allow_lpo_update`)
- Kind: Company setting · feature FEAT-PO-004 PO Amendment Flow
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets a local purchase order be updated after it has been issued.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Event group rules; Company rules
- What a person sees change: Project details screen: hides or shows part of the screen

### PO Amendment Sourcing Enabled (`po_amendment_sourcing_enabled`)
- Kind: Company setting · feature FEAT-PO-004 PO Amendment Flow
- Default: false · only Procol staff can change it
- What it does (Procol's words): Enables PO amendment through sourcing for the company.
- Acts on screens: none found by name
- Acts on the server: Amendment service

### Over Quantity Tolerance Percentage (`over_quantity_tolerance_percentage`)
- Kind: Company setting · feature FEAT-PO-005 PO Award Tolerance Validation
- Default: 0 · only Procol staff can change it
- What it does (Procol's words): How far above the requested quantity users may award or raise POs.
- Acts on screens: Project creation screen; Purchase requisition screen; read at sign-in for the whole app
- Acts on the server: Users API; Event group rules; Trade rules
- With it ON, the server refuses with: "Quantity should be less than open quantity"
- With it ON, the server narrows what is listed; adds columns, fields or rows; changes the approval route (in Event group rules)

### Allow Multiple PO on Same Bid (`allow_multiple_po_on_same_bid`)
- Kind: Company setting · feature FEAT-PO-006 Multiple PO Split
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets several POs be raised from one bid, each covering different line items.
- Acts on screens: none found by name
- Acts on the server: Activity logs API; Trade API; Bid multiple po rules
- With it ON, the server narrows what is listed (in Trade rules, lib/modules/push_notification.rb)

### PO Prefill Enabled (`po_prefill_enabled`)
- Kind: Company setting · feature FEAT-PO-007 PO History Prefill
- Default: false · a super admin can change it
- What it does (Procol's words): Pre-fills a new PO with details from the last order with that vendor.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Orders API; Users API
- With it OFF, the server refuses a request (no message text found next to the check)

### Allow PO Retry While In Requested (`allow_po_retry_in_requested`)
- Kind: Company setting · feature FEAT-PO-009 SAP PO Creation & MQCS Push
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets buyers retry a PO stuck in Requested beyond the wait time.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow PO without Vendor Code (`allow_po_without_vendor_code`)
- Kind: Company setting · feature FEAT-PO-009 SAP PO Creation & MQCS Push
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets a PO be created before the vendor's ERP code exists, and retried later.
- Acts on screens: none found by name
- Acts on the server: Orders API; Trade rules
- With it OFF, the server refuses with: "Unable to create order, Vendor Code is not present."

### PO Retry Wait Minutes (`po_retry_wait_minutes`)
- Kind: Company setting · feature FEAT-PO-009 SAP PO Creation & MQCS Push
- Default: 120 · only Procol staff can change it
- What it does (Procol's words): Minutes a PO must sit in Requested before it can be retried.
- Depends on: "allow_po_retry_in_requested"
- Requires: {"config_key": "allow_po_retry_in_requested"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow Flexi Order Creation From PR (`allow_flexi_order_creation_from_pr`)
- Kind: Company setting · feature FEAT-PO-013 Blanket PO
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets a flexi PO, drawn down over time, be raised straight from a PR.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API

### Auto Create Flexi Order From Order (`auto_create_flexi_order_from_order`)
- Kind: Company setting · feature FEAT-PO-013 Blanket PO
- Default: false · only Procol staff can change it
- What it does (Procol's words): Creates a flexi PO automatically whenever a normal order is created.
- Acts on screens: none found by name
- Acts on the server: Order rules

### Create Flexi Order Async (`create_flexi_order_async`)
- Kind: Company setting · feature FEAT-PO-013 Blanket PO
- Default: true · only Procol staff can change it
- What it does (Procol's words): Creates the flexi PO in the background instead of during order creation.
- Acts on screens: none found by name
- Acts on the server: Order rules

### Create Flexi Order From Order (`create_flexi_order_from_order`)
- Kind: Company setting · feature FEAT-PO-013 Blanket PO
- Default: false · only Procol staff can change it
- What it does (Procol's words): Creates a flexi purchase order whenever an order is created.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Create Flexi Order Post Integration (`create_flexi_order_post_integration`)
- Kind: Company setting · feature FEAT-PO-013 Blanket PO
- Default: false · a super admin can change it
- What it does (Procol's words): Creates the flexi PO only after the order posts successfully to the ERP.
- Acts on screens: none found by name
- Acts on the server: Order rules

### Group Activities By Service (`group_activities_by_service`)
- Kind: Company setting · feature FEAT-PO-014 Service PO
- Default: false · only Procol staff can change it
- What it does (Procol's words): Groups the PO form by service rather than listing every activity separately.
- Acts on screens: none found by name
- Acts on the server: Users API; app/helpers/api/proposal_helper.rb; Contracts service
- With it ON, the server narrows what is listed (in app/helpers/api/proposal_helper.rb)

### Enable LPO Stats (`enable_lpo_stats`)
- Kind: Company setting · feature FEAT-PO-017 PO Consumption Tracking
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows statistics on spend going through local purchase orders.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Enable dispatch (`is_dispatch_enabled`)
- Kind: Company setting · feature FEAT-PO-024 PO Dispatch & Vendor Notification Log
- Default: false · a super admin can change it
- What it does (Procol's words): Lets vendors record shipment details so buyers can track goods in transit.
- Acts on screens: none found by name
- Acts on the server: lib/modules/push_notification.rb

## MOD-16 — Reporting & Document Generation
### Additional Sections for NFA Report (`additional_sections_for_nfa_report`)
- Kind: Company setting · feature FEAT-RPT-001 NFA / NTD Generation
- Default: [] · a super admin can change it
- What it does (Procol's words): Extra sections added to the NFA, the note recommending an award for sign-off.
- Acts on screens: none found by name
- Acts on the server: app/data_models/awarding_proposal_report_data_model.rb

### Enable Top N bidders (`enable_top_n_bidders`)
- Kind: Company setting · feature FEAT-RPT-001 NFA / NTD Generation
- Default: false · a super admin can change it
- What it does (Procol's words): Includes the top five bidders in the NFA report, not just the winner.
- Acts on screens: none found by name
- Acts on the server: app/data_models/awarding_proposal_report_data_model.rb

### NFA Summary Report Intake Only (`nfa_summary_report_intake_only`)
- Kind: Company setting · feature FEAT-RPT-001 NFA / NTD Generation
- Default: false · a super admin can change it
- What it does (Procol's words): Limits the NFA Summary report to events raised from an intake or PR.
- Acts on screens: none found by name
- Acts on the server: Nfa summary report worker background job

### Note To Director Required on Proposal (`ntd_required_on_proposal`)
- Kind: Company setting · feature FEAT-RPT-001 NFA / NTD Generation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Requires a Note to Director justifying the award before approval.
- Acts on screens: read at sign-in for the whole app; Project proposal screen
- Acts on the server: Event group rules; app/data_models/awarding_proposal_report_data_model.rb; app/helpers/api/proposal_helper.rb
- What a person sees change: Custom po screen: changes what is shown (near "Could not open the NTD form. Please refresh and retry.")
- With it ON, the server skips a step (in app/data_models/awarding_proposal_report_data_model.rb)

### Removal Sections for NFA Report (`removal_sections_for_nfa_report`)
- Kind: Company setting · feature FEAT-RPT-001 NFA / NTD Generation
- Default: {"value": []} · only Procol staff can change it
- What it does (Procol's words): Sections removed from the NFA report.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show All Vendors in Allocation Details (`show_all_vendors_in_allocation_details`)
- Kind: Company setting · feature FEAT-RPT-001 NFA / NTD Generation
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows all vendors, not just winners, in the NFA allocation table.
- Acts on screens: none found by name
- Acts on the server: app/data_models/awarding_proposal_report_data_model.rb

### Show NFA History (`show_nfa_history`)
- Kind: Company setting · feature FEAT-RPT-001 NFA / NTD Generation
- Default: false · a super admin can change it
- What it does (Procol's words): Lets users view the history of an NFA approval note.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: none found by name

### Show NFA Summary Report (`show_nfa_summary_report`)
- Kind: Company setting · feature FEAT-RPT-001 NFA / NTD Generation
- Default: false · a super admin can change it
- What it does (Procol's words): Shows the NFA Summary report on the dashboard.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Reports API; Users API
- What a person sees change: Dowload report drawer (shared part): changes a column or list
- With it OFF, the server refuses a request (no message text found next to the check)

### Show Unlock Bid History (`show_unlock_bid_history`)
- Kind: Company setting · feature FEAT-RPT-001 NFA / NTD Generation
- Default: false · a super admin can change it
- What it does (Procol's words): Includes who unlocked bids and when in the awarding proposal report.
- Acts on screens: none found by name
- Acts on the server: app/data_models/awarding_proposal_report_data_model.rb

### ARN Report (`arn_report_enabled`)
- Kind: Company setting · feature FEAT-RPT-002 Letter of Award / ARN
- Default: false · a super admin can change it
- What it does (Procol's words): Turns on the Award Recommendation Note report.
- Acts on screens: Project proposal screen; read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Project proposal screen: changes what is shown (near "ARN Report")

### Add numbering for vendors in NFA Report (`add_numbering_for_vendors`)
- Kind: Company setting · feature FEAT-RPT-002 Letter of Award / ARN
- Default: false · only Procol staff can change it
- What it does (Procol's words): Numbers the vendors listed in the awarding proposal report.
- Acts on screens: none found by name
- Acts on the server: app/data_models/awarding_proposal_report_data_model.rb
- With it ON, the server adds columns, fields or rows (in app/data_models/awarding_proposal_report_data_model.rb)

### Allow To Download Awarding Proposal Report (`allow_download_awarding_proposal_report`)
- Kind: Company setting · feature FEAT-RPT-002 Letter of Award / ARN
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets users download the report recommending which vendor should win.
- Acts on screens: Project proposal screen
- Acts on the server: Event group rules; Company rules

### Hide Tax Inclusive Text (`hide_tax_inclusive_text`)
- Kind: Company setting · feature FEAT-RPT-002 Letter of Award / ARN
- Default: false · a super admin can change it
- What it does (Procol's words): Removes the Tax Inclusive label from awarding proposal reports.
- Acts on screens: none found by name
- Acts on the server: app/data_models/awarding_proposal_report_data_model.rb; app/views/web/reports/awarding_proposal_report/awarding_proposal_report.html.erb; app/views/web/reports/awarding_proposal_report/isrpl_awarding_proposal_report_v2.html.erb
- With it OFF, the server hides it from the person (in app/views/web/reports/awarding_proposal_report/awarding_proposal_report.html.erb, app/views/web/reports/awarding_proposal_report/isrpl_awarding_proposal_report_v2.html.erb)

### Remove declaration field from NFA Report (`remove_declaration_field`)
- Kind: Company setting · feature FEAT-RPT-002 Letter of Award / ARN
- Default: false · only Procol staff can change it
- What it does (Procol's words): Hides the declaration section in the awarding proposal report.
- Acts on screens: none found by name
- Acts on the server: app/data_models/awarding_proposal_report_data_model.rb

### Show final amount columns (`show_final_amount_columns_nfa_report`)
- Kind: Company setting · feature FEAT-RPT-002 Letter of Award / ARN
- Default: false · only Procol staff can change it
- What it does (Procol's words): Adds initial RFQ price, historical price and savings columns to the NFA report.
- Acts on screens: none found by name
- Acts on the server: app/data_models/awarding_proposal_report_data_model.rb

### Auction Bidding Excel Report on Google Sheet (`auction_bidding_excel_report_on_google_sheet`)
- Kind: Company setting · feature FEAT-RPT-003 Event Reports
- Default: {"is_enabled": false, "spread_sheet_id": null} · only Procol staff can change it
- What it does (Procol's words): Publishes the auction bidding report to Google Sheets for live tracking.
- Acts on screens: none found by name
- Acts on the server: Daily auction bidding report worker background job

### Enable Counter Offer Logs in Report (`enable_counter_offer_logs_in_report`)
- Kind: Company setting · feature FEAT-RPT-003 Event Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Includes the counter offer history, showing how negotiation progressed.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable RFP in Live Events Report (`enable_rfp_in_live_events_report`)
- Kind: Company setting · feature FEAT-RPT-003 Event Reports
- Default: false · a super admin can change it
- What it does (Procol's words): Includes RFP events in the Live Events report.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service

### Show previous order and currency columns in reports (`show_previous_order_and_currency_columns`)
- Kind: Company setting · feature FEAT-RPT-003 Event Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows previous order value and currency columns in auction reports.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service
- With it ON, these words appear (a column, field or label it adds): "Purchase Request Number"; "Event Ref ID"; "Contract number"
- With it ON, the server adds columns, fields or rows (in Reporting engine service)

### Transactional Report (`transactional_report_enabled`)
- Kind: Company setting · feature FEAT-RPT-003 Event Reports
- Default: false · a super admin can change it
- What it does (Procol's words): Turns on the transactional report, listing individual transactions.
- Acts on screens: none found by name
- Acts on the server: Users API

### Vendor Notification Log (`vendor_notification_log_enabled`)
- Kind: Company setting · feature FEAT-RPT-003 Event Reports
- Default: false · a super admin can change it
- What it does (Procol's words): Adds the Vendor Notification Log to the event report download menu.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Exclude RFI Evaluation Report (`exclude_rfi_evaluation_report`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · a super admin can change it
- What it does (Procol's words): Leaves the RFI evaluation sheet out of the RFI comparison report download.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service

### MCQS report v4 (`mqcs_report_v4_enabled`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on version 4 of the Master QCS consolidated quote comparison report.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service

### MQCS RFI Sheet Enabled (`mqcs_rfi_sheet_enabled`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Adds RFI and RFP comparison sheets to the Master QCS when a technical stage exists.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service

### MQCS Report V1 Enabled (`mqcs_report_v1_enabled`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on version 1 of the Master QCS, the consolidated quote comparison.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service

### MQCS Report V2 Enabled (`mqcs_report_v2_enabled`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Turns on version 2 of the Master QCS consolidated quote comparison report.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service

### Mqcs report v3 enabled (`mqcs_report_v3_enabled`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · a super admin can change it
- What it does (Procol's words): Turns on version 3 of the Master QCS consolidated quote comparison report.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service

### Remove bidding summary quotation report (`remove_bidding_summary_quotation_report`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Removes the bidding summary from the approved quotation PDF.
- Acts on screens: none found by name
- Acts on the server: app/data_models/approved_quotation_report_data_model.rb

### Remove other charges in master qcs (`remove_other_charges`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · a super admin can change it
- What it does (Procol's words): Removes the other charges column from the Master QCS for non-BOQ events.
- Acts on screens: none found by name
- Acts on the server: Sheets API; Reporting engine service
- With it ON, the server narrows what is listed; adds columns, fields or rows (in Sheets API, Reporting engine service)

### SMTP Integration enabled (`show_vendor_ip_in_reports`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the IP address each vendor bid from in reports.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show Participant Remark in Comparison Report (`show_participant_remark_in_comparison_report`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Includes the remarks vendors wrote with their bids in the comparison report.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service
- With it ON, these words appear (a column, field or label it adds): "Purchase Request Number"; "Event Ref ID"; "Contract number"
- With it ON, the server adds columns, fields or rows (in Reporting engine service)

### Show Participants IP in Reports (`show_participants_ip_in_reports`)
- Kind: Company setting · feature FEAT-RPT-004 QCS / Comparative Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the IP address each vendor bid from, which helps detect collusion.
- Acts on screens: none found by name
- Acts on the server: Trade rules

### Add Vendor Onboarding Fields in Vendor Report (`allow_vendor_onboarding_fields_in_vendor_report`)
- Kind: Company setting · feature FEAT-RPT-005 PR & Master Data Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Includes onboarding data in the vendor report export.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/vendors_helper.rb

### Extra headers for vendor master report (`extra_headers_for_vendor_master_report`)
- Kind: Company setting · feature FEAT-RPT-005 PR & Master Data Reports
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Additional columns included in the vendor master report.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/vendors_helper.rb
- With it ON, the server adds columns, fields or rows (in app/helpers/api/vendors_helper.rb)

### Show Vendor Onboarding Report (`show_vendor_onboarding_report`)
- Kind: Company setting · feature FEAT-RPT-005 PR & Master Data Reports
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the vendor onboarding report.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow Bulk Report Download (`allow_bulk_report_download`)
- Kind: Company setting · feature FEAT-RPT-008 Report Access & Timing Controls
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets users download reports in bulk rather than one at a time.
- Acts on screens: none found by name
- Acts on the server: Event group rules

### Disable bulk report download (`is_download_bulk_report_disabled_for_members`)
- Kind: Company setting · feature FEAT-RPT-008 Report Access & Timing Controls
- Default: false · only Procol staff can change it
- What it does (Procol's words): Restricts bulk report downloads to super admins only.
- Acts on screens: none found by name
- Acts on the server: Reports API
- With it ON, the server refuses a request (no message text found next to the check)

### Protect Downloaded Report Files (`protect_report_file`)
- Kind: Company setting · feature FEAT-RPT-008 Report Access & Timing Controls
- Default: false · a super admin can change it
- What it does (Procol's words): Locks downloaded Excel reports so figures cannot be quietly edited.
- Acts on screens: none found by name
- Acts on the server: Reporting engine service

### Send Report After Event Closed (`send_report_after_event_closed`)
- Kind: Company setting · feature FEAT-RPT-008 Report Access & Timing Controls
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Which reports are emailed automatically when an event closes, and to whom.
- Acts on screens: none found by name
- Acts on the server: Trade request rules; Event closed report worker background job

### Enable Compatibility Rendering (`enable_compatibility_rendering`)
- Kind: Company setting · feature FEAT-RPT-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Renders reports for compatibility with older versions of Excel.
- Acts on screens: none found by name
- Acts on the server: Reports rules; app/mailers/approver_invite_mailer.rb; Company rules

## MOD-17 — Invoice Module
### P2P Vendor Portal Enabled (`is_p2p_vendor_portal_enabled`)
- Kind: Company setting · feature FEAT-INV-023 Vendor Self-Service Invoice Submission Portal
- Default: false · only Procol staff can change it
- What it does (Procol's words): Gives vendors a portal to track their orders, deliveries and payments.
- Acts on screens: Vendors screen; read at sign-in for the whole app
- Acts on the server: Users API; Companies rules; Buyer seller company mapping rules
- With it OFF, the server skips a step (in Buyer seller company mapping rules)

## MOD-22 — Contract Module
### Contract Creation Enabled (`is_contract_creation_enabled`)
- Kind: Company setting · feature FEAT-CON-001 Contract Repository
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets contracts be created on the platform, not just purchase orders.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API; app/policies/proposal_policy.rb; Contracts service

### ERP Contracts enabled (`erp_contracts_enabled`)
- Kind: Company setting · feature FEAT-CON-001 Contract Repository
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows contracts held in the ERP inside the Purchase Orders tab.
- Acts on screens: read at sign-in for the whole app; Purchase orderlist screen
- Acts on the server: Users API; Reporting engine service
- What a person sees change: Purchase orderlist screen: changes what is shown (near "PO retry initiated")
- With it ON, these words appear (a column, field or label it adds): "Contract number"
- With it ON, the server adds columns, fields or rows (in Reporting engine service)

### show contract (`show_contract`)
- Kind: Template setting · feature FEAT-CON-001 Contract Repository
- Default: false · a super admin can change it
- What it does (Procol's words): Shows contract details on the event.
- Acts on screens: none found by name
- Acts on the server: Trade API; app/views/api/trade/trade_configurations.json.jbuilder

## MOD-25 — Platform Settings (Approvals, Access, Cost Centers, Analytics)
### Enable Role-Based Permissions for Planners (`planner_role_based_permissions_enabled`)
- Kind: Company setting · feature FEAT-PLT-002 Role-Based Access Control (RBAC)
- Default: false · a super admin can change it
- What it does (Procol's words): Gives planners permissions from their role instead of fixed restrictions.
- Acts on screens: Communication drawer (shared part); read at sign-in for the whole app
- Acts on the server: Users API; Trade rules; app/helpers/api/forms_helper.rb
- What a person sees change: Communication drawer (shared part): greys it out (near "Message Regarding")
- With it ON, the server skips a step (in app/helpers/api/forms_helper.rb)
- With it OFF, the server narrows what is listed (in Trade rules, Event groups service)

### Full access to Planner (`planner_full_access_enabled`)
- Kind: Company setting · feature FEAT-PLT-002 Role-Based Access Control (RBAC)
- Default: false · a super admin can change it
- What it does (Procol's words): Gives planners full access instead of their restricted permission set.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Permission V1 (`permission_v1`)
- Kind: Company setting · feature FEAT-PLT-002 Role-Based Access Control (RBAC)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Enables the V1 permissions management API for this company.
- Acts on screens: none found by name
- Acts on the server: Teams API; Users API; Permission service service

### Read Only Mode (`read_only_mode_allowed`)
- Kind: Company setting · feature FEAT-PLT-002 Role-Based Access Control (RBAC)
- Default: true · a super admin can change it
- What it does (Procol's words): Allows view-only access for users such as auditors.
- Acts on screens: none found by name
- Acts on the server: Trade request model helper rules
- With it OFF, the server makes it read-only (in Trade request model helper rules)

### Dynamic filter option (`dynamic_filter_options`)
- Kind: Company setting · feature FEAT-PLT-007 Filter & Sort on Reports/Listings
- Default: [] · only Procol staff can change it
- What it does (Procol's words): The filters available on the vendor list.
- Acts on screens: none found by name
- Acts on the server: Companies controller filter rules

### Enable Updated At Sorting for Vendor Onboarding List (`vendor_list_onboarding_sort_by_updated_at`)
- Kind: Company setting · feature FEAT-PLT-007 Filter & Sort on Reports/Listings
- Default: false · only Procol staff can change it
- What it does (Procol's words): Sorts the onboarding tab by most recently updated first.
- Acts on screens: none found by name
- Acts on the server: Companies API

### Enable Vendors V1 Flexi View (`enable_vendors_v1_flexi_view`)
- Kind: Company setting · feature FEAT-PLT-007 Filter & Sort on Reports/Listings
- Default: false · only Procol staff can change it
- What it does (Procol's words): Uses the configurable layout for the vendor list.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API

### Show Company Code in Vendor List (`show_company_code_in_vendor_list`)
- Kind: Company setting · feature FEAT-PLT-007 Filter & Sort on Reports/Listings
- Default: false · a super admin can change it
- What it does (Procol's words): Shows the company code beside each vendor in the list.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API

### SCIM group role mapping (`scim_group_role_mapping`)
- Kind: Company setting · feature FEAT-PLT-011 SSO/SAML & SCIM User Provisioning
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Maps identity-provider groups to Procol user roles.
- Requires: {"config_key": "is_sso_user_role_assignment_enabled"}
- Acts on screens: none found by name
- Acts on the server: Scim groups API

### IP whitelist enable (`ip_whitelist_key`)
- Kind: Company setting · feature FEAT-PLT-014 IP / Geo Access Restrictions
- Default: false · only Procol staff can change it
- What it does (Procol's words): Restricts login to approved IP addresses, such as your office network.
- Acts on screens: none found by name
- Acts on the server: lib/modules/login_signup_helper.rb

### Flexi Workflow Rules (`flexi_workflow_rules`)
- Kind: Company setting · feature FEAT-PLT-021 Tenant-Level Feature Flag Management
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Rules choosing which flexi workflow runs for a record; first match wins.
- Acts on screens: none found by name
- Acts on the server: none found by name

### enable self serve (`is_self_serve_enabled`)
- Kind: Company setting · feature FEAT-PLT-021 Tenant-Level Feature Flag Management
- Default: true · only Procol staff can change it
- What it does (Procol's words): Lets the company set up and manage its own configuration.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/companies_helper.rb; Company rules; app/policies/company_policy.rb
- With it ON, the server narrows what is listed (in app/helpers/api/companies_helper.rb, Views service)
- With it OFF, the server narrows what is listed (in Company rules)

### Custom WhatsApp template map (`custom_whatsapp_template`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: {} · only Procol staff can change it
- What it does (Procol's words): WhatsApp template used per trigger, such as vendor invite or event start.
- Requires: {"config_key": "third_party_communication_integration_allowed"}
- Acts on screens: none found by name
- Acts on the server: none found by name

### Disabled mailer keys (`disabled_mailer_keys`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: [] · only Procol staff can change it
- What it does (Procol's words): The list of emails this company does not send.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Hide company name in emails (`hide_company_name_in_emails`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: false · a super admin can change it
- What it does (Procol's words): Removes the company name from email subjects and body text.
- Acts on screens: none found by name
- Acts on the server: app/mailers/application_mailer.rb; app/poro_classes/bid_rejection_email.rb; Notifications service
- With it ON, these words appear (a column, field or label it adds): "the buyer"

### Include name in greeting (`include_name_in_greeting`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: true · a super admin can change it
- What it does (Procol's words): Addresses recipients by name instead of using a generic greeting.
- Acts on screens: none found by name
- Acts on the server: app/mailers/export_report_mailer.rb; Report workbook service service; Event closed report worker background job

### OTP Uses Company SMTP (`otp_uses_company_smtp`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Sends login and verification OTP emails through the company's own mail server.
- Requires: {"config_key": "smtp_integration_enabled"}
- Acts on screens: none found by name
- Acts on the server: app/mailers/send_otp_by_mail_mailer.rb

### SMTP Integration enabled (`smtp_integration_enabled`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Sends emails through your own mail server, so they come from your domain.
- Acts on screens: none found by name
- Acts on the server: app/mailers/application_mailer.rb; app/mailers/send_otp_by_mail_mailer.rb; Email delivery service

### Slack Communication Integration Allowed (`slack_communication_integration_allowed`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Lets the company receive platform notifications in Slack.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Third Party Communication Integration Allowed (`third_party_communication_integration_allowed`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: false · only Procol staff can change it
- What it does (Procol's words): Allows third-party communication tools to be connected for notifications.
- Acts on screens: none found by name
- Acts on the server: Users API; app/helpers/third_party_communications_helper.rb; Third party communication service
- With it ON, the server narrows what is listed; changes the approval route (in Alert reminder worker background job)

### Use Recipient Timezone for Emails (`use_recipient_timezone_for_emails`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: false · a super admin can change it
- What it does (Procol's words): Shows email times in each recipient's own local time zone.
- Acts on screens: none found by name
- Acts on the server: app/mailers/application_mailer.rb; app/mailers/new_event_group_mailer.rb; app/mailers/new_trade_request_mailer.rb
- With it ON, these words appear (a column, field or label it adds): "%I:%M %p, %e %B %Y"

### Use company timezone for vendor emails (`use_company_timezone_for_vendor_emails`)
- Kind: Company setting · feature FEAT-PLT-023 Notification Preference Center (Email/SMS/WhatsApp)
- Default: false · a super admin can change it
- What it does (Procol's words): Shows times in vendor emails in the buying company's time zone.
- Acts on screens: none found by name
- Acts on the server: Company rules

### Allowed file upload size for a company (`allowed_file_size`)
- Kind: Company setting · feature FEAT-PLT-MISC
- Default: 20 · only Procol staff can change it
- What it does (Procol's words): Maximum size, in MB, of a file uploaded by this company.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Attachment Token URL Enabled (`attachment_token_url_enabled`)
- Kind: Company setting · feature FEAT-PLT-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Uses attachment links that never expire instead of temporary ones.
- Acts on screens: none found by name
- Acts on the server: app/data_models/base_report_data_model_helper.rb; Company rules; app/serializers/trade_template_serializer.rb

### Default Date Format (`default_date_format`)
- Kind: Company setting · feature FEAT-PLT-MISC
- Default: "DD MMMM YYYY hh:mm:ss A" · a super admin can change it
- What it does (Procol's words): How dates and times are displayed across the platform.
- Acts on screens: read at sign-in for the whole app
- Acts on the server: Users API
- What a person sees change: Ldc certificates screen: changes what is shown (near "LDC certificate saved", "Could not save the certificate. Please try again.", "Valid From", "Valid To", "Must be within the same financial year (1 Apr – 31 Mar)")

### Excel Upload: Keep Trailing Zeroes In Text Fields (`excel_upload_keep_trailing_zeroes_in_text_fields`)
- Kind: Company setting · feature FEAT-PLT-MISC
- Default: false · a super admin can change it
- What it does (Procol's words): Keeps trailing zeroes in text fields on Excel upload, protecting codes like 00120.
- Acts on screens: none found by name
- Acts on the server: Company rules; Conversions service

### Extra fields for company (`extra_fields_for_company`)
- Kind: Company setting · feature FEAT-PLT-MISC
- Default: [] · only Procol staff can change it
- What it does (Procol's words): Additional fields on the company profile.
- Acts on screens: none found by name
- Acts on the server: app/helpers/api/vendors_helper.rb; Company rules
- With it ON, the server adds columns, fields or rows (in app/helpers/api/vendors_helper.rb)

### Set OTP for Company (`uat_login_otp`)
- Kind: Company setting · feature FEAT-PLT-MISC
- Default: "991133" · only Procol staff can change it
- What it does (Procol's words): Fixed OTP used to log in on non-production environments.
- Acts on screens: none found by name
- Acts on the server: Companies rules; Otp rules

### Show Old Flow (`show_old_flow`)
- Kind: Company setting · feature FEAT-PLT-MISC
- Default: false · only Procol staff can change it
- What it does (Procol's words): Shows the older interface, which still has vendor price caps and book building.
- Acts on screens: read at sign-in for the whole app; Orders screen
- Acts on the server: User rules
- With it ON, the server hides it from the person (in User rules)

### Time Zone (`default_time_zone`)
- Kind: Company setting · feature FEAT-PLT-MISC
- Default: "Kolkata" · only Procol staff can change it
- What it does (Procol's words): The time zone used for notifications, emails and event timings.
- Acts on screens: none found by name
- Acts on the server: Company rules

## Settings with no module given
### Allow Creator Input In Global Components (`allow_creator_input_in_global_components`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): When enabled, event creators can provide input in global components
- Acts on screens: Event creation screen; read at sign-in for the whole app
- Acts on the server: none found by name

### Allow event owner to unlock bids (`allow_event_owner_to_unlock_bids`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- Acts on screens: none found by name
- Acts on the server: none found by name

### Allow multiple GST per vendor code (`allow_multiple_gst_per_vendor_code`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Inbound vendor APIs store a GST number on each vendor address (vendor_addresses.gstin), so one vendor code can have several GST numbers. When off, address GST is ignored and the vendor keeps a single GST in companies.gst_no
- Acts on screens: none found by name
- Acts on the server: none found by name

### Approval Items Count Shadow Compare (`approval_requests_get_approval_items_count_shadow`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Compare the V1 and V2 approval tab counts in a background job after each request. Users keep getting their current version.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Approval Items Count Shadow Sample Percent (`approval_requests_get_approval_items_count_shadow_sample_pct`)
- Kind: Company setting
- Default: 100 · only Procol staff can change it
- What it does (Procol's words): Percent of approval tab count requests shadow compared for a company with shadow compare on (0 to 100).
- Acts on screens: none found by name
- Acts on the server: none found by name

### Approval Items Count V2 (`approval_requests_get_approval_items_count_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Serve the approval tab counts from V2 (counts in SQL instead of loading rows). A V2 error falls back to V1.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Approvals List Shadow Compare (`views_index_shadow`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Compare the V1 and V2 approvals list (views#index) in a background job after each request. Users keep getting their current version.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Approvals List Shadow Sample Percent (`views_index_shadow_sample_pct`)
- Kind: Company setting
- Default: 100 · only Procol staff can change it
- What it does (Procol's words): Percent of approvals list requests shadow compared for a company with shadow compare on (0 to 100).
- Acts on screens: none found by name
- Acts on the server: none found by name

### Approvals List V2 (`views_index_approval_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Serve the approvals list and its tab counts from V2 (picks the page before loading approver details). A V2 error falls back to V1.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Auto PR to PO (`auto_pr_to_po`)
- Kind: Company setting
- Default: {"ibt": {"enabled": false}, "contract": {"enabled": false}} · only Procol staff can change it
- What it does (Procol's words): Draft POs from PR lines priced by a contract (AutoPrToPo::ContractWorker) or an IBT rate (AutoPrToPo::IbtWorker). Read by AutoPrToPo::Settings: contract.enabled, ibt.enabled, keys (SAP / PR data keys).
- Acts on screens: none found by name
- Acts on the server: none found by name

### Batch FxResponse external-relation lookups (`fx_batch_external_lookups_enabled`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): When enabled, FxResponse.records looks up external-relation values (vendor name, GSTIN, ...) once per table and column for the whole page instead of once per row and field. Off: the per-row lookups.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Buyer entity name by PR field (`pr_field_entity_name_mapping`)
- Kind: Company setting
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Maps the value at a PR line item field path to a legal entity name shown instead of the company name in vendor RFQ emails.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Chat Counts Cache (`chat_counts_cache_enabled`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Answer unchanged chat badge polls on an event with 304 before counting.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Chats Count Data V2 (`chats_get_chats_count_data_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Use the lighter stage preload in the get_chats_count_data access check.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Chats Index Prefetch (`chats_index_prefetch`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Batch the chats list's per-chat lookups (last-active Redis reads, firm names, chat contexts) once per page.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable PR Pagination (`pr_pagination_enabled`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): If true, PR list and tab counts use one row per line item and event group.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Enable Serial Bidding RFQ To Auction (`enable_serial_bidding_rfq_to_auction`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): If enabled, line item bidding windows of a serial auction are recalculated when a draft auction is published.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Groups History Shadow Compare (`event_groups_history_shadow`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Compare the V1 and V2 history response in a background job after each request. Users keep getting V1.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Groups History Shadow Sample Percent (`event_groups_history_shadow_sample_pct`)
- Kind: Company setting
- Default: 100 · only Procol staff can change it
- What it does (Procol's words): Percent of history requests shadow compared for a company with shadow compare on (0 to 100).
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Groups History V2 (`event_groups_history_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Serve the history response from V2. A V2 error falls back to V1.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Groups Show Shadow Compare (`event_groups_show_shadow`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Compare the V1 and V2 project details response in a background job after each request. Users keep getting V1.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Groups Show Shadow Sample Percent (`event_groups_show_shadow_sample_pct`)
- Kind: Company setting
- Default: 100 · only Procol staff can change it
- What it does (Procol's words): Percent of project details requests shadow compared for a company with shadow compare on (0 to 100).
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Groups Show V2 (`event_groups_show_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Serve the project details response from V2. A V2 error falls back to V1.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Schema Shadow Compare (`trade_event_schema_shadow`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Compare the V1 and V2 event schema (event page skeleton) in a background job after each request. Users keep getting their current version.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Schema Shadow Sample Percent (`trade_event_schema_shadow_sample_pct`)
- Kind: Company setting
- Default: 100 · only Procol staff can change it
- What it does (Procol's words): Percent of event schema requests shadow compared for a company with shadow compare on (0 to 100).
- Acts on screens: none found by name
- Acts on the server: none found by name

### Event Schema V2 (`trade_event_schema_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Serve the event schema (event page skeleton) from V2 (fewer queries for the same response). A V2 error falls back to V1.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Flexi Duplicate Amendment Guard (`fx_duplicate_amendment_guard_enabled`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Blocks a second amendment of the same Flexi version (timed-out retries, double clicks) and amending a version that already has a live amendment.
- Acts on screens: none found by name
- Acts on the server: none found by name

### In-Principle Approval & Price Recovery (`in_principle_approval_price_recovery`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Enable/Disable in-principle approval on RFQ bids followed by a price recovery RFQ stage.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Integration duplicate payload window (seconds) (`integration_duplicate_payload_window_seconds`)
- Kind: Company setting
- Default: 0 · only Procol staff can change it
- What it does (Procol's words): Seconds for which an identical inbound PR create request gets the stored response instead of being processed again. 0 turns it off.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Japanese Auction View Enabled (`japanese_auction_view_enabled`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Show the QCS grid and Japanese view for live knockout auctions (eRFx companies only)
- Acts on screens: none found by name
- Acts on the server: Company rules; Trade request rules

### Mandatory Vendor Resolution Remarks (`mandatory_vendor_resolution_remarks`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): When enabled, remarks are mandatory while accepting or rejecting a vendor onboarding form (template_responses#resolution)
- Acts on screens: none found by name
- Acts on the server: Template responses API; Users API; Company rules

### New Configuration Panel (`new_config_panel_enabled`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): If true, the new configuration panel is shown under Settings. If false, the existing configuration page is shown.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Notification Menu Cache (`notification_menu_cache_enabled`)
- Kind: Company setting
- Default: "true" · only Procol staff can change it
- What it does (Procol's words): Serve repeat notification menu polls from a per-user cache.
- Acts on screens: none found by name
- Acts on the server: Notifications API

### Ownership transfer v2 (`ownership_transfer_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Event buyer handoff: select an event buyer with view and comment access, send ownership to the buyer, and let the buyer accept or reject it.
- Acts on screens: none found by name
- Acts on the server: none found by name

### PR Editable SAP Signal Enabled (`pr_editable_sap_signal_enabled`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Send the PR editable signal to SAP (via PR hold API) when a PO is generated
- Acts on screens: none found by name
- Acts on the server: Company rules; Order rules

### PR Filter Options V2 (`pr_filter_options_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Enables the v2 version of the PR filter options with optimised changes.
- Acts on screens: none found by name
- Acts on the server: none found by name

### PR Listing Query V2 (`pr_index_query_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Enables the v2 version of the PR listing query with optimised changes.
- Acts on screens: none found by name
- Acts on the server: Purchase requests service

### PR Tabs Status Single Query (`pr_tabs_status_single_query_enabled`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): When enabled, PR tabs_status counts are computed in a single query (PurchaseRequests::TabCountsQuery) instead of 13 COUNT queries. Replaces the PR_TABS_STATUS_SINGLE_QUERY procol variable.
- Acts on screens: none found by name
- Acts on the server: Purchase requests service

### Price cap allowed (`can_add_ceil_price`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Read Only Mode
- Acts on screens: none found by name
- Acts on the server: lib/modules/trade_validation.rb
- With it OFF, the server refuses with: "You are not allowed to use this functionality"

### Price cap allowed (`can_add_floor_quantity`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Read Only Mode
- Acts on screens: none found by name
- Acts on the server: lib/modules/trade_validation.rb
- With it OFF, the server refuses with: "You are not allowed to use this functionality"

### Price increase approval (`s`)
- Kind: Template setting
- Default: true · a super admin can change it
- What it does (Procol's words): Buyer approval required when price is increased in BUY order type
- Acts on screens: assets/header/mac-command.svg; assets/mac-command.svg; assets/verify-link-error.svg
- Acts on the server: app/assets/javascripts/application.js; app/assets/stylesheets/application.css; app/constants/p2p_constants.rb
- What a person sees change: Communication drawer (shared part): changes a column or list; Cookie notice (shared part): changes what is shown (near "Cookie notice"); Cookie notice (shared part): changes a column or list; Custom filter (shared part): changes a column or list
- With it ON, the server refuses a request (no message text found next to the check)
- With it ON, the server skips a step; adds columns, fields or rows (in Email ocr API, Fx views API)
- With it OFF, the server refuses a request (no message text found next to the check)

### Quote Details RFP Shadow Compare (`trade_quote_details_rfp_shadow`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Shadow compare RFP quote details in a background job. Works only when Quote Details Shadow Compare is also on.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Quote Details RFP V2 (`trade_quote_details_rfp_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Serve RFP quote details with the form-structure optimisations. Works only when Quote Details V2 is also on.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Quote Details Shadow Compare (`trade_quote_details_shadow`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Compare the V1 and V2 quote details in a background job after each request. Users keep getting their current version.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Quote Details Shadow Sample Percent (`trade_quote_details_shadow_sample_pct`)
- Kind: Company setting
- Default: 100 · only Procol staff can change it
- What it does (Procol's words): Percent of quote details requests shadow compared for a company with shadow compare on (0 to 100).
- Acts on screens: none found by name
- Acts on the server: none found by name

### Quote Details V2 (`trade_quote_details_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Serve quote details from V2 (loads only the requested page of line items). A V2 error falls back to V1.
- Acts on screens: none found by name
- Acts on the server: Trade requests service

### Retain PR Item Assignee On Update (`retain_pr_item_assignee_on_update`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): When enabled, a PR item replaced by an integration PR update keeps the assignee of the item it replaces, so auto-assign does not override a manual reassignment.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Section wise scoring (`section_wise_scoring_enabled`)
- Kind: Company setting
- Default: false · a super admin can change it
- Acts on screens: Data grid (shared part)
- Acts on the server: Trade rules; Trade request model helper rules
- What a person sees change: src/redux/orders/selectors.js: hides or shows part of the screen; Data grid (shared part): hides or shows part of the screen and changes a column or list; Order details screen: greys it out

### Send Bid Rejection Email To Vendor (`send_bid_rejection_email_to_vendor`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): When enabled, the vendor who placed a bid is emailed when the buyer rejects it
- Acts on screens: none found by name
- Acts on the server: Company rules; Email notification worker background job
- With it OFF, the server sends a mail or message (in Email notification worker background job)

### Show Control Tower Ask AI (`show_control_tower_ask_ai`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): When enabled, the dashboard configuration reports show_control_tower_ask_ai so the client dashboard shows Control Tower Ask-AI. Always on for Procol super admins
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show Control Tower Ask AI Banner (`show_control_tower_ask_ai_banner`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): When enabled, the dashboard configuration reports show_control_tower_ask_ai_banner so the client dashboard shows the Control Tower Ask-AI banner. Always on for Procol super admins
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show EMD Terms and Conditions (`show_emd_tnc`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Show EMD Terms and Conditions
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: none found by name
- What a person sees change: Order details screen: hides or shows part of the screen

### Show Flexi Approvals Screen (`show_flexi_approvals_screen`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): When enabled, the mobile app shows the flexi (v2) My Approvals screen for this company instead of the legacy approvals screen. Replaces the SHOW_FLEXI_APPROVALS_SCREEN procol variable
- Acts on screens: none found by name
- Acts on the server: Company rules; app/views/api/v1/users/configurations.json.jbuilder

### Show PR Integration Status (`show_pr_integration_status`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Show ERP integration status, retry and logs on the PR page
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show Variant Name In MQCS Report (`show_variant_name_in_mqcs_report`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Show the variant name alongside the product in Master QCS reports
- Acts on screens: none found by name
- Acts on the server: none found by name

### Show best price stepper (`show_best_price_stepper`)
- Kind: Template setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Show best price stepper
- Acts on screens: read at sign-in for the whole app; Order details screen
- Acts on the server: Trade rules; Trade template rules
- What a person sees change: Order details screen: greys it out and hides or shows part of the screen (near "Best Prices Visibility", "Done", "Number of best prices you want to show?", "Which traffic light zones can see Best Prices?")
- With it ON, the server changes an amount or limit (in Trade template rules)

### Skip team check on ownership transfer (`skip_team_check_on_ownership_transfer`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Event ownership can be transferred to any active non-planner buyer in the company, not only to a teammate of the current owner.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Split team approval flows across pages (`approval_flows_split_team_pages`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): On the approval flows list (team view), a team with more than 30 flows is split into pages of 30 instead of loading on one page.
- Acts on screens: none found by name
- Acts on the server: none found by name

### TR Approval Columns Enabled (`tr_approval_columns_enabled`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Show TR (Trade Request) approval related columns and filters on Purchase Requests
- Acts on screens: none found by name
- Acts on the server: Purchase requests service

### Trade Show Shadow Compare (`trade_show_shadow`)
- Kind: Company setting
- Default: true · only Procol staff can change it
- What it does (Procol's words): Compare the V1 and V2 event page (trade#show) in a background job after each request. Users keep getting their current version.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Trade Show Shadow Sample Percent (`trade_show_shadow_sample_pct`)
- Kind: Company setting
- Default: 100 · only Procol staff can change it
- What it does (Procol's words): Percent of event page (trade#show) requests shadow compared for a company with shadow compare on (0 to 100).
- Acts on screens: none found by name
- Acts on the server: none found by name

### Trade Show V2 (`trade_show_v2`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Serve the event page (trade#show) from V2 (fewer queries for the same response). A V2 error falls back to V1.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Update Vendor Allowed For Initiator (`update_vendor_allowed_for_initiator`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): When enabled along with allow_update_vendor, the user who initiated a vendor's onboarding can also start Update Vendor for that vendor (in addition to super admins)
- Acts on screens: none found by name
- Acts on the server: none found by name

### Use Stage Based Tie Ranking (`use_stage_based_tie_ranking`)
- Kind: Company setting
- Default: false · only Procol staff can change it
- What it does (Procol's words): Buyer-facing ranks for tied vendors: before the proposal, vendors tied at position N are L(N+1); during the proposal they are LN. Other vendors are ranked by position (1 + vendors with a better score).
- Acts on screens: none found by name
- Acts on the server: none found by name

### Variation Colour Bands (`variation_bands`)
- Kind: Template setting
- Default: null · a super admin can change it
- What it does (Procol's words): Colour bands for comparing vendor quotes against L1 or the last purchase price on the RFQ page and Master QCS.
- Acts on screens: none found by name
- Acts on the server: none found by name

### Vendor certificate expiry (`vendor_certificate_expiry_config`)
- Kind: Company setting
- Default: {} · only Procol staff can change it
- What it does (Procol's words): Per-company certificate expiry tracking for onboarded vendors, keyed by certificate type: minimum validity on submit, reminder points (% of validity left) and blacklist on expiry.
- Acts on screens: none found by name
- Acts on the server: none found by name

### testing (`test_config`)
- Kind: Company setting
- Default: ["test data"] · only Procol staff can change it
- What it does (Procol's words): Sets the default currency symbol of a company
- Acts on screens: none found by name
- Acts on the server: none found by name
