import { describe, expect, it } from 'vitest';
import { searchLearn } from './searchLearn';

describe('finding lessons and terms', () => {
  it('puts a name match before a mention, and gives each a page', () => {
    const r = searchLearn('cadence');
    expect(r.length).toBeGreaterThan(2);
    expect(r[0].title.toLowerCase()).toContain('cadence');
    for (const h of r) expect(h.route).toMatch(/^\/learn\//);
  });
  it('ignores tags, short words and nonsense', () => {
    expect(searchLearn('em>')).toEqual([]);
    expect(searchLearn(' ')).toEqual([]);
    expect(searchLearn('zzqx')).toEqual([]);
  });
});
