import { describe, expect, it } from 'vitest';
import { BACKGROUNDS, defaultBackground, parseBackground, SCENES, type Background } from '../core/worlds/background';
import { contrast, fromHsl, mix } from './color';
import { FONT_FAMILIES } from './fontFamilies';
import { LINE_SPACING, LYRIC_SIZE, themeFromBackground, type Theme } from './themeEngine';
import { ACCENT_SWATCHES, cleanTweaks } from './tweaks';

/** everything text can sit on */
const behind = (t: Theme) => [...t.page.behind, t.surface, t.surface2];
function readable(t: Theme, name: string) {
  for (const b of behind(t))
    for (const [k, c] of Object.entries({ text: t.text, textDim: t.textDim, textFaint: t.textFaint, chord: t.chord, danger: t.danger, warn: t.warn, ok: t.ok, ink: t.preset.ink, songs: t.preset.spaces.songs, story: t.preset.spaces.story, comics: t.preset.spaces.comics, accent: t.accent }))
      expect(contrast(c, b), `${name}: ${k} ${c} on ${b}`).toBeGreaterThanOrEqual(4.5);
  expect(contrast(t.accentText, t.accent), `${name}: on accent`).toBeGreaterThanOrEqual(4.5);
  for (const p of t.palette) expect(contrast(t.text, p), `${name}: rhyme ${p}`).toBeGreaterThanOrEqual(4.5);
}
let seed = 11;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const anyColor = () => fromHsl(rand() * 360, rand(), rand());

describe('text can be read on every background', () => {
  it('ready-made ones, light and dark, with every scene and accent', () => {
    for (const b of BACKGROUNDS)
      for (const dark of [true, false]) {
        for (const s of SCENES) readable(themeFromBackground({ kind: 'preset', id: b.id, scene: s.id }, dark), `${b.id} ${dark} ${s.id}`);
        for (const accent of ACCENT_SWATCHES) readable(themeFromBackground({ kind: 'preset', id: b.id }, dark, { accent }), `${b.id} ${accent}`);
      }
  });
  it('200 random colours and colour pairs', () => {
    for (let i = 0; i < 200; i++) {
      const color = anyColor();
      const bg: Background = i % 2 ? { kind: 'color', color } : { kind: 'color', color, color2: anyColor(), scene: SCENES[i % SCENES.length].id };
      for (const palette of ['calm', 'vivid', 'colorblind'] as const) readable(themeFromBackground(bg, i % 3 === 0, {}, palette), JSON.stringify(bg));
    }
  });
  it('any photo, however bright or dark, at every dim setting', () => {
    for (const dark of [true, false])
      for (const dim of [0, 0.3, 1])
        for (const color of [undefined, '#ff3366', '#1144ff']) {
          const t = themeFromBackground({ kind: 'photo', photo: 'a.jpg', dim, color }, dark);
          readable(t, `photo ${dark} ${dim}`);
          for (const px of ['#ffffff', '#000000', '#ff0000', '#00ff00']) expect(contrast(t.text, mix(px, t.page.scrim!.color, t.page.scrim!.opacity))).toBeGreaterThanOrEqual(4.5);
        }
  });
});

describe('a background follows light and dark', () => {
  it('ready-made ones have both; your own colour is used as it is', () => {
    expect(themeFromBackground({ kind: 'preset', id: 'tide' }, true).bg).not.toBe(themeFromBackground({ kind: 'preset', id: 'tide' }, false).bg);
    for (const d of [true, false]) expect(themeFromBackground({ kind: 'color', color: '#112233' }, d)).toMatchObject({ bg: '#112233', dark: true });
    expect(themeFromBackground({ kind: 'color', color: '#ffeecc' }, true).dark).toBe(false);
  });
});

describe('saved backgrounds', () => {
  it('come back as they were saved; junk gives the world its own default', () => {
    const good: Background[] = [{ kind: 'preset', id: 'moss', scene: 'rain' }, { kind: 'color', color: '#123456', color2: '#654321' }, { kind: 'photo', photo: 'x_1.jpg', dim: 0.5 }];
    for (const b of good) expect(parseBackground(JSON.stringify(b), 'w')).toEqual(b);
    for (const bad of ['', '{', 'null', '7', '{"kind":"preset","id":"nope"}', '{"kind":"color","color":"red"}', '{"kind":"photo","photo":"../x"}', undefined]) expect(parseBackground(bad, 'w')).toEqual(defaultBackground('w'));
    expect(defaultBackground('open-world')).not.toEqual(defaultBackground('learn'));
  });
});

describe('type', () => {
  const plain = (c = {}) => themeFromBackground({ kind: 'preset', id: 'ink' }, true, c).lyric;
  it('lyric metrics follow the font, size and spacing, within limits', () => {
    expect(plain({ lyricFont: 'sans', lyricSize: 20, lineSpacing: 1.5 })).toEqual({ fontFamily: 'Inter_400Regular', fontSize: 20, lineHeight: 30 });
    expect(plain({ lyricFont: 'hand', lyricSize: 20 }).fontSize).toBeGreaterThan(20);
    expect(plain({ lyricFont: 'sans', lyricSize: 999, lineSpacing: 99 })).toMatchObject({ fontSize: LYRIC_SIZE.max, lineHeight: Math.round(LYRIC_SIZE.max * LINE_SPACING.max) });
    for (const f of Object.keys(FONT_FAMILIES)) {
      const m = plain({ lyricFont: f, lyricSize: 1, lineSpacing: 0 });
      expect(m.lineHeight).toBeGreaterThan(m.fontSize);
    }
  });
  it('tweaks from an older version are cleaned', () => {
    expect(cleanTweaks({ accent: 'ff0000', lyricFont: 'wingdings', lyricSize: '9', radius: 0.4, bgStyle: 'glow' })).toEqual({ accent: '#ff0000' });
    expect(cleanTweaks(null)).toEqual({});
  });
});
