# Open Grades (working name)

A free grade app for students on iOS and Android. It signs in to the school's student portal
from the phone, keeps the password in the device keychain, and never sends grades to a server.

Plan: https://claude.ai/artifact/FNDWxw8AYhRWmq19WWS8kX

## Layout

```
app/                     Expo (SDK 58) + Expo Router app
  index.ts               entry: defines background tasks, then loads the router
  src/app/               screens (tabs: Grades, Schedule, GPA, Settings; sign-in, class, what-if)
  src/core/              pure TypeScript, tested with Vitest (no React Native imports)
    types.ts             normalized data model shared by every portal
    portal.ts            PortalAdapter interface + LoginError / ParseError
    http.ts              HttpClient interface (fake it in tests)
    adapters/aeries/     Aeries adapter, parsers, fixtures
    grades/              what-if, minimum score, GPA
    diff.ts              snapshot diff for change markers and alerts
  src/storage/           keychain (expo-secure-store), SQLite cache, settings/customization
  src/sync/              refresh cycle + local notifications
  src/push/              registration with the nudge server
  src/theme/, src/widgets/
nudge-server/            optional silent-push server (tokens only)
```

Everything is stubbed with `TODO` errors; screens render placeholders.

## Run

```sh
cd app
npm install
npx expo start          # widgets, background tasks and secure store need a dev build:
npx expo run:ios        # or: npx eas-cli@latest build --profile development
npm test                # Vitest (src/core)
npm run typecheck
```

Before release: replace `com.example.opengrades` in `app/app.json` with your own bundle ID.
