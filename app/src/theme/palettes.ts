// Class colour palettes, dashboard layouts and colour maths. Pure TS (no React) so widgets and tests can use it.

export type PaletteId = 'transit' | 'lagoon' | 'pastel' | 'neon' | 'earth' | 'mono';
export type DashboardLayout = 'timetable' | 'rows' | 'cards' | 'compact' | 'tiles';

export interface ClassPalette {
  id: PaletteId;
  name: string;
  colors: string[];
}

export const PALETTES: Record<PaletteId, ClassPalette> = {
  // Line colours with real lightness differences, so neighbouring classes stay apart even in greyscale.
  transit: { id: 'transit', name: 'Transit', colors: ['#D0021B', '#0039A6', '#00833A', '#F26A1B', '#A6239A', '#6E3219', '#0078C6', '#4A4A48'] },
  lagoon: { id: 'lagoon', name: 'Lagoon', colors: ['#0F766E', '#4338CA', '#B45309', '#BE185D', '#15803D', '#7C3AED', '#0369A1', '#9A3412'] },
  pastel: { id: 'pastel', name: 'Pastel', colors: ['#A7F3D0', '#C7D2FE', '#FDE68A', '#FBCFE8', '#BAE6FD', '#DDD6FE', '#FED7AA', '#D9F99D'] },
  neon: { id: 'neon', name: 'Neon', colors: ['#22D3EE', '#A78BFA', '#FACC15', '#F472B6', '#4ADE80', '#FB923C', '#60A5FA', '#E879F9'] },
  earth: { id: 'earth', name: 'Earth', colors: ['#C2410C', '#A16207', '#4D7C0F', '#0E7490', '#9F1239', '#78716C', '#B45309', '#3F6212'] },
  mono: { id: 'mono', name: 'Mono', colors: ['#18181B', '#3F3F46', '#52525B', '#27272A', '#44403C', '#334155', '#1F2937', '#57534E'] },
};

export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[];

export const LAYOUTS: { id: DashboardLayout; name: string }[] = [
  { id: 'timetable', name: 'Timetable' },
  { id: 'rows', name: 'Bold rows' },
  { id: 'cards', name: 'Cards' },
  { id: 'compact', name: 'Compact' },
  { id: 'tiles', name: 'Tiles' },
];

export function paletteColors(id: PaletteId | undefined): string[] {
  return (id && PALETTES[id]?.colors) || PALETTES.transit.colors;
}

/** "#abc", "abc", "#AABBCC" -> "#AABBCC"; anything else -> null. */
export function normalizeHex(input: string): string | null {
  const s = input.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) return `#${s.split('').map((c) => c + c).join('')}`.toUpperCase();
  if (/^[0-9a-f]{6}$/i.test(s)) return `#${s}`.toUpperCase();
  return null;
}

function rgb(hex: string): [number, number, number] {
  const h = normalizeHex(hex) ?? '#000000';
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function toHex([r, g, b]: number[]): string {
  return `#${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export const DARK_INK = '#18181B';

/** Text colour that reads best on a background: white, or near-black for light colours like pastels. */
export function inkOn(bg: string): string {
  return contrast(bg, '#FFFFFF') >= contrast(bg, DARK_INK) ? '#FFFFFF' : DARK_INK;
}

/**
 * The colour darkened just enough for white text to reach `ratio` (4.5 = WCAG AA body text).
 * Screens that put white text on the class colour (class page, widgets) use this, so a pastel
 * or neon pick still reads there; already-dark colours come back unchanged.
 */
export function solidForWhite(hex: string, ratio = 4.5): string {
  let c = rgb(hex);
  for (let i = 0; i < 40 && contrast(toHex(c), '#FFFFFF') < ratio; i++) c = c.map((v) => v * 0.94) as typeof c;
  return toHex(c);
}

/** Letter-grade colours for "colour letters by grade". Shades tuned for light or dark backgrounds. */
export function gradeColor(letter: string | undefined, dark: boolean): string | undefined {
  const base = letter?.trim().charAt(0).toUpperCase();
  const light = { A: '#15803D', B: '#4D7C0F', C: '#B45309', D: '#C2410C', F: '#B91C1C' } as Record<string, string>;
  const night = { A: '#4ADE80', B: '#A3E635', C: '#FBBF24', D: '#FB923C', F: '#F87171' } as Record<string, string>;
  return base ? (dark ? night : light)[base] : undefined;
}
