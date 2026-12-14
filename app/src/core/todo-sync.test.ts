import { describe, expect, it } from 'vitest';
import { applyRemote, cleanChange, isNewer, markSent, parseSyncRequest, pendingChanges, SyncFormatError, versionOf, type LocalSyncState, type TodoChange } from './todo-sync';
import type { Todo } from './todos';

const T0 = '2026-12-01T00:00:00.000Z';
const T1 = '2026-12-02T00:00:00.000Z';
const T2 = '2026-12-03T00:00:00.000Z';

function todo(id: string, extra: Partial<Todo> = {}): Todo {
  return { id, title: id.toUpperCase(), done: false, createdAt: T0, source: 'local', ...extra };
}

const remote = (id: string, updatedAt: string, extra: Partial<Todo> = {}): TodoChange => {
  const { id: _, ...rest } = todo(id, { ...extra, updatedAt });
  return { id, updatedAt, deleted: false, todo: rest };
};

const state = (s: Partial<LocalSyncState>): LocalSyncState => ({ todos: [], tombstones: [], dirty: [], ...s });

describe('versionOf / isNewer', () => {
  it('falls back to completion then creation time for items saved before sync', () => {
    expect(versionOf(todo('a'))).toBe(T0);
    expect(versionOf(todo('a', { completedAt: T1 }))).toBe(T1);
    expect(versionOf(todo('a', { completedAt: T1, updatedAt: T2 }))).toBe(T2);
  });

  it('compares instants, not strings', () => {
    expect(isNewer('2026-12-02T00:00:00+01:00', '2026-12-01T23:30:00Z')).toBe(false);
    expect(isNewer(T2, T1)).toBe(true);
  });
});

describe('checking changes from the network', () => {
  it('keeps only known fields and trims the title', () => {
    const c = cleanChange({ id: 'todo-1', updatedAt: T1, deleted: false, todo: { title: ' Lab ', done: false, createdAt: T0, source: 'local', evil: '<script>', notes: '  ' } });
    expect(c.todo).toEqual({ title: 'Lab', done: false, createdAt: T0, source: 'local', updatedAt: T1 });
  });

  it('refuses bad ids, dates, sources and links', () => {
    const ok = { title: 'x', done: false, createdAt: T0, source: 'local' };
    expect(() => cleanChange({ id: 'a b', updatedAt: T1, deleted: false, todo: ok })).toThrow(SyncFormatError);
    expect(() => cleanChange({ id: 'a', updatedAt: 'yesterday', deleted: false, todo: ok })).toThrow(SyncFormatError);
    expect(() => cleanChange({ id: 'a', updatedAt: T1, deleted: false, todo: { ...ok, source: 'aeries' } })).toThrow(SyncFormatError);
    expect(() => cleanChange({ id: 'a', updatedAt: T1, deleted: false, todo: { ...ok, externalUrl: 'javascript:alert(1)' } })).toThrow(SyncFormatError);
    expect(() => cleanChange({ id: 'a', updatedAt: T1, deleted: false, todo: { ...ok, due: '12/14' } })).toThrow(SyncFormatError);
    expect(() => cleanChange({ id: 'a', updatedAt: T1, deleted: false, todo: { ...ok, title: '   ' } })).toThrow(SyncFormatError);
  });

  it('a delete carries no item', () => {
    expect(cleanChange({ id: 'a', updatedAt: T1, deleted: true, todo: { title: 'secret' } })).toEqual({ id: 'a', updatedAt: T1, deleted: true });
  });

  it('caps the request and keeps the later of two edits to one id', () => {
    expect(() => parseSyncRequest({ since: -1, changes: [] })).toThrow(SyncFormatError);
    expect(() => parseSyncRequest({ since: 0, changes: Array.from({ length: 201 }, (_, i) => ({ id: `a${i}`, updatedAt: T1, deleted: true })) })).toThrow(SyncFormatError);
    const req = parseSyncRequest({ since: 3, changes: [{ id: 'a', updatedAt: T2, deleted: true }, remote('a', T1)] });
    expect(req).toEqual({ since: 3, changes: [{ id: 'a', updatedAt: T2, deleted: true }] });
  });
});

describe('pendingChanges / markSent', () => {
  it('sends dirty items and tombstones', () => {
    const s = state({ todos: [todo('a', { updatedAt: T1 }), todo('b')], tombstones: [{ id: 'c', deletedAt: T2 }], dirty: ['a', 'c', 'gone'] });
    const out = pendingChanges(s);
    expect(out.map((c) => [c.id, c.deleted, c.updatedAt])).toEqual([
      ['a', false, T1],
      ['c', true, T2],
    ]);
    expect(out[0].todo).toMatchObject({ title: 'A', updatedAt: T1 });
    expect(out[0].todo).not.toHaveProperty('id');
  });

  it('keeps an item dirty when it was edited again while the request was out', () => {
    const s = state({ todos: [todo('a', { updatedAt: T1 })], tombstones: [{ id: 'c', deletedAt: T2 }], dirty: ['a', 'c'] });
    const sent = pendingChanges(s);
    const edited = { ...s, todos: [todo('a', { updatedAt: T2, title: 'newer' })] };
    const after = markSent(edited, sent);
    expect(after.dirty).toEqual(['a']);
    expect(after.tombstones).toEqual([]);
  });
});

describe('applyRemote', () => {
  it('adds, updates and deletes from the server', () => {
    const s = state({ todos: [todo('a', { updatedAt: T0 }), todo('b', { updatedAt: T0 })] });
    const out = applyRemote(s, [remote('a', T1, { title: 'Edited elsewhere' }), { id: 'b', updatedAt: T1, deleted: true }, remote('c', T1)]);
    expect(out.todos.map((t) => [t.id, t.title])).toEqual([
      ['a', 'Edited elsewhere'],
      ['c', 'C'],
    ]);
  });

  it('keeps a newer unsent local edit, takes a newer remote one', () => {
    const s = state({ todos: [todo('a', { updatedAt: T2, title: 'mine' }), todo('b', { updatedAt: T0, title: 'old' })], dirty: ['a', 'b'] });
    const out = applyRemote(s, [remote('a', T1, { title: 'theirs' }), remote('b', T1, { title: 'theirs' })]);
    expect(out.todos.map((t) => t.title)).toEqual(['mine', 'theirs']);
    expect(out.dirty).toEqual(['a']);
  });

  it('a local delete beats an older remote edit; a newer remote edit brings the item back', () => {
    const s = state({ tombstones: [{ id: 'a', deletedAt: T1 }, { id: 'b', deletedAt: T1 }], dirty: ['a', 'b'] });
    const out = applyRemote(s, [remote('a', T0), remote('b', T2)]);
    expect(out.todos.map((t) => t.id)).toEqual(['b']);
    expect(out.tombstones).toEqual([{ id: 'a', deletedAt: T1 }]);
    expect(out.dirty).toEqual(['a']);
  });

  it('ignores the echo of its own change', () => {
    const s = state({ todos: [todo('a', { updatedAt: T1, title: 'mine' })] });
    expect(applyRemote(s, [remote('a', T1, { title: 'mine' })]).todos[0].title).toBe('mine');
  });

  it('keeps one copy of an imported item that two devices added under different ids', () => {
    const now = new Date(T2);
    const local = todo('todo-b', { source: 'classroom', externalId: 'cw1', updatedAt: T0 });
    const s = state({ todos: [todo('mine'), local] });
    const out = applyRemote(s, [remote('todo-a', T0, { source: 'classroom', externalId: 'cw1' })], now);
    expect(out.todos.map((t) => t.id)).toEqual(['mine', 'todo-a']);
    expect(out.tombstones).toEqual([{ id: 'todo-b', deletedAt: T2 }]);
    expect(out.dirty).toEqual(['todo-b']);
  });

  it('two devices end up with the same list after syncing both ways', () => {
    // Device A and B start from the same synced list and edit offline.
    const base = [todo('x', { updatedAt: T0 }), todo('y', { updatedAt: T0 })];
    let a = state({ todos: [{ ...base[0], done: true, completedAt: T1, updatedAt: T1 }, base[1], todo('a-new', { updatedAt: T1 })], dirty: ['x', 'a-new'] });
    let b = state({ todos: [base[0]], tombstones: [{ id: 'y', deletedAt: T2 }], dirty: ['y'] });
    const server = new Map<string, TodoChange>();
    const push = (s: LocalSyncState) => {
      const sent = pendingChanges(s);
      for (const c of sent) {
        const prev = server.get(c.id);
        if (!prev || isNewer(c.updatedAt, prev.updatedAt)) server.set(c.id, c);
      }
      return applyRemote(markSent(s, sent), [...server.values()]);
    };
    a = push(a);
    b = push(b);
    a = push(a);
    const view = (s: LocalSyncState) => s.todos.map((t) => `${t.id}:${t.done}`).sort();
    expect(view(a)).toEqual(view(b));
    expect(view(a)).toEqual(['a-new:false', 'x:true']);
    expect(a.dirty).toEqual([]);
    expect(b.dirty).toEqual([]);
  });
});
