# Screen: product-add (/products/add)

Captured 2026-12-02 on company 47053. 18 controls, 18 with a known effect, 0 test cases written from it.

## How to reach the product-add screen

Plan steps: go_to {"screen":"path","path":"/products"} → go_to {"screen":"path","path":"/products/add"}. Path: `/products/add`.

## What each control on product-add does

- **Ask Clara** (button): Opens the Clara assistant. Affects: Nothing in the product record.. Leads to: Clara assistant drawer or dialog. Check: Click Ask Clara and verify that the Clara assistant opens.
- **Add Attachments** (button): Opens a control for selecting and uploading product attachments. Affects: Adds attachment files to the product being created.. Leads to: Attachment picker or upload drawer. Check: Click Add Attachments and verify that an attachment selection control appears.
- **create** (button): Validates the entered product details and attempts to create the product. Affects: Creates the product record when required fields are valid, or prevents creation when validation fails.. Leads to: The created product screen or the same form with validation errors. Check: Enter valid required values, click create, and verify that the product is created.
- **Products** (link): Navigates to the Products area. Affects: Nothing in the product form or product record.. Leads to: Products screen. Check: Click Products and verify that the Products screen opens.
- **Image** (field): Accepts or selects an image for the product. Affects: Sets the product image in the product form.. Leads to: Stays here. Check: Select an image and verify that it appears in the Image field or preview.
- **SAP Material Description** (field): Accepts the required SAP material description. Affects: Sets the SAP Material Description on the product draft and is required for creation.. Leads to: Stays here. Check: Enter text and verify that the SAP Material Description field contains it.
- **Long Description** (field): Accepts the required long description. Affects: Sets the Long Description on the product draft and is required for creation.. Leads to: Stays here. Check: Enter text and verify that the Long Description field contains it.
- **HSN/SAC Code** (field): Accepts the required HSN/SAC code. Affects: Sets the HSN/SAC Code on the product draft and is required for creation.. Leads to: Stays here. Check: Enter a code and verify that the HSN/SAC Code field contains it.
- **Material Code** (field, disabled): Shows a disabled Material Code field that cannot be edited. Affects: Nothing while the field is disabled.. Leads to: Stays here. Check: Attempt to edit Material Code and verify that its value cannot be changed.
- **UOM** (select): Opens a list from which the required unit of measure can be selected. Affects: Sets the UOM on the product draft and is required for creation.. Leads to: Stays here. Check: Open UOM, select an option, and verify that the selected value is displayed.
- **Plant Location** (select): Opens a list from which the required plant location can be selected. Affects: Sets the Plant Location on the product draft and is required for creation.. Leads to: Stays here. Check: Open Plant Location, select an option, and verify that the selected value is displayed.
- **Activity** (select): Opens a list for selecting an activity. Affects: Sets the Activity on the product draft when a value is selected.. Leads to: Stays here. Check: Open Activity, select an option, and verify that the selected value is displayed.
- **Storage Location** (select, disabled): Shows a disabled required Storage Location selector that cannot currently be used. Affects: No Storage Location value can be changed while the selector is disabled.. Leads to: Stays here. Check: Attempt to open Storage Location and verify that the disabled selector does not open.
- **Profit Center** (select, disabled): Shows a disabled required Profit Center selector that cannot currently be used. Affects: No Profit Center value can be changed while the selector is disabled.. Leads to: Stays here. Check: Attempt to open Profit Center and verify that the disabled selector does not open.
- **Material Tax Classification** (select): Opens a list for selecting the required material tax classification. Affects: Sets the Material Tax Classification on the product draft and is required for creation.. Leads to: Stays here. Check: Open Material Tax Classification, select an option, and verify that the selected value is displayed.
- **Material Type** (select): Opens a list for selecting a material type. Affects: Sets the Material Type on the product draft when a value is selected.. Leads to: Stays here. Check: Open Material Type, select an option, and verify that the selected value is displayed.
- **HSN Code Suggestion** (select): Opens a list for selecting an HSN code suggestion. Affects: Sets the HSN Code Suggestion on the product draft when a value is selected.. Leads to: Stays here. Check: Open HSN Code Suggestion, select an option, and verify that the selected value is displayed.
- **Allowed for Direct PO** (select): Opens a list for selecting whether the product is allowed for direct purchase orders. Affects: Sets the product's Allowed for Direct PO value, which may control whether it can be used in a direct PO flow.. Leads to: Stays here. Check: Open Allowed for Direct PO, select an option, and verify that the selected value is displayed.

## Test cases written from the product-add screen
