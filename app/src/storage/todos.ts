// The to-do list, saved on the phone (expo-sqlite key-value store; localStorage on web).
// Kept apart from settings so a later Classroom import can rewrite it without touching preferences.
//
// Sync (sync/todo-sync.ts) works on top of this store: every edit stamps the item's updatedAt and
// marks it dirty, deletes leave a tombstone, and the list remembers which student's synced list it
// is (`account`, an opaque key from our server). The list works the same with sync off or offline.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { kv } from './kv';
import { makeTodo, setDone, type Todo, type TodoInput } from '@/core/todos';
import { applyRemote, markSent, versionOf, type LocalSyncState, type Tombstone, type TodoChange } from '@/core/todo-sync';

interface TodoState {
  todos: Todo[];
  /** Deleted here, not yet taken by the server. */
  tombstones: Tombstone[];
  /** Ids edited or deleted since the last sync. */
  dirty: string[];
  /** Server cursor: changes up to here have been pulled. */
  cursor: number;
  /** Whose synced list this is (opaque key from the sync server); unset until the first link. */
  account?: string;

  /** Adds an item; returns it, or null when the title is blank. */
  add(input: TodoInput): Todo | null;
  update(id: string, patch: Partial<Pick<Todo, 'title' | 'due' | 'classId' | 'notes'>>): void;
  toggle(id: string): void;
  remove(id: string): void;
  clearDone(): void;

  /** Sync: applies what the server sent and moves the cursor. */
  applyServer(changes: TodoChange[], cursor: number): void;
  /** Sync: the server took these changes. */
  confirmSent(sent: TodoChange[]): void;
  /**
   * Sync: ties the list to a student's synced list. The first time, everything here is marked to
   * upload. If it belonged to a different student, it is emptied first (theirs stays on the server).
   */
  bindAccount(account: string): void;
  /** Empties the list and forgets the sync state (another student signed in on this phone). */
  resetForNewAccount(): void;
}

const stamp = () => new Date().toISOString();
const withDirty = (dirty: string[], ...ids: string[]) => [...new Set([...dirty, ...ids])];

export const useTodos = create<TodoState>()(
  persist(
    (set, get) => {
      const syncSlice = (): LocalSyncState => ({ todos: get().todos, tombstones: get().tombstones, dirty: get().dirty });
      return {
        todos: [],
        tombstones: [],
        dirty: [],
        cursor: 0,
        add: (input) => {
          const t = makeTodo(input);
          if (t) set({ todos: [...get().todos, t], dirty: withDirty(get().dirty, t.id) });
          return t;
        },
        update: (id, patch) =>
          set({
            todos: get().todos.map((t) => {
              if (t.id !== id) return t;
              const next = { ...t, ...patch, updatedAt: stamp() };
              // An empty value means "remove it", so the saved item stays tidy.
              for (const k of ['due', 'classId', 'notes'] as const) if (!next[k]?.trim()) delete next[k];
              next.title = next.title.trim() || t.title;
              return next;
            }),
            dirty: withDirty(get().dirty, id),
          }),
        toggle: (id) =>
          set({
            todos: get().todos.map((t) => (t.id === id ? setDone(t, !t.done) : t)),
            dirty: withDirty(get().dirty, id),
          }),
        remove: (id) => {
          if (!get().todos.some((t) => t.id === id)) return;
          set({
            todos: get().todos.filter((t) => t.id !== id),
            tombstones: [...get().tombstones.filter((d) => d.id !== id), { id, deletedAt: stamp() }],
            dirty: withDirty(get().dirty, id),
          });
        },
        clearDone: () => {
          const gone = get().todos.filter((t) => t.done).map((t) => t.id);
          if (!gone.length) return;
          const at = stamp();
          set({
            todos: get().todos.filter((t) => !t.done),
            tombstones: [...get().tombstones.filter((d) => !gone.includes(d.id)), ...gone.map((id) => ({ id, deletedAt: at }))],
            dirty: withDirty(get().dirty, ...gone),
          });
        },

        applyServer: (changes, cursor) => set({ ...applyRemote(syncSlice(), changes), cursor: Math.max(get().cursor, cursor) }),
        confirmSent: (sent) => set(markSent(syncSlice(), sent)),
        bindAccount: (account) => {
          const s = get();
          if (s.account === account) return;
          if (s.account) {
            set({ todos: [], tombstones: [], dirty: [], cursor: 0, account });
            return;
          }
          // First sync on this device: upload everything already here.
          set({ account, cursor: 0, dirty: withDirty(s.dirty, ...s.todos.map((t) => t.id), ...s.tombstones.map((d) => d.id)) });
        },
        resetForNewAccount: () => set({ todos: [], tombstones: [], dirty: [], cursor: 0, account: undefined }),
      };
    },
    {
      name: 'open-grades-todos',
      version: 2,
      storage: createJSONStorage(() => kv),
      partialize: (s) => ({ todos: s.todos, tombstones: s.tombstones, dirty: s.dirty, cursor: s.cursor, account: s.account }),
      migrate: (persisted, version) => migrateTodos(persisted, version),
    },
  ),
);

/**
 * v1 (before sync) kept only `todos`. Those items get an updatedAt and are marked to upload, so the
 * first sync sends them up instead of the server's (empty) list replacing them.
 */
export function migrateTodos(persisted: unknown, version: number) {
  const p = (persisted ?? {}) as Partial<Pick<TodoState, 'todos' | 'tombstones' | 'dirty' | 'cursor' | 'account'>>;
  const todos = Array.isArray(p.todos) ? p.todos : [];
  if (version < 2) {
    const stamped = todos.map((t) => ({ ...t, updatedAt: versionOf(t) }));
    return { todos: stamped, tombstones: [], dirty: stamped.map((t) => t.id), cursor: 0, account: undefined };
  }
  return { todos, tombstones: p.tombstones ?? [], dirty: p.dirty ?? [], cursor: p.cursor ?? 0, account: p.account };
}
