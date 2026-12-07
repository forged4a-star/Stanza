import { describe, expect, it } from 'vitest';
import { PALETTES } from './palettes';
import { allPresets, CATEGORIES, presetById, remixColours, searchPresets, shufflePreset } from './presets';
import { parseSpec } from './spec';

/** WCAG relative luminance and contrast ratio */
function lum(hex: string) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

describe('presets', () => {
  const all = allPresets();
  it('there are at least 300 presets with unique ids and names', () => {
    expect(all.length).toBeGreaterThanOrEqual(300);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    expect(new Set(all.map((p) => p.name)).size).toBe(all.length);
  });
  it('every preset is valid', () => {
    for (const p of all) expect(parseSpec(p.spec), p.id).toEqual(p.spec);
  });
  it('every category has at least 8 presets', () => {
    for (const c of CATEGORIES) expect(all.filter((p) => p.category === c).length, c).toBeGreaterThanOrEqual(8);
  });
  it('text is readable on every preset', () => {
    for (const p of all) {
      const bg = p.spec.background.kind === 'photo' ? p.spec.background.base : p.spec.background.base;
      expect(contrast(p.spec.text.colour, bg), `${p.id} text ${p.spec.text.colour} on ${bg}`).toBeGreaterThanOrEqual(3);
    }
  });
  it('palettes are plentiful and readable on their own background', () => {
    expect(PALETTES.length).toBeGreaterThanOrEqual(40);
    for (const p of PALETTES) expect(contrast(p.fg, p.bg), p.id).toBeGreaterThanOrEqual(4.5);
  });
  it('presets are found by id', () => {
    expect(presetById(all[5].id)).toBe(all[5]);
    expect(presetById('nope')).toBeNull();
  });
  it('search finds by palette, family and category', () => {
    const pal = PALETTES[0];
    expect(searchPresets(pal.name.toLowerCase()).length).toBeGreaterThan(0);
    expect(searchPresets('', 'Neon').every((p) => p.category === 'Neon')).toBe(true);
    expect(searchPresets('typewriter').length).toBeGreaterThan(0);
    expect(searchPresets('zzzz-nothing')).toEqual([]);
  });
  it('shuffle stays in its category and is repeatable for a seed', () => {
    const a = shufflePreset('Vintage', 7);
    expect(a.category).toBe('Vintage');
    expect(shufflePreset('Vintage', 7).id).toBe(a.id);
    expect(new Set([1, 2, 3, 4, 5, 6].map((s) => shufflePreset(null, s).id)).size).toBeGreaterThan(1);
  });
  it('remixColours keeps the layout and changes the colours', () => {
    const base = all.find((p) => p.category === 'Minimal')!.spec;
    const r = remixColours(base, 3);
    expect(r.text.font).toBe(base.text.font);
    expect(r.text.align).toBe(base.text.align);
    expect(r.decor.frame).toBe(base.decor.frame);
    expect(r.canvas).toEqual(base.canvas);
    const changed = [1, 2, 3, 4, 5].map((s) => remixColours(base, s).background.base);
    expect(changed.some((c) => c !== base.background.base)).toBe(true);
    expect(contrast(r.text.colour, r.background.base)).toBeGreaterThanOrEqual(3);
  });
});
