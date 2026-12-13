// Theme tokens (pure TS, so tests can import it): light, dark and pure-black palettes, tinted by the user's accent colour.
import type { ThemeMode } from '@/storage/settings';
import { contrast, inkOn } from './palettes';

/** The accent mixed toward white (dark themes) or black (light) until link text on the background and button text on the accent both reach 4.5:1. */
export function readableAccent(accent: string, background: string, dark: boolean): string {
  let c = accent;
  for (let i = 0; i < 12 && (contrast(c, background) < 4.5 || contrast(c, inkOn(c)) < 4.5); i++) c = mix(c, dark ? '#FFFFFF' : '#000000', 0.15);
  return c;
}

function mix(a: string, b: string, t: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
  const out = [1, 3, 5].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t));
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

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
  const bg = mode === 'light' ? '#F2F0EB' : mode === 'black' ? '#000000' : '#0E0E0C';
  const a = readableAccent(accent, bg, mode !== 'light');
  const base =
    mode === 'light'
      ? { accent: a, onAccent: inkOn(a), good: '#15803D', warn: '#B45309', bad: '#C8102E' }
      : { accent: a, onAccent: inkOn(a), good: '#4ADE80', warn: '#FBBF24', bad: '#F87171' };
  if (mode === 'light') {
    // Warm paper and near-black ink, not the stock greys.
    return { ...base, dark: false, background: '#F2F0EB', card: '#FBFAF7', elevated: '#E8E5DE', border: '#D6D2C8', text: '#111111', muted: '#55524C' };
  }
  if (mode === 'black') {
    return { ...base, dark: true, background: '#000000', card: '#121211', elevated: '#1C1C1A', border: '#2C2B28', text: '#F2F0EB', muted: '#A8A49A' };
  }
  return { ...base, dark: true, background: '#0E0E0C', card: '#1A1A17', elevated: '#26251F', border: '#3A3833', text: '#F2F0EB', muted: '#A8A49A' };
}

