import { describe, expect, it } from 'vitest';
import { humanSteps } from './human';
import { buildTimeline, compact, lettersAdded, stateAfter, stateAtTime, stretch, viewAtTime, type EditEvent, type LyricState } from './replay';

const sec = (id: string, text: string, kind: 'verse' | 'chorus' | 'bridge' = 'verse') => ({ id, kind, label: '', lines: text.split('\n') });
const V1 = 'I am a poor wayfaring stranger\nTraveling through this world of woe\nYet there is no sickness, toil nor danger\nIn that bright land to which I go';
const CH = 'I am going there to see my father\nI am going there no more to roam\nI am only going over Jordan\nI am only going over home';
const V2 = 'I know dark clouds will gather round me\nI know my way is rough and steep\n\nYet golden fields lie just before me\nWhere the redeemed shall ever sleep';
const song = (n = ''): LyricState => ({ title: 'Wayfaring' + n, sections: [sec('a', V1 + n), sec('b', CH, 'chorus'), sec('c', V2), sec('d', CH, 'chorus')] });
const empty: LyricState = { title: '', sections: [] };
const opts = { pace: 330, cap: 1500 };

describe('typing out a paste', () => {
  it('always ends on exactly the words that were pasted', () => {
    for (let i = 0; i < 60; i++) {
      const to = song(' ' + i);
      expect(humanSteps(empty, to, opts).at(-1)!.state).toEqual(to);
      expect(humanSteps(song(), to, opts).at(-1)!.state).toEqual(to);
    }
  });
  it('the words are all there before the last step, which only tidies up', () => {
    for (let i = 0; i < 60; i++) {
      const to = song(' ' + i);
      expect(humanSteps(empty, to, opts).at(-2)!.state).toEqual(to);
    }
  });
  it('goes a letter at a time, except a chorus that is already there', () => {
    const steps = humanSteps(empty, song(), opts);
    let big = 0;
    for (let i = 1; i < steps.length; i++) if (lettersAdded(steps[i - 1].state, steps[i].state) > 1) big++;
    expect(big).toBe(1);
  });
  it('makes mistakes and goes back, and does not keep an even beat', () => {
    let cuts = 0;
    const waits = new Set<number>();
    for (let i = 0; i < 10; i++) {
      const steps = humanSteps(empty, song(' ' + i), opts);
      const size = (s: LyricState) => s.sections.reduce((n, x) => n + x.lines.join('').length, 0);
      steps.forEach((x, k) => (waits.add(x.wait), k && size(x.state) < size(steps[k - 1].state) && cuts++));
      expect(Math.max(...steps.map((x) => x.wait))).toBeLessThanOrEqual(1500);
    }
    expect(cuts).toBeGreaterThan(20);
    expect(waits.size).toBeGreaterThan(200);
  });
  it('every word it shows and takes back is from the song, or a slip of the finger', () => {
    const steps = humanSteps(empty, song(), opts);
    const text = steps.map((s) => s.state.sections.map((x) => x.lines.join('\n')).join('\n')).join('\n');
    const openings = [V1, CH, V2].join('\n').toLowerCase();
    const finished = new Set(text.toLowerCase().split(/\s+/).filter((w) => w.length > 9));
    for (const w of finished) expect(openings.includes(w.slice(0, 3))).toBe(true);
  });
  it('plays the same way every time', () => expect(humanSteps(empty, song(), opts)).toEqual(humanSteps(empty, song(), opts)));
  it('leaves lines that did not change alone', () => {
    const a = { title: 'T', sections: [sec('a', 'one two three\nfour five six\nseven')] };
    const b = { title: 'T', sections: [sec('a', 'one two three\nfour nine six\nseven')] };
    for (const s of humanSteps(a, b, opts)) {
      expect(s.state.sections[0].lines[0]).toBe('one two three');
      expect(s.state.sections[0].lines[1]).toMatch(/^four .*six$/);
      expect(s.state.sections[0].lines[2]).toBe('seven');
    }
  });
  it('an emoji title and an emptied section', () => {
    const to = { title: '🌊🌊', sections: [sec('a', '')] };
    expect(humanSteps(song(), to, opts).at(-1)!.state).toEqual(to);
  });
});

describe('inside the replay', () => {
  const own = (at: number, text: string): EditEvent => ({ at, kind: 'sec', id: 'z', text });
  const real: EditEvent[] = [
    { at: 1000, kind: 'base', state: { title: '', sections: [sec('z', '')] } },
    own(3000, 'my own'),
    own(5000, 'my own words'),
    { at: 60000, kind: 'struct', sections: [{ id: 'z', kind: 'verse', label: '' }, { id: 'a', kind: 'verse', label: '' }] },
    { at: 60000, kind: 'sec', id: 'a', text: V1 },
    own(70000, 'my own words, again'),
    own(72000, 'my own words, again and again'),
  ];
  const mark: EditEvent = { at: 90000, kind: 'human', from: 60000, to: 60000 };
  const plain = buildTimeline(real);
  const human = buildTimeline([...real, mark]);

  it('notices the paste, and nothing that was typed', () => {
    expect(plain.frames.filter((f) => f.pasted).map((f) => f.wall)).toEqual([60000]);
    expect(stretch(plain, 0, plain.duration).pasted).toHaveLength(1);
    expect(stretch(human, 0, human.duration)).toMatchObject({ pasted: [] });
  });
  it('every real change keeps its time, its words and its pace', () => {
    const kept = human.frames.filter((f) => !f.human);
    expect(kept.map((f) => [f.wall, f.state])).toEqual(plain.frames.filter((f) => f.wall !== 60000).map((f) => [f.wall, f.state]));
    const gaps = (tl: typeof plain) => tl.frames.slice(-2).map((f, i, a) => (i ? f.at - a[i - 1].at : 0));
    expect(gaps(human)).toEqual(gaps(plain));
  });
  it('fits between what came before and after it, in order', () => {
    const made = human.frames.filter((f) => f.human);
    expect(made[0].wall).toBeGreaterThanOrEqual(5000);
    expect(made.at(-1)!.wall).toBe(60000);
    human.frames.forEach((f, i) => i && (expect(f.wall).toBeGreaterThanOrEqual(human.frames[i - 1].wall), expect(f.at).toBeGreaterThan(human.frames[i - 1].at)));
    expect(human.realSpan).toBe(plain.realSpan);
  });
  it('nothing jumps at the joins', () => {
    let before = viewAtTime(human, 0).state;
    for (let t = 0; t <= human.duration; t += 16) {
      const s = viewAtTime(human, t).state;
      expect(lettersAdded(before, s)).toBeLessThanOrEqual(3);
      before = s;
    }
    expect(stateAtTime(human, human.duration)).toEqual(stateAtTime(plain, plain.duration));
  });
  it('a stretch that misses the paste changes nothing', () => {
    expect(buildTimeline([...real, { ...mark, from: 0, to: 59000 }])).toEqual(plain);
  });
  it('words that were there before the history began are typed up to that moment', () => {
    const tl = buildTimeline([{ at: 5e6, kind: 'base', state: song() }, { at: 1, kind: 'human', from: 5e6, to: 5e6 }]);
    expect(tl.frames[0]).toMatchObject({ at: 0, state: empty });
    expect(tl.frames.at(-1)).toMatchObject({ wall: 5e6, state: song() });
  });
  it('follows how fast this person types', () => {
    const typed = (ms: number) => [{ at: 0, kind: 'base', state: { title: '', sections: [sec('z', '')] } } as EditEvent, ...Array.from({ length: 8 }, (_, i) => own((i + 1) * ms, 'ten more. '.repeat(i + 1)))];
    expect(buildTimeline(typed(1500)).pace).toBe(150);
    expect(buildTimeline(typed(3000)).pace).toBe(300);
    expect(plain.pace).toBeCloseTo(331.5, 0);
  });
  it('is not lost when a long history is folded', () => {
    const c = compact([...real, mark], 3);
    expect(c.at(-1)).toEqual(mark);
    expect(stateAfter(c, 99)).toEqual(stateAfter(real, 99));
  });
});
