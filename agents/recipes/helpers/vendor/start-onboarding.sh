#!/bin/bash
# START VENDOR ONBOARDING FOR CHOSEN VENDORS (what the screen's Start Onboarding does): creates the onboarding event for
# the given vendor company uuids from a template the buyer can use. Save the template first:
#   OUT=$W/template-detail.json call.sh <who> GET "templates/<template uuid>"
#   start-onboarding.sh <who> <vendor uuid[,uuid]> "<QA title>" [jq edit on the body]
# Prints HTTP | code | message; the body sent is kept in <W>/rec-start-last.json. Title must start "QA ".
. "$(dirname "$0")/../_lib.sh"
who="$1"; uu="$2"; title="$3"; f="${4:-.}"
[ -z "$uu" ] || [[ "$title" != QA\ * ]] && { echo 'usage: start-onboarding.sh <who> <vendor uuid[,uuid]> "QA …title" [jq edit]'; exit 1; }
[ -f "$W/template-detail.json" ] || { echo "save the template first: OUT=\$W/template-detail.json call.sh <who> GET templates/<uuid>"; exit 1; }
now=$(date +%s); end=$((now+7*86400)); ev=$((end+86400))
jq -c --arg uu "$uu" --arg t "$title" --argjson s $now --argjson e $end --argjson x $ev '{
  audience_company_uuids: ($uu|split(",")),
  configurations: {bid_start_time:$s, bid_end_time:$e, extra_closing_time:$x, title:$t, rfx_mode:"rfi",
    order_type:"vendor_onboarding", is_tnc_mandatory:false, template_uuid:.uuid, terms_and_conditions:[]},
  forms: .forms }' "$W/template-detail.json" | jq -c "$f" > "$W/rec-start-last.json"
"$(dirname "$0")/../api/call.sh" "$who" POST 'trade/create_vendor_onboarding_events' "@$W/rec-start-last.json"
