#!/bin/bash
# READ THE TEST MAILBOX (Mailpit): who got which mail, and exports Procol only sends by mail.
# The mailbox address is private — MAILPIT_URL in agents/recipes/helpers/local.env.
#   mailpit.sh search "<query>" [since ISO time]   -> one line per mail: time | subject | to | cc | id
#   mailpit.sh count  "<query>" [since]            -> mails per recipient
#   mailpit.sh get    <id>                         -> the mail as JSON (<W>/mail-<id>.json), its text printed
#   mailpit.sh part   <id> <part id> <out file>    -> an attachment (e.g. a CSV export) saved to <out file>
. "$(dirname "$0")/../_lib.sh"
[ -z "$MAILPIT_URL" ] && { echo "set MAILPIT_URL in agents/recipes/helpers/local.env"; exit 1; }
cmd="$1"; shift
enc() { python3 -I -c 'import sys,urllib.parse;print(urllib.parse.quote(sys.argv[1]))' "$1"; }
case "$cmd" in
  search|count)
    q="$1"; since="${2:-1970}"
    json=$(curl -s "$MAILPIT_URL/api/v1/search?query=$(enc "$q")&limit=200")
    if [ "$cmd" = search ]; then
      echo "$json" | jq -r --arg s "$since" '.messages[]? | select(.Created >= $s) | [.Created[0:19], .Subject, ([.To[]?.Address]|join(",")), ([.Cc[]?.Address]|join(",")), .ID] | join(" | ")'
    else
      echo "$json" | jq -r --arg s "$since" '[.messages[]? | select(.Created >= $s) | .To[]?.Address] | group_by(.) | map("\(.[0]) \(length)") | .[]'
    fi ;;
  get)  curl -s "$MAILPIT_URL/api/v1/message/$1" > "$W/mail-$1.json"; jq -r '.Subject, "", (.Text // "")' "$W/mail-$1.json" | head -60 ;;
  part) curl -s -o "$3" "$MAILPIT_URL/api/v1/message/$1/part/$2" && echo "saved $3 ($(wc -c < "$3" | tr -d ' ') bytes)" ;;
  *) echo "usage: mailpit.sh search|count|get|part …"; exit 1 ;;
esac
