// Screen state shared between routes (not saved).
import { create } from 'zustand';

interface UiState {
  customizing: boolean; // dashboard "Customize appearance" mode
  setCustomizing(v: boolean): void;
  termId?: string; // grading period picked on the dashboard
  setTermId(id: string | undefined): void;
}

export const useUi = create<UiState>((set) => ({
  customizing: false,
  setCustomizing: (customizing) => set({ customizing }),
  setTermId: (termId) => set({ termId }),
}));
