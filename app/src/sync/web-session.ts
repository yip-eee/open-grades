// Asks the hidden portal web view (sync/PortalSession.tsx) to sign in again and fetch grades.
// Used for Google / Microsoft (SSO) accounts, and as a fallback when a plain-request sign-in fails.
import { create } from 'zustand';
import type { PortalData } from '@/core/adapters/aeries';

interface WebSessionState {
  pending: { id: number; resolve: (data: PortalData | null) => void } | null;
  request(): Promise<PortalData | null>;
  finish(data: PortalData | null): void;
}

let nextId = 1;

export const useWebSession = create<WebSessionState>((set, get) => ({
  pending: null,
  request: () =>
    new Promise((resolve) => {
      get().pending?.resolve(null); // only one at a time; an older request gives up
      set({ pending: { id: nextId++, resolve } });
    }),
  finish: (data) => {
    get().pending?.resolve(data);
    set({ pending: null });
  },
}));
