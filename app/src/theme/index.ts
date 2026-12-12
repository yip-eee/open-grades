// Theme tokens: light, dark and pure-black palettes, tinted by the user's accent colour.
import { useColorScheme } from 'react-native';
import { useSettings, type ThemeMode } from '@/storage/settings';

export interface Palette {
  dark: boolean;
  background: string;
  card: string;
  elevated: string; // sheets and inputs on top of cards
  border: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  good: string;
  warn: string;
  bad: string;
}

export function makePalette(mode: Exclude<ThemeMode, 'system'>, accent: string): Palette {
  const base = { accent, onAccent: '#FFFFFF', good: '#16A34A', warn: '#D97706', bad: '#DC2626' };
  if (mode === 'light') {
    return { ...base, dark: false, background: '#F4F4F5', card: '#FFFFFF', elevated: '#F4F4F5', border: '#E4E4E7', text: '#18181B', muted: '#71717A' };
  }
  if (mode === 'black') {
    return { ...base, dark: true, background: '#000000', card: '#121212', elevated: '#1C1C1E', border: '#2A2A2A', text: '#FAFAFA', muted: '#A1A1AA' };
  }
  return { ...base, dark: true, background: '#18181B', card: '#232326', elevated: '#2E2E32', border: '#3F3F46', text: '#FAFAFA', muted: '#A1A1AA' };
}

export function useTheme(): Palette {
  const scheme = useColorScheme();
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const mode = theme === 'system' ? (scheme === 'dark' ? 'dark' : 'light') : theme;
  return makePalette(mode, accent);
}
