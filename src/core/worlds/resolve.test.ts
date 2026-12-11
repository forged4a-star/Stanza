import { describe, expect, it } from 'vitest';
import { resolveWorld, normalizeSpace } from './resolve';

describe('resolveWorld', () => {
  it('resolveWorld falls back to Open World', () => {
    expect(resolveWorld('gone', ['open-world', 'a'])).toBe('open-world');
    expect(resolveWorld('', ['open-world'])).toBe('open-world');
    expect(resolveWorld('a', ['open-world', 'a'])).toBe('a');
  });
  it('normalizeSpace keeps only known workspaces', () => {
    expect(normalizeSpace('comics')).toBe('comics');
    expect(normalizeSpace('nope')).toBe('songs');
    expect(normalizeSpace(undefined)).toBe('songs');
  });
});
