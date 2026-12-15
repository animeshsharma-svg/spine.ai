#!/usr/bin/env bash
# spine: make one fresh, CONFIRMED, submitted and approved goods PO on M3M NOIDA for the PO amendment tests, end to end.
#   bash scripts/poa/make-po.sh "<title>"           e.g. "QA POA-TI PO-F1"
# Steps: build the event (3 lines x 100 nos, Project Purchase Template, Vendors A and C invited, 10-minute window) →
# on-behalf quotes (A 10/20/30, C 12/22/32) → wait for close → award all to A → NFA + submit → approve → find the PO →
# Update PO Status (po-confirm.ts) → Submit PO → approve the 'PO' workflow's two steps. Prints "READY <PO number> <order id> <RFX>".
set -u
TITLE="$1"
SPINE=/Users/animesh/Desktop/procol-rca-wt/prototype
UI=/Users/animesh/Desktop/procol/procol-ui-tests
EV=$SPINE/data/evidence/poa-ti/factory
SCR=/Users/animesh/Desktop/procol-rca-wt/prototype/data/evidence/poa-ti/work/factory-steps
mkdir -p "$EV"
TAG=$(echo "$TITLE" | tr -c 'A-Za-z0-9-' '_')
log() { echo "[$(date +%H:%M:%S)] $TAG: $*"; }
sqlq() { local f; f=$(mktemp "$SCR/q.XXXXXX.sql"); printf "%s\n" "$1" > "$f"; (cd /Users/animesh/Desktop/procol-gap-wt/prototype && SPINE_DB_URL=postgres://localhost:5432/spine npx tsx scripts/_sql.ts "$f" --json 2>/dev/null | tail -1); rm -f "$f"; }
dec() { (cd $SPINE && npx tsx $SCR/dec.ts "$1" 2>/dev/null | awk '{print $2}'); }

if [ -z "${FINISH_OID:-}" ]; then
cd $SPINE
SHORT=1 SPINE_JOURNEY_FORCE="unit=nos" npx tsx scripts/poa/build-state.ts two_invited "$TITLE" '{"lines":3,"quantity":100,"template":"Project Purchase Template"}' > "$EV/$TAG-build.log" 2>&1
ROW=$(sqlq "select eg.id, eg.ref_id, (select tr.id from trade_requests tr where tr.event_group_id=eg.id order by tr.id desc limit 1) tr from event_groups eg where eg.company_id=43569 and eg.title='$TITLE' order by eg.id desc limit 1;")
EGID=$(echo "$ROW" | python3 -c "import json,sys; r=json.loads(sys.stdin.read() or '[]'); print(r[0]['id'] if r else '')")
TRID=$(echo "$ROW" | python3 -c "import json,sys; r=json.loads(sys.stdin.read() or '[]'); print(r[0]['tr'] if r else '')")
RFX=$(echo "$ROW" | python3 -c "import json,sys; r=json.loads(sys.stdin.read() or '[]'); print(r[0]['ref_id'] if r else '')")
[ -z "$EGID" ] && { log "FAILED: no event built"; exit 1; }
EG=$(dec "$EGID"); TR=$(dec "$TRID")
log "event $RFX ($EG / round $TR)"

cd $UI
sed "s#/project/Z05ra2dk/RFhnRFpa?tab=compare#/project/$EG/$TR?tab=compare#" $SCR/addbid.py > "$SCR/addbid-$TAG.py"
python3 "$SCR/addbid-$TAG.py" 0 10,20,30 "QA POA-TI factory: Vendor A quote, entered on its behalf" "$SCR/bidA-$TAG.json"
python3 "$SCR/addbid-$TAG.py" 1 12,22,32 "QA POA-TI factory: Vendor C quote, entered on its behalf" "$SCR/bidC-$TAG.json"
npx tsx scripts/poa/poa-do.ts "$SCR/bidA-$TAG.json" "$EV/$TAG-bidA" > "$EV/$TAG-bidA.out" 2>&1
npx tsx scripts/poa/poa-do.ts "$SCR/bidC-$TAG.json" "$EV/$TAG-bidC" > "$EV/$TAG-bidC.out" 2>&1
grep -c "API POST 200 /bids/template_input" "$EV/$TAG-bidA.out" "$EV/$TAG-bidC.out" | tr '\n' ' '; echo
END=$(cd $SPINE && npx tsx scripts/poa/_round.ts "$TR" 2>/dev/null | grep times | python3 -c "import json,sys; t=sys.stdin.read(); i=t.find('{'); print(json.loads(t[i:])['extra_closing_time'] if i>=0 else 0)")
log "bids in; bidding closes at $END"
while [ "$(date +%s)" -lt $((END + 15)) ]; do sleep 15; done

npx tsx scripts/poa/poa-do.ts "[{\"go\":\"/project/$EG/master_qcs\",\"wait\":8000},{\"click\":\"Start Awarding\",\"wait\":8000},{\"clickSel\":\"label.ant-checkbox-wrapper\",\"nth\":0,\"wait\":1500},{\"clickRole\":\"button\",\"name\":\"Award\",\"wait\":2500},{\"clickSel\":\"label.ant-checkbox-wrapper\",\"nth\":2,\"wait\":1500},{\"clickRole\":\"button\",\"name\":\"Award\",\"wait\":2500}]" "$EV/$TAG-award1" > "$EV/$TAG-award1.out" 2>&1
npx tsx scripts/poa/poa-do.ts "[{\"go\":\"/project/$EG/master_qcs\",\"wait\":8000},{\"clickHas\":\"Bid Selection Proposal\",\"wait\":7000},{\"scroll\":1400,\"at\":[800,700]},{\"clickSel\":\"[role=gridcell][aria-colindex=\\\"2\\\"] label.ant-checkbox-wrapper:not(.ant-checkbox-wrapper-checked)\",\"nth\":0,\"wait\":1500},{\"clickRole\":\"button\",\"name\":\"Award\",\"wait\":2500},{\"dump\":\"text=Tot. selected line items >> xpath=../..\",\"max\":2}]" "$EV/$TAG-award2" > "$EV/$TAG-award2.out" 2>&1
log "award: $(grep -o 'Tot. selected line items [0-9/]*' "$EV/$TAG-award2.out" | head -1)"
sed "s/EGUUID/$EG/g" $SCR/nfa-submit.json > "$SCR/nfa-$TAG.json"
npx tsx scripts/poa/poa-do.ts "$SCR/nfa-$TAG.json" "$EV/$TAG-nfa" > "$EV/$TAG-nfa.out" 2>&1
log "proposal: $(grep -c '/submit?' "$EV/$TAG-nfa.out") submit, $(grep -c 'resolve_approval' "$EV/$TAG-nfa.out") approve"

for i in $(seq 1 12); do
  OROW=$(sqlq "select o.id, o.invoice_no from orders o join trade_requests tr on tr.id=o.trade_request_id where tr.event_group_id=$EGID order by o.id desc limit 1;")
  OID=$(echo "$OROW" | python3 -c "import json,sys; r=json.loads(sys.stdin.read() or '[]'); print(r[0]['id'] if r else '')")
  [ -n "$OID" ] && break; sleep 10
done
[ -z "$OID" ] && { log "FAILED: no PO order after the award"; exit 1; }
if [ "${NO_CONFIRM:-}" = "1" ]; then log "AWARDED order $OID (PO not confirmed, NO_CONFIRM=1) $RFX"; echo "AWARDED $OID $RFX" >> $EV/ready.txt; exit 0; fi
else
OID=$FINISH_OID; RFX=${FINISH_RFX:-?}
fi
cd $SPINE && npx tsx scripts/poa/po-confirm.ts 43569 "$OID" 2>&1 | tail -1
# the PO page record's number (PO/2026/NNN): read from the Flexi list by the vendor + newest row is fragile; the order's flexi title is read through the API
PONUM=$(cd $SPINE && npx tsx scripts/poa/_po-title.ts "$OID" 2>/dev/null | tail -1)
log "order $OID → $PONUM"
cd $UI
sed "s#PO/2026/259#$PONUM#" $SCR/open259.json > "$SCR/open-$TAG.json"
python3 - "$SCR/open-$TAG.json" "$SCR/submit-$TAG.json" <<'EOF'
import json, sys
s = json.load(open(sys.argv[1]))
s += [{"wait": 2000}, {"clickRole": "button", "name": "Submit PO", "wait": 4000}, {"fillSel": ".ant-modal-content textarea", "value": "QA POA-TI factory: submit PO (test data)", "optional": True},
      {"clickSel": ".ant-modal-content button:has-text(\"Submit\")", "wait": 8000, "optional": True}]
json.dump(s, open(sys.argv[2], "w"))
EOF
npx tsx scripts/poa/poa-do.ts "$SCR/submit-$TAG.json" "$EV/$TAG-submit" > "$EV/$TAG-submit.out" 2>&1
for step in 1 2; do
  npx tsx scripts/poa/poa-do.ts "[{\"go\":\"/approvals?viewType=approver\",\"wait\":8000},{\"clickSel\":\"[role=row]:has-text(\\\"$PONUM\\\") input[type=checkbox], [role=row]:has-text(\\\"$PONUM\\\") label\",\"nth\":0,\"wait\":1500},{\"click\":\"Add Response\",\"wait\":2500},{\"fillSel\":\".ant-popover:not(.ant-popover-hidden) textarea\",\"value\":\"QA POA-TI factory: approved, step $step (test data)\"},{\"clickSel\":\".ant-popover:not(.ant-popover-hidden) button:has-text(\\\"Approve\\\")\",\"wait\":8000}]" "$EV/$TAG-appr$step" > "$EV/$TAG-appr$step.out" 2>&1
done
python3 -c "import json; s=json.load(open('$SCR/open-$TAG.json')); s+=[{'texts':True}]; json.dump(s,open('$SCR/look-$TAG.json','w'))"
STATE=$(npx tsx scripts/poa/poa-do.ts "$SCR/look-$TAG.json" "$EV/$TAG-final" 2>&1 | grep "on screen" | grep -o "Submitted\|In Approval\|Draft\|Released\|Superseded" | head -1)
log "READY $PONUM $OID $RFX state=$STATE"
echo "READY $PONUM $OID $RFX $STATE" >> $EV/ready.txt
