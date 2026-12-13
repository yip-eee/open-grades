// The current theme: light, dark or black, tinted by the user's accent colour. Tokens live in ./tokens.
import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useSettings } from '@/storage/settings';
import { makePalette, type Palette } from './tokens';

export { makePalette, readableAccent, type Palette } from './tokens';

export function useTheme(): Palette {
  const scheme = useColorScheme();
  const theme = useSettings((s) => s.theme);
  const accent = useSettings((s) => s.accent);
  const mode = theme === 'system' ? (scheme === 'dark' ? 'dark' : 'light') : theme;
  return useMemo(() => makePalette(mode, accent), [mode, accent]);
}
