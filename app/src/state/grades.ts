// Grades shown by the screens. Filled from the saved snapshot on launch, then from each refresh.
import { create } from 'zustand';
import type { Assignment, Category, SchoolClass, Snapshot, Term } from '@/core/types';

export type SyncStatus =
  | 'idle'
  | 'syncing'
  | 'signed-out' // no saved sign-in: show the sign-in screen
  | 'needs-sign-in' // saved sign-in stopped working (password changed, SSO expired): ask once
  | 'offline'
  | 'error';

interface GradesState {
  terms: Term[];
  classes: SchoolClass[];
  assignments: Record<string, Assignment[]>; // by class id
  categories: Record<string, Category[]>; // by class id
  fetchedAt?: string;
  status: SyncStatus;
  hydrated: boolean; // saved snapshot has been loaded
  setClasses(classes: SchoolClass[]): void;
  setDetails(classId: string, details: { assignments: Assignment[]; categories: Category[] }): void;
  applySnapshot(snapshot: Snapshot): void;
  setStatus(status: SyncStatus): void;
  setHydrated(): void;
  clear(): void;
}

export const useGrades = create<GradesState>((set) => ({
  terms: [],
  classes: [],
  assignments: {},
  categories: {},
  status: 'idle',
  hydrated: false,
  setClasses: (classes) => set({ classes, fetchedAt: new Date().toISOString() }),
  setDetails: (classId, { assignments, categories }) =>
    set((s) => ({
      assignments: { ...s.assignments, [classId]: assignments },
      categories: { ...s.categories, [classId]: categories },
    })),
  applySnapshot: (snap) => {
    const assignments: Record<string, Assignment[]> = {};
    for (const a of snap.assignments) (assignments[a.classId] ??= []).push(a);
    const categories: Record<string, Category[]> = {};
    for (const c of snap.classes) if (c.categories) categories[c.id] = c.categories;
    set({ terms: snap.terms, classes: snap.classes, assignments, categories, fetchedAt: snap.fetchedAt });
  },
  setStatus: (status) => set({ status }),
  setHydrated: () => set({ hydrated: true }),
  clear: () => set({ terms: [], classes: [], assignments: {}, categories: {}, fetchedAt: undefined, status: 'signed-out' }),
}));
