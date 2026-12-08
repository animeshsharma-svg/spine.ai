/**
 * QA VENDORS ONLY — the controls a QA-only run never presses (Animesh, 3 Dec 2026: "A case that says to press
 * 'Invite Vendor' (all suggested) is Blocked with that cause. Don't press it.").
 *
 *   npx tsx src/plan/qaOnlySelftest.ts
 */
import { INVITE_ALL } from "./runPlan.js";

const never = ["Invite Vendor", "Invite Vendors", " Invite Vendor ", "Invite all", "Invite 12 more participants", "invite 1 more participant"];
const fine = ["Invite", "Invited vendors (3)", "Re-invite vendor", "Reinvite vendor", "Add vendor", "Search vendors to invite"];
let bad = 0;
for (const t of never) if (!INVITE_ALL.test(t)) { bad++; console.log(`✗ "${t}" should never be pressed on a QA-only run`); }
for (const t of fine) if (INVITE_ALL.test(t)) { bad++; console.log(`✗ "${t}" is not an invite-everyone control`); }
console.log(bad ? `${bad} check(s) failed` : `${never.length + fine.length}/${never.length + fine.length} QA-only checks behave as intended`);
process.exit(bad ? 1 : 0);
