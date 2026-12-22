#!/bin/bash
# SEND ONE REQUEST AS A SIGNED-IN PERSON: uses the header file <W>/h-<who>.txt from a sign-in helper.
# Prints "HTTP | error code | error message"; the full answer is saved to $OUT (default <W>/last.json).
# GET answers that come back cut short (seen 16 Dec: 25 KB of 62 KB) are retried up to 2 times.
#   call.sh <who> <METHOD> <path, no leading /> ['<json body>' | @file.json]
#   BASE=$SBX_API call.sh …      (a sandbox / preview build instead of UAT)
. "$(dirname "$0")/../_lib.sh"
who="$1"; M="$2"; P="${3#/}"; B="${4:-}"
[ -z "$who" ] || [ -z "$M" ] || [ -z "$P" ] && { echo "usage: call.sh <who> <METHOD> <path> [body|@file]"; exit 1; }
BASE="${BASE:-$API}"; out="${OUT:-$W/last.json}"
args=(-s -o "$out" -w '%{http_code}' -X "$M" -H @"$W/h-$who.txt")
[ -n "$B" ] && args+=(--data-binary "$B")
for try in 1 2 3; do
  st=$(curl "${args[@]}" "${BASE%/}/$P")
  if [ "$M" != "GET" ] || jq -e . "$out" >/dev/null 2>&1; then break; fi
  sleep 2
done
r=$(jq -r 'if type=="object" then [(.error.code//"-"),(.error.message//"-")]|join(" | ") else "-" end' "$out" 2>/dev/null || head -c 300 "$out")
echo "$st | $r"
