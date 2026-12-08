# Signing in — sessions, login codes, the console, the two apps

Never print, log, screenshot or commit a code, token, phone or password. Never type a shared or colleague's code:
the tester signs in on the pane once and spine reuses that live session.

### Signed in as the company's automation buyer
When a case needs it    every buyer-side case ("log in as the buyer (event owner)")
Read first              `qa-workspaces.json` `buyerUserId` for the company; the saved session in `procol-ui-tests/.auth/` (git-ignored); the company's newest DB session
Where it lives          session files in `procol-ui-tests/.auth/`; the user id in `qa-workspaces.json`
How to do it            `resolveCompanyLogin(companyId, preferUserId)` picks, in order: the plan's `buyerUserId` → the automation buyer → the newest session (last resort — dangerous: it may be a colleague). Browser runs then sign in on screen (`signInUser` → saved session, else the login screen with the UAT code the backend accepts)
Needs a yes?            none for an approved company's buyer; a company with no `buyerUserId` → ask which user before running
Put back                nothing
Traps                   without `buyerUserId` spine signs in as whoever has the newest console session (a real colleague); GMMCO's Support login 20030 is sometimes used by a real person at the same time → "Authentication failed" mid-run
Code                    `procol-ui-tests/src/db/multiClient.ts` (`resolveCompanyLogin`); `procol-ui-tests/src/db/dbLogin.ts` (`signInUser`, `loginAsCompany`); `procol test/src/auth/login.ts` (`authenticate`)

### The UAT login code
When a case needs it    any sign-in on UAT (buyer, QA user, vendor)
Read first              the login's company and whether it is verified, signup-pending, or a vendor
Where it lives          `master_configurations` key `uat_login_otp` per verified company (read-only SELECT)
How to do it            the rule: a verified company has its own code; a vendor signs in with the code of any buyer it is mapped to; a signup-pending user with the inviter's; none → the master code. `loginOtpCandidates` resolves it (the tenant company's code first, at most four tries). The sign-in page now opens on an Email box — press "Continue with Mobile Number" first
Needs a yes?            none (codes are read, never printed)
Put back                nothing
Traps                   more than ~20 logins a minute on one phone bans it for an hour (answered as 404) — sign in once per person per run and reuse; code 705 = right code, Terms of Use not accepted → auto-accept ONLY for `qa_…@example.com` users; email codes are refused for console/buyer users (code 5); a QA user whose company link is still inactive gets "Invalid OTP" (PROCOL DEMO QA users 28397–28400, 3 Dec)
Code                    `procol test/src/auth/uatOtp.ts` (`loginOtpCandidates`, `resolveUatOtps`); `procol test/src/auth/login.ts` (705 auto-accept for QA users); "Continue with Mobile Number": none yet in this repo's `procol-ui-tests/src/pages/LoginPage.ts`

### A QA user signed in (act_as)
When a case needs it    "as the approver", "as Buyer 2", "log in as the requester", any step naming another person
Read first              the identity vault (`prototype/data/qa-identities.json`): the person's userId and status; their saved console session
Where it lives          the vault + a browser context of their own
How to do it            `act_as` (one browser context per person, opened only when a step names them; their saved session, else the login screen with their UAT code). Each QA user needs one authenticated call first with app_version 9.4.x (`ipa-setup.ts signin` / `qa-users.ts signin`)
Needs a yes?            none for an existing QA identity; creating one → `users-roles.md`
Put back                close the context; the session file stays for reuse
Traps                   a `publish` step hangs for an act_as user — click Publish, expect "Starts on", click within the dialog; one sign-in per person per run
Code                    `src/checks/qaIdentities.ts` (`identityFor`), `planner.ts` (act_as step), `procol-ui-tests/src/db/dbLogin.ts` (`signInUser`); `prototype/scripts/qa-users.ts signin`, `prototype/scripts/ipa-setup.ts signin`

### The client-side console as a mapped user
When a case needs it    a console-only screen for an ordinary mapped login (M3M support 20454)
Read first              is the login a real CSM (support-company account) or an ordinary mapped user?
Where it lives          four localStorage keys in the console tab
How to do it            `procol_access_token` (base64 "key:secret:token"), `procol_user_profile` (from `/v1/dashboard_configuration`), `procol_login_validity`, and `procol_support_dashboard_company` ONLY for a real CSM (`openConsoleAs(page, companyId, userId)`: plain mode vs support-company mode)
Needs a yes?            none for an approved company's login
Put back                close the tab
Traps                   setting the support-company key for an ordinary mapped user puts every call into support-company mode → 101 "You are not allowed to perform this action" on Save / Publish / End Submission (M3M, 1 Dec)
Code                    `consoleSession.ts openConsoleAs` (on demo since 8 Dec)

### A Procol staff console session
When a case needs it    a hidden setting, a template copy, Update PO Status, Manage Templates (→ `console.md`, `settings.md`)
Read first              is a staff session saved for this run (`procol-ui-tests/.auth/console.json`, git-ignored)?
Where it lives          a staff account (company 500 "Procol Traders", `is_procol_employee?`) signed in on `console.ag-ri.in`
How to do it            the tester signs in on the pane ONCE; spine reuses that tab's session; the company switch = localStorage `procol_support_dashboard_company` = the client's uuid
Needs a yes?            a Procol staff login the tester opens — spine never signs in as staff itself
Put back                switch the console company back; advise rotation of the session after the run
Traps                   never print the session; a colleague's staff session is theirs — use it only while they lend it
Code                    none yet (the staff-tab fetch is done by hand today)

### The vendor portal as a QA vendor
When a case needs it    "log in to the vendor portal as QA_Platform Vendor 1", any vendor-side step
Read first              the QA vendor has a login (`matrixVendors.readVendorState`); which buyer's code it signs in with
Where it lives          `vendor-app.ag-ri.in`; the portal keeps its own key (localStorage `procol_web_token` + sessionStorage `lightspeed-token`)
How to do it            sign in on the portal with the vendor's email and the code of a buyer it is mapped to; desktop width
Needs a yes?            none for a QA vendor; never a real vendor
Put back                sign out / close the context
Traps                   a spine vendorClient session does not work in the portal; a vendor-app token gets 401 on `/orders` and that 401 kills the vendor session; narrow windows show "Download the Procol App"
Code                    `src/checks/actors.ts` (`vendorSessionFor`, `sendAsVendor`); `src/checks/matrixVendors.ts` (`vendorClient`); `serial-vendor.ts` (on demo since 8 Dec), `_sbx-login.ts` (on no branch yet)

### The right app for each call
When a case needs it    any API call a run makes (buyer, vendor, console)
Read first              `appOf(route)`: buyer console, vendor app or support console
Where it lives          the token of that app
How to do it            every sender goes through `appAccess.ts`; in-page calls use `Authorization: Bearer`, never `access-token`
Needs a yes?            none
Put back                nothing
Traps                   a buyer token on a vendor-only route — or a client-app token on a support-console-only route (`POST /templates/:id/duplicate`) — answers 401 AND signs that session out (json_helpers.rb)
Code                    `src/checks/appAccess.ts` (`appOf`, `appRefusal`)

### Reading Procol's database
When a case needs it    every read-back, every "already there?" check
Read first              VPN on (UAT / STAGING / QUALITY DBs need it since ~21 Oct)
Where it lives          the UAT replica, `DATABASE_URL` (from `procol-ui-tests/.env`)
How to do it            SELECT / WITH only (`companySettings.read`, `setupReadBack.read` refuse anything else)
Needs a yes?            none; writes never
Put back                nothing
Traps                   the replica stalls at times ("Connection terminated") → "no phone on record" false negatives: retry once, never loop; `created_at` is stored 5 h 30 min behind true UTC and the pg driver prints UTC — add 5:30 for IST
Code                    `src/checks/companySettings.ts` (`read`), `src/ui/setupReadBack.ts`
