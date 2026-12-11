import { describe, expect, it } from 'vitest';
import { layoutCard } from './layout';
import { buildScene, type Op } from './scene';
import { DEFAULT_SPEC, parseSpec, type CardContent, type CardSpec } from './spec';

const content: CardContent = { lineIds: ['a'], lines: [{ id: 'a', text: 'and I fall', chords: [] }], highlights: ['a:2'], title: 'Night Drive', artist: 'Sam', handle: '@sam', sectionLabel: 'Chorus' };
const spec = (patch: Record<string, object> = {}): CardSpec => {
  const base = JSON.parse(JSON.stringify(DEFAULT_SPEC));
  for (const [k, v] of Object.entries(patch)) base[k] = { ...base[k], ...v };
  return parseSpec(base);
};
const scene = (s: CardSpec, opts?: Parameters<typeof buildScene>[3]) => buildScene(s, content, layoutCard(s, content), opts);
const kinds = (ops: Op[]) => ops.map((o) => o.kind);

describe('buildScene', () => {
  it('paints the background first and text last', () => {
    const ops = scene(spec());
    expect(ops[0]).toMatchObject({ kind: 'rect', x: 0, y: 0, w: 1080, h: 1350, fill: DEFAULT_SPEC.background.base });
    const lastBg = ops.findIndex((o) => o.kind === 'text');
    expect(ops.slice(lastBg).every((o) => o.kind === 'text' || o.kind === 'rect' || o.kind === 'path')).toBe(true);
    expect(ops.filter((o) => o.kind === 'text').map((o) => (o as Extract<Op, { kind: 'text' }>).text)).toEqual(expect.arrayContaining(['and', 'I', 'fall', 'Night Drive · Sam']));
  });
  it('linear and radial gradients carry the spec stops', () => {
    const lin = scene(spec({ background: { kind: 'linear', stops: ['#111111', '#222222', '#333333'], angle: 90 } }));
    expect(lin[0]).toMatchObject({ kind: 'linear', angle: 90, stops: ['#111111', '#222222', '#333333'] });
    const rad = scene(spec({ background: { kind: 'radial', stops: ['#111111', '#444444'] } }));
    expect(rad.find((o) => o.kind === 'radial')).toMatchObject({ stops: ['#111111', '#444444'] });
  });
  it('a pattern sits over the base', () => {
    const ops = scene(spec({ background: { kind: 'pattern', pattern: 'grid' } }));
    expect(kinds(ops).slice(0, 2)).toEqual(['rect', 'pattern']);
    expect(ops[1]).toMatchObject({ pattern: 'grid' });
  });
  it('a photo is drawn with its dim and tint; a missing photo falls back to the base colour', () => {
    const s = spec({ background: { kind: 'photo', base: '#203040', dim: 0.4, tint: '#ff0000' } });
    const withPhoto = scene(s, { photoUri: 'file:///p.jpg' });
    expect(withPhoto[0]).toMatchObject({ kind: 'image', uri: 'file:///p.jpg', w: 1080, h: 1350 });
    expect(withPhoto.some((o) => o.kind === 'rect' && o.fill === '#000000' && o.opacity === 0.4)).toBe(true);
    expect(withPhoto.some((o) => o.kind === 'rect' && o.fill === '#ff0000')).toBe(true);
    const missing = scene(s, { photoUri: null });
    expect(missing[0]).toMatchObject({ kind: 'rect', fill: '#203040' });
    expect(missing.some((o) => o.kind === 'image')).toBe(false);
  });
  it('marker emphasis draws a rect behind the word; underline draws a path under it', () => {
    const marker = scene(spec({ emphasis: { style: 'marker', colour: '#ffcc00' } }));
    const fallIdx = marker.findIndex((o) => o.kind === 'text' && o.text === 'fall');
    const mark = marker.findIndex((o) => o.kind === 'rect' && o.fill.startsWith('#ffcc00'));
    expect(mark).toBeGreaterThan(-1);
    expect(mark).toBeLessThan(fallIdx);
    const under = scene(spec({ emphasis: { style: 'underline', colour: '#ffcc00' } }));
    expect(under.some((o) => o.kind === 'path' && o.stroke === '#ffcc00')).toBe(true);
    const colour = scene(spec({ emphasis: { style: 'colour', colour: '#ffcc00' } }));
    expect(colour.find((o) => o.kind === 'text' && o.text === 'fall')).toMatchObject({ fill: '#ffcc00' });
    const bold = scene(spec({ emphasis: { style: 'bold', colour: '#ffcc00' } }));
    expect(bold.find((o) => o.kind === 'text' && o.text === 'fall')).toMatchObject({ weight: 3 });
  });
  it('each frame style produces its shape', () => {
    const count = (f: string) => scene(spec({ decor: { frame: f } })).filter((o) => (o.kind === 'rect' && o.stroke) || (o.kind === 'path' && o.stroke && o.d.startsWith('M'))).length;
    expect(count('none')).toBe(0);
    expect(count('thin')).toBe(1);
    expect(count('double')).toBe(2);
    expect(count('rounded')).toBe(1);
    expect(count('corners')).toBe(4);
  });
  it('quotes, label, chords, credits and the page number are drawn when on', () => {
    const s = spec({ decor: { quotes: true, sectionLabel: true }, text: { chords: true } });
    const c2 = { ...content, lines: [{ ...content.lines[0], chords: [{ syl: 0, chord: 'Am' }] }] };
    const ops = buildScene(s, c2, layoutCard(s, c2), { page: { n: 2, of: 3 } });
    const texts = ops.filter((o): o is Extract<Op, { kind: 'text' }> => o.kind === 'text').map((o) => o.text);
    expect(texts).toEqual(expect.arrayContaining(['“', 'CHORUS', 'Am', '2/3']));
  });
  it('grain and vignette add their layers', () => {
    const ops = scene(spec({ background: { grain: 0.5, vignette: 0.6 } }));
    expect(ops.some((o) => o.kind === 'pattern' && o.pattern === 'dots')).toBe(true);
    expect(ops.some((o) => o.kind === 'radial')).toBe(true);
  });
  it('every text op stays inside the canvas', () => {
    for (const shape of ['square', 'portrait', 'story', 'landscape', 'threeFour']) {
      const s = spec({ canvas: { shape }, decor: { quotes: true, sectionLabel: true } });
      const l = layoutCard(s, content);
      for (const o of buildScene(s, content, l)) {
        if (o.kind !== 'text') continue;
        expect(o.y, `${shape} ${o.text}`).toBeLessThanOrEqual(l.height);
        expect(o.y - o.size, `${shape} ${o.text}`).toBeGreaterThanOrEqual(-1);
        expect(o.x, `${shape} ${o.text}`).toBeGreaterThanOrEqual(0);
        expect(o.x, `${shape} ${o.text}`).toBeLessThanOrEqual(1080);
      }
    }
  });
});
