// Server only. Synced to-do items in Neon Postgres, one row per item per student account.
//
//   todos(account, id) -> data (the item, jsonb), deleted, updated_at (the edit time, from the
//   device), seq (server change counter; a device pulls rows with seq above its cursor)
//
// Rows are never removed: a delete keeps a tombstone row (deleted = true, data = null) so every
// device learns about it. The schema is in src/server/migrations/001_todos.sql.
import { neon } from '@neondatabase/serverless';
import { LIMITS, type TodoChange } from '../core/todo-sync';

export interface TodoStore {
  /** Writes the changes that are newer than what is stored, then returns changes after `since`. */
  sync(account: string, since: number, changes: TodoChange[]): Promise<{ rows: TodoChange[]; cursor: number; more: boolean; full?: boolean }>;
}

interface Row {
  id: string;
  data: TodoChange['todo'] | null;
  deleted: boolean;
  updated_at: string | Date;
  seq: string | number;
}

const iso = (v: string | Date) => (v instanceof Date ? v : new Date(v)).toISOString();

export function neonStore(databaseUrl: string): TodoStore {
  const sql = neon(databaseUrl);
  return {
    async sync(account, since, changes) {
      const payload = JSON.stringify(
        changes.map((c) => ({ id: c.id, data: c.deleted ? null : c.todo, deleted: c.deleted, updated_at: c.updatedAt })),
      );
      const limit = LIMITS.changesPerResponse;
      // One transaction, serialized per account (advisory lock), so the seq numbers one device
      // sees are always complete: no row with a smaller seq can commit after it pulled.
      const results = await sql.transaction((tx) => [
        tx`SELECT pg_advisory_xact_lock(hashtext(${account}))`,
        tx`SELECT count(*)::int AS n FROM todos WHERE account = ${account} AND NOT deleted`,
        tx`INSERT INTO todos (account, id, data, deleted, updated_at, seq)
           SELECT ${account}, c.id, c.data, c.deleted, c.updated_at, nextval('todo_seq')
           FROM jsonb_to_recordset(${payload}::jsonb) AS c(id text, data jsonb, deleted boolean, updated_at timestamptz)
           WHERE c.deleted
              OR EXISTS (SELECT 1 FROM todos t WHERE t.account = ${account} AND t.id = c.id)
              OR (SELECT count(*) FROM todos WHERE account = ${account} AND NOT deleted) < ${LIMITS.itemsPerAccount}
           ON CONFLICT (account, id) DO UPDATE
             SET data = EXCLUDED.data, deleted = EXCLUDED.deleted, updated_at = EXCLUDED.updated_at, seq = EXCLUDED.seq
             WHERE todos.updated_at < EXCLUDED.updated_at`,
        tx`SELECT id, data, deleted, updated_at, seq FROM todos
           WHERE account = ${account} AND seq > ${since}
           ORDER BY seq LIMIT ${limit + 1}`,
      ]);
      const count = (results[1] as { n: number }[])[0]?.n ?? 0;
      const rows = results[3] as Row[];
      const more = rows.length > limit;
      const page = rows.slice(0, limit);
      return {
        rows: page.map((r) =>
          r.deleted || !r.data
            ? { id: r.id, updatedAt: iso(r.updated_at), deleted: true }
            : { id: r.id, updatedAt: iso(r.updated_at), deleted: false, todo: { ...r.data, updatedAt: iso(r.updated_at) } },
        ),
        cursor: page.length ? Number(page[page.length - 1].seq) : since,
        more,
        full: count >= LIMITS.itemsPerAccount,
      };
    },
  };
}
