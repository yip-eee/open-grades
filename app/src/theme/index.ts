// Theme tokens. Build light, dark and pure-black palettes from the user's accent colour.
import type { ThemeMode } from '@/storage/settings';

export interface Palette {
  background: string;
  card: string;
  text: string;
  muted: string;
  accent: string;
  good: string;
  warn: string;
  bad: string;
}

export function makePalette(_mode: Exclude<ThemeMode, 'system'>, _accent: string): Palette {
  throw new Error('TODO: makePalette');
}
