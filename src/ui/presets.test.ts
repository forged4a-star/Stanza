import { describe, expect, it } from 'vitest';
import { contrast } from './color';
import { FONT_FAMILIES } from './fontFamilies';
import { DEFAULT_PRESET, LEGACY_PRESET, PRESETS, presetById } from './presets';
import { resolveAppTheme, resolveTheme } from './themeEngine';

describe('presets', () => {
  for (const p of PRESETS.filter((x) => !x.legacy)) {
    it(`${p.id}: text, dim text, labels on accent, chords and space accents are readable`, () => {
      const t = resolveAppTheme(p.id, 'midnight', false);
      expect(contrast(t.text, t.bg), 'text on page').toBeGreaterThanOrEqual(7);
      expect(contrast(t.text, t.surface), 'text on panel').toBeGreaterThanOrEqual(7);
      expect(contrast(t.textDim, t.bg), 'dim on page').toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.textDim, t.surface), 'dim on panel').toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.accentText, t.accent), 'label on accent').toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.chord, t.bg), 'chords').toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.preset.ink, t.bg), 'accent as text').toBeGreaterThanOrEqual(4.5);
      for (const c of Object.values(t.preset.spaces)) expect(contrast(c, t.bg), `space accent ${c}`).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('ids are unique, names and blurbs are real, fonts are bundled', () => {
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of PRESETS) {
      expect(p.name.length).toBeGreaterThan(2);
      expect(p.blurb.length).toBeGreaterThan(10);
      if (p.legacy) continue;
      for (const f of [p.displayFont, p.lyricFont, p.labelFont]) expect(FONT_FAMILIES[f]).toBeTruthy();
    }
  });

  it('Poster + Tabs is the default and Legacy is offered', () => {
    expect(DEFAULT_PRESET).toBe('poster-tabs');
    expect(presetById(DEFAULT_PRESET).layout).toEqual({ worlds: 'posters', worldHome: 'tabs', lists: 'edge', bar: 'full' });
    expect(presetById(LEGACY_PRESET).legacy).toBe(true);
  });

  it('has every style from the mockups, with Legacy last', () => {
    expect(PRESETS.length).toBe(16);
    expect(PRESETS[PRESETS.length - 1].id).toBe(LEGACY_PRESET);
  });

  it('an unknown preset falls back to the default', () => {
    expect(presetById('nope').id).toBe(DEFAULT_PRESET);
    expect(presetById(undefined).id).toBe(DEFAULT_PRESET);
  });
});

describe('resolveAppTheme', () => {
  it('Legacy is exactly the old theme, light or dark, with its tweaks', () => {
    const custom = { accent: '#4d8dff', radius: 0.2, density: 'roomy' as const };
    for (const dark of [true, false]) {
      const { preset, ...rest } = resolveAppTheme(LEGACY_PRESET, 'paper', dark, custom, 'vivid');
      const { preset: _p, sp: _s, ...old } = resolveTheme('paper', dark, custom, 'vivid');
      const { sp: _s2, ...restNoSp } = rest;
      expect(restNoSp).toEqual(old);
      expect(preset.legacy).toBe(true);
    }
  });

  it('a dark preset stays dark whatever the phone says', () => {
    expect(resolveAppTheme('poster-tabs', 'midnight', false).dark).toBe(true);
    expect(resolveAppTheme('poster-tabs', 'midnight', true).dark).toBe(true);
  });

  it('Poster + Tabs is square, flat and sand-accented with mono labels', () => {
    const t = resolveAppTheme('poster-tabs', 'midnight', true);
    expect(t.r.md).toBeLessThanOrEqual(3);
    expect(t.r.pill).toBeLessThanOrEqual(3);
    expect(t.shadow.card).toBeUndefined();
    expect(t.accent).toBe('#c9b38a');
    expect(t.preset.labelFont).toBe(FONT_FAMILIES.mono.regular);
    expect(t.preset.legacy).toBe(false);
  });

  it('accent and font tweaks apply on a preset; radius, density and surface do not', () => {
    const t = resolveAppTheme('poster-tabs', 'midnight', true, { accent: '#8fa89a', lyricFont: 'serif', radius: 1, density: 'roomy', surfaceStyle: 'soft' });
    expect(t.accent).toBe('#8fa89a');
    expect(t.lyric.fontFamily).toBe(FONT_FAMILIES.serif.regular);
    expect(t.r.md).toBeLessThanOrEqual(3);
    expect(t.density).toBe('comfortable');
    expect(t.surfaceStyle).toBe('outline');
  });
});
