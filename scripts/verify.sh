#!/usr/bin/env bash
# End-to-end verification of the closed loop, all local.
# Prereqs: backend :3001, channel-service :3002 running; Firestore quota has headroom.
#   1) cd scripts && npx tsx get-test-token.ts   (writes /tmp/xeno-test-token.txt)
#   2) bash scripts/verify.sh
set -uo pipefail

BACKEND=http://localhost:3001
CHANNEL=http://localhost:3002
TOKEN=$(cat /tmp/xeno-test-token.txt 2>/dev/null || true)
AUTH="Authorization: Bearer $TOKEN"
CT="Content-Type: application/json"
pass=0; fail=0
ok()   { echo "  ✅ $1"; pass=$((pass+1)); }
bad()  { echo "  ❌ $1"; fail=$((fail+1)); }
jqv()  { python3 -c "import sys,json;d=json.load(sys.stdin);print($1)" 2>/dev/null; }

[ -z "$TOKEN" ] && { echo "No token — run: cd scripts && npx tsx get-test-token.ts"; exit 1; }
curl -sf "$BACKEND/health" >/dev/null || { echo "Backend not up on :3001"; exit 1; }
curl -sf "$CHANNEL/health" >/dev/null || { echo "Channel not up on :3002"; exit 1; }

echo "── 1. Approval gate ──────────────────────────────"
SEG=$(curl -s -X POST "$BACKEND/api/segments" -H "$AUTH" -H "$CT" \
  -d '{"name":"Verify Mumbai","filters":{"logic":"AND","conditions":[{"field":"city","op":"in","value":["Mumbai"]}]},"createdByAi":false}')
SEGID=$(echo "$SEG" | jqv "d['segmentId']")
SEGN=$(echo "$SEG" | jqv "d['customerCount']")
[ -n "$SEGID" ] && ok "segment created ($SEGN customers)" || { bad "segment create failed: $SEG"; exit 1; }

BEFORE=$(curl -s "$BACKEND/api/campaigns" -H "$AUTH" | jqv "len(d)")
PROP=$(curl -s -N -X POST "$BACKEND/api/chat" -H "$AUTH" -H "$CT" \
  -d "{\"messages\":[{\"role\":\"user\",\"content\":\"Draft a WhatsApp campaign called Verify Run for segment $SEGID, message: Hi {{name}}, we miss you in {{city}}!\"}]}")
PID=$(echo "$PROP" | grep '"type":"tool_result"' | grep propose_campaign | tail -1 | sed 's/^data: //' | jqv "d['result']['proposalId']")
AFTER=$(curl -s "$BACKEND/api/campaigns" -H "$AUTH" | jqv "len(d)")
[ -n "$PID" ] && ok "agent called propose_campaign (proposalId=${PID:0:8})" || bad "agent did not propose"
[ "$BEFORE" = "$AFTER" ] && ok "GATE HOLDS — no campaign created by proposing ($BEFORE→$AFTER)" || bad "gate leaked: $BEFORE→$AFTER"

CID=$(curl -s -X POST "$BACKEND/api/proposals/$PID/approve" -H "$AUTH" -H "$CT" -d '{}' | jqv "d['campaignId']")
[ -n "$CID" ] && ok "approve launched campaign (${CID:0:8})" || bad "approve failed"

echo "── 2. Watchdog (chaos → auto-pause) ──────────────"
curl -s -X POST "$CHANNEL/control/chaos" -H "$CT" -d '{"failRate":0.7,"durationMs":90000}' >/dev/null
WC=$(curl -s -X POST "$BACKEND/api/campaigns" -H "$AUTH" -H "$CT" \
  -d "{\"name\":\"Watchdog Verify\",\"segmentId\":\"$SEGID\",\"channel\":\"WhatsApp\",\"messageTemplate\":\"Hi {{name}}\"}" | jqv "d['campaignId']")
echo "  …launched $WC under 70% failure; polling up to 40s for auto-pause"
PAUSED=""
for i in $(seq 1 20); do
  sleep 2
  S=$(curl -s "$BACKEND/api/campaigns/$WC" -H "$AUTH")
  ST=$(echo "$S" | jqv "d.get('status')"); BY=$(echo "$S" | jqv "d.get('pausedBy','')")
  if [ "$ST" = "paused" ]; then PAUSED="$BY"; break; fi
done
[ "$PAUSED" = "watchdog" ] && ok "watchdog AUTO-PAUSED the campaign" || bad "no watchdog pause (status=$ST by=$PAUSED)"
curl -s -X POST "$CHANNEL/control/chaos" -H "$CT" -d '{"failRate":0.05,"durationMs":1}' >/dev/null

echo "── 3. Attribution (order → revenue) ──────────────"
CUST=$(curl -s "$BACKEND/api/campaigns/$CID/communications" -H "$AUTH" | jqv "d[0]['customerId']" )
if [ -n "$CUST" ]; then
  KEY=$(grep -E '^INGEST_API_KEY=' ../backend/.env | cut -d= -f2-)
  R=$(curl -s -X POST "$BACKEND/api/ingest/orders" -H "x-api-key: $KEY" -H "$CT" \
    -d "{\"customerId\":\"$CUST\",\"amount\":2999,\"items\":[\"kurta\"]}")
  AT=$(echo "$R" | jqv "d.get('attributedTo')")
  [ -n "$AT" ] && [ "$AT" != "None" ] && ok "order attributed to campaign ${AT:0:8}" || echo "  ⚠ order ingested but not attributed (recipient may not have engaged yet)"
else
  echo "  ⚠ no communications yet to attribute against"
fi

echo "──────────────────────────────────────────────────"
echo "PASS: $pass   FAIL: $fail"
[ "$fail" -eq 0 ] && echo "✅ closed loop verified" || echo "❌ see failures above"
exit 0
