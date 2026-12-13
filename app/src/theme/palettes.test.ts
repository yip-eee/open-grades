import { describe, expect, it } from 'vitest';
import { PALETTES, contrast, gradeColor, inkOn, normalizeHex, paletteColors, solidForWhite } from './palettes';

describe('palettes', () => {
  it('normalizes hex input', () => {
    expect(normalizeHex('abc')).toBe('#AABBCC');
    expect(normalizeHex(' #0f766e ')).toBe('#0F766E');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('red')).toBeNull();
  });

  it('falls back to Transit', () => {
    expect(paletteColors(undefined)).toEqual(PALETTES.transit.colors);
    expect(paletteColors('neon')).toEqual(PALETTES.neon.colors);
  });

  it('picks dark ink on pastel and neon, white on deep colours', () => {
    for (const c of PALETTES.pastel.colors) expect(inkOn(c)).toBe('#18181B');
    expect(inkOn('#22D3EE')).toBe('#18181B');
    for (const c of [...PALETTES.lagoon.colors, ...PALETTES.mono.colors]) expect(inkOn(c)).toBe('#FFFFFF');
  });

  it('text on every palette colour passes AA with its ink', () => {
    for (const p of Object.values(PALETTES)) for (const c of p.colors) expect(contrast(c, inkOn(c))).toBeGreaterThanOrEqual(4.5);
  });

  it('darkens light colours for white text and leaves dark ones alone', () => {
    expect(solidForWhite('#0F766E')).toBe('#0F766E');
    for (const c of [...PALETTES.pastel.colors, ...PALETTES.neon.colors, '#FFFFFF']) {
      expect(contrast(solidForWhite(c), '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('colours letters by grade', () => {
    expect(gradeColor('A-', false)).toBe('#15803D');
    expect(gradeColor('f', true)).toBe('#F87171');
    expect(gradeColor(undefined, true)).toBeUndefined();
  });
});

describe('theme', () => {
  it('keeps the accent readable on every background', async () => {
    const { makePalette } = await import('./tokens');
    for (const mode of ['light', 'dark', 'black'] as const) {
      for (const accent of ['#0039A6', '#D0021B', '#0F766E', '#7C3AED', '#DB2777', '#EA580C', '#475569', '#FACC15']) {
        const p = makePalette(mode, accent);
        expect(contrast(p.accent, p.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.bad, p.background)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.accent, p.onAccent)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
