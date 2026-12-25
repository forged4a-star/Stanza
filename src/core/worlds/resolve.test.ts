import { describe, expect, it } from 'vitest';
import { resolveWorld } from './resolve';

describe('resolveWorld', () => {
  it('resolveWorld falls back to Open World', () => {
    expect(resolveWorld('gone', ['open-world', 'a'])).toBe('open-world');
    expect(resolveWorld('', ['open-world'])).toBe('open-world');
    expect(resolveWorld('a', ['open-world', 'a'])).toBe('a');
  });
});
