# What Procol's code limits on what a person types

Read from Procol's own code (no model): the messages a person sees when a number, amount, date or text is outside what the code allows, the condition the server checks, and fixed limits on inputs. A case about a decimal, negative, zero, too-long or more-than-allowed value expects these exact words; where nothing is listed, the code has no limit of its own and the case records what happens.

## Admin & Configuration
- Create user form (shared part) — phone: "Please enter a valid phone number" (must be in the expected format)
- Team drawer (shared part) — categories: "Add atleast one category" (must be at least 1)
- Team drawer (shared part) — buyer hubs: "Add atleast one location" (must be at least 1)
- Entities screen — values: "Select at least one value" (must be at least 1)
- Login screen: "OTP must be exactly six characters long" (must be exactly 6 long)
- Manage configurations screen: "Please enter a valid number"
- Roles screen — enter role name: takes at most 100 characters
- Roles screen — description: takes at most 500 characters

## Analytics & Reporting
- the server refuses with "Awarded quantity cannot be negative for item '<encoded tp>' and vendor '<encoded vendor>' (row <r>)" when qty to f < 0
- the server refuses with "Awarded quantity <to f> exceeds requested <requested qty db> for item '<encoded tp>' (row <r>)" when qty to f > requested qty db

## Approval Engine
- the server refuses with "Start date is less than the current date" when start time to date < Date today
- the server refuses with "End date is less than the start date"
- the server refuses with "End date is less than the current date"
- the server refuses with "Expires in must be greater than 0" (approval flow step — expires in)
- Approvals screen: takes at least 0
- Create approval screen: takes at least 0

## Contract Module
- Create contracts screen — enter interest rate: takes at least 0
- Create contracts screen — enter price: takes at least 0
- Create contracts screen — enter gst: takes at least 0

## Intake Management
- the server refuses with "Budget exceeded"
- Rfi builder screen — mapping name: "Mapping name cannot be empty" (must be at least 1)

## Integration Hub
- the server refuses with "delay.<key> must be a non-negative integer" when not value is a? or value negative?
- the server refuses with "min_records must be a non-negative integer" when not parameters min records is a? and parameters min records >= 0
- the server refuses with "max_records must be a non-negative integer" when not parameters max records is a? and parameters max records >= 0

## Master Data Management
- the server refuses with "must be exactly <code length> characters for L<level> categories" when category code is given and category code length != code length
- the server refuses with "<header for key> must be at most <max len> characters" when max len and value length > max len
- the server refuses with "Name is too long (maximum is 30 characters)" (unit — name)
- the server refuses with "Symbol is too long (maximum is 30 characters)" (unit — symbol)
- the server refuses with "Conversion factor must be greater than 0" (unit — conversion factor)
- Unit picker (shared part) — symbol: "Invalid input" (must be in the expected format)

## Other
- the server refuses with "Allocated budget (<allocated budget>) exceeds available budget (<available budget>) for WBS element <wbs element>"
- the server refuses with "must be negative for a reversal" when not amount negative?
- the server refuses with "Max must be greater than Min" when max val < min val
- the server refuses with "Line <value>: consumed (<new consumed>) exceeds max (<max>)" when new consumed > max
- the server refuses with "Conversion factor must be greater than 0" when conversion factor <= 0
- the server refuses with "Minimum Price Limit Updated."
- the server refuses with "Buyer has changed the minimum price limit to <price>. Quote your best price"
- the server refuses with "Buyer has changed the minimum bid quantity to <quantity>. Quote your best price"
- the server refuses with "Minimum Quantity Updated"
- the server refuses with "The minimum quantity for <title ref> has been updated. Click here to view."
- the server refuses with "Rate must be greater than or equal to 0" (ldc certificate — rate)
- the server refuses with "Rate must be less than or equal to 100" (ldc certificate — rate)
- the server refuses with "Limit amount must be greater than 0" (ldc certificate — limit amount)
- the server refuses with "Consumed amount must be greater than or equal to 0" (ldc certificate — consumed amount)
- the server refuses with "Price must be greater than 0" (purchase price record — price)
- the server refuses with "Attachments is too short (minimum is 0 characters)" (remark — attachments)
- the server refuses with "Attachments is too long (maximum is MAX ATTACHMENTS characters)" (remark — attachments)
- the server refuses with "Position must be an integer" (rule — position)
- the server refuses with "Position must be greater than or equal to 0" (rule — position)
- Controls screen — reason: "Reason must be at least 3 characters long" (must be at least 3)
- Ldc certificates screen — rate: "LDC Rate must be between 0 and 100" (must be at least 0)
- Ldc certificates screen — rate: "LDC Rate must be between 0 and 100" (must be at most 100)
- Ldc certificates screen — limit amount: "Limit Amount must be greater than 0" (must be more than 0)
- Ldc certificates screen — rate: "LDC Rate must be between 0 and 100"
- Ldc certificates screen — limit amount: "Limit Amount must be greater than 0"
- Data grid (shared part): takes at least 0
- Data grid (shared part): takes at least 1
- Savings drawer (shared part): takes at least 0
- Ldc certificates screen: takes at least 0
- Ldc certificates screen: takes at most 100

## PO Management
- Po form page screen: takes at least 0

## Purchase Requisition
- the server refuses with "Consumption <quantity> exceeds remaining <remaining>" when quantity > remaining
- Purchase requisition screen: takes at least 0.1
- Reorder details screen: takes at least 0

## RFP / Technical
- the server refuses with "Invoice quantity exceeds available quantity"

## Reverse Auction
- the server refuses with "Schedule Time must be greater than Current Time"
- the server refuses with "Delivery Time must be greater than scheduled time"
- Order details screen: "New time cannot be less than existing <time type label>"
- Order details screen: "New time cannot be less than the current time"
- Order details screen — 60: takes at least 0

## Sourcing Events (RFX)
- the server refuses with "You can attach a maximum of <Remark MAX ATTACHMENTS> files. Please remove some attachments and try again." when attachments size > Remark MAX ATTACHMENTS
- the server refuses with "Price Cap should be greater than or equal to <display price> for <name>"
- the server refuses with "Floor Price should be less than or equal to <display price> for <name>"
- the server refuses with "Admin Cost should be less than the Admin Cost Cap"
- the server refuses with "Price should be greater than or equal to RFQ Price"
- the server refuses with "<english auction widget name> should be less than <default currency symbol> <ceil price>/<unit value>"
- the server refuses with "<target column for ceil and floor price> should be less than <default currency symbol> <ceil price>/<unit value>"
- the server refuses with "Quantity should be greater than <floor quantity> <unit value>"
- the server refuses with "Rate cannot be greater than MRP"
- the server refuses with "<english auction widget name> should be greater than <default currency symbol> <floor price>/<unit value>"
- the server refuses with "<target column for ceil and floor price> should be greater than <default currency symbol> <floor price>/<unit value>"
- the server refuses with "Price should be less than or equal to <default currency symbol> <freight charges>/<unit value>"
- the server refuses with "Quantity must be greater than or equal to <creator quantity>"
- the server refuses with "Quantity must be less than or equal to <creator quantity>"
- the server refuses with "<target widget name> should be less than <validation widget name>"
- the server refuses with "<label> must be at most <max> characters" when not config dropdown?
- the server refuses with "Quantity for price <price> has exceeded the threshold quantity, booked % = <booked quantity>"
- the server refuses with "Bid price of <vendor> for <line> exceeds the budget tolerance limit"
- Event creation screen: "Please enter a valid number"
- Order details screen: "Gross total can't be 0, please check your entries."
- Project creation screen: "Start time cannot be less than the current time"
- Project creation screen: "Start time should be less than end time"
- Project creation screen: "End time cannot be less than the current time"
- Sheet (shared part): takes at least 0
- Sheet (shared part): takes at most 100
- Create order screen: takes at least 0.00000001
- Create order screen: takes at least 0.01
- Create order screen: takes at least 0
- Order details screen: takes at most 500 characters
- Order details screen: takes at least 0
- Order details screen — otp: takes at most 6 characters
- Project creation screen: takes at least 1
- Project creation screen: takes at most 999
- Project creation screen — enter reason for withdrawal: takes at most 500 characters

## Vendor Management
- the server refuses with "Amount must be greater than or equal to 0.0" (vendor payment — amount)
- Vendor details screen: "Please enter a valid phone number" (must be in the expected format)
- Vendors screen — email: "Please enter a valid email, e.g. name@company.com" (must be in the expected format)
- Vendor bulk upload screen: "File size exceeds <max mb>mb Limit"
