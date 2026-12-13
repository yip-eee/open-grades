import type { D1Database } from './d1.ts';

export type Platform = 'ios' | 'android';

export interface Device {
  token: string;
  platform: Platform;
  failures: number;
}

export type Outcome =
  | { token: string; kind: 'ok'; nextDueAt: number }
  | { token: string; kind: 'retry'; nextDueAt: number }
  | { token: string; kind: 'unregistered' };

/** Device registry on D1. Every method is a single D1 query or batch (one subrequest). */
export class Store {
  private readonly db: D1Database;
  constructor(db: D1Database) {
    this.db = db;
  }

  /** Adds a device or refreshes last_seen. Returns false if the store is full and the token is new. */
  async upsert(token: string, platform: Platform, now: number, maxDevices: number): Promise<boolean> {
    // New devices get their first nudge within a few minutes, spread out.
    const firstDue = now + Math.floor(Math.random() * 5 * 60_000);
    const r = await this.db
      .prepare(
        `INSERT INTO devices (token, platform, created_at, last_seen_at, next_due_at)
         SELECT ?1, ?2, ?3, ?3, ?4
         WHERE EXISTS (SELECT 1 FROM devices WHERE token = ?1) OR (SELECT COUNT(*) FROM devices) < ?5
         ON CONFLICT (token) DO UPDATE SET platform = excluded.platform, last_seen_at = excluded.last_seen_at`,
      )
      .bind(token, platform, now, firstDue, maxDevices)
      .run();
    return r.meta.changes > 0;
  }

  async remove(token: string): Promise<void> {
    await this.db.prepare('DELETE FROM devices WHERE token = ?').bind(token).run();
  }

  async due(now: number, limit: number): Promise<Device[]> {
    const r = await this.db
      .prepare('SELECT token, platform, failures FROM devices WHERE next_due_at <= ? ORDER BY next_due_at LIMIT ?')
      .bind(now, limit)
      .all<Device>();
    return r.results;
  }

  /** Records a whole pass in one batch, and prunes stale devices and old rate-limit rows. */
  async record(outcomes: Outcome[], now: number, staleBefore: number): Promise<number> {
    const stmts = outcomes.map((o) => {
      if (o.kind === 'ok') {
        return this.db.prepare('UPDATE devices SET last_nudged_at = ?, next_due_at = ?, failures = 0 WHERE token = ?').bind(now, o.nextDueAt, o.token);
      }
      if (o.kind === 'retry') {
        return this.db.prepare('UPDATE devices SET next_due_at = ?, failures = failures + 1 WHERE token = ?').bind(o.nextDueAt, o.token);
      }
      return this.db.prepare('DELETE FROM devices WHERE token = ?').bind(o.token);
    });
    stmts.push(this.db.prepare('DELETE FROM devices WHERE last_seen_at < ?').bind(staleBefore));
    stmts.push(this.db.prepare('DELETE FROM rate_limits WHERE window < ?').bind(Math.floor(now / 60_000) - 1));
    const results = await this.db.batch(stmts);
    return results[outcomes.length]!.meta.changes;
  }

  async count(): Promise<number> {
    return (await this.db.prepare('SELECT COUNT(*) AS n FROM devices').first<{ n: number }>())?.n ?? 0;
  }

  /** Increments and returns this minute's request count for a (hashed) client key. */
  async hit(key: string, now: number): Promise<number> {
    const r = await this.db
      .prepare(
        `INSERT INTO rate_limits (key, window, count) VALUES (?, ?, 1)
         ON CONFLICT (key, window) DO UPDATE SET count = count + 1 RETURNING count`,
      )
      .bind(key, Math.floor(now / 60_000))
      .first<{ count: number }>();
    return r?.count ?? 1;
  }

  async cacheGet(names: string[], now: number): Promise<Record<string, string>> {
    if (names.length === 0) return {};
    const r = await this.db
      .prepare(`SELECT name, value FROM cache WHERE expires_at > ? AND name IN (${names.map(() => '?').join(',')})`)
      .bind(now, ...names)
      .all<{ name: string; value: string }>();
    return Object.fromEntries(r.results.map((x) => [x.name, x.value]));
  }

  async cacheSet(name: string, value: string, expiresAt: number): Promise<void> {
    await this.db
      .prepare('INSERT INTO cache (name, value, expires_at) VALUES (?, ?, ?) ON CONFLICT (name) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at')
      .bind(name, value, expiresAt)
      .run();
  }
}
