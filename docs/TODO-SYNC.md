# To-do sync

The To-do list is the same on every phone and browser a student signs in on. It stays
offline-first: edits land on the device at once and sync in the background.

## How a device proves who it is

The server never trusts an ID sent by the app.

1. Right after the school portal accepts a sign-in or a refresh, the app sends the portal's
   **session cookies** (never the password) to `POST /api/sync/link`.
   - Phone app: read with the local module `app/modules/portal-cookies` (iOS cookie store and
     the Google/Microsoft web view's store; Android `CookieManager`).
   - Website: the cookies the sign-in relay already keeps in the tab's memory.
2. The server opens one portal page with them (`*.aeries.net` only), reads the student's ID,
   and forgets the cookies. Nothing is logged or stored.
3. It returns a signed token (90 days) for an opaque account key = HMAC(portal host + student ID).
   The database never holds student IDs, names, grades or passwords.

Tradeoff: before this, the phone app never sent anything Aeries-related to our servers. Now it
sends a portal session cookie once per link (about every 11 weeks, or on sign-in). Turning off
**Settings > Sync to-dos across devices** stops all of it.

## Sync

`POST /api/sync/todos` with `Authorization: Bearer <token>` and `{ since, changes }`.
The reply has the changes after `since` and a new cursor.

- Last edit wins per item, by the item's `updatedAt`.
- Deletes are tombstones, so they reach the other devices.
- The first sync on a device uploads the list already there (the v1 to-do store migrates to v2
  and marks every item to upload).
- A different student signing in on the same device: the last student's unsent edits are sent
  to their own list, then the device switches to the new student's list.

Code: `app/src/core/todo-sync.ts` (wire format, merge rules), `app/src/storage/todos.ts` (store),
`app/src/sync/todo-sync.ts` (client), `app/src/server/` + `app/api/sync/` (server).

## Server setup (Vercel project `open-grades`)

- `DATABASE_URL`: Neon project `open-grades`. Schema: `app/src/server/migrations/001_todos.sql`.
- `SYNC_SECRET`: random, 32+ characters. Changing it signs everyone out of sync **and orphans every
  synced list** (account keys are derived from it).
