# Template changes — handover for the runner (4 Dec 2026)

For Aanya. Making template changes inside a run is the runner's part; nothing in `procol-ui-tests/**`,
`prototype/src/ui/**`, the sheet runner or the planner was changed. This lists, for each kind of change, the clicks
with the screen's own labels and the History row that proves it worked. All of it was done by hand on 4 Dec 2026 on
rfx-qa-main (screen preview `client-feature-template-audit-trail-fe`, server `procol-sandbox-demo-rfx-qa`, DLF
Hospitality, login "Procol Support"). The full product note is `prototype/knowledge/product/25-templates.md`.

## Rules for any run that changes a template
- Change only a QA template the run made itself (name "QA … <date>"). Never a client's template, never a colleague's.
- On an RFQ/Auction template **nothing is saved until Update** — new columns, Column Settings, Template Category,
  Terms & Conditions ("Done" only closes the pop-up) and Ranking Criteria. Update returns to the Templates list.
- Share is the exception (corrected 4 Dec afternoon): on a saved template, Share → Done saves at once ("Updated Shared
  Users!") and History records it then. Only Viewer is accepted; Editor makes Done fail with "Insufficient parameters".
- Template settings are different: Configurations → Template configurations → the template; each switch saves on the
  click ("Configuration successfully updated"). Put every switched setting back at the end.
- History can lag. Usually seconds, twice over a minute. Re-open History for up to ~2 minutes before calling a row missing.
- RFP and intake templates show History only after **Edit**. A brand-new template has no History until its first save.
- Do not call the template copy API from a buyer session (`POST /templates/<id>/duplicate`): it answers 401 "This app is
  not authorized to use this API" and **signs the session out**. Copy is a support-console action (Controls → "Copy a
  template").
- Option lists made in a Dropdown column become company lists. Never edit an existing company list's options.
- Clicking Update by element reference sometimes did nothing; a plain click on the button's position worked. Typing
  in the Formula box drops spaces ({QA Price} becomes {QAPrice}) — use column names without spaces in QA templates.

## Recipes (clicks → History row to check)

| # | Change | Clicks (screen labels) | History row that proves it |
|---|---|---|---|
| 1 | New RFQ/Auction template | Templates → Create Template → RFQ/Auction → name in "Untitled Template" → Ranking Criteria → Template Type → Buy → Publish → toast "Template Created Successfully" | "<user> created this template" |
| 2 | Add a column | open the template → Quote Sheet (or Global Sheet) → Add Column → type (Text, Creator Attachments, Participant Attachment, Date, Price, Amount, Number, Percentage, Dropdown, Formula) → Column Name → Update | QUOTE SHEET · "Column added  <name> (<type>)" |
| 3 | Rename a column | click the column → Column Name → Update | "<new> · Name  <old> → <new>" (its Key Attribute changes too) |
| 4 | Precision | click the column → Precision → 1.000 → Update | "<column> · Precision  1.00 → 1.000" |
| 5 | Mandatory / Hidden | click the column → Mandatory Field (or Hidden Field) switch → Update | "<column> · Mandatory Field  No → Yes" |
| 6 | Hide from participant | click the column → Hide from participant → Update | SETTINGS section row for Hide from participant |
| 7 | Creator ↔ Participant | click the tag under the column → Update | "<column> · Creator / Participant  Creator → Participant" |
| 8 | Text validation | Participant Text column → Validation → Max characters / Format (regex) / Error message → Update | "<column> · Max characters  … → 10" etc. A bad pattern shows "Invalid regex pattern"; Update then says "Please enter correct details in Quote Sheet" and nothing is saved |
| 9 | Formula | Add Column → Formula → type e.g. {Price}*2 → Update | "Column added  <name> (Formula)"; a bad formula refuses Update with "Invalid Formula for <name>" |
| 10 | Dropdown | Add Column → Dropdown → Create new options list (name, Add Option) or Pick existing dropdown → Update | "<column> · Pick existing dropdown  <old> → <new>" |
| 11 | Date | click the Date column → Date Format / Allowed Dates (+ Include today) → Update | "<column> · Allowed Dates  … → Future dates only" |
| 12 | Delete / duplicate a column | click the column → ⋮ → Delete (no confirm) / Duplicate → Update | "Column removed  <name> (<type>)" / "Column added  <name> Copy (<type>)" |
| 13 | Template Category | Template Category → tick BOQ → Update (Delivery location gets hidden by itself) | GENERAL · "Template Category  Added BOQ" |
| 14 | Terms & Conditions | Add TnC → type → Done → Update (button then reads "Edit TnC") | TERMS & CONDITIONS · "Terms & Conditions  Updated" |
| 15 | Share | Share → QA person or team → Viewer → Done (no Update) | "changed who can access this template", SHARING · "<person>  No access → Viewer" |
| 16 | Ranking Criteria | Ranking Criteria → If On Line Item (or If On Lot) → column → Update | SETTINGS row for If On Line Item / If On Lot |
| 17 | Template setting | Configurations → Template configurations → the template → switch (or tag list "+ Add") | "<user> changed <setting>", TEMPLATE SETTINGS · "<setting>  No → Yes" (no Restore button on these entries) |
| 18 | RFP question | Templates → the RFP → Edit → Add New Question → Your Question, Field Type, Required → Save → Save ("RFP Template updated successfully") | QUESTIONS · "Question added  <Section> › <Question> (<type>)" |
| 19 | RFP section | Edit → New Section → Section Name, Section Type → Add → Save; rename with the section pencil ("Edit Section Name") | SECTIONS · "Section added  <name>" / "<name> · Section Name  old → new" |
| 20 | Template Studio field | Template Studio (Manage Templates) → pencil on the form → ADD FIELD → type → Field label → Update ("Template updated successfully") | QUESTIONS · "Question added  Section 1 › <label> (<type>)" |
| 21 | Restore (super admin / Procol staff only) | History → the entry → Restore to this version → read the pop-up → Restore | toast "Template restored. History will update shortly."; entry "restored this template to its version from <date, time>" |
| 22 | Delete a template | Templates list → bin icon → "Are you sure you want to delete this Template?" → Yes → "Template Deleted Successfully" | the template's history can no longer be opened; it is gone from Events → Create → Templates |

## How to read History in a run
- Button "History" → drawer "Template history". Filters: Anyone, All sections, All events, From ~ To, "Clear filters".
- Days are headers (TODAY, YESTERDAY, "01 DECEMBER 2026"); newest entry first.
- Each entry: heading "<user> <did what>" + time, then rows grouped under section names in capitals, each row
  "<Column> · <Setting>  old → new" (old struck through, new highlighted).
- Messages to recognise: "No changes recorded yet. History starts from the release of this feature." (nothing yet),
  "No changes match these filters.", "The template already matches this version.", "This template changed after the
  preview. Load the preview again."

## Known defects (do not treat as expected; from the 4 Dec bug list TAT-007…013)
A run that checks History rows should fail, not pass, when it sees: no Dashboard / API source tag; column codes such as
`total_amount` or `qa_formula_custom` instead of names; a formula shown as `price*2` instead of `{Price}*2`; "Not set" as
the old value where the screen showed a value; a Global Sheet rename shown as removed + added; Increase auction time in
seconds (2700) instead of minutes; an RFP question's file gone after a later Save ("Upload File <file> → Not set").
Also: dropdown option edits leave no History entry; restore keeps a ticked BOQ; Share's Editor level is refused.
Full list with screenshots: `procol/test-cases/template-audit-trail-run/Template_Audit_Trail_Run_4Dec.xlsx`, tab Bugs.
