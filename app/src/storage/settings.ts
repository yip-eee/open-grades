// User customization. Persist with expo-sqlite/kv-store (or zustand's persist middleware).
import { create } from 'zustand';

export type ThemeMode = 'system' | 'light' | 'dark' | 'black';
export type GradeDisplay = 'letter' | 'percent' | 'both';

export interface ClassPrefs {
  nickname?: string;
  color?: string;
  icon?: string;
  hidden?: boolean;
  order?: number;
  notify?: boolean;
}

export interface AlertRules {
  enabled: boolean;
  onlyBelowPercent?: number; // alert only if the class drops below this
  minChangePercent?: number; // ignore changes smaller than this
  quietHours?: { start: string; end: string }; // "22:00" to "07:00"
}

export interface Settings {
  theme: ThemeMode;
  accent: string; // hex, or 'dynamic' for Material You on Android
  gradeDisplay: GradeDisplay;
  decimals: 0 | 1 | 2;
  privacyLock: boolean; // Face ID / fingerprint to open
  blurInWidgets: boolean;
  density: 'compact' | 'comfortable';
  classes: Record<string, ClassPrefs>;
  alerts: AlertRules;
  nudgeServer: { enabled: boolean; url?: string };
}

export const defaultSettings: Settings = {
  theme: 'system',
  accent: '#3B82F6',
  gradeDisplay: 'both',
  decimals: 1,
  privacyLock: false,
  blurInWidgets: false,
  density: 'comfortable',
  classes: {},
  alerts: { enabled: true },
  nudgeServer: { enabled: false },
};

interface SettingsStore extends Settings {
  update(patch: Partial<Settings>): void;
}

export const useSettings = create<SettingsStore>((set) => ({
  ...defaultSettings,
  update: (patch) => set(patch), // TODO: persist
}));
