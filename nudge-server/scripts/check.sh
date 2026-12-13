#!/usr/bin/env bash
# Live check of the deployed nudge Worker: health, registration, and a real FCM round trip.
# Registers a fake Android token, makes it due now, and waits for the cron pass. Google only
# rejects the token (and the Worker deletes it) if our Firebase login worked.
# Usage (from nudge-server/):  npm run check -- https://open-grades-nudge.<you>.workers.dev
set -euo pipefail
cd "$(dirname "$0")/.."
URL=${1:?usage: npm run check -- https://open-grades-nudge.<you>.workers.dev}
URL=${URL%/}
DB=open-grades-nudge
w() { npx --no-install wrangler "$@"; }
TOKEN="check_$(date +%s):$(head -c 120 /dev/zero | tr '\0' 'x')"

echo "1/3 Health: $(curl -s -m 15 "$URL/healthz")"
code=$(curl -s -m 15 -o /dev/null -w '%{http_code}' -X POST -H 'content-type: application/json' \
  --data "{\"token\":\"$TOKEN\",\"platform\":\"android\"}" "$URL/v1/devices")
echo "2/3 Register test device: HTTP $code (want 204)"
[ "$code" = 204 ] || exit 1
w d1 execute "$DB" --remote --command "UPDATE devices SET next_due_at = 0 WHERE token = '$TOKEN'" >/dev/null

echo "3/3 Waiting for the next cron pass (up to 3 minutes)..."
for _ in $(seq 18); do
  sleep 10
  n=$(w d1 execute "$DB" --remote --json --command "SELECT COUNT(*) AS n, MAX(failures) AS f FROM devices WHERE token = '$TOKEN'" \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s)[0].results[0];process.stdout.write(`${r.n} ${r.f ?? 0}`)})')
  set -- $n
  if [ "$1" = 0 ]; then echo "PASS: Firebase accepted our login and rejected the fake token, so Android pushes will work."; exit 0; fi
  if [ "$2" != 0 ]; then
    w d1 execute "$DB" --remote --command "DELETE FROM devices WHERE token = '$TOKEN'" >/dev/null
    echo "FAIL: the push didn't go through. Run 'npx wrangler tail' for a minute and send Claude what it prints."; exit 1
  fi
done
w d1 execute "$DB" --remote --command "DELETE FROM devices WHERE token = '$TOKEN'" >/dev/null
echo "FAIL: no cron pass ran in 3 minutes. Check the Worker's Triggers tab in the Cloudflare dashboard."; exit 1
