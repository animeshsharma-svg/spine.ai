#!/bin/bash
# FILL → SUBMIT → ADD WHAT THE FORM STILL ASKS FOR → REPEAT (up to 8 rounds). Rule-required fields only show up when
# the submit is refused ("Please fill '<field>'"), so this keeps adding them until the form goes through.
#   vfill-loop.sh <who> <trade uuid> <vendor company uuid> <response uuid>
. "$(dirname "$0")/../_lib.sh"
TSX="$ROOT/prototype/node_modules/.bin/tsx"; F="$(dirname "$0")/vfill.ts"
extra='[]'
for i in 1 2 3 4 5 6 7 8; do
  VFILL_EXTRA="$extra" W="$W" "$TSX" "$F" "$1" "$2" "$3" "$4" fill 2>&1 | grep -v " -> 200"
  out=$(VFILL_EXTRA="$extra" W="$W" "$TSX" "$F" "$1" "$2" "$3" "$4" submit 2>&1 | grep "submit ->")
  echo "round $i: $out"
  name=$(echo "$out" | sed -n "s/.*Please fill '\(.*\)'.*/\1/p")
  [ -z "$name" ] && break
  extra=$(echo "$extra" | jq -c --arg n "$name" '. + [$n]')
done
echo "extra fields filled: $extra"
