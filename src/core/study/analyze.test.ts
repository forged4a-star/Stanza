import { describe, expect, it } from 'vitest';
import { analyzeStudy, compareStudies, rhymeScheme } from './analyze';

// invented for the tests
const SONG = `[Verse 1]
I keep the porch light on for you
the kettle cold, the evening slow
I count the cars along the road
and every one is not you

[Pre-Chorus]
so tell me now
tell me now
don't let it burn

[Chorus]
come home, come home tonight
I'm burning like a fire
come home, come home tonight
I'll never let it go

[Verse 2]
the clock is quiet on the wall
your coat still hanging by the door
I fold the letters, read them all
and wonder what we waited for

[Chorus]
come home, come home tonight
I'm burning like a fire
come home, come home tonight
I'll never let it go

[Outro]
the porch light on
the porch light on`;

describe('one song', () => {
  it('reads the structure: form, repeats, and the hook', () => {
    const a = analyzeStudy(SONG);
    expect(a.sections.map((s) => s.kind)).toEqual(['verse', 'pre', 'chorus', 'verse', 'chorus', 'outro']);
    expect(a.structure.form).toBe('V P C V C O');
    expect(a.sections[4].repeatOf).toBe(2);
    expect(a.sections.map((s) => s.label)).toEqual(['Verse 1', 'Pre-chorus', 'Chorus', 'Verse 2', 'Chorus', 'Outro']);
    expect(a.structure.hook?.text).toBe('come home, come home tonight');
    expect(a.structure.hook?.count).toBe(4);
    expect(a.structure.lineCount).toBe(21);
  });

  it('finds the end-rhyme scheme of a section', () => {
    expect(rhymeScheme(['the clock is quiet on the wall', 'your coat still hanging by the door', 'I fold the letters, read them all', 'and wonder what we waited for'])).toBe('ABAB');
    expect(rhymeScheme(['', 'one'])).toBe('-A');
  });

  it('names themes from the words used, with the words that point to them', () => {
    const a = analyzeStudy(SONG);
    const ids = a.themes.map((t) => t.id);
    expect(ids).toContain('home');
    expect(ids).toContain('fire');
    expect(ids).toContain('time');
    const home = a.themes.find((t) => t.id === 'home')!;
    expect(home.words.map((w) => w.word)).toEqual(expect.arrayContaining(['home', 'porch', 'door']));
    expect(a.keywords[0].word).toBe('home');
  });

  it('pressure builds through the pre-chorus into the chorus and releases in the verse and outro', () => {
    const a = analyzeStudy(SONG);
    const p = a.sections.map((s) => s.pressure);
    expect(p[1]).toBeGreaterThan(p[0]);
    expect(p[2]).toBeGreaterThan(p[0]);
    expect(p[3]).toBeLessThan(p[2]);
    expect(p[5]).toBeLessThan(p[4]);
    const kinds = a.moments.map((m) => `${m.kind}:${m.section}`);
    expect(kinds).toContain('rise:1');
    expect(kinds).toContain('release:3');
    expect(a.moments.find((m) => m.kind === 'rise')!.why.length).toBeGreaterThan(0);
    for (const v of a.lines.map((l) => l.pressure)) expect(v).toBeGreaterThanOrEqual(0);
  });

  it('an empty paste gives an empty analysis, not an error', () => {
    const a = analyzeStudy('   \n  ');
    expect(a.sections).toEqual([]);
    expect(a.themes).toEqual([]);
    expect(a.structure.hook).toBeNull();
  });
});

describe('across the shelf', () => {
  it('finds themes and habits two or more songs share', () => {
    const other = `[Verse]
the road is long, the night is cold
I drive until the morning comes
[Chorus]
fire in the dark, fire in the dark
burn it down and start again
fire in the dark, fire in the dark`;
    const c = compareStudies([analyzeStudy(SONG), analyzeStudy(other)]);
    expect(c.songs).toBe(2);
    expect(c.sharedThemes.map((t) => t.id)).toContain('fire');
    expect(c.sharedThemes.find((t) => t.id === 'fire')!.songs).toBe(2);
    expect(c.notes.length).toBeGreaterThan(0);
    expect(c.peakIn.chorus).toBe(2);
  });
});
