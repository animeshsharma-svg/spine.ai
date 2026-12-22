#!/bin/bash
# "CAN THIS PERSON ACT?" — for an event response (an onboarding, a quote), reads Procol's own can_take_action flag as
# each signed-in person sees it. One line: who=true/false/null. Sign each person in first (h-<who>.txt).
#   can-act.sh <trade uuid> <response uuid> <who> [who …]
# For a button that must be hidden, also look at the screen as that person (browser_set_storage_state state-<who>.json).
. "$(dirname "$0")/../_lib.sh"
T="$1"; R="$2"; shift 2
[ -z "$T" ] || [ -z "$R" ] || [ $# -eq 0 ] && { echo "usage: can-act.sh <trade uuid> <response uuid> <who> [who …]"; exit 1; }
r=$(python3 -I -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1],safe=''))" "$R")
line=""
for w in "$@"; do
  OUT="$W/can-act-$w.json" "$(dirname "$0")/../api/call.sh" "$w" GET "v1/trade/$T/quote_details/$r" >/dev/null
  line="$line $w=$(jq -c '[.. | objects | select(has("can_take_action")) | .can_take_action][0]' "$W/can-act-$w.json" 2>/dev/null)"
done
echo "${line# }"
