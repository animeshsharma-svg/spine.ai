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

## Use

```bash
cd /Users/animesh/Desktop/procol-rca-wt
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
