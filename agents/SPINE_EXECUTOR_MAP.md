# Spine's executor → the agents' tools (13 Dec 2026)

Piece → file → what it does → how the agents call it → guard kept. The agents USE spine; what spine lacks, the agent does and records as a gap.

| Piece | File (prototype/) | Does | Agents call | Guard |
|---|---|---|---|---|
| Case reading | `src/checks/singleCase.ts` (understandCase), `src/agents/caseUnderstanding.ts` | reads a case → goal, actor, where, start state, configs, checks, layer (ui/api), canRunHere + whyNot, planned steps, coverage | `spine_understand_case {ids}` (GET /api/sheets/understand) | read-only |
| Routing | `src/checks/caseRouting.ts`, `src/agents/layerDecider.ts` | API vs screen; full / partial / none coverage; gaps | `spine_route_case {ids}` | read-only |
| Sheet cases | `src/checks/sheetCases.ts` (13 + Configs Needed columns), `sheetPrep` | the 1,005 sourcing cases (`procol-sourcing-test-cases-pr-to-po`), start state from pre-conditions | `spine_case {id}` | — |
| Start states | `src/ui/uiSetup.ts` buildUiState, `stateRecipe.ts`, `prepareForPlan.ts`, `uiCasePrep.ts`, `eventJourney.ts`, `eventsFixture.ts`, `ipaStates.ts`, `eventVendors.ts`, `lineItems.ts`, `matrixVendors.ts`, `scripts/poa/*` (award / PR / amend builders via procol `run_script`) | draft / upcoming / live / bid / closed / two_bids / closed_two_bids / awarded / withdrawn / amended / dutch / knockout / forward / masked / pr_rfq / ipa_* | `spine_build_state {run, company, state, title "QA …", shape}` → ids, logged to `work/built-states.jsonl` | approved companies only; QA vendors only (SPINE_QA_VENDORS_ONLY); title must start "QA " |
| Running a case | `src/checks/sheetRunner.ts` + `sheetCampaign.ts`, `compiledPlans.ts` / `compiledUiText.ts`, `procol-ui-tests/src/plan/runPlan.ts` + `generic/` (18 generic steps, known labels, ready guard), `spotlight.ts`, `src/ui/uiFlowRunner.ts`, `apiCaseRunner.ts` / `apiPlanRunner.ts` / `apiAssertions.ts`, `src/packs/*` | compiles the steps into a plan, runs the screen (framed screenshot per action) or the API, verdict Pass / Fail / Partly checked / Couldn't tell / Not run with why, steps done, bug, settings switched (and restored) | `spine_run_case {id, company}` (GET /api/sheets/single SSE; one run at a time on the server) | its own: QA vendors only, settings only on ALLOWED companies (restored), asks time out in 2 min |
| Settings | `src/checks/companySettings.ts` (withSettings, pending restore at start-up), `featureGates.ts`, `config/setting-blockers.json`, `runBlocks.ts`, `runAsks.ts` | visible configs by the super-admin route | `config_read / config_switch / config_restore / config_log / config_search / config_explain` (`agents/spine-mcp/config.ts`); hidden → procol `config_switch` (staff) | approved-for-settings.json classes + never-list; blockers |
| Learning loop | `src/agents/vocabularyGaps.ts` (+ `data/vocabulary-gaps.json`), `src/checks/selfRepair.ts`, `locators.learned.json`, `labels.seen.json`, `src/agents/explorer.ts` + `routeFinder.ts`, `bug-shot.ts`, `test-cases/bug_sheet.py` | what spine could not do, by case | `spine_record_gap {case_id, needs}` | append-only |

Executor loop with spine (per case): `spine_route_case` → start state (`spine_build_state` or the lead's chain) → coverage **full** → `spine_run_case` and the agent READS the evidence and judges (case + PRD are the oracle) → coverage **partial / none** or spine stopped → the agent does the remaining steps with the browser tool / requests → `spine_record_gap`. Ledger gets `ran_by: spine | agent | both` + `gap`.

Tonight the tools run through `npx tsx agents/spine-mcp/cli.ts <tool> '<json>'` (Bash); the MCP server (`agents/spine-mcp/server.ts`) exposes the same functions after Animesh's `/mcp` in the morning.

## Team page (morning view)
| piece | file | does |
|---|---|---|
| team tables | `prototype/src/report/agentRuns.ts` → `GET /api/agent-runs/team` | runs / bugs / waiting / fixes from every run's run.json + ledger + IMPROVEMENTS.md |
| dump | `agents/spine-mcp/team-page-dump.ts` | writes the four JSON files the page's datasets read |
| page | https://claude.ai/artifact/M7nkNA7emijDWT569JHFFf (Data dashboard; store: datasets/runs,bugs,waiting,fixes + files/index.html) | the lead uploads the files (upload_asset) and updates each dataset's url |
