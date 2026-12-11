import { describe, expect, it } from 'vitest';
import { newProject, parseProject } from './types';

describe('video project', () => {
  it('newProject defaults', () => {
    const p = newProject('song1', 'My edit', 1000);
    expect(p.songId).toBe('song1');
    expect(p.title).toBe('My edit');
    expect(p.look).toBe('bold');
    expect(p.cutMode).toBe('lines');
    expect(p.barsPerCut).toBe(2);
    expect(p.background).toBe('clips');
    expect(p.sound).toBeNull();
    expect(Number.isInteger(p.seed)).toBe(true);
    expect(p.createdAt).toBe(1000);
    expect(p.id).toMatch(/.+/);
  });
  it('parseProject clamps and rejects', () => {
    const p = newProject('s', 't', 1);
    p.lines = [{ lineId: 'a', text: 'x', intensity: 140 }];
    p.words = [{ lineId: 'a', word: 0, intensity: -5 }];
    const back = parseProject(JSON.stringify(p))!;
    expect(back.lines[0].intensity).toBe(100);
    expect(back.words[0].intensity).toBe(0);
    expect(parseProject('nope')).toBeNull();
    expect(parseProject(JSON.stringify({ hello: 1 }))).toBeNull();
  });
  it('parseProject fills fields missing from an older save', () => {
    const p = newProject('s', 't', 1) as unknown as Record<string, unknown>;
    delete p.shifts;
    delete p.words;
    const back = parseProject(JSON.stringify(p))!;
    expect(back.shifts).toEqual([]);
    expect(back.words).toEqual([]);
  });
});
