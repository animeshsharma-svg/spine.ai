# Vendor onboarding — format rules (a field's format that depends on another answer)

Written by hand from the run of 10–11 Dec 2026 on the rfx-qa sandbox, company Amity University, as Procol Support
(71 cases RGX-*, backend #18769 copied to the sandbox by #18917, vendor screen #1431, Template Studio #6460). Not generated.

## What it is
- A **format rule** makes a field follow a pattern only while another answer holds, e.g. "When Country is India,
  PAN Details must look like ABCDE1234F, else show 'Enter a valid PAN'". With Country Nepal another pattern can apply,
  with Country USA none.
- It sits next to the older rule effects (Show, Hide, Make required, Make optional) — same rule, one more effect.
- A field can also have its **own format** (set on the field itself, no condition). That one is checked only by the
  vendor screen, never by the server (open question).

## How to make PAN format depend on Country (Template Studio)
1. Template Studio → the Vendor Onboarding Form template → **Logic** → **Add rule**.
2. Condition: **Country is India** (pick the option; the rule stores the option itself, not the typed name).
3. **Add effect** → **Set format (regex)** → field **PAN Details** → a pattern box and a message box appear.
   - Pattern e.g. `^[A-Z]{5}[0-9]{4}[A-Z]$`; message e.g. "Enter a valid PAN" (optional — empty shows "Invalid Format").
   - A wrong pattern shows "Not a valid regular expression." at once; an effect with no pattern is not saved
     ("Add a pattern — an effect without one is not saved.").
4. Add a second rule for Nepal with its own pattern if needed. **Update** saves; reopening shows the same rules.
5. Template Studio **Preview** shows the message under the field as you type.

## The company setting
- **"Enable Conditional Regex In Vendor Onboarding"**, per company, default Off. It is **hidden**: a super admin
  cannot see or switch it on the settings screen — only the Procol team / backend dev can (ask Shrish).
- It decides only the **server** check. The vendor screen's own check is not tied to it.
- Find out its state by behaviour: save a wrong PAN under India — refused with "PAN Details: Enter a valid PAN" ⇒ On.

## What the vendor sees (vendor portal, onboarding form)
- A wrong value gets a **red ⊗ mark** at once; hovering shows the rule's message ("Enter a valid PAN"), or
  "Invalid Format" when the rule has none. A right value gets a green tick. Changing Country swaps the format at once.
- Each change is **saved by itself**. With the setting On the server refuses a wrong value: a red message at the top
  "PAN Details: Enter a valid PAN" (or "IFSC Code does not match the required format" when the rule has no message)
  and the old value is kept; right values in the same save are kept.
- **Submit**: the server refuses a wrong value ("PAN Details: Enter a valid PAN") and an empty field under an
  active rule ("Please fill 'PAN Details'"). The vendor screen does NOT stop Submit for a new vendor (bug RGX-B01).
- Not checked: hidden fields, empty optional fields (on save), buyer-filled fields on the vendor form, repeatable
  boxes left empty. Each filled box of a repeatable field (Account Number + "Add more response") is checked alone.
- Condition text is matched whatever the letters' case on the server ("india" = "India"); the vendor screen then
  shows no hint (open question 9).

## Buyer form (Send For Approval → Buyer Added Attributes)
- The buyer form's rules are read live from its template; the server refuses "Vendor Code: Vendor code is V and 5
  digits" and an empty field ("Please fill 'Vendor Code'"), so Next does not pass.
- The buyer form template has **no Logic tab** — its rules can only be added by the API.
- A dropdown on the buyer form comes from a data source and is stored by its **code** (Country India = "1"), so a
  rule written as "India" never applies (bug RGX-B04).
- Making a new buyer form template makes it the company's active one until it is deleted.

## Traps for testers
- **Rules are copied into the vendor's form at Start Onboarding.** A rule added or fixed later never reaches a vendor
  already in onboarding — start a NEW QA vendor after every rule change.
- Template Studio has no Copy action, no switch to make a field repeatable, no Logic on the buyer form.
- Only "Vendor Onboarding Form" templates have Logic; event (RFI / RFQ) templates cannot carry a format rule, and the
  server check runs only on onboarding forms and buyer forms.
- After approval the vendor's form is read-only; the vendor screen's Edit for onboarded vendors is switched off in
  this build, so "update details with a wrong PAN" cannot be tested yet.
- The buyer's onboarding page has only Send For Approval and Reject — no "send back for changes".
- On the sandbox, the Invite Vendor drawer cannot invite a @example.com address (the email check is blocked);
  invite QA vendors another way.

## Bugs found (11 Dec 2026)
| Bug | Priority | In one line |
|---|---|---|
| RGX-B01 | P1 | A new vendor's Submit is not stopped by a wrong format; it says "Response submitted successfully" and sends the old saved value |
| RGX-B02 | P2 | PAN with a space before/after shows a green tick, but the save is refused with "PAN Details: Enter a valid PAN" |
| RGX-B03 | P2 | When a second rule on the same field stops holding, the screen drops the format of the rule that still holds |
| RGX-B04 | P2 | Buyer-form rule "When Country is India" never applies — Country is stored by its code |
| RGX-B05 | P2 | After a refused save the bottom bar still says "Your changes have been saved as draft" |
| RGX-B06 | P2 | Long text fields (Remarks) show no format mark or hint on the vendor form |

## Not run (needed someone else)
- Setting Off (RGX-OFF-001/002) — needs the Procol team to switch it Off for a while, with the tester's yes.
- Another company with the setting Off (RGX-OFF-003); an RFI with a formatted field (RGX-OTH-001/002).
- A broken pattern / a slow pattern on the server (RGX-SRV-006/008) — needs the backend dev to save such a rule.
