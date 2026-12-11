/**
 * Stress and edge cases across the newest features: big libraries, empty
 * and odd songs, extreme card text, noisy microphones and odd time
 * signatures. Each check is "does not crash, stays sane, stays fast".
 */
import { describe, expect, it } from 'vitest';
import { arrange } from './core/band/arrange';
import { bassLine } from './core/band/bass';
import { bounce } from './core/band/bounce';
import { defaultBand, parseBand } from './core/band/settings';
import { layoutCard, paginate } from './core/cards/layout';
import { allPresets } from './core/cards/presets';
import { buildScene } from './core/cards/scene';
import { DEFAULT_SPEC, type CardContent } from './core/cards/spec';
import { keyTargets, melodyTargets, scoreKeyRun, scoreRun, weakest, type Frame } from './core/coach/score';
import { DEFAULT_HOME, normalizeHome } from './core/home/blocks';
import { captionText, defaultKit, hookSection, kitItems, parseKit } from './core/kit/plan';
import { boardColumns, groupSongs, normalizeLibraryPrefs, sortSongs } from './core/library/view';
import type { SongDoc } from './core/model';
import * as repo from './db/repo';
import { openTestDb } from './test/nodeDb';

const SR = 22050;
const ms = (t0: number) => performance.now() - t0;

function doc(sections: { kind: string; lines?: string[]; bars?: string[][]; melody?: { pitch: number; start: number; length: number }[] }[], song: Partial<SongDoc['song']> = {}): SongDoc {
  return {
    song: { id: 's', title: 'T', folderId: null, status: 'draft', pinned: false, tags: [], key: 'C', bpm: 120, timeSig: [4, 4], capo: 0, createdAt: 0, updatedAt: 0, openedAt: 0, deletedAt: null, ...song },
    sections: sections.map((s, i) => ({
      id: `sec${i}`,
      songId: 's',
      kind: s.kind,
      label: '',
      position: i,
      feeling: '',
      intensity: null,
      bars: (s.bars ?? []).map((chords) => ({ chords })),
      melody: (s.melody ?? []).map((n, k) => ({ id: `n${i}-${k}`, ...n, lineId: null, syl: null })),
      lines: (s.lines ?? []).map((text, k) => ({ id: `l${i}-${k}`, sectionId: `sec${i}`, position: k, text, chords: [], rhythm: null, locked: false })),
    })),
  } as unknown as SongDoc;
}

describe('a big library', () => {
  it('1,500 songs list, sort, group and feed Home quickly', async () => {
    const db = await openTestDb();
    const t0 = performance.now();
    for (let i = 0; i < 1500; i++) await repo.createSong(db, { title: i % 7 === 0 ? '' : `Song ${i}`, sections: [{ kind: 'verse', lines: [`line one of ${i}`, `line two of ${i}`] }] });
    const made = ms(t0);
    const t1 = performance.now();
    const songs = await repo.listSongs(db);
    const [goals, recent] = await Promise.all([repo.listGoals(db, 5), repo.listRecentMade(db, 6)]);
    const listMs = ms(t1);
    expect(songs).toHaveLength(1500);
    expect(goals).toEqual([]);
    expect(recent).toEqual([]);
    const t2 = performance.now();
    for (const s of ['recent', 'title', 'newest', 'progress'] as const) expect(sortSongs(songs, s)).toHaveLength(1500);
    expect(groupSongs(songs, 'status', []).reduce((n, g) => n + g.items.length, 0)).toBe(1500);
    expect(groupSongs(songs, 'folder', []).reduce((n, g) => n + g.items.length, 0)).toBe(1500);
    expect(boardColumns(songs).reduce((n, c) => n + c.items.length, 0)).toBe(1500);
    const viewMs = ms(t2);
    // untitled songs sort last by title
    expect(sortSongs(songs, 'title').at(-1)!.title).toBe('');
    expect(listMs).toBeLessThan(1500);
    expect(viewMs).toBeLessThan(500);
    expect(made).toBeGreaterThan(0);
  }, 120000);

  it('settings full of garbage still give a working Home and Library', () => {
    for (const junk of [null, 42, 'x', [], [{ kind: 'nope' }], { a: 1 }, [{ kind: 'recent', size: 'huge', hidden: 'no' }]]) {
      const h = normalizeHome(junk);
      expect(new Set(h.map((b) => b.kind)).size).toBe(DEFAULT_HOME.length);
      const l = normalizeLibraryPrefs(junk);
      expect(['list', 'grid', 'board', 'shelves']).toContain(l.view);
    }
  });
});

describe('cards with extreme words', () => {
  const content = (lines: string[]): CardContent => ({ lineIds: lines.map((_, i) => `l${i}`), lines: lines.map((text, i) => ({ id: `l${i}`, text, chords: [] })), highlights: [], title: 'T', artist: '', handle: '', sectionLabel: '' });

  it('a 300-line song splits into readable cards on every preset family', () => {
    const c = content(Array.from({ length: 300 }, (_, i) => `this is line number ${i} of a very long song indeed`));
    const families = new Map<string, (typeof DEFAULT_SPEC)>();
    for (const p of allPresets()) if (!families.has(p.family)) families.set(p.family, p.spec);
    const t0 = performance.now();
    for (const spec of families.values()) {
      const pages = paginate(spec, c);
      expect(pages.length).toBeGreaterThan(5);
      expect(pages.flatMap((p) => p.lineIds)).toEqual(c.lineIds);
      for (const p of pages.slice(0, 2)) expect(layoutCard(spec, p).truncated).toBe(false);
    }
    expect(ms(t0)).toBeLessThan(8000);
  }, 30000);

  it('one enormous word, emoji, right-to-left text and empty lines never crash or overflow the card', () => {
    const c = content(['a'.repeat(120), 'مرحبا بالعالم', '🎸🎤🔥 '.repeat(10), '', '   ']);
    for (const spec of [DEFAULT_SPEC, ...allPresets().slice(0, 40).map((p) => p.spec)]) {
      const l = layoutCard(spec, c);
      const ops = buildScene(spec, c, l);
      expect(ops.length).toBeGreaterThan(0);
      for (const r of l.runs) {
        expect(Number.isFinite(r.x) && Number.isFinite(r.y) && Number.isFinite(r.width)).toBe(true);
        // every word stays inside the card (a word too long for a line is shrunk or broken, not pushed off the edge)
        expect(r.x).toBeGreaterThanOrEqual(-1);
        expect(r.x + r.width).toBeLessThanOrEqual(l.width + 1);
      }
    }
  });
});

describe('release kit edge cases', () => {
  it('an empty song, a song of blank lines, and a song of 30 parts', () => {
    expect(hookSection(doc([]))).toBeNull();
    expect(kitItems(doc([]), defaultKit())).toEqual([]);
    expect(kitItems(doc([{ kind: 'verse', lines: ['', '  '] }]), defaultKit())).toEqual([]);
    const big = doc(Array.from({ length: 30 }, (_, i) => ({ kind: i % 3 === 1 ? 'chorus' : 'verse', lines: [`words ${i}`] })));
    const items = kitItems(big, defaultKit());
    expect(items.filter((x) => x.id.startsWith('section-'))).toHaveLength(30);
    expect(items[0].name).toBe('Hook (Chorus)');
    expect(new Set(items.map((x) => x.id)).size).toBe(items.length);
  });

  it('a caption from strange titles and hashtags stays tidy', () => {
    const d = doc([{ kind: 'verse', lines: ['x'] }], { title: '   ' });
    expect(captionText(d, { ...defaultKit(), hashtags: '### , ,,  #a#b  ' }, '  ', '  ')).toBe('Untitled\n\n#a#b');
    expect(parseKit({ hashtags: 'x'.repeat(5000), checklist: [{ id: 1 }], postDate: '2026-13-99x' }).hashtags).toHaveLength(500);
  });
});

describe('coach under noise', () => {
  const targets = melodyTargets(doc([{ kind: 'verse', melody: [0, 4, 8, 12].map((s) => ({ pitch: 60, start: s, length: 4 })) }]).sections[0] as never, 120);

  it('random pitches, dropouts and garbage frequencies give a finite score between 0 and 100', () => {
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const frames: Frame[] = Array.from({ length: 2000 }, (_, i) => ({ time: i * 0.0116, freq: rnd() < 0.3 ? 0 : rnd() < 0.05 ? Number.NaN : 80 + rnd() * 800 }));
    const r = scoreRun(frames, targets);
    expect(Number.isFinite(r.score)).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(weakest(r, 3).length).toBeLessThanOrEqual(3);
    const k = scoreKeyRun(frames, keyTargets('C')!);
    expect(k.score).toBeGreaterThanOrEqual(0);
    expect(k.score).toBeLessThanOrEqual(100);
  });

  it('no targets, no frames, unsorted frames', () => {
    expect(scoreRun([], []).score).toBe(0);
    expect(scoreRun([], targets).score).toBe(0);
    const backwards: Frame[] = Array.from({ length: 400 }, (_, i) => ({ time: (399 - i) * 0.0116, freq: 261.63 }));
    expect(scoreRun(backwards, targets).score).toBeGreaterThanOrEqual(90);
    expect(scoreKeyRun([], [0, 2, 4]).score).toBe(0);
  });
});

describe('band at the edges', () => {
  it('odd time signatures, extreme tempos and strange chords all render', () => {
    for (const timeSig of [[3, 4], [6, 8], [7, 8], [5, 4], [2, 2], [12, 8]] as [number, number][]) {
      for (const bpm of [0, 20, 300, 1000]) {
        const d = doc([{ kind: 'verse', bars: [['C'], ['G/B', 'Am7'], ['F#m7b5'], ['??'], []] }, { kind: 'chorus', bars: [['Bb', 'Eb', 'F', 'Gm']] }], { timeSig, bpm });
        const b = defaultBand(d);
        const a = arrange(d, b);
        expect(Number.isFinite(a.length)).toBe(true);
        expect(a.length).toBeGreaterThan(0);
        expect(a.drums.every((h) => h.time >= 0 && h.time < a.length + 1e-9)).toBe(true);
        const x = bounce(a, 8000, b);
        expect(x.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.98)).toBe(true);
      }
    }
  });

  it('a song with no chords arranges to nothing and bounces to silence', () => {
    const d = doc([{ kind: 'verse', lines: ['words only'] }]);
    const a = arrange(d, parseBand(undefined));
    expect(a.length).toBe(0);
    expect(bounce(a, 8000, parseBand(undefined)).every((v) => v === 0)).toBe(true);
    expect(bassLine(['', ' '], 'high', 2)).toEqual([]);
  });
});
