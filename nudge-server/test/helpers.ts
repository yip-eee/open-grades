import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { D1Database, D1PreparedStatement, D1Result } from '../src/d1.ts';
import type { Env } from '../src/env.ts';

export function ecKey() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  return { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey };
}

export function rsaKey() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { pem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), publicKey };
}

export const IOS_TOKEN = 'a'.repeat(64);
export const ANDROID_TOKEN = 'fGcM_token:' + 'x'.repeat(140);

/** D1 stand-in over node:sqlite, with the same migrations. Counts queries like D1 subrequests. */
export function fakeD1(): D1Database & { queries: number; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  const stmt = (sql: string, params: unknown[] = []): D1PreparedStatement & { exec(): D1Result<unknown> } => {
    const s = {
      bind: (...p: unknown[]) => stmt(sql, p),
      exec(): D1Result<unknown> {
        const p = raw.prepare(sql);
        if (/^\s*select|returning/i.test(sql)) {
          const rows = p.all(...(params as never[]));
          return { results: rows, meta: { changes: 0 } };
        }
        const r = p.run(...(params as never[]));
        return { results: [], meta: { changes: Number(r.changes) } };
      },
      async first<T>() { db.queries++; return (s.exec().results[0] as T) ?? null; },
      async all<T>() { db.queries++; return s.exec() as D1Result<T>; },
      async run() { db.queries++; return s.exec(); },
    };
    return s;
  };
  const db = {
    queries: 0,
    raw,
    prepare: (sql: string) => stmt(sql),
    async batch(list: D1PreparedStatement[]) {
      db.queries++;
      raw.exec('BEGIN');
      try {
        const out = list.map((x) => (x as ReturnType<typeof stmt>).exec());
        raw.exec('COMMIT');
        return out;
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return db;
}

export function env(extra: Partial<Env> = {}): Env & { DB: ReturnType<typeof fakeD1> } {
  return { DB: fakeD1(), ...extra } as Env & { DB: ReturnType<typeof fakeD1> };
}
