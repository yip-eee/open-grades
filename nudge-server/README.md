# Nudge server

Optional. Sends a silent push to each registered phone about once an hour so iOS (and Android)
wake the app to refresh grades in the background. The phone does all the portal work.

**Stores:** push token, platform, created / last-seen / last-nudged timestamps, a failure counter.
**Never sees:** names, districts, credentials, grades. Request bodies, tokens and IPs are not logged.

Node 22.13+ with no runtime dependencies (`node:http`, `node:http2`, `node:sqlite`, `node:crypto`).

```sh
cp .env.example .env   # fill in APNs and FCM credentials (see below)
npm install
npm test               # 31 tests, all mocked; no credentials needed
set -a; . ./.env; set +a; npm start
```

## API

| Method | Path | Body | Result |
|---|---|---|---|
| `POST` | `/v1/devices` | `{"token": "...", "platform": "ios" \| "android"}` | `204`, or `400` / `413` / `415` / `429` / `503` |
| `DELETE` | `/v1/devices` | `{"token": "..."}` | `204` whether or not it existed |
| `GET` | `/healthz` | | `200 ok` |

`Content-Type: application/json` is required. Bodies are capped at 8 KB. The token goes in the
body, never the URL, so it doesn't end up in proxy access logs. If `APP_KEY` is set, requests need
a matching `x-app-key` header.

The app (`app/src/push/nudge.ts`) registers after sign-in, re-registers at most once a day and
whenever the OS rotates the token, and unregisters on sign-out. Devices that stop re-registering
are deleted after `STALE_DAYS`.

## Scheduling

Every minute the server prunes stale devices, then sends to up to 500 devices that are due,
20 at a time. After a successful push the next one is due in `NUDGE_INTERVAL_MINUTES` ±10%.
Failures back off 2, 4, 8... minutes up to the interval. Tokens that APNs or FCM report as dead
(`410`, `BadDeviceToken`, `DeviceTokenNotForTopic`, `UNREGISTERED`, `SENDER_ID_MISMATCH`, `INVALID_ARGUMENT`) are deleted.

- **iOS:** `apns-push-type: background`, `apns-priority: 5`, payload `{"aps":{"content-available":1}}`,
  expires after one interval. Provider JWT (ES256) is reused for 50 minutes as Apple requires.
- **Android:** FCM HTTP v1 data-only message `{"nudge":"1"}`, TTL one interval. OAuth access token
  from the service account is cached until 5 minutes before expiry.

## Credentials needed (none are in the repo)

1. **APNs** (needs a paid Apple Developer account): Certificates, Identifiers & Profiles > Keys > +,
   enable *Apple Push Notifications service*, download `AuthKey_XXXXXXXXXX.p8` (one download only).
   Set `APNS_KEY_ID` (from the file name), `APNS_TEAM_ID` (top right of the developer portal),
   `APNS_BUNDLE_ID` (must match `ios.bundleIdentifier` in `app/app.json`), and `APNS_KEY_PATH` or `APNS_KEY_B64`.
   Use `APNS_PRODUCTION=true` for TestFlight and App Store builds, `false` for dev builds.
2. **FCM** (free): create a Firebase project, add the Android app with the package name from
   `app/app.json`, then Project settings > Service accounts > Generate new private key.
   Set `FCM_SERVICE_ACCOUNT_PATH` or `FCM_SERVICE_ACCOUNT_B64`. The app also needs that project's
   `google-services.json` (`android.googleServicesFile` in `app.json`) for FCM tokens.

`.env`, `*.p8`, `*service-account*.json` and `*.db` are git-ignored. On hosts without a filesystem
for secrets, use the `_B64` variables: `base64 -i AuthKey_XXXX.p8 | tr -d '\n'`.

## Deploying (Fly.io, fits in the free plan)

Fly's free plan includes $5 of usage a month once a card is added. This server uses about $2.40:
a 256 MB machine ($2.19), a 1 GB volume ($0.15) and a few cents of bandwidth. HTTPS on
`<app>.fly.dev` and a shared IPv4 address are included. Run these on your Mac from `nudge-server/`:

```sh
brew install flyctl
fly auth signup            # or: fly auth login. Then add a card at fly.io/dashboard to unlock the $5 plan
fly launch --copy-config --no-deploy --name open-grades-nudge   # say no to databases/Redis
fly volumes create nudge_data --size 1 --region iad --yes
fly secrets set FCM_SERVICE_ACCOUNT_B64="$(base64 -i firebase-service-account.json | tr -d '\n')"
fly deploy --ha=false      # one machine: the scheduler isn't built for replicas
curl https://open-grades-nudge.fly.dev/healthz   # -> ok
fly logs                   # should NOT say "FCM not configured"
```

Later, for iPhones: `fly secrets set APNS_KEY_ID=... APNS_TEAM_ID=... APNS_BUNDLE_ID=io.github.yipeee.opengrades APNS_PRODUCTION=true APNS_KEY_B64="$(base64 -i AuthKey_XXXX.p8 | tr -d '\n')"`.
Secrets are encrypted by Fly and never stored in the repo. Put the server URL in the app's
nudge server setting (`https://open-grades-nudge.fly.dev`).

Any other host works too if it runs Node 22 with a small persistent disk for `DB_PATH`,
terminates TLS in front, and runs a single instance. Set `TRUST_PROXY=true` only behind a proxy.

## Security notes

- Registration is open by design: there are no accounts. The worst an abuser can do is make the
  server send contentless wake-ups to tokens, which only work for genuine tokens of this app.
  Limits: per-IP rate limit, `MAX_DEVICES` cap, strict token formats, no extra fields accepted,
  stale pruning, and optional `APP_KEY`. `APP_KEY` ships inside the app, so it is a speed bump,
  not authentication. Stronger options if abuse ever shows up: App Attest / Play Integrity.
- Unregister needs the token itself, which only the device knows; the reply never reveals
  whether a token was registered.
- `X-Forwarded-For` is ignored unless `TRUST_PROXY=true`, and then only its right-most entry is used.
- Timeouts on headers (5 s) and requests (10 s); body size checked before and while reading.
- FCM's signed assertion is only ever sent to `oauth2.googleapis.com`, whatever `token_uri` says.
- SQLite runs with `secure_delete` so removed tokens are overwritten on disk.
