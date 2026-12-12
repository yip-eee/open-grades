// Device registry. Holds ONLY: push token, platform, timestamps and a failure counter.
// No names, districts, grades or IPs. Uses Node's built-in SQLite (node:sqlite).
import { DatabaseSync } from 'node:sqlite';

export type Platform = 'ios' | 'android';

export interface Device {
  token: string;
  platform: Platform;
  createdAt: number;
  lastSeenAt: number;
  lastNudgedAt: number | null;
  nextDueAt: number;
  failures: number;
}

export interface DeviceStore {
  /** Adds a device or refreshes last_seen. Returns false if the store is full. */
  upsert(token: string, platform: Platform, now: number, maxDevices: number): boolean;
  remove(token: string): void;
  /** Devices whose next nudge is due, oldest first. */
  due(now: number, limit: number): Device[];
  markNudged(token: string, now: number, nextDueAt: number): void;
  markFailed(token: string, nextDueAt: number): void;
  /** Deletes devices the app hasn't re-registered since `before`. Returns how many. */
  pruneStale(before: number): number;
  count(): number;
  close(): void;
}

interface Row {
  token: string;
  platform: Platform;
  created_at: number;
  last_seen_at: number;
  last_nudged_at: number | null;
  next_due_at: number;
  failures: number;
}

export function openStore(path: string): DeviceStore {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS devices (
      token          TEXT PRIMARY KEY,
      platform       TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
      created_at     INTEGER NOT NULL,
      last_seen_at   INTEGER NOT NULL,
      last_nudged_at INTEGER,
      next_due_at    INTEGER NOT NULL,
      failures       INTEGER NOT NULL DEFAULT 0
    ) STRICT;
    CREATE INDEX IF NOT EXISTS devices_due ON devices (next_due_at);
  `);

  const exists = db.prepare('SELECT 1 FROM devices WHERE token = ?');
  const count = db.prepare('SELECT COUNT(*) AS n FROM devices');
  const insert = db.prepare(`
    INSERT INTO devices (token, platform, created_at, last_seen_at, next_due_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (token) DO UPDATE SET platform = excluded.platform, last_seen_at = excluded.last_seen_at
  `);
  const del = db.prepare('DELETE FROM devices WHERE token = ?');
  const due = db.prepare('SELECT * FROM devices WHERE next_due_at <= ? ORDER BY next_due_at LIMIT ?');
  const nudged = db.prepare('UPDATE devices SET last_nudged_at = ?, next_due_at = ?, failures = 0 WHERE token = ?');
  const failed = db.prepare('UPDATE devices SET next_due_at = ?, failures = failures + 1 WHERE token = ?');
  const prune = db.prepare('DELETE FROM devices WHERE last_seen_at < ?');

  const toDevice = (r: Row): Device => ({
    token: r.token,
    platform: r.platform,
    createdAt: r.created_at,
    lastSeenAt: r.last_seen_at,
    lastNudgedAt: r.last_nudged_at,
    nextDueAt: r.next_due_at,
    failures: r.failures,
  });

  return {
    upsert(token, platform, now, maxDevices) {
      if (!exists.get(token) && (count.get() as { n: number }).n >= maxDevices) return false;
      // New devices get their first nudge within a few minutes, spread out.
      insert.run(token, platform, now, now, now + Math.floor(Math.random() * 5 * 60_000));
      return true;
    },
    remove(token) {
      del.run(token);
    },
    due(now, limit) {
      return (due.all(now, limit) as unknown as Row[]).map(toDevice);
    },
    markNudged(token, now, nextDueAt) {
      nudged.run(now, nextDueAt, token);
    },
    markFailed(token, nextDueAt) {
      failed.run(nextDueAt, token);
    },
    pruneStale(before) {
      return Number(prune.run(before).changes);
    },
    count() {
      return (count.get() as { n: number }).n;
    },
    close() {
      db.close();
    },
  };
}
