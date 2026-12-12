// What-if (calculator mode) edits, per class. Kept in memory only: they reset when the app restarts.
import { create } from 'zustand';
import type { WhatIfChange } from '@/core/grades';

interface WhatIfState {
  changes: Record<string, WhatIfChange[]>; // by class id
  upsert(classId: string, change: WhatIfChange): void;
  drop(classId: string, id: string): void; // forget the edit (back to the real score)
  reset(classId: string): void;
}

export const useWhatIf = create<WhatIfState>((set) => ({
  changes: {},
  upsert: (classId, change) =>
    set((s) => {
      const list = s.changes[classId] ?? [];
      const old = list.find((c) => c.id === change.id);
      const next = old ? list.map((c) => (c.id === change.id ? { ...c, ...change } : c)) : [...list, change];
      return { changes: { ...s.changes, [classId]: next } };
    }),
  drop: (classId, id) =>
    set((s) => ({ changes: { ...s.changes, [classId]: (s.changes[classId] ?? []).filter((c) => c.id !== id) } })),
  reset: (classId) => set((s) => ({ changes: { ...s.changes, [classId]: [] } })),
}));

/** Ids of mock assignments start with this, so the UI can tell them apart. */
export const MOCK_PREFIX = 'mock-';
