import { beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.mock('./kv', () => ({
  kv: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
}));

const { useTodos, migrateTodos } = await import('./todos');

const v1Item = { id: 'todo-old', title: 'Old', done: true, createdAt: '2026-12-01T00:00:00.000Z', completedAt: '2026-12-02T00:00:00.000Z', source: 'local' };

describe('to-do store with sync', () => {
  beforeEach(() => {
    mem.clear();
    useTodos.setState({ todos: [], tombstones: [], dirty: [], cursor: 0, account: undefined });
  });

  it('upgrades a v1 list so every item uploads on the first sync', () => {
    const out = migrateTodos({ todos: [v1Item] }, 1);
    expect(out.todos[0]).toMatchObject({ id: 'todo-old', updatedAt: '2026-12-02T00:00:00.000Z' });
    expect(out.dirty).toEqual(['todo-old']);
    expect(out.account).toBeUndefined();
  });

  it('loads a v1 list saved before sync without losing it', async () => {
    mem.set('open-grades-todos', JSON.stringify({ state: { todos: [v1Item] }, version: 1 }));
    await useTodos.persist.rehydrate();
    expect(useTodos.getState().todos.map((t) => t.id)).toEqual(['todo-old']);
    expect(useTodos.getState().dirty).toEqual(['todo-old']);
  });

  it('marks edits dirty, stamps them, and leaves a tombstone on delete', () => {
    const s = useTodos.getState();
    const t = s.add({ title: 'Essay' })!;
    useTodos.getState().toggle(t.id);
    expect(useTodos.getState().todos[0].updatedAt).toBeTruthy();
    useTodos.getState().clearDone();
    expect(useTodos.getState().todos).toEqual([]);
    expect(useTodos.getState().tombstones.map((d) => d.id)).toEqual([t.id]);
    expect(useTodos.getState().dirty).toEqual([t.id]);
  });

  it('first link keeps the list and uploads it; a different student starts empty', () => {
    const a = useTodos.getState().add({ title: 'Mine' })!;
    useTodos.setState({ dirty: [] });
    useTodos.getState().bindAccount('acct-1');
    expect(useTodos.getState().todos.map((t) => t.id)).toEqual([a.id]);
    expect(useTodos.getState().dirty).toEqual([a.id]);

    useTodos.getState().bindAccount('acct-1'); // same student: nothing changes
    expect(useTodos.getState().todos).toHaveLength(1);

    useTodos.getState().bindAccount('acct-2');
    expect(useTodos.getState()).toMatchObject({ todos: [], dirty: [], cursor: 0, account: 'acct-2' });
  });
});
