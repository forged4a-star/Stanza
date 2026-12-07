import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEC, decodeStyle, encodeStyle, isColour, parseSpec, SHAPE_HEIGHT } from './spec';

describe('parseSpec', () => {
  it('fills defaults for an empty object', () => {
    expect(parseSpec({})).toEqual(DEFAULT_SPEC);
    expect(parseSpec(null)).toEqual(DEFAULT_SPEC);
    expect(DEFAULT_SPEC.canvas.shape).toBe('portrait');
  });
  it('clamps padding, dim, spacing and size', () => {
    const s = parseSpec({ canvas: { padding: 999 }, background: { dim: 4, grain: -1 }, text: { lineSpacing: 9, letterSpacing: -2, size: 5 } });
    expect(s.canvas.padding).toBe(200);
    expect(s.background.dim).toBe(0.8);
    expect(s.background.grain).toBe(0);
    expect(s.text.lineSpacing).toBe(2);
    expect(s.text.letterSpacing).toBe(-0.05);
    expect(s.text.size).toBe(34);
    expect(parseSpec({ text: { size: 'auto' } }).text.size).toBe('auto');
  });
  it('replaces a bad colour or unknown choice with the default', () => {
    const s = parseSpec({ background: { base: 'red; drop table' }, text: { colour: '#12345', align: 'diagonal', font: 'comic' } });
    expect(s.background.base).toBe(DEFAULT_SPEC.background.base);
    expect(s.text.colour).toBe(DEFAULT_SPEC.text.colour);
    expect(s.text.align).toBe(DEFAULT_SPEC.text.align);
    expect(s.text.font).toBe(DEFAULT_SPEC.text.font);
  });
  it('keeps gradient stops between 2 and 3 valid colours', () => {
    expect(parseSpec({ background: { stops: ['#000', 'nope', '#fff', '#111', '#222'] } }).background.stops).toEqual(['#000', '#fff', '#111']);
    expect(parseSpec({ background: { stops: ['#000'] } }).background.stops).toEqual(DEFAULT_SPEC.background.stops);
  });
  it('drops unknown keys', () => {
    expect((parseSpec({ hacker: 1, text: { evil: 2 } }) as unknown as Record<string, unknown>).hacker).toBeUndefined();
    expect((parseSpec({ text: { evil: 2 } }).text as unknown as Record<string, unknown>).evil).toBeUndefined();
  });
});

describe('style codes', () => {
  it('encode/decode round-trips, and the photo is not shared', () => {
    const spec = parseSpec({ background: { kind: 'photo', photo: 'clip-123.jpg', base: '#203040' }, text: { case: 'upper' } });
    const code = encodeStyle(spec, 'Late night ✦');
    expect(code.startsWith('stanza-card/1/')).toBe(true);
    const back = decodeStyle(code);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.name).toBe('Late night ✦');
    expect(back.spec.background.photo).toBeNull();
    expect(back.spec.text.case).toBe('upper');
    expect(back.spec.background.base).toBe('#203040');
  });
  it('decodeStyle rejects junk and future versions', () => {
    for (const bad of ['hello', 'stanza-card/2/eyJ9', 'stanza-card/1/!!!', 'stanza-card/1/']) {
      const r = decodeStyle(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(5);
    }
  });
});

describe('basics', () => {
  it('shape heights at 1080 wide', () => {
    expect(SHAPE_HEIGHT).toEqual({ square: 1080, portrait: 1350, story: 1920, landscape: 608, threeFour: 1440 });
  });
  it('isColour', () => {
    expect(['#fff', '#ffffff', '#ffffff80'].every(isColour)).toBe(true);
    expect(['fff', '#ffff', 'red', 3, null].some((x) => isColour(x))).toBe(false);
  });
});
