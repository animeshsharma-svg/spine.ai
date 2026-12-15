# 25. Templates — what they are, where each is changed, and the History (audit trail)

Hand-written 4 Dec 2026 from a full run on the screen (rfx-qa sandbox build `client-feature-template-audit-trail-fe` with
server `procol-sandbox-demo-rfx-qa`, company DLF Hospitality, login "Procol Support", super admin) and from the code of
the audit-trail PRs (procol-backend #18489, procol-client-dashboard #6435). Each fact says where it comes from:
"seen 4 Dec" = seen on that screen; "PR #18489" / "PR #6435" = read in the code.
Note: `npm run product:import` deletes every .md in this folder — restore this file from git after an import.

## Kinds of templates and where each one is changed
- **RFQ/Auction templates** (the price sheet of a price round): Templates page → Create Template → RFQ/Auction, or open one
  from the list. The list's Type column reads "RFQ/Auction" with a "Buy" or "Sell" tag. (seen 4 Dec)
- **RFP templates** (questions of a technical round): Templates → Create Template → RFP. The view page has only
  "Share" and "Edit"; the builder "Edit RFP Template" opens after Edit. (seen 4 Dec)
- **Intake templates** (Type "Intake" in the list, e.g. "Intake Template", "BOQ Intake Template"): open → Edit → the same
  builder as RFP ("Edit Intake Template"). Create Template offers only RFP and RFQ/Auction, so a new intake template is not
  made from the Templates page. (seen 4 Dec)
- **Vendor onboarding forms, buyer forms and PO forms**: Template Studio, page "Manage Templates" (/template-studio) →
  New Template → "Vendor Onboarding - Buyer Form", "Purchase Order - PO Form" or "Vendor Onboarding Form" (also "Generate
  with AI"). (seen 4 Dec) Creating a buyer form makes it the company's active buyer form (seen 30 Oct on PROCOL DEMO).
- **Report templates** (NFA report, Master QCS summary view): listed on the Templates page, e.g. "DLF NFA Report",
  "DLF Master QCS Summary View". A summary-view template shows a "Linked Rfq/Auction" button. (seen 4 Dec)
- **PO templates**: on the Templates page (e.g. "DLF PO - General Details (Test)") and PO forms in Template Studio.
- **Template settings** (Allow tie bid, Lock quote after submission, Increase auction time …): not on the template page —
  Configurations → "Template configurations" (/settings/configurations/templates) → pick the template. (seen 4 Dec)
- **Copy a template**: only Procol's support console has it (Controls → "Copy a template": the template's id + a new
  name; the copy is made in the company the console is working on). A company login has no Copy. (seen 4 Dec, code)
- **Delete a template**: Templates list → bin icon in Actions → "Are you sure you want to delete this Template?" → Yes →
  "Template Deleted Successfully". It disappears from the list and from the template picker on Events → Create. (seen 4 Dec)

## The RFQ/Auction template page, button by button
Top bar of an existing RFQ/Auction template: Template Category · Edit TnC (or Add TnC) · History · Share (n) ·
Ranking Criteria · Update. A new template has Publish instead of Update and no History. (seen 4 Dec)
- **Template Category** — a tick list: RFQ/Auction, BOQ. Ticking BOQ hides the Delivery location column by itself. A
  template with BOQ ticked is not offered in the RFQ template picker on Events → Create. Saved only on Update.
- **Linked Rfq/Auction** — only on summary-view (Master QCS) templates.
- **Add TnC / Edit TnC** — opens "Edit Terms & Conditions" (Default Terms, the terms text, Mandatory, Upload). Done
  closes it; nothing is saved until Update. After the first save the button reads "Edit TnC".
- **History** — opens the "Template history" drawer (see the audit trail below).
- **Share (n)** — sharing: people or teams and their access level; n counts them incl. the owner. On a saved template
  sharing is saved the moment you click Done ("Updated Shared Users!"), without Update, and History records it then. On a
  brand-new template it is kept until Publish. Templates can be shared as Viewer only (the server accepts only 'viewer').
  (seen 4 Dec afternoon)
- **Ranking Criteria** — "Awarding Criteria": If On Lot (default Gross Total), If On Line Item (default Total Amount),
  Template Type (Buy / Sell). A new template needs Template Type before Publish. Saved on Update.
- **Publish / Update** — saves everything else on the page (columns, settings, Template Category, Terms & Conditions,
  Ranking Criteria) in one go, shows "Template Created Successfully" / "Template Updated Successfully" and goes back to
  the Templates list. Leaving without Update loses every change. (seen 4 Dec)

## Quote Sheet and Global Sheet: default columns
- A new RFQ/Auction template's **Quote Sheet**: Product (Creator), Quantity Requested (Creator), Delivery location
  (Creator), Quantity Available (Participant), Price (Participant), Total Amount. **Global Sheet**: Gross Total (Creator).
  On Events → Create the sheet also shows Product Variant. (seen 4 Dec)
- Default columns are limited: their Creator / Participant tag is locked; their Column Settings show only the Column Name
  (default Price also Precision, Custom Input Group, Allow Zero Value) — no Key Attribute, no Mandatory Field, no
  Prefix / Suffix on the default Price. (seen 4 Dec)
- Of the defaults only Quantity Available has a ⋮ menu, with Delete only. Total Amount's formula uses it, so after deleting
  it Update is refused: "Invalid Formula for Total Amount". (seen 4 Dec)
- Each sheet has its own "Add Column" button. "Creator" = the buyer fills it; "Participant" = the vendor fills it; click
  the tag under a custom column to switch it.

## Column types a template can have (Add Column)
A template column can be one of 10 types; Add Column offers: Text, Creator Attachments, Participant Attachment, Date, Price, Amount, Number, Percentage, Dropdown,
Formula — on the Quote Sheet and on the Global Sheet. Creator Attachments and Participant Attachment can be added once
per sheet (they leave the menu after use). A custom column's ⋮ menu (in Column Settings) has Duplicate and Delete;
Duplicate makes "<name> Copy". Delete has no confirm. (seen 4 Dec)

## Column Settings for each column type
Click a column; "COLUMN SETTINGS" opens on the right. (seen 4 Dec)
- **Every custom column**: Column Name, Key Attribute (code made from the name, e.g. qa_text_custom; renaming a saved
  column changes it too; the code shows this box on test builds), Type, PR Field Key, Mandatory Field, Hidden Field,
  Hide from participant, Autofill. Buyer Editable Field shows but is greyed out unless the company lets buyers edit bids.
- **Text** as Participant adds "Validation": Max characters (empty = "No limit"), Format (regex), Error message. A wrong
  pattern shows "Invalid regex pattern" under the box and Update is refused with "Please enter correct details in
  Quote Sheet".
- **Price, Amount, Number**: Prefix (shows ₹), Suffix, Precision, Custom Input Group, Allow Zero Value. Changing Type (e.g.
  Amount → Price) keeps the column.
- **Percentage**: Precision, Allow Zero Value, Mandatory Field.
- **Precision** choices are written as numbers with places: 1, 1.0, 1.00, 1.000, 1.0000 (default 1.00).
- **Date**: Date Format (dd-mm-yy, mm-dd-yy, yy-mm-dd), Default Value (a date box), Allowed Dates (Any date, Past dates
  only, Future dates only) with an "Include today" tick.
- **Dropdown**: "Pick existing dropdown" (the company's option lists, e.g. Legal) or "Create new options list" (list
  name + Add Option); Float Value (On by default). A new list becomes a company list (name title-cased, e.g.
  "Qa tat list"); editing its options later changes it for every template that uses it.
- **Formula**: a formula box that takes column names in braces, e.g. {Price}*2 or SUM({Price}); Precision; Custom Input
  Group. A wrong formula refuses Update with "Invalid Formula for <column name>".
- **Global Sheet Amount** adds "CBD Field"; only one Global Sheet Amount column can have it On (the others grey out).
- **Creator Attachments / Participant Attachment**: only the name. (Files are uploaded on RFP questions, not here.)

## RFP and intake builder
Edit mode buttons: Template Category, Add TnC, History, Share, Cancel, Save ("RFP Template updated successfully"). (seen 4 Dec)
- Each section has a Form / Table switch, a pencil ("Edit Section Name": Section Name + Section Type) and a bin.
  "New Section" → "Add New Section". A section must keep one question: "Section must have at least one question."
- "Add New Question" pop-up: Your Question, Description, Upload File, Field Type (Short Text, Long Text, Single Select,
  Radio, Number, Attachment, Date, Table), Required. Delete a question: bin → "Are you sure to delete this question?" →
  Delete. In Table form the columns are Specification, Description, Vendor Response.
- An intake template's Template Category offers RFP and Vendor Onboarding.

## Template Studio builder (onboarding, buyer and PO forms)
Tabs Build / Logic / Preview, "Onboarding version" V2 / V3, sections, "ADD FIELD": Short Text, Long Text, Number, Date,
Dropdown, Multi Select, Radio, Attachment. Field settings: LABEL, KEY (auto from the label), TYPE, FILLED BY, VISIBILITY,
Required, HELPER TEXT, VALIDATIONS (External / Internal), FORMAT MASK (REGEX), Block paste, PREFILL ON LOAD, AUTOFILL
AFTER VALIDATION, Write back to a record. Create screen: Cancel / Save ("Template created successfully"); edit screen:
History / Cancel / Update ("Template updated successfully"). (seen 4 Dec)

## Where template settings are changed (Configurations → Template configurations)
Template settings are changed in Configurations → Template configurations, not on the template page. Each template has its own settings page there; a switch or tag list saves on the click itself ("Configuration successfully
updated") — no Save button, and they are not part of Update. Seen on the page (4 Dec), among others: Allow knockout
auction, Allow to add price cap, Allow to add floor price, Restrict tick price, Increase auction time, Allow to close
order in extra time only, Show default savings, Compulsory remarks whenever approvals are accepted, Allowed team types,
Price increase approval, Price increase approval in rfq, Lock quote after submission, Allow tie bid, Ranking on base
price, Disable surrogate bids, Prefill quantity for sellers, Surrogate bidding in masked events, Don't show bidding
stats, User intent trade reasons.
- Switches (On / Off): e.g. Allow tie bid (On for a new template), Lock quote after submission (Off for a new template).
- Tag lists with "+ Add" and ×: Increase auction time (time blocks; default 15 minutes, 30 minutes, an hour) and User
  intent trade reasons (reasons a vendor can pick when declining).

## The audit trail: where History shows
- Needs the company's template-audit-trail flag (dashboard_configuration `is_template_audit_trail_available`); without it
  there is no History button. (PR #6435)
- RFQ/Auction template: History on the page. RFP and intake: History only after Edit. Template Studio: History on the
  edit screen once the template has been saved. A brand-new template has none. (seen 4 Dec)
- A deleted template has no page, so its history cannot be opened. (seen 4 Dec)
- Entries are written in the background: an entry usually shows within seconds of Update but can take a minute or two;
  open History again before deciding a change was not recorded. (seen 4 Dec)

## The audit trail: the History drawer and entry format
- Title "Template history", line "Every change to this template: who made it, when, and what changed." Filters: Anyone
  (people), All sections, All events, From ~ To dates; "Clear filters". (seen 4 Dec)
- Empty: "No changes recorded yet. History starts from the release of this feature." No match: "No changes match these
  filters." Older changes (before the release) are never shown. (seen 4 Dec)
- Entries are grouped by day, newest first: TODAY, YESTERDAY, then dates like "01 DECEMBER 2026". (seen 4 Dec)
- Headings: "<person> created this template", "… updated this template", "… changed who can access this template",
  "… changed <setting name>", "… restored this template to its version from <date, time>", "… created this template as
  a copy of <name>", "… deleted this template". A very big change adds ". Some changes are too large to show" (over 200
  rows or 150 KB in one entry). (seen 4 Dec / PR #18489)
- Under the heading, rows grouped by section in capitals: GENERAL (Template name, Template Category), SETTINGS (Ranking
  Criteria, Hide from participant), QUOTE SHEET, GLOBAL SHEET, TERMS & CONDITIONS, SHARING, TEMPLATE SETTINGS, QUESTIONS,
  SECTIONS. A row reads "<Column> · <Setting>  old → new" (old struck through, new highlighted), or "Column added
  <name> (<type>)", "Column removed …", "Question added <Section> › <Question> (<type>)", "Section added <name>",
  "Terms & Conditions  Updated" (the text itself is not shown). (seen 4 Dec)
- Rows are meant to use the screen's own words: column names, "Yes / No" for switches, Precision as 1.00, formulas as
  typed. Each entry is meant to say where the change came from (Dashboard or API). (PR #6435, PR #18489)
- Events in the "All events" filter: Created, Copied, Updated, Deleted, Sharing changed, Setting changed, Restored.

## The audit trail: Restore and who may use it
- "Restore to this version" sits on Created / Updated / Restored / sharing entries, not on setting entries. Only a super admin or
  Procol staff gets it. (PR #18489; seen 4 Dec)
- It opens "Restore to this version?" with the list of changes, the warning "Restoring replaces the template. Unsaved
  edits in this editor will be lost." and "Not restored: status, template settings, owner access, and the system settings
  Form version, Assessment form version and Allow currency change in intake." (seen 4 Dec)
- After Restore: "Template restored. History will update shortly."; a new entry "restored this template to its version
  from …". Columns, Terms & Conditions, Ranking Criteria come back; template settings do not. Older entries stay. (seen 4 Dec)
- If the template changed after the pop-up opened: "This template changed after the preview. Load the preview again."
  On the version the template already has: "The template already matches this version." (seen 4 Dec)

## How to make each change on the screen (recipes)
Always on a QA copy named for testing ("QA … <date>"), never on a client's live template. Each recipe ends with the
History row that proves it worked.
1. **New RFQ/Auction template**: Templates → Create Template → RFQ/Auction → type the name in "Untitled Template" →
   Ranking Criteria → Template Type → Buy → Publish → "Template Created Successfully". History: "created this template".
2. **Add a column**: Templates → open the template → Quote Sheet (or Global Sheet) → Add Column → <type> → type the name
   in Column Name → Update. History: "QUOTE SHEET · Column added <name> (<type>)".
3. **Rename a column**: click the column → Column Name → new name → Update. History: "<new name> · Name old → new"
   (Key Attribute changes with it).
4. **Precision**: click the column → Precision → 1.000 → Update. History: "<column> · Precision 1.00 → 1.000".
5. **Mandatory / Hidden / Hide from participant**: click the column → the switch → Update. History: "<column> ·
   Mandatory Field No → Yes" (Hide from participant is listed under SETTINGS).
6. **Creator ↔ Participant**: click the tag under the column → Update. History: "<column> · Creator / Participant".
7. **Text validation**: Participant Text column → Validation → Max characters / Format (regex) / Error message → Update.
8. **Formula column**: Add Column → Formula → type e.g. {Price}*2 → Update. A wrong formula: "Invalid Formula for <name>".
9. **Dropdown column**: Add Column → Dropdown → Create new options list (name, Add Option …) or Pick existing dropdown →
   Update. History: "<column> · Pick existing dropdown old → new".
10. **Date column**: Date Format / Allowed Dates (+ Include today) → Update. History: "<column> · Allowed Dates …".
11. **Delete or duplicate a column**: click the column → ⋮ → Delete / Duplicate → Update. History: "Column removed …" /
    "Column added <name> Copy (<type>)".
12. **Template Category**: Template Category → tick BOQ → Update. History: "GENERAL · Template Category Added BOQ".
13. **Terms & Conditions**: Add TnC → type the terms → Done → Update. History: "TERMS & CONDITIONS · Terms & Conditions
    Updated".
14. **Share**: Share → search a QA person or team → Viewer → Done ("Updated Shared Users!"; no Update needed). Remove:
    the person's level → Remove → Done. History: "changed who can access this template", "SHARING · <person or team>
    No access → Viewer" / "Viewer → No access". Restore of an earlier entry brings removed people back.
15. **Ranking Criteria**: Ranking Criteria → If On Line Item (or If On Lot) → pick a column → Update. History: SETTINGS
    row for If On Line Item.
16. **A template setting**: Configurations → Template configurations → the template → switch it ("Configuration
    successfully updated"). History: "changed <setting>", TEMPLATE SETTINGS · <setting> No → Yes.
17. **RFP question**: Templates → open the RFP → Edit → Add New Question → Your Question, Field Type, Required → Save
    → Save. History: "QUESTIONS · Question added <Section> › <Question> (<type>)".
18. **RFP section**: Edit → New Section (name, type) → Add → Save; rename with the section pencil. History: "SECTIONS ·
    Section added <name>" / "Section Name old → new".
19. **Template Studio field**: Template Studio → open the form (pencil) → ADD FIELD → type → Field label → Update.
    History: "Question added Section 1 › <label> (<type>)".
20. **Restore**: History → the entry → Restore to this version → read the pop-up → Restore → "Template restored. History
    will update shortly."
21. **Read History**: open the template (RFP / intake: Edit first) → History → filter with Anyone / All sections / All
    events / dates.
