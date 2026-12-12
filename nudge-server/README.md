# Nudge server

Optional. Sends a silent push to each registered phone about once an hour so iOS (and Android)
wake the app to refresh grades in the background. The phone does all the portal work.

What it stores: push token, platform, created and last-nudged timestamps. Nothing else.
What it never sees: names, districts, credentials, grades.

```sh
cp .env.example .env   # fill in APNs and FCM keys
npm install
npm run dev
```
