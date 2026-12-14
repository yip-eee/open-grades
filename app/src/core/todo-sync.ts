// To-do sync between a student's devices: the wire format, checks on it, and the merge rules.
// Pure TypeScript, shared by the app (storage/todos.ts, sync/todo-sync.ts) and the server
// (api/sync/*, src/server/*), so both sides read the same shapes.
//
// Rules:
// - Offline first. Every edit lands in the local list at once and is marked dirty; a sync sends the
//   dirty items and pulls what other devices changed since the last sync (a server cursor).
// - Last edit wins, per item, by the item's own `updatedAt` (set by the device that made the edit).
// - A deleted item becomes a tombstone (id + deletedAt) until the server has it, so a delete on one
//   phone removes the item on the others instead of it coming back on the next pull.
import type { Todo, TodoSource } from './todos';

/** One item as it travels in either direction. `todo` is absent when `deleted`. */
export interface TodoChange {
  id: string;
  updatedAt: string; // ISO date-time of the edit (or delete)
  deleted: boolean;
  todo?: Omit<Todo, 'id'>;
}

export interface SyncRequest {
  /** Server cursor from the last sync; 0 for the first. */
  since: number;
  changes: TodoChange[];
}

export interface SyncResponse {
  cursor: number;
  /** Items changed on the server after `since` (this request's own changes included). */
  changes: TodoChange[];
  /** True when there are more changes to pull; call again with `cursor`. */
  more: boolean;
}

export const LIMITS = {
  changesPerRequest: 200,
  changesPerResponse: 500,
  itemsPerAccount: 3000,
  idLength: 80,
  titleLength: 500,
  notesLength: 5000,
  urlLength: 2000,
  shortField: 200,
  requestBytes: 1024 * 1024,
} as const;

const SOURCES: TodoSource[] = ['local', 'classroom'];
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9._:-]+$/;

export class SyncFormatError extends Error {}

const isIso = (v: unknown): v is string => typeof v === 'string' && ISO.test(v) && !Number.isNaN(Date.parse(v));
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

/** The time an item last changed, for last-edit-wins. Items saved before sync have no updatedAt. */
export function versionOf(t: Pick<Todo, 'createdAt' | 'completedAt' | 'updatedAt'>): string {
  return t.updatedAt ?? t.completedAt ?? t.createdAt;
}

/** True when ISO time `a` is later than `b` (compares instants, not strings). */
export function isNewer(a: string, b: string): boolean {
  return Date.parse(a) > Date.parse(b);
}

/** Checks one item (without id) and returns a clean copy holding only known fields. */
export function cleanTodo(input: unknown): Omit<Todo, 'id'> {
  if (!input || typeof input !== 'object') throw new SyncFormatError('todo');
  const o = input as Record<string, unknown>;
  const title = typeof o.title === 'string' ? o.title.trim() : '';
  if (!title || title.length > LIMITS.titleLength) throw new SyncFormatError('title');
  if (typeof o.done !== 'boolean') throw new SyncFormatError('done');
  if (!isIso(o.createdAt)) throw new SyncFormatError('createdAt');
  if (!SOURCES.includes(o.source as TodoSource)) throw new SyncFormatError('source');
  const out: Omit<Todo, 'id'> = { title, done: o.done, createdAt: o.createdAt, source: o.source as TodoSource };
  if (o.completedAt !== undefined) {
    if (!isIso(o.completedAt)) throw new SyncFormatError('completedAt');
    if (o.done) out.completedAt = o.completedAt;
  }
  if (o.updatedAt !== undefined) {
    if (!isIso(o.updatedAt)) throw new SyncFormatError('updatedAt');
    out.updatedAt = o.updatedAt;
  }
  if (o.due !== undefined) {
    if (typeof o.due !== 'string' || !DAY.test(o.due)) throw new SyncFormatError('due');
    out.due = o.due;
  }
  if (o.classId !== undefined) {
    if (!isStr(o.classId, LIMITS.shortField)) throw new SyncFormatError('classId');
    if (o.classId) out.classId = o.classId;
  }
  if (o.notes !== undefined) {
    if (!isStr(o.notes, LIMITS.notesLength)) throw new SyncFormatError('notes');
    if (o.notes.trim()) out.notes = o.notes;
  }
  if (o.externalId !== undefined) {
    if (!isStr(o.externalId, LIMITS.shortField)) throw new SyncFormatError('externalId');
    if (o.externalId) out.externalId = o.externalId;
  }
  if (o.externalUrl !== undefined) {
    if (!isStr(o.externalUrl, LIMITS.urlLength) || !/^https:\/\//i.test(o.externalUrl)) throw new SyncFormatError('externalUrl');
    out.externalUrl = o.externalUrl;
  }
  return out;
}

/** Checks a change from the network (either side). Throws SyncFormatError when it doesn't fit. */
export function cleanChange(input: unknown): TodoChange {
  if (!input || typeof input !== 'object') throw new SyncFormatError('change');
  const o = input as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id || o.id.length > LIMITS.idLength || !ID.test(o.id)) throw new SyncFormatError('id');
  if (!isIso(o.updatedAt)) throw new SyncFormatError('updatedAt');
  if (typeof o.deleted !== 'boolean') throw new SyncFormatError('deleted');
  if (o.deleted) return { id: o.id, updatedAt: o.updatedAt, deleted: true };
  return { id: o.id, updatedAt: o.updatedAt, deleted: false, todo: { ...cleanTodo(o.todo), updatedAt: o.updatedAt } };
}

/** Checks the body of POST /api/sync/todos. */
export function parseSyncRequest(input: unknown): SyncRequest {
  if (!input || typeof input !== 'object') throw new SyncFormatError('body');
  const o = input as Record<string, unknown>;
  const since = o.since ?? 0;
  if (typeof since !== 'number' || !Number.isSafeInteger(since) || since < 0) throw new SyncFormatError('since');
  if (!Array.isArray(o.changes) || o.changes.length > LIMITS.changesPerRequest) throw new SyncFormatError('changes');
  // The same id twice in one request: the later edit wins, like it would across two requests.
  const byId = new Map<string, TodoChange>();
  for (const c of o.changes.map(cleanChange)) {
    const prev = byId.get(c.id);
    if (!prev || !isNewer(prev.updatedAt, c.updatedAt)) byId.set(c.id, c);
  }
  return { since, changes: [...byId.values()] };
}

// ---- Client side -----------------------------------------------------------------------------

export interface Tombstone {
  id: string;
  deletedAt: string;
}

/** What the store keeps for sync next to the list itself. */
export interface LocalSyncState {
  todos: Todo[];
  tombstones: Tombstone[];
  /** Ids edited or deleted here since the server last took them. */
  dirty: string[];
}

/** The dirty items as changes to send. Ids that are dirty but gone from both lists are skipped. */
export function pendingChanges(s: LocalSyncState, max: number = LIMITS.changesPerRequest): TodoChange[] {
  const todos = new Map(s.todos.map((t) => [t.id, t]));
  const dead = new Map(s.tombstones.map((t) => [t.id, t]));
  const out: TodoChange[] = [];
  for (const id of s.dirty) {
    if (out.length >= max) break;
    const t = todos.get(id);
    if (t) {
      const { id: _, ...rest } = t;
      out.push({ id, updatedAt: versionOf(t), deleted: false, todo: { ...rest, updatedAt: versionOf(t) } });
    } else {
      const d = dead.get(id);
      if (d) out.push({ id, updatedAt: d.deletedAt, deleted: true });
    }
  }
  return out;
}

/**
 * After the server took `sent`: un-dirties each sent item that wasn't edited again meanwhile, and
 * drops the tombstones the server now has.
 */
export function markSent(s: LocalSyncState, sent: TodoChange[]): LocalSyncState {
  const current = new Map<string, string>();
  for (const t of s.todos) current.set(t.id, versionOf(t));
  for (const d of s.tombstones) if (!current.has(d.id)) current.set(d.id, d.deletedAt);
  const done = new Set(sent.filter((c) => current.get(c.id) === c.updatedAt).map((c) => c.id));
  return {
    todos: s.todos,
    tombstones: s.tombstones.filter((d) => !(done.has(d.id) && sent.some((c) => c.id === d.id && c.deleted))),
    dirty: s.dirty.filter((id) => !done.has(id)),
  };
}

const importKey = (t: Pick<Todo, 'source' | 'externalId'>) => (t.source !== 'local' && t.externalId ? `${t.source}:${t.externalId}` : null);

/**
 * Applies changes pulled from the server. For each item the later edit wins; a local edit that is
 * newer (and still unsent) stays and goes up with the next sync.
 * Two devices importing the same outside item (e.g. one Classroom assignment) give it different
 * ids; when they meet, the smaller id is kept on every device and the other is deleted.
 */
export function applyRemote(s: LocalSyncState, incoming: TodoChange[], now = new Date()): LocalSyncState {
  const todos = new Map(s.todos.map((t) => [t.id, t]));
  const dead = new Map(s.tombstones.map((t) => [t.id, t]));
  const dirty = new Set(s.dirty);

  for (const c of incoming) {
    const local = todos.get(c.id);
    const localTime = local ? versionOf(local) : dead.get(c.id)?.deletedAt;
    if (localTime && dirty.has(c.id) && !isNewer(c.updatedAt, localTime)) continue; // ours is newer
    if (localTime && !dirty.has(c.id) && isNewer(localTime, c.updatedAt)) continue; // stale copy
    dirty.delete(c.id);
    if (c.deleted || !c.todo) {
      todos.delete(c.id);
      dead.delete(c.id);
    } else {
      dead.delete(c.id);
      todos.set(c.id, { ...c.todo, id: c.id, updatedAt: c.updatedAt });
    }
  }

  // One item per outside source id.
  const byImport = new Map<string, string>();
  for (const t of [...todos.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const key = importKey(t);
    if (!key) continue;
    if (!byImport.has(key)) {
      byImport.set(key, t.id);
      continue;
    }
    todos.delete(t.id);
    dead.set(t.id, { id: t.id, deletedAt: now.toISOString() });
    dirty.add(t.id);
  }

  // Keep the list in its old order, with new items at the end.
  const order = s.todos.map((t) => t.id).filter((id) => todos.has(id));
  const known = new Set(order);
  for (const id of todos.keys()) if (!known.has(id)) order.push(id);
  return { todos: order.map((id) => todos.get(id)!), tombstones: [...dead.values()], dirty: [...dirty] };
}
