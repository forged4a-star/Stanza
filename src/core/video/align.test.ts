import { describe, expect, it } from 'vitest';
import { alignLyrics } from './align';
import type { VideoLine } from './lyrics';
import { sing, type SungLine } from './testSinger';

const line = (id: string, words: [string, number][]): VideoLine => ({ lineId: id, sectionId: 's', text: words.map((w) => w[0]).join(' '), words: words.map(([text, syllables]) => ({ text, syllables })) });
const L1 = line('l1', [['and', 1], ['I', 1], ['fall', 1], ['back', 1]]);
const L2 = line('l2', [['beautiful', 3], ['morning', 2], ['light', 1]]);
const L3 = line('l3', [['over', 2], ['again', 2]]);
const L4 = line('l4', [['one', 1], ['more', 1], ['time', 1]]);

/** syllables 0.25 s apart, sung back to back; 0.6 s between lines */
function sungLines(counts: number[], startAt = 0.3, step = 0.25, gap = 0.6): { sung: SungLine[]; starts: number[][] } {
  let t = startAt;
  const sung: SungLine[] = [];
  const starts: number[][] = [];
  for (const c of counts) {
    const s = Array.from({ length: c }, (_, k) => t + k * step);
    sung.push({ syllableStarts: s, syllableLen: step });
    starts.push(s);
    t = s[s.length - 1] + step + gap;
  }
  return { sung, starts };
}
/** first-syllable index of each word */
const wordFirsts = (l: VideoLine) => l.words.reduce<number[]>((acc, w, i) => (acc.push(i === 0 ? 0 : acc[i - 1] + l.words[i - 1].syllables), acc), []);

describe('alignLyrics', () => {
  const { sung, starts } = sungLines([4, 6, 4]);
  const audio = sing({ line: sung });
  const r = alignLyrics([L1, L2, L3], audio, 16000);

  it('places every word within 80 ms', () => {
    [L1, L2, L3].forEach((l, li) => {
      wordFirsts(l).forEach((syl, w) => {
        const t = r.timings.find((x) => x.lineId === l.lineId && x.word === w);
        expect(t, `${l.lineId} word ${w}`).toBeDefined();
        expect(Math.abs(t!.start - starts[li][syl]), `${l.lineId} word ${w}`).toBeLessThan(0.08);
      });
    });
  });
  it('line starts land after the gaps', () => {
    for (const [l, s] of [[L2, starts[1][0]], [L3, starts[2][0]]] as const) {
      const first = r.timings.find((x) => x.lineId === l.lineId && x.word === 0)!;
      expect(Math.abs(first.start - s)).toBeLessThan(0.05);
    }
  });
  it('word ends are not after the next word starts', () => {
    const ordered = [...r.timings].sort((a, b) => a.start - b.start);
    for (let i = 0; i + 1 < ordered.length; i++) {
      expect(ordered[i].end).toBeGreaterThan(ordered[i].start);
      expect(ordered[i].end).toBeLessThanOrEqual(ordered[i + 1].start + 1e-6);
    }
  });
  it('is confident about clearly sung lines', () => {
    expect(r.lines.every((l) => !l.untimed && l.confidence > 0.5)).toBe(true);
  });
  it('untimed lines when the take stops early', () => {
    const two = sungLines([4, 6]);
    const res = alignLyrics([L1, L2, L3, L4], sing({ line: two.sung }), 16000);
    expect(res.lines.map((l) => l.untimed)).toEqual([false, false, true, true]);
    expect(res.timings.some((t) => t.lineId === 'l3' || t.lineId === 'l4')).toBe(false);
    expect(Math.abs(res.timings.find((t) => t.lineId === 'l2' && t.word === 0)!.start - two.starts[1][0])).toBeLessThan(0.08);
  });
  it('silence gives no timings', () => {
    const res = alignLyrics([L1, L2], new Float32Array(16000 * 3), 16000);
    expect(res.timings).toEqual([]);
    expect(res.lines.every((l) => l.untimed)).toBe(true);
  });
  it('wordFeatures marks the held syllable and the loud word', () => {
    const held: SungLine = { syllableStarts: [0.3, 0.55, 0.8, 1.05], syllableLen: 0.25, gains: [0.3, 0.3, 0.9, 0.3] };
    const long: SungLine = { syllableStarts: [1.05], syllableLen: 1.2 };
    // "and I fall back": "back" is held 1.2 s, "fall" is loud
    const audio2 = sing({ line: [{ ...held, syllableStarts: held.syllableStarts.slice(0, 3), gains: held.gains!.slice(0, 3) }, long] });
    const res = alignLyrics([L1], audio2, 16000);
    const f = (w: number) => res.wordFeatures.find((x) => x.word === w)!;
    expect(f(3).held).toBeGreaterThan(1.0);
    expect(f(1).held).toBeLessThan(0.4);
    expect(f(2).loudness).toBeGreaterThan(f(0).loudness);
    expect(f(0).pitch).not.toBeNull();
  });
  it('accepts audio at another sample rate', () => {
    const { sung: s2, starts: st2 } = sungLines([4]);
    const a44 = sing({ line: s2 }, 44100);
    const res = alignLyrics([L1], a44, 44100);
    expect(Math.abs(res.timings.find((t) => t.word === 2)!.start - st2[0][2])).toBeLessThan(0.08);
  });
});
