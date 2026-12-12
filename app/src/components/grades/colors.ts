// Class colours: one per class, in display order. This palette is Open Grades' own.
import { useMemo } from 'react';
import type { SchoolClass } from '@/core/types';
import { useGrades } from '@/state/grades';
import { useSettings, type ClassPrefs } from '@/storage/settings';

export const CLASS_COLORS = ['#0F766E', '#4338CA', '#B45309', '#BE185D', '#15803D', '#7C3AED', '#0369A1', '#9A3412'];

/** Extra swatches for the colour picker in customize mode. */
export const SWATCHES = [
  ...CLASS_COLORS,
  '#1D4ED8', '#6D28D9', '#A21CAF', '#BE123C', '#C2410C', '#A16207', '#4D7C0F', '#047857',
  '#0E7490', '#334155', '#57534E', '#1F2937',
];

export function classColor(index: number, custom?: string): string {
  return custom ?? CLASS_COLORS[index % CLASS_COLORS.length];
}

export function formatPercent(p: number | null | undefined, decimals = 0): string {
  if (p == null || !Number.isFinite(p)) return '—';
  return `${p.toFixed(decimals)}%`;
}

export interface DisplayClass extends SchoolClass {
  color: string;
  title: string; // nickname or portal name
  prefs: ClassPrefs;
}

/** Classes in the user's order, with colour and nickname applied. Hidden ones are left out unless asked. */
export function useDisplayClasses(includeHidden = false): DisplayClass[] {
  const classes = useGrades((s) => s.classes);
  const prefs = useSettings((s) => s.classes);
  return useMemo(() => {
    const sorted = [...classes].sort((a, b) => {
      const oa = prefs[a.id]?.order ?? Number(a.period ?? 99);
      const ob = prefs[b.id]?.order ?? Number(b.period ?? 99);
      return oa - ob;
    });
    return sorted
      .map((c, i) => ({ ...c, color: classColor(i, prefs[c.id]?.color), title: prefs[c.id]?.nickname || c.name, prefs: prefs[c.id] ?? {} }))
      .filter((c) => includeHidden || !c.prefs.hidden);
  }, [classes, prefs, includeHidden]);
}

export function useDisplayClass(id: string | undefined): DisplayClass | undefined {
  return useDisplayClasses(true).find((c) => c.id === id);
}
