import { describe, expect, it } from 'vitest';
import { countsLabel, openedLabel } from './format';

const DAY = 86_400_000;
const now = new Date(2026, 11, 11, 15).getTime();

describe('world card text', () => {
  it('openedLabel says when a world was last opened', () => {
    expect(openedLabel(0, now)).toBe('Never opened');
    expect(openedLabel(now - 5 * 60_000, now)).toBe('Opened today');
    expect(openedLabel(now - DAY, now)).toBe('Opened yesterday');
    expect(openedLabel(now - 4 * DAY, now)).toBe('Opened 4 days ago');
    expect(openedLabel(now - 70 * DAY, now)).toBe('Opened 2 months ago');
  });
  it('countsLabel lists only what a world has', () => {
    expect(countsLabel({ songs: 0, ideas: 0, setlists: 0, characters: 0, places: 0 })).toBe('Empty so far');
    expect(countsLabel({ songs: 1, ideas: 3, setlists: 0, characters: 2, places: 1 })).toBe('1 song · 3 ideas · 2 characters · 1 place');
    expect(countsLabel({ songs: 2, ideas: 0, setlists: 0, characters: 0, places: 0, stories: 1, comics: 2 })).toBe('2 songs · 1 story · 2 comics');
  });
});
