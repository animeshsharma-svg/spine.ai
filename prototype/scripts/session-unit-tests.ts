/** The guided session's store and step machine — `npx tsx scripts/session-unit-tests.ts` */
import { test } from "node:test";
process.env.SPINE_FACTS_FILE = `${process.env.TMPDIR ?? "/tmp"}/spine-unit-facts-${process.pid}.json`; // nor do the tests' taps on "Product questions"
process.env.SPINE_ANSWERS_FILE = `${process.env.TMPDIR ?? "/tmp"}/spine-unit-answers-${process.pid}.json`; // answers given by the tests never reach the real store
import assert from "node:assert/strict";
import { advance, createSession, deleteSession, listSessions, loadSession, reopen, STEPS } from "../src/session/store.js";
import { describeUrl } from "../src/session/environment.js";

test("a new session starts on environment and is listed", () => {
  const s = createSession("unit");
  assert.equal(s.step, "environment");
  assert.ok(listSessions().some((x) => x.id === s.id));
  assert.equal(loadSession(s.id)?.name, "unit");
  deleteSession(s.id);
  assert.equal(loadSession(s.id), null);
});
test("advance never skips a step and never goes backwards", () => {
  const s = createSession("unit");
  advance(s, "environment");
  assert.equal(s.step, "requirement");
  advance(s, "environment");
  assert.equal(s.step, "requirement");
  advance(s, "cases");
  assert.equal(s.step, "review");
  deleteSession(s.id);
});
test("reopen marks the later answered steps stale, and answering again clears it", () => {
  const s = createSession("unit");
  advance(s, "environment"); advance(s, "requirement");
  reopen(s, "environment");
  assert.equal(s.step, "environment");
  assert.deepEqual(s.stale, ["requirement", "sanity"]);
  // answering the environment again does not re-answer the requirement: it stays stale until it is redone
  advance(s, "environment");
  assert.deepEqual(s.stale, ["requirement", "sanity"]);
  advance(s, "requirement");
  assert.deepEqual(s.stale, ["sanity"]);
  deleteSession(s.id);
});
test("describeUrl reads the host", () => {
  assert.equal((describeUrl("cpanel.ag-ri.in") as any).kind, "uat");
  assert.equal((describeUrl("https://quotes.ag-ri.in/x") as any).kind, "uat");
  assert.equal((describeUrl("https://procol-sandbox-demo-proco-internal-demo.ag-ri.in") as any).kind, "token");
  assert.equal((describeUrl("https://example.org") as any).kind, "custom");
  assert.equal((describeUrl("not a url at all") as any).ok, false);
  assert.equal(STEPS.length, 6);
});

import { flowsAsCases } from "../src/session/sanity.js";
import { KINDS, KIND_BASIS } from "../src/session/generation.js";
const card: any = {
  version: 1, at: "", title: "T", summary: "", module: "RFQ", features: [{ id: "F1", name: "Create", what: "" }], roles: [], states: [], data: [], outOfScope: [], assumptions: [], questions: [], grounding: { settings: [], off: [], defects: [], existing: 0, figmaLabels: 0 }, notes: [],
  flows: [
    { id: "FL1", name: "Create RFQ", feature: "F1", role: "Buyer", layer: "browser", preconditions: ["The buyer is on Events."], steps: ["Select Create Event.", "Keep RFQ on the single-stage screen.", "Invite one vendor by name."], endState: "A configured RFQ" },
    { id: "FL2", name: "Publish", feature: "F1", role: "Buyer", layer: "browser", preconditions: ["The buyer has configured a single-stage RFQ.", "The event has not yet been published."], steps: ["Set the schedule.", "Publish the event."], endState: "Live" },
    { id: "FL3", name: "Bid", feature: "F2", role: "Vendor user", layer: "browser", preconditions: ["The RFQ is live."], steps: ["Open the event.", "Place a bid."], endState: "A bid" },
  ],
  rules: [{ id: "R1", text: "When counter_offer_modification_enabled is off the action is hidden", kind: "setting", source: "x", settingKey: "counter_offer_modification_enabled", settingNow: false, feature: "F1" }],
};
const session: any = { id: "s-test1", env: { kind: "uat", companyId: 1, snapshot: { settings: { key: { lock_vendors_addition_in_event_creation: true, default_event_type: "rfi", counter_offer_modification_enabled: false } } } } };
test("a flow that starts from the unpublished event an earlier flow builds runs chained after it", () => {
  const cases = flowsAsCases(session, card);
  assert.equal(cases.length, 3);
  assert.deepEqual(cases[1].steps, [...card.flows[0].steps, ...card.flows[1].steps]);
  assert.equal(cases[1].preconditions, `This flow is part of "T". The buyer is on Events.`); // the PRD's title travels with every flow case (17 Nov)
  assert.deepEqual(cases[2].steps, card.flows[2].steps);
  assert.equal(cases[2].portal, "Supplier portal");
});
test("the settings a flow needs come from the environment snapshot and the PRD's rules", () => {
  const cases = flowsAsCases(session, card);
  assert.match(cases[0].configs ?? "", /lock_vendors_addition_in_event_creation = Off/);
  assert.match(cases[0].configs ?? "", /default_event_type = rfq/);
  assert.match(cases[0].configs ?? "", /counter_offer_modification_enabled = On/);
  assert.equal(cases[2].configs, "None");
});
test("every kind has a basis sentence", () => {
  for (const k of KINDS) assert.ok(KIND_BASIS[k].length > 40, k);
});

// ── the platform asks on screen (session/questions.ts) ──────────────────────────────────────────
import { answerQuestion as answerOnScreen, askAndWait, askLater, onAnswer, openQuestions, questionsOf, subscribe } from "../src/session/questions.js";

test("askLater saves the question, streams it once, and the answer runs the source's applier", () => {
  const s = createSession("unit-q");
  const seen: string[] = [];
  const unsub = subscribe(s.id, (e) => seen.push(e.type));
  onAnswer("cases", (_s, q) => `applied ${q.answer}`);
  const q = askLater(s, { step: "cases", source: "cases", kind: "text", text: "What should happen?", ref: { caseId: "GEN-001" } });
  askLater(s, { step: "cases", source: "cases", kind: "text", text: "What should happen?", ref: { caseId: "GEN-001" } }); // the same ask is not stacked
  assert.equal(questionsOf(s).length, 1);
  assert.equal(openQuestions(s).length, 1);
  assert.equal(q.blocking, false);
  const r = answerOnScreen(s, q.qid, "it is refused");
  assert.equal(r.ok, true);
  assert.equal(r.question?.outcome, "applied it is refused");
  assert.equal(openQuestions(s).length, 0);
  assert.deepEqual(seen, ["ask", "answered"]);
  assert.equal(answerOnScreen(s, q.qid, "again").ok, false, "answering twice is refused in words");
  unsub();
  deleteSession(s.id);
});
test("askAndWait resolves with the answer, and with the suggestion when the deadline passes", async () => {
  const s = createSession("unit-q2");
  const p = askAndWait(s, { step: "run", source: "run", kind: "one", text: "Run anyway?", options: [{ value: "out", label: "Leave them out" }, { value: "anyway", label: "Run anyway" }], suggested: "out" }, 60_000);
  const q = openQuestions(s)[0];
  assert.ok(q.deadlineAt && q.ifNoAnswer?.includes("Leave them out"));
  answerOnScreen(s, q.qid, "anyway");
  const a = await p;
  assert.equal(a.answer, "anyway");
  assert.equal(a.how, "answered");
  const p2 = askAndWait(s, { step: "run", source: "run", kind: "one", text: "Stop?", suggested: "out" }, 30);
  const d = await p2;
  assert.equal(d.how, "deadline");
  assert.equal(d.answer, "out");
  assert.equal(questionsOf(s).find((x) => x.text === "Stop?")?.closed, "deadline");
  deleteSession(s.id);
});

test("generation swaps product / template / vendor names the PRD never gives (19 Nov)", async () => {
  const { scrubInventedNames } = await import("../src/session/generation.js");
  assert.equal(scrubInventedNames("Line item: QA test line item; template: QA RFQ Template; vendor: QA_Platform Vendor A", "a prd"), "Line item: the test product; template: the first pricing template; vendor: Vendor A");
  assert.equal(scrubInventedNames("Vendor: QA_Platform Vendor 1 1790820862139", ""), "Vendor: QA_Platform Vendor 1 1790820862139");
  assert.equal(scrubInventedNames("product QA Test Bolt", "the prd names qa test bolt"), "product QA Test Bolt");
});

test("every invite case is written both ways: by name and with Invite Vendor (20 Nov)", async () => {
  const { pairInviteCases, vendorsNeeded } = await import("../src/session/generation.js");
  const base = { id: "", module: "RFQ", scenario: "", role: "Buyer", portal: "Buyer portal", preconditions: "-", configs: "None", testData: "-", priority: "P1", testType: "Happy path", why: "FL1.", source: "FL1", kind: "happy" as const, layer: "ui" as const };
  const bidCase = { ...base, title: "Buyer enters a surrogate bid", steps: ["Create an RFQ with the test product.", "Invite Vendor A to the event.", "Publish.", "Add a surrogate bid of 100 for Vendor A."], expected: "Vendor A is the only invited vendor. Responses shows 1/1 and the price 100." };
  const noInvite = { ...base, title: "Publish without a vendor is refused", steps: ["Create an RFQ.", "Publish without inviting any vendor."], expected: "Publish is refused." };
  const out = pairInviteCases([bidCase, noInvite] as any);
  assert.equal(out.length, 3);
  const [named, all, plain] = out;
  assert.match(named.title, /\(vendors invited by name\)$/);
  assert.match(named.steps[1], /search for Vendor A and add it by name — do not press "Invite Vendor"/);
  assert.match(all.title, /\(Invite Vendor — all suggested vendors\)$/);
  assert.match(all.steps[1], /^Press "Invite Vendor".*Then search for Vendor A .* the bidding is done as Vendor A\.$/);
  assert.doesNotMatch(all.expected, /only invited vendor|1\/1/);
  assert.match(all.expected, /record (how many|N)/);
  assert.equal(plain.title, noInvite.title);
  assert.equal(vendorsNeeded({ title: "", preconditions: "", testData: "", steps: ["Invite two vendors."], expected: "Vendor B is L1." }), 2);
  assert.equal(pairInviteCases(out as any).length, 3, "already-paired cases are not paired again");
});
test("the planner presses Invite Vendor only for the case that says so (20 Nov)", async () => {
  const { lintPlan } = await import("../src/agents/planner.js");
  const p = () => ({ steps: [{ step: "open_create", args: { path: "single-stage" } }, { step: "invite_vendor", args: { vendors: ["Vendor A"], count: 1 } }] } as any);
  const all = lintPlan(p(), 'Press "Invite Vendor" to invite every vendor the product suggests. Then search for Vendor A and add it by name.');
  const inv = (r: any) => r.plan.steps.find((x: any) => x.step === "invite_vendor");
  assert.equal(inv(all).args.all, true);
  assert.deepEqual(inv(all).args.vendors, ["Vendor A"]);
  const named = lintPlan(p(), 'In Participants, search for Vendor A and add it by name — do not press "Invite Vendor".');
  assert.equal(inv(named).args.all, undefined);
});
test("the by-name half becomes invite_vendor with the names, never a do_on_screen goal (20 Nov, INV-001N)", async () => {
  const { lintPlan } = await import("../src/agents/planner.js");
  const r = lintPlan({ steps: [{ step: "open_create", args: { path: "single-stage" } }, { step: "set_title" }, { step: "do_on_screen", args: { goal: "In Participants, search for Vendor A and add it by name without pressing Invite Vendor; verify that exactly one vendor is selected" } }, { step: "expect_text", args: { text: "Vendor A" } }] } as any,
    'Create an RFQ (vendors invited by name). In Participants, search for Vendor A and add it by name — do not press "Invite Vendor". Vendor A is the one invited vendor.');
  const names = r.plan.steps.map((x: any) => x.step);
  assert.ok(!names.includes("do_on_screen"));
  const inv = r.plan.steps.find((x: any) => x.step === "invite_vendor") as any;
  assert.deepEqual(inv.args.vendors, ["Vendor A"]);
  assert.equal(inv.args.all, undefined);
  assert.ok(names.includes("expect_participant_count"));
});
test("a Fail is confirmed only by a second Fail on a different event (23 Nov plan)", async () => {
  const { repeatOf } = await import("../src/session/execution.js");
  const ev = (key: string) => ({ key, label: `project ${key}` });
  assert.equal(repeatOf([{ status: "Fail", runId: "r1", event: ev("A"), ownEvent: false }]).state, "once");
  assert.equal(repeatOf([{ status: "Fail", runId: "r1", event: ev("A"), ownEvent: false }, { status: "Fail", runId: "r2", event: ev("A"), ownEvent: false }]).state, "same event");
  assert.equal(repeatOf([{ status: "Fail", runId: "r1", event: ev("A"), ownEvent: false }, { status: "Pass", runId: "r2", event: ev("B"), ownEvent: false }, { status: "Fail", runId: "r3", event: ev("C"), ownEvent: false }]).state, "confirmed");
  // a case that creates its own event in the browser is on a new one every run, even when no project page was reached
  assert.equal(repeatOf([{ status: "Fail", runId: "r1", ownEvent: true }, { status: "Fail", runId: "r2", ownEvent: true }]).state, "confirmed");
});
test("a second Fail at a different step does not confirm the first (20 Nov, SSR-001)", async () => {
  const { repeatOf } = await import("../src/session/execution.js");
  assert.equal(repeatOf([{ status: "Fail", runId: "r1", ownEvent: true, at: "publish" }, { status: "Fail", runId: "r2", ownEvent: true, at: "expect_visible" }]).state, "once");
  assert.equal(repeatOf([{ status: "Fail", runId: "r1", ownEvent: true, at: "publish" }, { status: "Fail", runId: "r2", ownEvent: true, at: "publish" }]).state, "confirmed");
});
test("click Create Event + expect the create screen becomes open_create (20 Nov, SSR-011)", async () => {
  const { lintPlan } = await import("../src/agents/planner.js");
  const r = lintPlan({ steps: [{ step: "open_events_list" }, { step: "click", args: { role: "button", name: "Create Event" } }, { step: "expect_navigated", args: { screen: "create" } }, { step: "expect_visible", args: { text: "Event Type" } }] } as any, "Create Event opens the single-stage screen with the default event type");
  const names = r.plan.steps.map((x: any) => x.step);
  assert.ok(!names.includes("expect_navigated"));
  assert.deepEqual((r.plan.steps.find((x: any) => x.step === "open_create") as any)?.args, { path: "single-stage" });
});

// ── Home's guide (session/guide.ts, 24 Nov) ─────────────────────────────────────────────────────
test("a run's reason is said in a person's words: no step data, no code names, no shop talk", async () => {
  const { plainWhy } = await import("../src/session/guide.js");
  const CODE = /[{}]|_[a-z]|\b(locator|selector|HTTP|API|automation gap)\b|\d{4,}ms/;
  const said = [
    plainWhy("Couldn't tell", 'Step 4 (Check: table {"within":"Published Stages","rows":1} holds.) checked the screen after a part that was never done: do on screen (goal: Inspect Published Stages on the prepared event summary.). — no step for: Inspect Published Stages'),
    plainWhy("Couldn't tell", "The automation could not reach the control for step 8 (Choose a template.): clickFirst [open-templates]: no candidate was clickable within 10000ms. Last error: locator.click. The app refused nothing, so this is an automation gap, not a product bug."),
    plainWhy("Not run", 'Blocked: it needs default_company_tnc = true, and that setting cannot be switched on the test company (default_company_tnc is a hidden setting: only a Procol-employee account may change it (the app error 1103 "The Config type is not supported")).'),
    plainWhy("Fail", 'At step 5 the screen did not show what the case expects. Expected: value {"label":"Event Type","value":"rfi"} holds. What it showed instead: "Event Type" shows "(empty)"'),
    plainWhy("Not run", "The API test could not be written: The validation API endpoint is not provided."),
    plainWhy("Couldn't tell", "The run broke before it could finish: connect ENETUNREACH 35.200.252.20:5432 - Local (0.0.0.0:57647)."),
  ];
  for (const s of said) { assert.ok(s.length > 10 && s.length < 280, s); assert.ok(!CODE.test(s.replace(/“[^”]*”/g, "")), s); }
  assert.match(said[0], /^I don't know how to do this part yet: Inspect Published Stages/);
  assert.match(said[1], /^I got stuck at step 8: Choose a template\.$/);
  assert.match(said[2], /only a Procol employee can switch \(“Default company tnc”\)/);
  assert.equal(said[3], "At step 5 the screen did not show what the test case expects.");
  assert.match(said[5], /connection to the test site dropped/);
  assert.equal(plainWhy("Pass", "All 12 steps worked and every check on the screen held. Ran with default_event_type switched from \"rfi\" to \"rfq\"; switched back afterwards."), "All 12 steps worked.");
});
test("the runner's lines become the few plain things worth showing while a case runs", async () => {
  const { plainLine } = await import("../src/session/guide.js");
  assert.equal(plainLine("2/5 open_participants ✓ participants list open — 0 row(s) offer Add Bid on this page"), "Step 2 of 5 on the screen");
  assert.equal(plainLine("waiting for the bidding window to close — 2m 49s left"), "Waiting for bidding to close on the test event (about 3 min left)");
  assert.equal(plainLine(' ✓ [INV-COUNT] The stage\'s bid count matches the bids it lists — The count says 1'), "Checking the numbers on the test event");
  assert.equal(plainLine('Switching default_event_type from "rfi" to "rfq" for this case (the create screen must open with this type selected).'), "Switching a setting for this one (I put it back after)");
  assert.equal(plainLine('Switched default_event_type back to "rfi".'), "Putting a setting back");
  assert.equal(plainLine("Plan: 5 steps — open_prepared → open_participants"), "Working out the clicks");
  assert.equal(plainLine("something the reader does not need"), null);
});
test("the guide's view of a session is plain and says where it stands", async () => {
  const { guideView, DEPTH_KINDS, KIND_PLAIN } = await import("../src/session/guide.js");
  const { updateSession } = await import("../src/session/store.js");
  const s = createSession("unit guide");
  assert.equal(guideView(s).at, "where");
  updateSession(s, (f) => { f.env = { profileId: "env-x", url: "https://cpanel.ag-ri.in", companyId: 198678, companyName: "PROCOL DEMO", signIn: "console", kind: "uat", snapshot: { at: new Date().toISOString(), settings: { flags: 1, key: {} }, vendors: { count: 2, names: ["A", "B"] }, notes: [] } }; });
  assert.equal(guideView(s).at, "what");
  updateSession(s, (f) => {
    f.understanding = { version: 1, title: "Publish an RFQ", summary: "The buyer publishes.", module: "RFQ", features: [{ id: "F1", name: "Publish", what: "" }], roles: [], states: [], data: [], outOfScope: [], assumptions: [], notes: [],
      flows: [{ id: "FL1", name: "Publish the RFQ", feature: "F1", role: "Buyer", layer: "browser", preconditions: [], steps: ["Press Publish"], endState: "The event is Live" }, { id: "FL2", name: "Left out", feature: "F1", role: "Buyer", layer: "browser", preconditions: [], steps: ["x"], endState: "", skip: true }],
      rules: [{ id: "R1", text: "With lock_vendors_addition_in_event_creation on, the PRD says Publish is greyed out.", kind: "setting", source: "x" }], questions: [], grounding: { settings: [], off: [], defects: [], existing: 0, figmaLabels: 0 } } as any;
  });
  const v = guideView(s);
  assert.equal(v.at, "plan");
  assert.deepEqual(v.plan!.modules[0].flows.map((f) => f.on), [true, false]);
  assert.ok(!/_|PRD/.test(v.plan!.rules[0]), v.plan!.rules[0]);
  assert.equal(v.where!.company, "PROCOL DEMO");
  // every kind a depth writes has a plain name and says how it is made
  for (const k of DEPTH_KINDS.deep) assert.ok(KIND_PLAIN[k]?.label && KIND_PLAIN[k].how, k);
  deleteSession(s.id);
});
test("document and case text keeps the screens' words: a setting is named, the Responses tab stays", async () => {
  const { plain, soften } = await import("../src/session/guide.js");
  assert.equal(plain("The Counter offer action is hidden when counter_offer_modification_enabled is off."), "The Counter offer action is hidden when the setting “Counter offer modification enabled” is off.");
  assert.equal(plain('With the setting "lock_vendors_addition_in_event_creation" on, the PRD says Publish is greyed.'), "With the setting “Lock vendors addition in event creation” on, the document says Publish is greyed.");
  assert.equal(plain("Verify that Responses shows Vendor A's bid of 100"), "Verify that Responses shows Vendor A's bid of 100");
  assert.match(soften("The sanity run could not prove the flow; the automation has no QA test vendor."), /quick check .* I has? no test vendor|quick check/);
});
test("a flow on an unpublished event is chained from the nearest flow that creates it (24 Nov: publish after invite)", async () => {
  const { leadIn } = await import("../src/session/sanity.js");
  const fl = (id: string, name: string, steps: string[], pre: string[] = []) => ({ id, name, feature: "F1", role: "Buyer", layer: "browser" as const, preconditions: pre, steps, endState: "" });
  const flows = [
    fl("FL1", "Create the RFQ with one line item", ["Select Create Event.", "Add one line item."], ["The buyer is on Events."]),
    fl("FL2", "Invite the vendor", ["Select the vendor by name."], ["The buyer is creating the single-stage RFQ."]),
    fl("FL3", "Publish the scheduled RFQ", ["Set the schedule.", "Publish the RFQ."], ["Exactly one vendor is invited. The RFQ has not been published."]),
    fl("FL4", "Enter the vendor's surrogate bid", ["Open Participants."], ["The RFQ is Live."]),
  ];
  const l3 = leadIn({ flows }, flows[2], flows[2].preconditions.join(" "));
  assert.deepEqual(l3?.steps, ["Select Create Event.", "Add one line item.", "Select the vendor by name."]);
  assert.equal(l3?.from.id, "FL1");
  assert.deepEqual(leadIn({ flows }, flows[1], flows[1].preconditions.join(" "))?.steps, ["Select Create Event.", "Add one line item."]);
  assert.equal(leadIn({ flows }, flows[3], flows[3].preconditions.join(" ")), null); // a live event is built, not created on screen
  assert.equal(leadIn({ flows }, flows[0], flows[0].preconditions.join(" ")), null);
  // a flow that starts from "a surrogate bid has been entered" runs after the flow that enters it (the set-up cannot build one)
  const sur = [...flows.slice(0, 3), fl("FL4", "Enter the vendor's surrogate bid", ["Open Participants.", "Enter a surrogate bid of 100."], ["The RFQ is Live."]), fl("FL5", "View the bid and rank", ["Open Responses.", "Open Master QCS."], ["The buyer has entered a surrogate bid of 100 for the invited vendor."])];
  const l5 = leadIn({ flows: sur }, sur[4], sur[4].preconditions.join(" "));
  assert.deepEqual(l5?.flows.map((x) => x.id), ["FL4"]);
  assert.deepEqual(l5?.preconditions, ["The RFQ is Live."]);
  // "the buyer is configuring the RFQ" is an unpublished event too
  const cfg = [flows[0], fl("FL2", "Invite the vendor", ["Select the vendor by name."], ["The buyer is configuring the single-stage RFQ."]), flows[2]];
  assert.deepEqual(leadIn({ flows: cfg }, cfg[2], cfg[2].preconditions.join(" "))?.flows.map((x) => x.id), ["FL1", "FL2"]);
  // a flow about an event with no vendor, listed after the journey: the chain stops where the event is published, and leaves the invite out
  const none = fl("FL5", "Refuse publishing an RFQ with no participant", ["Open the RFQ draft", "Click Publish"], ["The RFQ draft has no participant."]);
  const all = [...flows, none];
  assert.deepEqual(leadIn({ flows: all }, none, none.preconditions.join(" "))?.flows.map((x) => x.id), ["FL1"]);
});
test("a saved draft is never published on a QA-only run, and every publish is checked against the records after", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../../procol-ui-tests/src/plan/runPlan.ts", import.meta.url), "utf8");
  assert.ok(/draftStageIds=\/\.test\(s\.page\.url\(\)\)/.test(src), "the hard stop on a reopened draft");
  assert.equal((src.match(/await auditPublishedAudience\(s\)/g) ?? []).length, 2, "both publish paths check the audience after");
});
test("a stored plan is reused only for the case it was compiled for (24 Nov: every session's SAN-001)", async () => {
  const src = (await import("node:fs")).readFileSync(new URL("../src/checks/sheetRunner.ts", import.meta.url), "utf8");
  assert.ok(/const saved = stored && planIsFor\(stored, c\)/.test(src));
  assert.ok(/if \(stored && planIsFor\(stored, c\)/.test(src));
});

// ── the platform's own testing skill (prompts/qa-method.md, prompts/knowledge, 26 Nov) ───────────
test("the method has its parts, and the feature notes are found by the words of the ask", async () => {
  const { method, knowledgeFor, knownTraps } = await import("../src/session/skill.js");
  for (const part of ["ask", "read", "write", "judge"] as const) assert.ok(method(part).length > 300, part);
  assert.match(method("ask"), /Where the feature is switched on/);
  assert.ok(!/<!--/.test(method("read")));
  const ipa = knowledgeFor("In-Principle Approval on an RFQ, and RFQ 2");
  assert.ok(ipa.some((k) => k.always), "the journey note always comes along");
  assert.ok(ipa.some((k) => k.name === "in-principle-approval" && k.setting));
  assert.ok(knownTraps(ipa).length >= 3);
  assert.deepEqual(knowledgeFor("a label on the profile page").filter((k) => !k.always), []);
  assert.ok(knowledgeFor("the vendor accepts the counter offer").some((k) => k.name === "counter-offer"));
});
test("an interview answer changes the plan: flows left out, a rule for the cases, the depth; a typed answer becomes a rule", async () => {
  const { updateSession } = await import("../src/session/store.js");
  const { askLater, answerQuestion, questionsOf } = await import("../src/session/questions.js");
  await import("../src/session/interview.js");
  const s = createSession("unit interview");
  updateSession(s, (f) => {
    f.understanding = { version: 1, title: "Counter offer", summary: "", module: "RFQ", features: [{ id: "F1", name: "Counter offer", what: "" }], roles: [], states: [], data: [], outOfScope: [], assumptions: [], notes: [], questions: [],
      flows: [{ id: "FL1", name: "Buyer sends", feature: "F1", role: "Buyer", layer: "browser", preconditions: [], steps: ["a"], endState: "" }, { id: "FL2", name: "Vendor accepts", feature: "F1", role: "Vendor", layer: "browser", preconditions: [], steps: ["b"], endState: "" }],
      rules: [], grounding: { settings: [], off: [], defects: [], existing: 0, figmaLabels: 0 } } as any;
  });
  const effects = { o1: {}, o2: { drops: ["FL2"], rule: "Vendor portal behaviour is outside this run.", depth: "quick" } };
  const q1 = askLater(s, { step: "requirement", source: "interview", kind: "one", text: "Both sides, or the buyer's only?", options: [{ value: "o1", label: "Both" }, { value: "o2", label: "Buyer's side only" }], suggested: "o1", ref: { effects: JSON.stringify(effects), round: "1" } });
  const r1 = answerQuestion(s, q1.qid, "o2");
  assert.match(r1.question!.outcome!, /left out “Vendor accepts”.*noted for the test cases.*quick depth/);
  const c1 = loadSession(s.id)!.understanding as any;
  assert.deepEqual(c1.flows.map((f: any) => !!f.skip), [false, true]);
  assert.equal(c1.rules.at(-1).text, "Vendor portal behaviour is outside this run.");
  assert.equal((loadSession(s.id) as any).guide.depth, "quick");
  assert.match(c1.said[0], /Buyer's side only/);
  const q2 = askLater(s, { step: "requirement", source: "interview", kind: "one", text: "Which total counts?", options: [{ value: "o1", label: "With tax" }, { value: "o2", label: "Without" }], suggested: "o1", ref: { effects: JSON.stringify({ o1: { rule: "The total with tax counts." }, o2: {} }), round: "1" } });
  answerQuestion(s, q2.qid, "The total before tax");
  assert.equal((loadSession(s.id)!.understanding as any).rules.at(-1).text, "Which total counts: The total before tax");
  // skipped → the suggested choice is applied
  const q3 = askLater(s, { step: "requirement", source: "interview", kind: "one", text: "Emails?", options: [{ value: "o1", label: "For a person" }, { value: "o2", label: "Leave out" }], suggested: "o1", ref: { effects: JSON.stringify({ o1: { rule: "Email checks are written for a person." }, o2: {} }), round: "1" } });
  const r3 = answerQuestion(s, q3.qid, undefined, true);
  assert.match(r3.question!.outcome!, /I went with “For a person”/);
  assert.equal(questionsOf(s).filter((q) => q.source === "interview" && !q.answer && !q.skipped).length, 0);
  deleteSession(s.id);
});
test("a case only a person can check is kept out of a run", async () => {
  const { FOR_A_PERSON } = await import("../src/session/execution.js");
  assert.ok(FOR_A_PERSON.test("For a person to check: an inbox for Vendor A is open."));
  assert.ok(!FOR_A_PERSON.test("The RFQ is Live. A person has quoted."));
});

// ── the same reason again and again (src/checks/runBlocks.ts + the sheet runner) ──────────────────────────────
const blockCase = (id: string, title = id, layer = "api") => ({ id, sheet: "unit", module: "m", scenario: "", title, role: "", portal: "", preconditions: "", configs: "None", testData: "", steps: ["do it"], expected: "it is done", priority: "P2", layer }) as any;
const NO_MODEL = "The API test could not be written: no valid API plan could be compiled from the words.";
test("a reason is read as its cause, and a run's results as one line per cause", async () => {
  const { causeOf, groupBlocks } = await import("../src/checks/runBlocks.js");
  assert.equal(causeOf("Not run", NO_MODEL), "model");
  assert.equal(causeOf("Not run", "The steps could not be turned into browser actions (the model gave no usable plan). Nothing was run in its place."), "model");
  assert.equal(causeOf("Not run", "The API test could not be written: The case requires a second buyer user whose teams lack trade."), "second-person"); // the model answered and named the gap
  assert.equal(causeOf("Couldn't tell", "The run broke before it could finish: connect ENETUNREACH 10.0.0.1:443."), "network");
  assert.equal(causeOf("Not run", "It needs the settings (rfx_project_enabled), but the setting could not be switched: company 68835 is not one the agent may reconfigure (allowed: 198678)."), "setting-here");
  assert.equal(causeOf("Not run", "Blocked: it needs x = true, and that setting cannot be switched on the test company (x is a hidden setting: only a Procol-employee account may change it)."), "setting-hidden");
  assert.equal(causeOf("Fail", "ENETUNREACH"), null); // a verdict is never re-read as a block
  const g = groupBlocks([{ id: "a", status: "Not run", why: NO_MODEL }, { id: "b", status: "Not run", why: NO_MODEL }, { id: "c", status: "Pass", why: "" }, { id: "d", status: "Not run", why: "but the setting could not be switched: company 1 is not one the agent may reconfigure — it would need rfx_project_enabled = true" }]);
  assert.deepEqual(g.map((x) => [x.cause, x.count]), [["model", 2], ["setting-here", 1]]);
  assert.equal(g[1].settings![0].key, "rfx_project_enabled");
  assert.ok(!/api|plan|compile/i.test(g[0].title + g[0].fix));
});
test("the model stops answering: cases with saved steps keep running, the rest wait and are told once", async () => {
  const { runSheetCases } = await import("../src/checks/sheetRunner.js");
  const { allStoredApiPlans } = await import("../src/checks/compiledPlans.js");
  const saved = allStoredApiPlans().filter((p) => p.meta.validated && p.meta.coverage !== "none").slice(0, 2).map((p) => blockCase(p.meta.caseId, p.meta.title));
  assert.equal(saved.length, 2, "two saved API tests to stand on");
  const cases = [blockCase("U-1"), blockCase("U-2"), saved[0], blockCase("U-3"), blockCase("U-4"), saved[1], blockCase("U-5")];
  const tried: string[] = [];
  const events: any[] = [];
  const run = await runSheetCases(cases, {
    companyId: 198678, sheet: "unit", understand: false, emit: (e) => events.push(e),
    doubles: {
      // a case with saved steps runs from them; one without needs the model, which is down for the whole run
      runCase: async (c, down) => { tried.push(c.id); return saved.includes(c) && (down || true) ? { status: "Pass", why: "ran from its saved steps" } : { status: "Not run", why: NO_MODEL }; },
      model: async () => ({ ok: false, why: "the main model did not answer" }), app: async () => ({ ok: true, why: "" }), minuteMs: 1,
    },
  });
  // U-1, U-2, then a case that passes from its saved steps (it does not hide the pattern), then U-3 makes three
  assert.deepEqual(tried.filter((t) => t.startsWith("U-")), ["U-1", "U-2", "U-3"], `only three are tried one by one, not all (${tried.join(",")})`);
  assert.deepEqual(run.cases.filter((r) => r.status === "Pass").map((r) => r.id).sort(), saved.map((c) => c.id).sort());
  const waited = run.cases.filter((r) => r.id.startsWith("U-"));
  assert.equal(waited.length, 5);
  assert.ok(waited.every((r) => r.status === "Not run" && /model that turns steps into actions was not answering/.test(r.why)));
  assert.equal(run.cases.length, cases.length, "every case has exactly one result");
  assert.ok(events.some((e) => e.type === "block" && e.cause === "model" && /saved steps keep running/.test(e.say)));
  assert.equal(run.blocks?.[0].cause, "model");
});
test("the model comes back: the cases that waited run, and nobody is marked", async () => {
  const { runSheetCases } = await import("../src/checks/sheetRunner.js");
  const cases = ["V-1", "V-2", "V-3", "V-4", "V-5"].map((id) => blockCase(id));
  let up = false;
  let asked = 0;
  const run = await runSheetCases(cases, {
    companyId: 198678, sheet: "unit", understand: false, emit: () => {},
    doubles: {
      runCase: async () => (up ? { status: "Pass", why: "ran" } : { status: "Not run", why: NO_MODEL }),
      model: async () => { if (++asked >= 2) up = true; return { ok: up, why: up ? "" : "the model did not answer" }; },
      app: async () => ({ ok: true, why: "" }), minuteMs: 1,
    },
  });
  assert.deepEqual(run.cases.map((r) => r.status), ["Pass", "Pass", "Pass", "Pass", "Pass"]);
  assert.equal(run.blocks?.length, 0);
});
test("the test site drops: the run waits; when it does not come back it stops with one reason", async () => {
  const { runSheetCases } = await import("../src/checks/sheetRunner.js");
  const cases = Array.from({ length: 40 }, (_, i) => blockCase(`N-${i + 1}`));
  const tried: string[] = [];
  const prev = process.env.SHEET_BLOCK_WAIT_MIN;
  process.env.SHEET_BLOCK_WAIT_MIN = "3";
  const run = await runSheetCases(cases, {
    companyId: 198678, sheet: "unit", understand: false, emit: () => {},
    doubles: { runCase: async (c) => { tried.push(c.id); return { status: "Couldn't tell", why: "The run broke before it could finish: connect ENETUNREACH 10.1.2.3:443." }; }, model: async () => ({ ok: true, why: "" }), app: async () => ({ ok: false, why: "ENETUNREACH" }), minuteMs: 1 },
  });
  if (prev === undefined) delete process.env.SHEET_BLOCK_WAIT_MIN; else process.env.SHEET_BLOCK_WAIT_MIN = prev;
  assert.equal(tried.length, 3, "three cases, then the run asks — it does not try the other 37");
  assert.equal(run.cases.length, 40);
  assert.ok(run.cases.every((r) => r.status === "Not run" && /test site could not be reached/.test(r.why)));
  assert.deepEqual(run.blocks?.map((b) => [b.cause, b.count]), [["network", 40]]);
});

// ── what one action also changes elsewhere (prompts/side-effects.md) ──────────────────────────────────────────
test("side effects: the rows load, fit the requirement they are about, and read plainly", async () => {
  const { sideEffects, sideEffectsFor, touchedBy } = await import("../src/session/skill.js");
  const seed = sideEffects().filter((r) => !r.learned);
  assert.ok(seed.length >= 40, `the seed rows are there (${seed.length})`);
  for (const r of seed) {
    assert.ok(!/_[a-z]+_|\bapi\b|endpoint|\bRFX-\d|\b\d{5,}\b/i.test(`${r.when} ${r.check} ${r.should}`), `plain words only: ${r.when}`);
    assert.ok(/^(The|An|A|Two|"|Products|Masking)/.test(r.when), `starts with who or what: ${r.when}`);
  }
  const co = sideEffectsFor("Counter offer on a vendor's bid: the buyer sends a lower price, the vendor accepts or declines");
  assert.ok(co.length >= 3 && co.slice(0, 4).every((r) => /counter offer/i.test(r.when)), co.map((r) => r.when).join(" | "));
  assert.ok(sideEffectsFor("Reject participant from an auction after bids").some((r) => /Price Cap/.test(r.check)));
  assert.ok(touchedBy("Partial awarding and Purchase Order creation from a Purchase Request").some((x) => /Purchase (Order|Request)/.test(x)));
  assert.equal(sideEffectsFor("Change the colour of the login button").length, 0);
});
test("before the run: the words name what happens to each group, and ask once", async () => {
  const { preflightWords } = await import("../src/checks/sheetRunner.js");
  const v = preflightWords({
    total: 10, ready: 4, toWrite: 3, toWriteIds: [], modelUp: true, forPerson: [], noStart: ["S-1"],
    settings: [
      { key: "default_event_type", name: "Default Event Type", needs: "rfq", now: "auction", can: "ask", why: "x", ids: ["A-1", "A-2"] },
      { key: "h", name: "In-Principle Approval & Price Recovery", needs: true, now: false, can: "no", why: "only a Procol employee can change it", ids: ["H-1", "A-2"] },
    ],
  }, "Blue Star");
  assert.equal(v.clear, false);
  assert.deepEqual(v.ask?.ids, ["A-1"], "a case that also needs a setting nobody can switch is left out, not asked about");
  assert.match(v.ask!.text, /1 case need.* switched on Blue Star/);
  assert.deepEqual(v.out.map((o) => o.ids), [["H-1", "A-2"], ["S-1"]]);
  assert.ok(v.lines.some((l) => /only a Procol employee can change it/.test(l)));
  assert.ok(!v.lines.join(" ").match(/default_event_type|_/), "setting names as on Procol's screen, never keys");
  const clear = preflightWords({ total: 3, ready: 3, toWrite: 0, toWriteIds: [], modelUp: null, forPerson: [], noStart: [], settings: [{ key: "k", name: "Hide Withdraw", needs: false, now: true, can: "yes", why: "", ids: ["Y-1"] }] });
  assert.equal(clear.clear, true);
  assert.equal(clear.ask, undefined);
});

// ── ask as you go (src/checks/runAsks.ts + the sheet runner) ─────────────────────────────────────────────────
process.env.SPINE_HOWTO_FILE = `${process.env.TMPDIR ?? "/tmp"}/spine-unit-how-to-${process.pid}.json`; // what the tests "teach" never reaches the real store
test("a stuck result becomes one plain question, or stands when nothing can be asked", async () => {
  const { askFor, needOf } = await import("../src/checks/runAsks.js");
  const st = { asked: 0, howAsks: 0, company: "Blue Star" };
  const c = blockCase("Q-1", "Publish is refused with no vendor", "ui");
  const how = askFor(c, { status: "Couldn't tell", why: 'Step 7 (Check: Publish is refused.) checked the screen after a part that was never done: do on screen (goal: On the draft\'s Participants panel, clear all invited vendors and return to the draft.). — no step for: On the draft\'s Participants panel' }, st)!;
  assert.equal(how.kind, "how");
  assert.match(how.text, /I got stuck on “Publish is refused with no vendor”\. How do I do this\?/);
  assert.match(how.why, /Participants panel, clear all invited vendors/);
  assert.ok(how.free);
  const start = askFor(c, { status: "Not run", why: "The automation has no step yet for: The fixed prepared event cannot supply Demo1, Demo2 and Demo3 with quotes of ₹1,000, ₹1,000 and ₹1,100 for Item A.; Without those quotes the rank cannot be checked." }, st)!;
  assert.equal(start.id, "start");
  assert.match(start.why, /the event I set up cannot supply Demo1/);
  const set = askFor(c, { status: "Not run", why: "It needs the settings (x), but the setting could not be switched: company 68835 is not one the agent may reconfigure (allowed: 198678) — it would need default_event_type = \"rfq\"." }, st)!;
  assert.equal(set.id, "settings");
  assert.match(set.why, /default event type/);
  assert.equal(askFor(c, { status: "Not run", why: "Blocked: it needs k_v = true, and that setting cannot be switched on the test company (k_v is a hidden setting: only a Procol-employee account may change it)." }, st)!.kind, "hidden");
  // a verdict, a passing cause, a third time, a seventh how-question: no question
  assert.equal(askFor(c, { status: "Fail", why: "no step for: x" }, st), null);
  assert.equal(askFor(c, { status: "Not run", why: NO_MODEL }, st), null);
  assert.equal(askFor(c, { status: "Not run", why: "no step for: something to do here" }, { ...st, asked: 2 }), null);
  assert.equal(askFor(c, { status: "Not run", why: "no step for: something to do here" }, { ...st, howAsks: 6 }), null);
  assert.equal(needOf("ask tester (need: Provide the DLF QA buyer session for this test.). — no step for"), "Provide the DLF QA buyer session for this test.");
  // a stop made on purpose (no real supplier is ever invited) is never turned into a question
  assert.equal(askFor(c, { status: "Couldn't tell", why: "The automation could not do step 20 (Invite the vendors the product suggests.): could not leave only QA test vendors on the event (0 participant(s), 0 not a QA vendor) — stopping here so no real supplier is invited." }, st), null);
  const failed = askFor(c, { status: "Couldn't tell", why: 'The automation could not do step 5 (Click the button "Publish Event".): no button "Publish Event" is on screen within 15s (tried role+name). The app did not refuse anything, so this is an automation gap.' }, st)!;
  assert.match(failed.why, /Publish Event.*it did not work: no button "Publish Event" is on screen/);
  for (const q of [how, start, set]) assert.ok(!/_[a-z]|\bAPI\b|locator|step \d/i.test(`${q.text} ${q.why}`), `plain: ${q.text} ${q.why}`);
});
test("the run sets a stuck case aside, goes on, and runs it again with the answer", async () => {
  const { runSheetCases, answerRunAsk } = await import("../src/checks/sheetRunner.js");
  const cases = [blockCase("A-1", "Remove every invited vendor", "ui"), blockCase("A-2", "A plain case", "ui"), blockCase("A-3", "Needs five quotes", "ui"), blockCase("A-4", "Needs a setting", "ui")];
  const order: string[] = []; const asks: any[] = []; const events: any[] = [];
  const run = await runSheetCases(cases, {
    companyId: 198678, sheet: "unit", understand: false, companyName: "PROCOL DEMO", askWaitMin: 2,
    onAsk: (a) => { asks.push(a); },
    emit: (e) => {
      events.push(e);
      // the tester answers while the run goes on: the how-question in words, the start with an event, the setting with a yes
      if (e.type === "ask" && e.ask.kind === "how") setTimeout(() => answerRunAsk(null, e.ask.id, "Open Participants, tick Select all, press Remove"), 5);
      if (e.type === "ask" && e.ask.kind === "start") setTimeout(() => answerRunAsk(null, e.ask.id, "RFX-2451"), 5);
      if (e.type === "ask" && e.ask.kind === "settings") setTimeout(() => answerRunAsk(null, e.ask.id, "switch"), 5);
    },
    doubles: {
      runCase: async (c: any) => {
        order.push(`${c.id}${c.hints?.length ? "+hint" : ""}${c.useEvent ? `@${c.useEvent}` : ""}`);
        if (c.id === "A-1" && !c.hints?.length) return { status: "Couldn't tell", why: "Step 3 found nothing: do on screen (goal: remove every invited vendor from the Participants panel). — no step for: remove every invited vendor" };
        if (c.id === "A-3" && !c.useEvent) return { status: "Not run", why: "The automation has no step yet for: The fixed prepared event cannot supply five vendors with quotes." };
        if (c.id === "A-4" && order.filter((x) => x.startsWith("A-4")).length === 1) return { status: "Not run", why: "It needs the settings (k), but the setting could not be switched: company 1 is not one the agent may reconfigure (allowed: 198678) — it would need some_key = true." };
        return { status: "Pass", why: "ran" };
      },
      model: async () => ({ ok: true, why: "" }), app: async () => ({ ok: true, why: "" }), minuteMs: 400,
    },
  });
  assert.deepEqual(order.slice(0, 4), ["A-1", "A-2", "A-3", "A-4"], "the run goes on past a stuck case");
  assert.ok(order.includes("A-1+hint") && order.includes("A-3@RFX-2451") && order.filter((x) => x === "A-4").length === 2, order.join(","));
  assert.deepEqual(run.cases.map((r) => [r.id, r.status]).sort(), [["A-1", "Pass"], ["A-2", "Pass"], ["A-3", "Pass"], ["A-4", "Pass"]]);
  assert.equal(asks.length, 3);
  assert.ok(events.some((e) => e.type === "answered" && /Running it again with that/.test(e.did)));
  const { howTos } = await import("../src/checks/runAsks.js");
  assert.ok(howTos().some((h) => /Select all, press Remove/.test(h.how)), "what the tester said is kept for the next case");
});
test("no answer: the first result stands and keeps its question", async () => {
  const { runSheetCases } = await import("../src/checks/sheetRunner.js");
  const run = await runSheetCases([blockCase("B-1", "Stuck", "ui"), blockCase("B-2", "Fine", "ui")], {
    companyId: 198678, sheet: "unit", understand: false, onAsk: () => {}, askWaitMin: 0, emit: () => {},
    doubles: { runCase: async (c: any) => (c.id === "B-1" ? { status: "Couldn't tell", why: "no step for: open the hidden drawer of the event" } : { status: "Pass", why: "ran" }), model: async () => ({ ok: true, why: "" }), app: async () => ({ ok: true, why: "" }), minuteMs: 1 },
  });
  const b1 = run.cases.find((r) => r.id === "B-1")!;
  assert.equal(b1.status, "Couldn't tell");
  assert.equal(b1.ask?.kind, "how");
  assert.match(b1.why, /I asked about this and had no answer yet/);
  assert.equal(run.cases.length, 2);
});

// ── the team's way of writing (session/moduleWriter.ts) and the product knowledge (src/rag/productRag.ts) ────────
test("the document is searchable part by part, and the examples never bring another client's names", async () => {
  const { prdIndex, tokens } = await import("../src/rag/productRag.js");
  const { neutral } = await import("../src/session/moduleWriter.js");
  const doc = prdIndex("# Purpose\nBuyers award RFQs.\n\n## Award Quantity\nAward Quantity must be greater than 0 and not more than the requested quantity.\n\n## Emails\nApprovers get an email with the proposal value.");
  assert.equal(doc.parts.length, 3);
  assert.equal(doc.search("award quantity more than requested", 1)[0].heading, "Award Quantity");
  assert.equal(doc.search("approver email", 1)[0].heading, "Emails");
  assert.deepEqual(tokens("Vendors quoted prices"), ["vendor", "quot", "pric"].map((w) => tokens(w)[0]));
  const n = neutral("DLF Hospitality buyer opens RFX-2116 and PR-162 at Amity University; company 198678");
  assert.ok(!/DLF|Amity|RFX-2116|PR-162|198678/.test(n), n);
});
test("product knowledge: the bug-hunt shelf stays out in metric mode; a tester's answer is found again", async () => {
  const { productSearch, rememberAnswer, productIndexReady } = await import("../src/rag/productRag.js");
  rememberAnswer({ question: "Which message shows when the child dropdown has no values?", answer: "No options available", topic: "dependent dropdowns", session: "unit" });
  const hit = productSearch("child dropdown no values message", { k: 1, shelves: ["answer"] })[0];
  assert.match(hit?.text ?? "", /No options available/);
  if (productIndexReady()) {
    const prev = process.env.SPINE_METRIC_MODE;
    process.env.SPINE_METRIC_MODE = "1";
    assert.ok(productSearch("price cap reject bid auction", { k: 30 }).every((h) => h.shelf !== "bug-hunt"));
    if (prev === undefined) delete process.env.SPINE_METRIC_MODE; else process.env.SPINE_METRIC_MODE = prev;
  }
});

// ── product questions → product facts (src/rag/productFacts.ts) ────────────────────────────────────────────────
test("product questions: every question has a key of its own and a way to answer; a tap becomes a fact spine reads first", async () => {
  const { questionBank, answerQuestion, clearAnswer, factsFor, beliefsFor, allFacts, bankMatch, openQuestionsFor, modulesOf, bankProgress } = await import("../src/rag/productFacts.js");
  const { productSearch, productBrief } = await import("../src/rag/productRag.js");
  const all = questionBank().flatMap((m) => m.questions);
  assert.ok(questionBank().length >= 30 && all.length >= 400, `${questionBank().length} modules, ${all.length} questions`);
  assert.equal(new Set(all.map((q) => q.key)).size, all.length, "two questions share a key");
  for (const q of all) {
    assert.ok(q.text.split(/\s+/).length <= 22, `too long for one breath: ${q.text}`);
    assert.ok(q.type === "text" || q.options.length >= 2, `no choices: ${q.text}`);
    assert.ok(!/\b(api|endpoint|payload|config|flag|enum|backend|boolean|null)\b/i.test(q.text), `a code word in: ${q.text}`);
  }
  const text = "Counter offer on an RFQ: the buyer sends a counter offer after bidding ends and the vendor accepts it in the vendor portal.";
  assert.equal(modulesOf(text)[0], "CTR");
  const q = all.find((x) => x.text === "Can a counter offer be sent after the event is awarded?")!;
  assert.ok(openQuestionsFor(text, 30).some((x) => x.key === q.key));
  assert.ok(!factsFor(text).includes(q.text));
  answerQuestion(q.key, ["No"], { note: "the button is hidden" });
  assert.match(factsFor(text), /Can a counter offer be sent after the event is awarded\? — No \(the button is hidden\)\./);
  assert.ok(!openQuestionsFor(text, 30).some((x) => x.key === q.key), "an answered question is asked again");
  assert.equal(bankMatch("Can the buyer send a counter offer after the event has been awarded?")?.fact?.says, "No (the button is hidden).");
  assert.equal(productSearch("counter offer after the event is awarded", { k: 1, shelves: ["answer"] })[0]?.kind, "confirmed-fact");
  assert.match(productBrief(text), /CONFIRMED BY THE TEAM[^]*awarded\? — No/);
  // a checklist says what is true and what is not; "Not sure" is kept but is no fact
  const m = all.find((x) => x.type === "multi" && x.module === "CTR")!;
  answerQuestion(m.key, [m.options[0], m.options[1]]);
  assert.match(allFacts().find((f) => f.key === m.key)!.says, new RegExp(`^Yes: ${m.options[0]}, ${m.options[1]}\\. Not: ${m.options[2]}`));
  const u = all.find((x) => x.module === "CTR" && !x.thinks && x.key !== q.key && x.type === "yn")!;
  answerQuestion(u.key, [], { unsure: true });
  assert.ok(!allFacts().some((f) => f.key === u.key) && bankProgress().answered === 3);
  // what spine only believes is said as a belief, never as confirmed
  assert.match(beliefsFor(text), /counter offer/i);
  for (const k of [q.key, m.key, u.key]) clearAnswer(k);
  assert.equal(bankProgress().answered, 0);
});
test("the product primer has a section for every module of the question bank", async () => {
  const { questionBank } = await import("../src/rag/productFacts.js");
  const { primerFor } = await import("../src/rag/productRag.js");
  const { readFileSync } = await import("node:fs");
  const primer = readFileSync(new URL("../prompts/product-primer.md", import.meta.url), "utf8");
  for (const m of questionBank()) assert.ok(new RegExp(`^## ${m.code} · `, "m").test(primer), `no primer section for ${m.code}`);
  assert.match(primerFor("The buyer sends a counter offer to the vendor; bulk counter offer; revoke counter offer"), /Counter offers:/);
});
test("a session asks a few product questions in its chat; the answer becomes a product fact and is never asked again", async () => {
  const { askProduct } = await import("../src/session/interview.js");
  const { updateSession } = await import("../src/session/store.js");
  const { factAnswers, clearAnswer, bankQuestion } = await import("../src/rag/productFacts.js");
  const s = createSession("unit-product-ask");
  const card = { title: "Counter offer on an RFQ", summary: "The buyer sends a counter offer to a vendor after bidding ends; the vendor accepts or rejects it in the vendor portal. Bulk counter offer to many vendors.", features: [{ name: "Counter offer" }], flows: [{ id: "F1", name: "Buyer sends a counter offer", role: "Buyer", preconditions: [] }], rules: [], roles: [], questions: [], outOfScope: [] };
  updateSession(s, (f) => { (f as any).understanding = card; });
  const n = askProduct(loadSession(s.id)!, card as any);
  assert.ok(n >= 1 && n <= 3, `asked ${n}`);
  const asked = questionsOf(s).filter((q) => q.ref?.bank);
  assert.equal(asked.length, n);
  for (const q of asked) { assert.equal(q.source, "interview"); assert.ok(q.text.split(/\s+/).length <= 22); assert.ok(q.options!.some((o) => o.label === "I am not sure")); assert.match(q.why ?? "", /never ask this again/); }
  const first = asked[0];
  const yes = first.options!.find((o) => o.label === "Yes" || o.value === "o1")!;
  const r = answerOnScreen(s, first.qid, yes.value);
  assert.match(r.question?.outcome ?? "", /product fact/);
  assert.deepEqual(factAnswers()[first.ref!.bank].answer, [bankQuestion(first.ref!.bank)!.options[0]]);
  assert.ok((loadSession(s.id) as any).understanding.rules.some((x: any) => x.text.startsWith(first.text.replace(/\?$/, ""))), "the answer is a rule of this session too");
  // the next session does not get the same question
  const s2 = createSession("unit-product-ask-2");
  updateSession(s2, (f) => { (f as any).understanding = card; });
  askProduct(loadSession(s2.id)!, card as any);
  assert.ok(!questionsOf(s2).some((q) => q.ref?.bank === first.ref!.bank));
  clearAnswer(first.ref!.bank);
  deleteSession(s.id); deleteSession(s2.id);
});

// ── cause B: nothing runs after a part that was not done (execution brief, 3 Dec) ──────────────────────────────
import { firstPartNotDone } from "../src/checks/sheetRunner.js";
import { causeOf } from "../src/checks/runBlocks.js";
import { needOf } from "../src/checks/runAsks.js";

test("the first part not done is the step nobody answered, not the steps it left unreached", () => {
  const steps = [
    { status: "ok", detail: "opened the event" },
    { status: "skipped", detail: "no step for: Open the status filter — nobody answered the question, so it was not tested" },
    { status: "skipped", detail: "not reached — step 2 was not done (no step for: Open the status filter — nobody answered…), so nothing after it ran" },
  ];
  assert.equal(firstPartNotDone(steps), 1);
  assert.equal(firstPartNotDone([{ status: "ok" }, { status: "skipped", detail: "skipped — you said “skip”" }]), 1);
});

test("a step done by hand, a deliberate negative-case leave-out, or a failure is not a part left undone", () => {
  assert.equal(firstPartNotDone([{ status: "skipped", detail: "done by you in the browser, not tested by the run" }]), -1);
  assert.equal(firstPartNotDone([{ status: "ok", detail: "deliberately left out invite_vendor (negative test)" }]), -1);
  assert.equal(firstPartNotDone([{ status: "ok" }, { status: "failed", detail: "shows 139" }, { status: "skipped" }]), -1);
});

test("a case blocked at a part not done groups as 'no step' and its question names the missing part", () => {
  const why = "Blocked at step 3 (Do on screen: open the filter): it was not done — no step for: Open the status filter — nobody answered the question, so it was not tested. The 2 steps after it did not run, so the case's check was never made.";
  assert.equal(causeOf("Not run", why), "no-step");
  assert.equal(needOf(why), "Open the status filter");
});

// ── cause A: the starting situation is read from the case's own numbers, built, and read back (3 Dec) ──────────
import { readBackDiff, recipeFrom, shapeFrom, stateFor } from "../src/ui/stateRecipe.js";

test("a live event's line price and quantity become Vendor 1's bid, and a live event with a bid is the 'bid' state", () => {
  const r = recipeFrom({ preconditions: 'The "Price Check RFQ" is live, Vendor 1 has a submitted bid, Line 1 current price is INR 100 and quantity is 6, and no counter offer is pending.' });
  assert.deepEqual(r.vendors, [{ n: 1, lines: [{ line: 1, price: 100, qty: 6 }] }]);
  assert.deepEqual(r.lineQty, { 1: 6 });
  assert.deepEqual(r.cannot, []);
  assert.deepEqual(r.namedTitles, ["Price Check RFQ"]);
  assert.deepEqual(shapeFrom(r), { prices: [100], quantity: 6 });
  assert.equal(stateFor("live", r), "bid");
});

test("the bid wordings a sheet uses all read the same numbers", () => {
  assert.deepEqual(recipeFrom({ preconditions: "Vendor 1 has submitted a bid of INR 100 for 6 pieces on Line 1." }).vendors, [{ n: 1, lines: [{ line: 1, price: 100, qty: 6 }] }]);
  assert.deepEqual(recipeFrom({ preconditions: "QA_Platform Vendor 1 has a live line 1 bid of 100.00." }).vendors, [{ n: 1, lines: [{ line: 1, price: 100 }] }]);
  const partial = recipeFrom({ preconditions: "The RFQ is closed.", testData: "Line 1 requested quantity 10; Vendor 1 quoted quantity 8 at INR 100 each" });
  assert.deepEqual(partial.vendors, [{ n: 1, lines: [{ line: 1, price: 100, qty: 8 }] }]);
  assert.deepEqual(partial.lineQty, { 1: 10 });
  const two = recipeFrom({ preconditions: "Bidding has closed.", testData: "QA_Platform Vendor 1 quote 5 each at INR 100 with 10% tax; QA_Platform Vendor 2 quote 3 each at INR 90 with 10% tax" });
  assert.deepEqual(shapeFrom(two).prices, [100, 90]);
  assert.equal(stateFor("closed", two), "closed_two_bids");
});

test("parts the builder cannot make are named, and a negation is not one", () => {
  assert.deepEqual(recipeFrom({ preconditions: "A copy of the test RFQ has a pending counter offer for Vendor 1, and the RFQ has ended." }).cannot, ["a pending counter offer on the vendor's bid"]);
  assert.deepEqual(recipeFrom({ preconditions: "Vendor A has declined the invitation with a reason." }).cannot, ["a vendor that has declined the invitation"]);
  assert.deepEqual(recipeFrom({ preconditions: "Vendor 1 has a submitted bid and no counter offer is pending." }).cannot, []);
});

test("the read-back says what differs, in the case's terms, and nothing when the event holds what the case names", () => {
  const r = recipeFrom({ preconditions: "Vendor 1 has submitted a bid of INR 100 for 6 pieces on Line 1." });
  const order = ["QA_Platform Vendor 1 1790820862139"];
  assert.deepEqual(readBackDiff(r, [{ vendorName: order[0], line: 1, price: 139, qty: 6, lineQty: 6 }], order), ["wanted Vendor 1 (QA_Platform Vendor 1 1790820862139) at 100 on line 1, the event shows 139"]);
  assert.deepEqual(readBackDiff(r, [{ vendorName: order[0], line: 1, price: 100, qty: 6, lineQty: 6 }], order), []);
  assert.deepEqual(readBackDiff(r, [], order), ["wanted a bid from Vendor 1 (QA_Platform Vendor 1 1790820862139), the event has none"]);
});

import { builderLimits } from "../src/ui/stateRecipe.js";
test("what the builder cannot make from the numbers is named: more than two bidders, or a later bidder alone", () => {
  assert.deepEqual(builderLimits(recipeFrom({ preconditions: "Vendor 1 has a live line 1 bid of 100.00. Vendor 2 has a live line 1 bid of 110.00." })), []);
  assert.deepEqual(builderLimits(recipeFrom({ preconditions: "x", testData: "Vendor 1 at 90 per kg; Vendor 2 at 95 per kg; Vendor 3 at 99 per kg" })), ["3 vendors with bids (the builder makes at most two)"]);
  assert.deepEqual(builderLimits(recipeFrom({ preconditions: "x", testData: "6 pieces awarded to Vendor B at INR 100 per piece" })), ["a bid from Vendor 2 without one from Vendor 1 (the builder bids in order, first vendor first)"]);
  const total = recipeFrom({ preconditions: "The ended copy has a submitted bid.", testData: "QA_Platform Vendor 1 bid total INR 1,200" });
  assert.deepEqual(shapeFrom(total), { prices: [120], quantity: 10 });
});
