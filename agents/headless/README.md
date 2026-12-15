# Headless Claude Code for the Procol QA agent (runs on the Claude plan, no API key)

Your QA platform calls Claude Code directly (`claude -p … --output-format json`) instead of a chat window. Each
test case is one headless session that uses the same MCP tools as the terminal agents (procol + spine + the
Playwright browser, or Claude in Chrome) and returns one JSON result.

| File | What it does |
|---|---|
| `doctor.mjs` | Checks the Mac is ready: Claude Code installed, signed in with the plan (not an API key), MCP servers configured. `--ping` makes one tiny real call. |
| `run-case.mjs` | Runs ONE case → prints the result JSON, saves `<case>.json` and a line in `results.jsonl`. |
| `run-batch.mjs` | Runs many cases one at a time, resumes where it stopped, stops cleanly at the plan limit. |
| `case-result.schema.json` | The shape every result has (status, actual, step trace, bugs, settings switched, questions). |

Results go to `prototype/data/evidence/<run>/headless/` (git-ignored).

## Spine with Claude — Home writes and runs every case (16 Dec 2026)

Anyone on the team can run the same set-up on their own Mac:

1. On the office VPN (spine reads the UAT database for the saved buyer sign-in).
2. `claude auth login` in a terminal (your Claude plan — never an API key). Check with `claude auth status`.
3. Start spine **from that terminal** (not from an app's preview — it cannot refresh the Claude sign-in):
   ```bash
   cd <your checkout>/prototype && PORT=4340 ./node_modules/.bin/tsx src/server.ts
   ```
   The start line must say `AI provider: claude · claude-opus-5-5 / claude-sonnet-5-5 (Claude plan) · then slingring`.
4. Open http://localhost:4340 → Home → company → drop the PRD → Plan → **Start testing** (Claude and spine's module
   writer write the cases together) → **Run** (each case runs through Claude, headless, live on the page; its result
   card shows each written step ✓ / ✗ with what was seen, questions, time · turns · model, session).

What Claude does in spine: it is spine's main brain (every AI call; Slingring second, no Groq), writes cases beside
spine's module writer, and executes each case with spine's tools — when stuck it asks spine (screen map, start states,
settings, spine's own runner) before it gives up.

**More than one Claude account** (when one plan runs out):
```bash
agents/headless/add-account.sh second "whose seat it is"     # opens Claude's sign-in in the browser; makes it active
node agents/headless/accounts.mjs                            # list: which is signed in, which spine uses (→)
node agents/headless/accounts.mjs use default                # switch back by hand
```
Spine reads the active account on every call (no restart) and moves to the next signed-in account by itself when one
reaches its limit. `accounts.json` / `active-account` are git-ignored and hold only folder names, never a token.

Switches: `SPINE_LLM_PRIMARY=slingring` (Slingring first again) · `SPINE_ALLOW_GROQ=on` · `SPINE_WRITER=builtin|agent`
· `SPINE_QUICK_CHECK=on` · `SPINE_API_VIA_AGENT=off` · `SPINE_EXECUTOR=builtin` (no Claude at all).

## Use

```bash
cd <your checkout>
node agents/headless/doctor.mjs --ping
node agents/headless/run-case.mjs --case SRC-PR-009 --dry          # see the exact command, nothing runs
node agents/headless/run-case.mjs --case SRC-PR-009                # one case, Playwright browser
node agents/headless/run-batch.mjs --cases agents/bench/sample.json --limit 5
node agents/headless/run-batch.mjs --cases test-cases/from-aanya/<prd>/spine-cases.json --run bench-1512-aanya-<prd>
node agents/headless/run-case.mjs --case SRC-PR-009 --browser chrome   # your real Chrome (Claude in Chrome)
```

## Rules built in

- **Plan, not API:** `ANTHROPIC_API_KEY` / `ANTHROPIC_AUTH_TOKEN` are removed for every run, so it uses the plan you
  signed into with `claude auth login`.
- **Hands-free without switching safety off:** no `--dangerously-skip-permissions`. Each run has an explicit
  allow-list (procol + spine MCP tools, which hold the guards; the browser tools; Read/Grep/Glob) and
  `--permission-mode dontAsk`, so anything else is refused instead of waiting for a click. No Bash, no file edits.
- **Quota:** headless runs use the plan's limit faster than chat. One case at a time, `--max-turns 40`, a 25-minute
  cap per case, 20 s pause between cases. At the limit the batch stops with exit code 2; rerun the same command later.
- **Same QA rules as the terminal agents:** steps done as written, start states only from our own records, QA vendors
  only, settings switched only through the config tools and restored, never a code or password typed.

## Connecting it to spine / other tools

Anything that can start a process can use it: spawn `node agents/headless/run-case.mjs --case <id>` and read the JSON
on stdout (exit 0 = result, 1 = failed, 2 = plan limit / sign-in, 3 = bad arguments). A spine route, a scheduled job
or a CI step can all call it the same way. The Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`, `query()`) is the
same engine as a library, also on the plan when signed in, if a long-running service is needed later.
