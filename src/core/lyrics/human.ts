/**
 * How a person would have typed words that were pasted, for the writing replay.
 *
 * Every letter that appears comes from the song itself: a slip is a
 * neighbouring key, a false start is the opening of another line, a word left
 * out is put back later. Nothing is made up, and the last step is exactly the
 * words that were pasted.
 *
 * What it copies from real writing: pauses grow from letters to words to lines
 * to sections, words come in bursts between those pauses, and people go back to
 * change what they wrote.
 */
import type { LyricSection, LyricState } from './replay';

export interface Caret {
  /** the section */
  id: string;
  line: number;
  col: number;
}
export interface HumanStep {
  /** milliseconds since the step before */
  wait: number;
  state: LyricState;
  caret: Caret | null;
}

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
function neighbour(c: string, r: number): string | null {
  const low = c.toLowerCase();
  const row = ROWS.find((x) => x.includes(low));
  if (!row) return null;
  const i = row.indexOf(low);
  const near = [row[i - 1], row[i + 1]].filter(Boolean);
  const k = near[Math.floor(r * near.length)];
  return c === low ? k : k.toUpperCase();
}

/** The same song always plays back the same way. */
function dice(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

const sameLines = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const written = (lines: string[]) => lines.some((l) => l.trim());

export function humanSteps(from: LyricState, to: LyricState, opts: { /** ms for one letter */ pace: number; /** no pause is longer */ cap: number }): HumanStep[] {
  const { pace, cap } = opts;
  const rnd = dice(to.sections.map((s) => s.lines.join('\n')).join('\n\n') + to.title);
  /** A time around `ms`: mostly a bit under, now and then well over. */
  const about = (ms: number, spread = 0.35) => {
    const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    return Math.max(16, Math.min(cap, Math.round(ms * Math.exp(z * spread))));
  };

  const out: HumanStep[] = [];
  const now: LyricState = { title: from.title, sections: from.sections };
  const step = (wait: number, caret: Caret | null) => void out.push({ wait, caret, state: { title: now.title, sections: now.sections } });
  const setLines = (id: string, lines: string[]) => void (now.sections = now.sections.map((s) => (s.id === id ? { ...s, lines } : s)));
  const linesOf = (id: string) => now.sections.find((s) => s.id === id)!.lines;
  const setLine = (id: string, k: number, text: string) => setLines(id, linesOf(id).map((l, i) => (i === k ? text : l)));

  let speed = 1; // a line comes quickly or slowly as a whole
  /** Type `text` into line `k` at `col`. `slips`: whether fingers may miss. */
  const type = (id: string, k: number, col: number, text: string, slips = true) => {
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const put = (x: string, at: number, wait: number) => {
        const l = linesOf(id)[k];
        setLine(id, k, l.slice(0, at) + x + l.slice(at));
        step(wait, { id, line: k, col: at + x.length });
      };
      const prev = text[i - 1];
      const slow = i === 0 ? 1 : prev === ' ' ? 1.5 + (/[,.;:!?]/.test(text[i - 2] ?? '') ? 1.6 : 0) : 0.85;
      const wrong = slips && i > 0 && rnd() < 0.018 ? neighbour(c, rnd()) : null;
      if (wrong) {
        // the slip is seen a letter or two later
        const more = text.slice(i + 1, i + 1 + Math.floor(rnd() * 3));
        put(wrong, col + i, about(pace * slow * speed));
        [...more].forEach((x, n) => put(x, col + i + 1 + n, about(pace * 0.85 * speed)));
        rub(id, k, col + i + 1 + more.length, 1 + more.length, 380);
        put(c, col + i, about(pace * 1.6));
      } else put(c, col + i, about(pace * slow * speed));
    }
  };
  /** Hold backspace: `n` letters before `col` go, faster as it is held. */
  const rub = (id: string, k: number, col: number, n: number, think: number) => {
    for (let i = 0; i < n; i++) {
      const l = linesOf(id)[k];
      setLine(id, k, l.slice(0, col - i - 1) + l.slice(col - i));
      step(i === 0 ? about(think) : i < 5 ? about(130, 0.15) : 45, { id, line: k, col: col - i - 1 });
    }
  };

  // sections that are no longer there go first, one by one
  const kept = new Set(to.sections.map((s) => s.id));
  for (const s of from.sections) {
    if (kept.has(s.id)) continue;
    now.sections = now.sections.filter((x) => x.id !== s.id);
    step(about(650), null);
  }
  /** Those written so far, in the order they will have at the end. */
  const place = (id?: string) => {
    const have = new Map(now.sections.map((s) => [s.id, s]));
    now.sections = to.sections.flatMap((s): LyricSection[] => (have.has(s.id) || s.id === id ? [{ id: s.id, kind: s.kind, label: s.label, lines: have.get(s.id)?.lines ?? [''] }] : []));
  };
  place();

  // the chorus often comes before the verse that leads to it
  const order = [...to.sections];
  const ch = order.findIndex((s) => s.kind === 'chorus');
  if (ch > 0 && !from.sections.some((s) => written(s.lines)) && rnd() < 0.4) order.unshift(...order.splice(ch, 1));

  const starts = to.sections.flatMap((s) => s.lines).filter((l) => l.trim().split(/\s+/).length >= 4);
  let first = true;
  for (const target of order) {
    const { id, lines } = target;
    const old = from.sections.find((s) => s.id === id)?.lines ?? [''];
    if (sameLines(old, lines)) {
      if (!now.sections.some((s) => s.id === id)) (place(id), step(about(500), null));
      continue;
    }
    if (!now.sections.some((s) => s.id === id)) place(id);
    step(first ? 700 : about(1100, 0.3), { id, line: 0, col: 0 });
    first = false;

    // nobody types a chorus twice
    const twin = lines.length > 1 && !written(old) && now.sections.some((s) => s.id !== id && sameLines(s.lines, lines));
    if (twin) {
      setLines(id, lines);
      step(about(900), { id, line: lines.length - 1, col: lines[lines.length - 1].length });
      continue;
    }

    // lines past the new end go; the rest are changed where they stand
    while (linesOf(id).length > lines.length) {
      const l = linesOf(id);
      setLines(id, l.slice(0, -1));
      step(about(300), { id, line: l.length - 2, col: l[l.length - 2].length });
    }
    const todo = lines.map((_, i) => i).filter((i) => (old[i] ?? '') !== lines[i]);
    // now and then the next line comes first
    for (let i = 0; i + 1 < todo.length; i++) {
      if (rnd() < 0.07 && todo[i + 1] === todo[i] + 1 && lines[todo[i]].trim() && lines[todo[i + 1]].trim()) {
        [todo[i], todo[i + 1]] = [todo[i + 1], todo[i]];
        i++;
      }
    }
    const missing: { k: number; col: number; word: string }[] = [];
    for (const k of todo) {
      const want = lines[k];
      while (linesOf(id).length <= k) {
        setLines(id, [...linesOf(id), '']);
        step(about(pace * 1.2), { id, line: linesOf(id).length - 1, col: 0 });
      }
      if (!want) {
        setLine(id, k, '');
        step(about(250), { id, line: k, col: 0 });
        continue;
      }
      speed = 0.8 + rnd() * 0.45;
      const have = linesOf(id)[k];
      step(about(750, 0.6), { id, line: k, col: have.length });

      if (have) {
        // change only what differs, unless the line is a new one
        let pre = 0;
        while (pre < have.length && pre < want.length && have[pre] === want[pre]) pre++;
        let suf = 0;
        while (suf < have.length - pre && suf < want.length - pre && have[have.length - 1 - suf] === want[want.length - 1 - suf]) suf++;
        if (pre + suf < Math.max(have.length, want.length) * 0.4) pre = suf = 0;
        rub(id, k, have.length - suf, have.length - pre - suf, 500);
        type(id, k, pre, want.slice(pre, want.length - suf));
        continue;
      }

      // a false start: how another line opens, then no
      if (rnd() < 0.1 && starts.length > 1) {
        const other = starts[Math.floor(rnd() * starts.length)];
        const words = other.split(/\s+/).slice(0, 2 + Math.floor(rnd() * 2)).join(' ');
        if (!want.startsWith(words.split(' ')[0])) {
          type(id, k, 0, words, false);
          rub(id, k, words.length, words.length, 1000);
          step(about(600), { id, line: k, col: 0 });
        }
      }
      // a word that only comes later
      const words = [...want.matchAll(/\S+\s/g)].filter((m) => m.index > 0 && m[0].length > 3);
      if (words.length >= 3 && missing.length < 2 && rnd() < 0.14) {
        const w = words[Math.floor(rnd() * words.length)];
        type(id, k, 0, want.slice(0, w.index) + want.slice(w.index + w[0].length));
        missing.push({ k, col: w.index, word: w[0] });
      } else type(id, k, 0, want);
    }
    // read it back, and put in what was missing
    for (const m of missing) {
      step(about(1000), { id, line: m.k, col: m.col });
      type(id, m.k, m.col, m.word, false);
    }
  }

  // the title is named last
  if (to.title !== from.title) {
    const all = [...to.title];
    all.forEach((_, i) => ((now.title = all.slice(0, i + 1).join('')), step(i ? about(pace) : 900, null)));
    if (!all.length) ((now.title = ''), step(400, null));
  }
  // and now it is exactly what was pasted
  now.title = to.title;
  now.sections = to.sections;
  step(16, null);
  return out;
}
