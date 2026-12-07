import { describe, expect, it } from 'vitest';
import { BLOCK_KINDS, BLOCK_INFO, DEFAULT_HOME, HOME_PRESETS, moveBlock, normalizeHome, presetLayout, sizeBlock, toggleBlock } from './blocks';

const kinds = (l: { kind: string }[]) => l.map((b) => b.kind);

describe('home layout', () => {
  it('the default has every kind exactly once', () => {
    expect([...kinds(DEFAULT_HOME)].sort()).toEqual([...BLOCK_KINDS].sort());
  });

  it('normalising keeps known kinds in order, drops unknown and duplicates, and adds missing ones hidden', () => {
    const l = normalizeHome([{ kind: 'recent', size: 'large', hidden: false }, { kind: 'bogus' }, { kind: 'recent' }, { kind: 'continue', hidden: true, size: 'weird' }, 7, null]);
    expect(kinds(l).slice(0, 2)).toEqual(['recent', 'continue']);
    expect(l[0]).toEqual({ kind: 'recent', size: 'large', hidden: false });
    expect(l[1].hidden).toBe(true);
    expect(l[1].size).toBe('small');
    expect(l).toHaveLength(BLOCK_KINDS.length);
    expect(l.slice(2).every((b) => b.hidden)).toBe(true);
  });

  it('garbage gives the default', () => {
    expect(normalizeHome('nope')).toEqual(DEFAULT_HOME);
    expect(normalizeHome(undefined)).toEqual(DEFAULT_HOME);
    expect(normalizeHome([])).toEqual(DEFAULT_HOME);
  });

  it('moves blocks up and down, clamped at the ends', () => {
    const first = DEFAULT_HOME[0].kind;
    const second = DEFAULT_HOME[1].kind;
    expect(kinds(moveBlock(DEFAULT_HOME, second, -1)).slice(0, 2)).toEqual([second, first]);
    expect(moveBlock(DEFAULT_HOME, first, -1)).toEqual(DEFAULT_HOME);
    const last = DEFAULT_HOME[DEFAULT_HOME.length - 1].kind;
    expect(moveBlock(DEFAULT_HOME, last, 1)).toEqual(DEFAULT_HOME);
    expect(kinds(moveBlock(DEFAULT_HOME, first, 1)).slice(0, 2)).toEqual([second, first]);
  });

  it('a move skips over hidden blocks so one tap always changes what you see', () => {
    const l = normalizeHome([{ kind: 'continue' }, { kind: 'quick', hidden: true }, { kind: 'recent' }]);
    expect(kinds(moveBlock(l, 'recent', -1)).slice(0, 3)).toEqual(['recent', 'continue', 'quick']);
  });

  it('toggles hidden, and size only where the kind has sizes', () => {
    const k = DEFAULT_HOME[0].kind;
    expect(toggleBlock(DEFAULT_HOME, k).find((b) => b.kind === k)!.hidden).toBe(!DEFAULT_HOME[0].hidden);
    expect(sizeBlock(DEFAULT_HOME, 'recent').find((b) => b.kind === 'recent')!.size).not.toBe(DEFAULT_HOME.find((b) => b.kind === 'recent')!.size);
    const noSize = BLOCK_KINDS.find((x) => !BLOCK_INFO[x].sizes)!;
    expect(sizeBlock(DEFAULT_HOME, noSize)).toEqual(DEFAULT_HOME);
  });

  it('every preset is a full, valid layout with a few blocks showing', () => {
    expect(HOME_PRESETS.length).toBeGreaterThanOrEqual(4);
    for (const p of HOME_PRESETS) {
      expect(normalizeHome(p.layout)).toEqual(p.layout);
      expect(p.layout.filter((b) => !b.hidden).length).toBeGreaterThanOrEqual(2);
      expect(presetLayout(p.id)).toEqual(p.layout);
    }
    expect(presetLayout('nope')).toEqual(DEFAULT_HOME);
  });
});
