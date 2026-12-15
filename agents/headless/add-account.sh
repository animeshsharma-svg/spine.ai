#!/usr/bin/env bash
# Add another Claude account for spine and switch spine to it (16 Dec 2026).
#
#   agents/headless/add-account.sh <name> ["whose seat it is"]
#   e.g. agents/headless/add-account.sh aanya "Aanya's Procol seat"
#
# It keeps the account in its own folder (~/.claude-<name>), opens Claude's sign-in for it (you sign in in the browser —
# nothing is typed here), checks it is signed in with a Claude plan, lists it in agents/headless/accounts.json
# (git-ignored, folder names only) and makes it the account spine uses at once — no restart. Your first sign-in
# (~/.claude) stays as "default"; when the account in use reaches its limit, spine moves to the next signed-in one.
# Switch by hand:  node agents/headless/accounts.mjs use <name|default>     See all:  node agents/headless/accounts.mjs
set -euo pipefail
NAME="${1:-}"
WHO="${2:-}"
if [[ ! "$NAME" =~ ^[A-Za-z0-9][A-Za-z0-9_-]{0,30}$ ]] || [[ "$NAME" == "default" ]]; then
  echo "Usage: $0 <name> [\"whose seat it is\"]   (name: letters, digits, - or _; not 'default')"
  exit 1
fi
HERE="$(cd "$(dirname "$0")" && pwd)"
DIR="$HOME/.claude-$NAME"
mkdir -p "$DIR"
chmod 700 "$DIR"
echo "Account \"$NAME\" keeps its sign-in in $DIR."
echo "A browser page opens next: sign in there with the OTHER Claude account (not the one that is running out)."
echo
env -u ANTHROPIC_API_KEY -u ANTHROPIC_AUTH_TOKEN CLAUDE_CONFIG_DIR="$DIR" claude auth login
echo
node "$HERE/accounts.mjs" add "$NAME" "$DIR" "$WHO"
echo
node "$HERE/accounts.mjs" list
