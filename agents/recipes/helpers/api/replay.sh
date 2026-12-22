#!/bin/bash
# RECORD-THEN-SWAP: replay a request the SCREEN sent, with one thing changed. Use it when no ready tool does the action
# (closing PO line items, a vendor's quote with an odd value, a server rule with no button for it).
#   1. Do the action once on the screen and save the request body it sent (browser network request) to a file.
#   2. replay.sh <who> <METHOD> <path> <recorded body.json> '<jq edit>' [label]
#      e.g. replay.sh vendor-a POST v1/bids/<bid>/create_bid_products rec-cbp.json '.qty = 0' zero-qty
# Writes the edited body to <W>/replay-<label>.json and the answer to <W>/replay-<label>-answer.json.
# Only on records this run made. A refusal counts only after re-reading the record (nothing saved).
. "$(dirname "$0")/../_lib.sh"
who="$1"; M="$2"; P="$3"; REC="$4"; EDIT="${5:-.}"; L="${6:-$(date +%H%M%S)}"
[ -z "$REC" ] && { echo "usage: replay.sh <who> <METHOD> <path> <recorded body.json> '<jq edit>' [label]"; exit 1; }
jq "$EDIT" "$REC" > "$W/replay-$L.json" || { echo "the jq edit failed"; exit 1; }
echo "changed: $(diff <(jq -S . "$REC") <(jq -S . "$W/replay-$L.json") | grep -E '^[<>]' | head -6 | tr '\n' ' ')"
OUT="$W/replay-$L-answer.json" "$(dirname "$0")/call.sh" "$who" "$M" "$P" "@$W/replay-$L.json"
