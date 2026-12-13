// The to-do list, saved on the phone (expo-sqlite key-value store; localStorage on web).
// Kept apart from settings so a later Classroom import can rewrite it without touching preferences.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { kv } from './kv';
import { makeTodo, setDone, type Todo, type TodoInput } from '@/core/todos';

interface TodoState {
  todos: Todo[];
  /** Adds an item; returns it, or null when the title is blank. */
  add(input: TodoInput): Todo | null;
  update(id: string, patch: Partial<Pick<Todo, 'title' | 'due' | 'classId' | 'notes'>>): void;
  toggle(id: string): void;
  remove(id: string): void;
  clearDone(): void;
}

export const useTodos = create<TodoState>()(
  persist(
    (set, get) => ({
      todos: [],
      add: (input) => {
        const t = makeTodo(input);
        if (t) set({ todos: [...get().todos, t] });
        return t;
      },
      update: (id, patch) =>
        set({
          todos: get().todos.map((t) => {
            if (t.id !== id) return t;
            const next = { ...t, ...patch };
            // An empty value means "remove it", so the saved item stays tidy.
            for (const k of ['due', 'classId', 'notes'] as const) if (!next[k]?.trim()) delete next[k];
            next.title = next.title.trim() || t.title;
            return next;
          }),
        }),
      toggle: (id) => set({ todos: get().todos.map((t) => (t.id === id ? setDone(t, !t.done) : t)) }),
      remove: (id) => set({ todos: get().todos.filter((t) => t.id !== id) }),
      clearDone: () => set({ todos: get().todos.filter((t) => !t.done) }),
    }),
    {
      name: 'open-grades-todos',
      version: 1,
      storage: createJSONStorage(() => kv),
      partialize: (s) => ({ todos: s.todos }),
    },
  ),
);
