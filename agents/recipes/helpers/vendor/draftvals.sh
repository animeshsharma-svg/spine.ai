#!/bin/bash
# READ A VENDOR'S ONBOARDING FORM FIELD BY FIELD: turns a saved quote_details answer into "field | value | draft value".
# Get the answer first:  OUT=$W/qd.json call.sh <who> GET "v1/trade/<event>/quote_details/<response>"
#   draftvals.sh <quote_details json> [names tsv: key<TAB>field name]
# With the names file (from the template: GET templates/<uuid>, key_attribute + name) the rows show screen names.
. "$(dirname "$0")/../_lib.sh"
[ -z "$1" ] && { echo "usage: draftvals.sh <quote_details json> [key-to-name tsv]"; exit 1; }
jq -r '.data | to_entries[0].value[0] | to_entries[] | select(.value|type=="array") | .value[] | [.key_attribute, ((.value//"")|tostring), ((.draft_value//"")|tostring)] | @tsv' "$1" > "$W/.dv.tsv"
if [ -n "$2" ]; then awk -F'\t' 'NR==FNR{n[$1]=$2; next} {printf "%-26s | %s | %s\n", (n[$1]?n[$1]:$1), $2, $3}' "$2" "$W/.dv.tsv"
else awk -F'\t' '{printf "%-26s | %s | %s\n", $1, $2, $3}' "$W/.dv.tsv"; fi
