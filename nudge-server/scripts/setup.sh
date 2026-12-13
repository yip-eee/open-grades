#!/usr/bin/env bash
# One-time Cloudflare setup for the nudge Worker. Safe to re-run.
# Usage (from nudge-server/):  npm run setup
set -euo pipefail
cd "$(dirname "$0")/.."
DB=open-grades-nudge
KEY_FILE=${FCM_KEY_FILE:-firebase-service-account.json}
w() { npx --no-install wrangler "$@"; }

[ -d node_modules/wrangler ] || npm install --no-audit --no-fund

echo "1/5 Cloudflare login"
w whoami >/dev/null 2>&1 || w login

echo "2/5 Database"
id=$(w d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const db=JSON.parse(s).find(d=>d.name===process.argv[1]);process.stdout.write(db?db.uuid:"")})' "$DB")
if [ -z "$id" ]; then
  w d1 create "$DB" >/dev/null
  id=$(w d1 list --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{process.stdout.write(JSON.parse(s).find(d=>d.name===process.argv[1]).uuid)})' "$DB")
fi
sed -i.bak -E "s/^database_id = \".*\"/database_id = \"$id\"/" wrangler.toml && rm -f wrangler.toml.bak
echo "   database_id = $id"

echo "3/5 Tables"
w d1 migrations apply "$DB" --remote

echo "4/5 Deploy"
w deploy

echo "5/5 Firebase key"
if [ -f "$KEY_FILE" ]; then
  w secret put FCM_SERVICE_ACCOUNT < "$KEY_FILE"
else
  echo "   $KEY_FILE not found; skipping (Android nudges stay off until it's set)"
fi
echo "Done. Check it with: curl https://<the workers.dev URL printed above>/healthz"
