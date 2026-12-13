// Class colours: one per class, in display order, from the palette picked in Settings. These palettes are Open Grades' own.
import { useMemo } from 'react';
import { PALETTES, inkOn, paletteColors, solidForWhite, type PaletteId } from '@/theme/palettes';
import type { SchoolClass } from '@/core/types';
import { useGrades } from '@/state/grades';
import { useSettings, type ClassPrefs } from '@/storage/settings';

export const CLASS_COLORS = PALETTES.transit.colors;

/** Swatches for the colour pickers: deep colours first, then the light and bright ones. */
export const SWATCHES = [
  ...CLASS_COLORS,
  '#1D4ED8', '#6D28D9', '#A21CAF', '#BE123C', '#C2410C', '#A16207', '#4D7C0F', '#047857',
  '#0E7490', '#334155', '#57534E', '#1F2937',
  ...PALETTES.pastel.colors,
  ...PALETTES.neon.colors,
];

export function classColor(index: number, custom?: string, palette?: PaletteId): string {
  const colors = paletteColors(palette);
  return custom ?? colors[index % colors.length];
}

export function formatPercent(p: number | null | undefined, decimals = 0): string {
  if (p == null || !Number.isFinite(p)) return '—';
  return `${p.toFixed(decimals)}%`;
}

export interface DisplayClass extends SchoolClass {
  /** Safe behind white text (class page, what-if, widgets): the pick, darkened if it's light. */
  color: string;
  /** The colour exactly as picked, for dashboard rows, tiles, dots and bars. Pair with `ink`. */
  swatch: string;
  /** Text colour on `swatch`: white, or near-black on light colours. */
  ink: string;
  title: string; // nickname or portal name
  prefs: ClassPrefs;
}

/** Classes in the user's order, with colour and nickname applied. Hidden ones are left out unless asked. */
export function useDisplayClasses(includeHidden = false): DisplayClass[] {
  const classes = useGrades((s) => s.classes);
  const prefs = useSettings((s) => s.classes);
  const palette = useSettings((s) => s.palette);
  return useMemo(() => {
    const sorted = [...classes].sort((a, b) => {
      const oa = prefs[a.id]?.order ?? Number(a.period ?? 99);
      const ob = prefs[b.id]?.order ?? Number(b.period ?? 99);
      return oa - ob;
    });
    return sorted
      .map((c, i) => {
        const swatch = classColor(i, prefs[c.id]?.color, palette);
        return { ...c, swatch, ink: inkOn(swatch), color: solidForWhite(swatch), title: prefs[c.id]?.nickname?.trim() || c.name, prefs: prefs[c.id] ?? {} };
      })
      .filter((c) => includeHidden || !c.prefs.hidden);
  }, [classes, prefs, palette, includeHidden]);
}

export function useDisplayClass(id: string | undefined): DisplayClass | undefined {
  return useDisplayClasses(true).find((c) => c.id === id);
}
