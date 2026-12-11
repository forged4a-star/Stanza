import { describe, expect, it } from 'vitest';
import { layoutCard, paginate, textWidth } from './layout';
import { DEFAULT_SPEC, parseSpec, type CardContent, type CardSpec } from './spec';

const content = (lines: string[], extra: Partial<CardContent> = {}): CardContent => ({
  lineIds: lines.map((_, i) => `l${i}`),
  lines: lines.map((text, i) => ({ id: `l${i}`, text, chords: [] })),
  highlights: [],
  title: 'Night Drive',
  artist: 'Sam',
  handle: '@sam',
  sectionLabel: 'Chorus',
  ...extra,
});
const spec = (patch: object = {}): CardSpec => parseSpec({ ...JSON.parse(JSON.stringify(DEFAULT_SPEC)), ...patch });
const inside = (l: ReturnType<typeof layoutCard>) => {
  for (const r of l.runs) {
    expect(r.x).toBeGreaterThanOrEqual(l.box.x - 1);
    expect(r.x + r.width).toBeLessThanOrEqual(l.box.x + l.box.w + 1);
    expect(r.y - r.size).toBeGreaterThanOrEqual(l.box.y - 2);
    expect(r.y).toBeLessThanOrEqual(l.box.y + l.box.h + 2);
  }
};

describe('layoutCard', () => {
  it('short lyrics get big text inside the box', () => {
    const l = layoutCard(spec(), content(['and I fall']));
    expect(l.size).toBeGreaterThanOrEqual(90);
    expect(l.width).toBe(1080);
    expect(l.height).toBe(1350);
    expect(l.runs.map((r) => r.text)).toEqual(['and', 'I', 'fall']);
    inside(l);
  });
  it('left, centre and right alignment place rows correctly', () => {
    const c = content(['and I fall']);
    const left = layoutCard(spec({ text: { ...DEFAULT_SPEC.text, align: 'left' } }), c);
    const centre = layoutCard(spec({ text: { ...DEFAULT_SPEC.text, align: 'center' } }), c);
    const right = layoutCard(spec({ text: { ...DEFAULT_SPEC.text, align: 'right' } }), c);
    expect(left.runs[0].x).toBeCloseTo(left.box.x, 0);
    const last = right.runs[right.runs.length - 1];
    expect(last.x + last.width).toBeCloseTo(right.box.x + right.box.w, 0);
    const cl = centre.runs[0].x - centre.box.x;
    const cr = centre.box.x + centre.box.w - (centre.runs[2].x + centre.runs[2].width);
    expect(Math.abs(cl - cr)).toBeLessThan(2);
  });
  it('top, middle and bottom vertical place the block', () => {
    const c = content(['one line']);
    const ys = (['top', 'middle', 'bottom'] as const).map((v) => layoutCard(spec({ text: { ...DEFAULT_SPEC.text, vertical: v, size: 60 } }), c).runs[0].y);
    expect(ys[0]).toBeLessThan(ys[1]);
    expect(ys[1]).toBeLessThan(ys[2]);
  });
  it('automatic size shrinks to fit and never overflows the box', () => {
    const many = Array.from({ length: 12 }, (_, i) => `this is line number ${i} of the verse`);
    const l = layoutCard(spec(), content(many));
    expect(l.size).toBeLessThan(80);
    expect(l.truncated).toBe(false);
    inside(l);
  });
  it('cuts with an ellipsis when even the smallest size overflows', () => {
    const many = Array.from({ length: 60 }, (_, i) => `a long line of lyric number ${i} that keeps on going`);
    const l = layoutCard(spec(), content(many));
    expect(l.size).toBe(34);
    expect(l.truncated).toBe(true);
    expect(l.runs[l.runs.length - 1].text.endsWith('…')).toBe(true);
    inside(l);
  });
  it('hyphenates a word wider than the box', () => {
    const l = layoutCard(spec({ text: { ...DEFAULT_SPEC.text, size: 140 } }), content(['supercalifragilisticexpialidociousness']));
    expect(l.runs.length).toBeGreaterThan(1);
    expect(l.runs[0].text.endsWith('-')).toBe(true);
    inside(l);
  });
  it('UPPER and Title case change the text, and are measured as such', () => {
    const c = content(['and i fall']);
    const up = layoutCard(spec({ text: { ...DEFAULT_SPEC.text, case: 'upper', size: 60 } }), c);
    const asis = layoutCard(spec({ text: { ...DEFAULT_SPEC.text, size: 60 } }), c);
    expect(up.runs.map((r) => r.text)).toEqual(['AND', 'I', 'FALL']);
    expect(up.runs[0].width).toBeGreaterThan(asis.runs[0].width);
    expect(layoutCard(spec({ text: { ...DEFAULT_SPEC.text, case: 'title' } }), c).runs.map((r) => r.text)).toEqual(['And', 'I', 'Fall']);
  });
  it('letter spacing widens runs', () => {
    const c = content(['falling']);
    const a = layoutCard(spec({ text: { ...DEFAULT_SPEC.text, size: 60 } }), c).runs[0].width;
    const b = layoutCard(spec({ text: { ...DEFAULT_SPEC.text, size: 60, letterSpacing: 0.2 } }), c).runs[0].width;
    expect(b).toBeGreaterThan(a * 1.2);
  });
  it('highlighted words become emphasis runs', () => {
    const l = layoutCard(spec(), content(['and I fall'], { highlights: ['l0:2'] }));
    expect(l.runs.map((r) => r.emphasis)).toEqual([false, false, true]);
  });
  it('drops highlights whose word no longer exists', () => {
    const l = layoutCard(spec(), content(['and I'], { highlights: ['l0:5', 'gone:0'] }));
    expect(l.runs.every((r) => !r.emphasis)).toBe(true);
  });
  it('chords sit above their word when on', () => {
    const c = content(['and I fall'], {});
    c.lines[0].chords = [{ syl: 2, chord: 'G' }];
    const off = layoutCard(spec(), c);
    expect(off.chords).toEqual([]);
    const on = layoutCard(spec({ text: { ...DEFAULT_SPEC.text, chords: true } }), c);
    expect(on.chords).toHaveLength(1);
    const fall = on.runs[2];
    expect(on.chords[0].chord).toBe('G');
    expect(on.chords[0].x).toBeCloseTo(fall.x, 0);
    expect(on.chords[0].y).toBeLessThan(fall.y - fall.size * 0.6);
  });
  it('credits go at the top or the bottom and leave the text box clear', () => {
    const c = content(['and I fall']);
    const bottom = layoutCard(spec(), c);
    expect(bottom.credits.line!.text).toBe('Night Drive · Sam');
    expect(bottom.credits.line!.y).toBeGreaterThan(bottom.box.y + bottom.box.h);
    const top = layoutCard(spec({ credits: { ...DEFAULT_SPEC.credits, place: 'top', handle: true } }), c);
    expect(top.credits.line!.text).toBe('Night Drive · Sam · @sam');
    expect(top.credits.line!.y).toBeLessThan(top.box.y);
    const none = layoutCard(spec({ credits: { ...DEFAULT_SPEC.credits, title: false, artist: false } }), c);
    expect(none.credits.line).toBeUndefined();
    expect(none.box.h).toBeGreaterThan(bottom.box.h);
  });
  it('a section label sits above the text when on', () => {
    const l = layoutCard(spec({ decor: { ...DEFAULT_SPEC.decor, sectionLabel: true } }), content(['and I fall']));
    expect(l.label!.text).toBe('CHORUS');
    expect(l.label!.y).toBeLessThanOrEqual(l.box.y);
  });
});

describe('paginate', () => {
  it('splits 20 lines into pages that each fit at 44 px or more, keeping order', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `line ${i} of a long chorus that goes on`);
    const pages = paginate(spec(), content(lines));
    expect(pages.length).toBeGreaterThanOrEqual(2);
    expect(pages.flatMap((p) => p.lineIds)).toEqual(lines.map((_, i) => `l${i}`));
    for (const p of pages) {
      const l = layoutCard(spec(), p);
      expect(l.size).toBeGreaterThanOrEqual(44);
      expect(l.truncated).toBe(false);
    }
  });
  it('a short section is one page', () => {
    expect(paginate(spec(), content(['one', 'two']))).toHaveLength(1);
  });
});

describe('real text measuring', () => {
  it('uses a registered measurer for widths, and goes back to the estimate when it is removed', async () => {
    const { setCardMeasurer } = await import('./layout');
    const est = textWidth('hello', 50, 'sans', 1);
    setCardMeasurer((text, size) => text.length * size);
    try {
      expect(textWidth('hello', 50, 'sans', 1)).toBe(250);
      expect(textWidth('hello', 50, 'sans', 1, 0.1)).toBe(250 + 0.1 * 50 * 5);
    } finally {
      setCardMeasurer(null);
    }
    expect(textWidth('hello', 50, 'sans', 1)).toBe(est);
  });

  it('places the next word one measured space after the last', async () => {
    const { setCardMeasurer, layoutCard: lay } = await import('./layout');
    setCardMeasurer((text, size) => text.length * size * 0.5);
    try {
      const l = lay({ ...DEFAULT_SPEC, text: { ...DEFAULT_SPEC.text, size: 40 } }, { lineIds: ['a'], lines: [{ id: 'a', text: 'ab cde', chords: [] }], highlights: [], title: '', artist: '', handle: '', sectionLabel: '' });
      expect(l.runs[0].width).toBe(40);
      expect(l.runs[1].x - l.runs[0].x).toBe(40 + 20);
    } finally {
      setCardMeasurer(null);
    }
  });
});
