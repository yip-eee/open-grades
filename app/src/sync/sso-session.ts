// Asks SsoSheet (mounted in the root layout) to run one Google / Microsoft sign-in.
import { create } from 'zustand';
import type { PortalData } from '@/core/adapters/aeries';
import type { District } from '@/core/types';

export type SsoOutcome =
  | { kind: 'ok'; data: PortalData; username?: string }
  | { kind: 'cancelled' }
  | { kind: 'error'; error: 'unsupported' | 'error' | 'offline'; message?: string };

interface SsoState {
  pending: { id: number; district: District; username?: string; resolve: (o: SsoOutcome) => void } | null;
  start(district: District, username?: string): Promise<SsoOutcome>;
  finish(outcome: SsoOutcome): void;
}

let nextId = 1;

export const useSsoSession = create<SsoState>((set, get) => ({
  pending: null,
  start: (district, username) =>
    new Promise((resolve) => {
      get().pending?.resolve({ kind: 'cancelled' });
      set({ pending: { id: nextId++, district, username, resolve } });
    }),
  finish: (outcome) => {
    get().pending?.resolve(outcome);
    set({ pending: null });
  },
}));
