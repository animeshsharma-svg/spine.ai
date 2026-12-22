#!/bin/bash
# ASK SPINE HOW IT WOULD RUN EVERY CASE OF A SHEET (before running): for each case id, spine reads the case, maps it to
# its steps and says what it cannot do yet. One JSON line per case in the output file. Spine must be running.
#   route-all.sh <sheet id> <ids file, one case id a line> [out.jsonl]      (SPINE_URL, default http://127.0.0.1:4340)
. "$(dirname "$0")/../_lib.sh"
SHEET="$1"; IDS="$2"; OUTF="${3:-$W/spine-routes.jsonl}"; SP="${SPINE_URL:-http://127.0.0.1:4340}"
[ -z "$SHEET" ] || [ ! -f "$IDS" ] && { echo "usage: route-all.sh <sheet id> <ids file> [out.jsonl]"; exit 1; }
curl -s -m 5 -o /dev/null "$SP/" || { echo "spine is not answering at $SP — start it first"; exit 1; }
: > "$OUTF"
while read -r id; do
  [ -z "$id" ] && continue
  curl -s -m 600 "$SP/api/sheets/understand?sheet=$SHEET&ids=$id&compile=1" | jq -c --arg id "$id" '{id:$id, r:(.understood[0] // .)}' >> "$OUTF"
done < "$IDS"
echo "routed $(wc -l < "$OUTF" | tr -d ' ') case(s) → $OUTF"
