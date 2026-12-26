import { describe, expect, it } from 'vitest';
import { caretFromTap, dragList, lineAt, offsetOf, quietName, slotAt } from './place';
import { follow, RAYS, rayLengths, sunPath } from './sun';

const rows = [
  { text: 'I know dark clouds ', x: 0, width: 180, y: 0, height: 33 },
  { text: 'will gather', x: 0, width: 110, y: 33, height: 33 },
];
const len = rows[0].text.length + rows[1].text.length;

describe('where a tap lands', () => {
  it('finds the letter on the first and on a wrapped row', () => {
    expect(caretFromTap(rows, 0, 5, len)).toBe(0);
    expect(caretFromTap(rows, 180, 5, len)).toBe(18);
    expect(caretFromTap(rows, 0, 40, len)).toBe(19);
    expect(caretFromTap(rows, 50, 40, len)).toBe(24);
  });
  it('goes to the end past the words, and copes with no layout', () => {
    expect(caretFromTap(rows, 999, 999, len)).toBe(len);
    expect(caretFromTap([], 5, 5, 7)).toBe(7);
  });
});

describe('carets in a section', () => {
  const lines = [{ id: 'a', text: 'one' }, { id: 'b', text: '' }, { id: 'c', text: 'three' }];
  it('goes there and back', () => {
    expect(offsetOf(lines, 'c', 2)).toBe(7);
    expect(offsetOf(lines, 'c', -1)).toBe(10);
    expect(offsetOf(lines, 'gone', 0)).toBe(10);
    for (let o = 0; o <= 10; o++) {
      const { i, pos } = lineAt(lines, o);
      expect(offsetOf(lines, lines[i].id, pos)).toBe(o);
    }
    expect(lineAt([], 3)).toEqual({ i: 0, pos: 0 });
  });
});

describe('dragging sections', () => {
  it('keeps every row on screen, even with many sections', () => {
    for (const n of [1, 3, 9, 16]) for (const held of [0, n - 1]) for (const y of [0, 300, 640]) {
      const { row, top } = dragList(n, held, y, 640);
      expect(top).toBeGreaterThanOrEqual(8);
      expect(top + n * row).toBeLessThanOrEqual(640);
    }
  });
  it('puts the held row under the finger when there is room', () => {
    const { row, top } = dragList(4, 1, 300, 640);
    expect(slotAt(300, top, row, 4)).toBe(1);
    expect(slotAt(-50, top, row, 4)).toBe(0);
    expect(slotAt(5000, top, row, 4)).toBe(3);
  });
});

it('keeps names quiet, but not the ones you chose', () => {
  expect(quietName('Verse 2', '')).toBe('verse 2');
  expect(quietName('Refrain', 'Refrain')).toBe('refrain');
  expect(quietName('The Fire Bit', 'The Fire Bit')).toBe('The Fire Bit');
});

describe('the record button', () => {
  const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
  it('has 24 lines that are longer when it is louder and never vanish', () => {
    expect(sunPath(0.5, 1).split('M').length - 1).toBe(24);
    for (const t of [0, 1.3, 7]) {
      expect(sum(rayLengths(0.9, t))).toBeGreaterThan(sum(rayLengths(0.2, t)) * 1.5);
      expect(Math.min(...rayLengths(0, t))).toBeGreaterThanOrEqual(2);
      expect(Math.max(...rayLengths(5, t))).toBeLessThan(29);
    }
    expect(rayLengths(0.5, 1)).toHaveLength(RAYS);
  });
  it('rises faster than it falls', () => {
    expect(follow(0, 1)).toBeGreaterThan(1 - follow(1, 0));
  });
});
