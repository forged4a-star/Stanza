// @ts-nocheck
// The typed surface is in theory.ts.
/* Theory engine. Notes are spelled objects {l: letter 0-6 (C-B), a: accidental, o: octave},
   so that a Gb and an F# stay different things. Scales and chords are lists of degree strings. */
export const impl = (() => {
  const LET = 'CDEFGAB', SEMI = [0, 2, 4, 5, 7, 9, 11];
  const ACC = { '-2': '♭♭', '-1': '♭', 0: '', 1: '♯', 2: 'x' };
  const mod = (n, m) => ((n % m) + m) % m;

  const parse = s => {
    const m = /^([A-G])(##|x|bb|♭♭|#|♯|b|♭)?(-?\d)?$/.exec(s);
    if (!m) throw new Error('Bad note ' + s);
    const a = { '##': 2, x: 2, bb: -2, '♭♭': -2, '#': 1, '♯': 1, b: -1, '♭': -1 }[m[2]] || 0;
    return { l: LET.indexOf(m[1]), a, o: m[3] === undefined ? 4 : +m[3] };
  };
  const midi = n => 12 * (n.o + 1) + SEMI[n.l] + n.a;
  const pc = n => mod(SEMI[n.l] + n.a, 12);
  const name = (n, oct) => LET[n.l] + (ACC[n.a] ?? '?') + (oct ? n.o : '');
  const ascii = n => LET[n.l] + (n.a < 0 ? 'b'.repeat(-n.a) : '#'.repeat(n.a));

  // "b3" -> {step: 2, semis: 3}
  const deg = s => {
    const m = /^([b#]*)(\d+)$/.exec(s), n = +m[2] - 1;
    const acc = [...m[1]].reduce((t, c) => t + (c === '#' ? 1 : -1), 0);
    return { step: n, semis: SEMI[n % 7] + 12 * Math.floor(n / 7) + acc };
  };
  const add = (n, d) => {
    const { step, semis } = typeof d === 'string' ? deg(d) : d;
    const i = n.l + step, l = mod(i, 7), o = n.o + Math.floor(i / 7);
    return { l, o, a: midi(n) + semis - (12 * (o + 1) + SEMI[l]) };
  };
  const prettyDeg = d => d.replace(/b/g, '♭').replace(/#/g, '♯');

  /* The simplest spelling of a pitch class as the root of these degrees. */
  const bestRoot = (p, degs = ['1'], o = 4) => {
    let best, low = 1e9;
    for (let l = 0; l < 7; l++) for (let a = -1; a <= 1; a++) {
      if (mod(SEMI[l] + a, 12) !== p) continue;
      const n = { l, a, o };
      // E#, B#, Cb and Fb are never the obvious name
      let cost = [4, 11, 0, 5].includes(p) && a ? 9 : 0;
      for (const d of degs) { const x = Math.abs(add(n, d).a); cost += x > 1 ? x * 3 : x; }
      cost += a < 0 ? .1 : 0;
      if (cost < low) { low = cost; best = n; }
    }
    return best;
  };
  const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const fromMidi = m => {
    const n = parse(NAMES[mod(m, 12)]);
    return { ...n, o: Math.floor(m / 12) - 1 };
  };

  const INTERVALS = [
    ['P1', 'Unison', '1'], ['m2', 'Minor 2nd', 'b2'], ['M2', 'Major 2nd', '2'], ['m3', 'Minor 3rd', 'b3'],
    ['M3', 'Major 3rd', '3'], ['P4', 'Perfect 4th', '4'], ['TT', 'Tritone', 'b5'], ['P5', 'Perfect 5th', '5'],
    ['m6', 'Minor 6th', 'b6'], ['M6', 'Major 6th', '6'], ['m7', 'Minor 7th', 'b7'], ['M7', 'Major 7th', '7'], ['P8', 'Octave', '8'],
  ].map(([id, name, d], semis) => ({ id, name, d, semis }));

  const SCALES = [
    ['major', 'Major', '1 2 3 4 5 6 7', 'Bright and settled. The yardstick every other scale is measured against.'],
    ['minor', 'Natural minor', '1 2 b3 4 5 b6 b7', 'Darker and reflective. Same notes as the major scale three semitones up.'],
    ['harmonic', 'Harmonic minor', '1 2 b3 4 5 b6 7', 'Minor with a raised 7th, so the V chord turns major and pulls home.'],
    ['melodic', 'Melodic minor', '1 2 b3 4 5 6 7', 'Minor 3rd with a major-sounding top. A jazz staple.'],
    ['majpent', 'Major pentatonic', '1 2 3 5 6', 'Five notes, no semitones, so nothing clashes. Folk, country and pop.'],
    ['minpent', 'Minor pentatonic', '1 b3 4 5 b7', 'The rock and blues solo scale. Hard to play a wrong note.'],
    ['blues', 'Blues', '1 b3 4 b5 5 b7', 'Minor pentatonic plus the gritty ♭5 passing note.'],
    ['dorian', 'Dorian', '1 2 b3 4 5 6 b7', 'Minor with a hopeful raised 6th. Funk, folk and modal jazz.'],
    ['phrygian', 'Phrygian', '1 b2 b3 4 5 b6 b7', 'Minor with a tense ♭2. Flamenco and metal.'],
    ['lydian', 'Lydian', '1 2 3 #4 5 6 7', 'Major with a floating ♯4. Film scores love it.'],
    ['mixolydian', 'Mixolydian', '1 2 3 4 5 6 b7', 'Major with a relaxed ♭7. Rock, blues and Celtic tunes.'],
    ['locrian', 'Locrian', '1 b2 b3 4 b5 b6 b7', 'Its home chord is diminished, so it never settles.'],
    ['whole', 'Whole tone', '1 2 3 #4 #5 b7', 'All whole steps and no home. The dream-sequence sound.'],
    ['chromatic', 'Chromatic', '1 b2 2 b3 3 4 b5 5 b6 6 b7 7', 'All twelve notes.'],
  ].map(([id, name, d, mood]) => ({ id, name, degs: d.split(' '), mood }));
  const scale = id => SCALES.find(s => s.id === id);

  const CHORDS = [
    ['maj', 'Major', '', '1 3 5', 'Bright, stable, resolved.'],
    ['min', 'Minor', 'm', '1 b3 5', 'Darker and more inward, but just as stable.'],
    ['dim', 'Diminished', '°', '1 b3 b5', 'Tight and tense. Wants to move by a semitone.'],
    ['aug', 'Augmented', '+', '1 3 #5', 'Stretched and unresolved, like a question.'],
    ['5', 'Power chord', '5', '1 5', 'No 3rd, so neither major nor minor. Thrives on distortion.'],
    ['sus2', 'Suspended 2nd', 'sus2', '1 2 5', 'Open and airy. The 3rd is replaced by the 2nd.'],
    ['sus4', 'Suspended 4th', 'sus4', '1 4 5', 'Leans forward. The 4th wants to fall to the 3rd.'],
    ['6', 'Major 6th', '6', '1 3 5 6', 'Sweet and vintage. A softer ending than a major 7th.'],
    ['m6', 'Minor 6th', 'm6', '1 b3 5 6', 'Film-noir minor.'],
    ['7', 'Dominant 7th', '7', '1 3 5 b7', 'Bluesy and restless. Built to resolve up a 4th.'],
    ['maj7', 'Major 7th', 'maj7', '1 3 5 7', 'Lush and relaxed.'],
    ['m7', 'Minor 7th', 'm7', '1 b3 5 b7', 'Smooth and mellow.'],
    ['mM7', 'Minor major 7th', 'm(maj7)', '1 b3 5 7', 'Spy-movie suspense.'],
    ['m7b5', 'Half-diminished', 'm7♭5', '1 b3 b5 b7', 'Wistful. The ii chord in minor keys.'],
    ['dim7', 'Diminished 7th', '°7', '1 b3 b5 bb7', 'Stacked minor 3rds. Silent-film peril.'],
    ['7sus4', '7 suspended 4th', '7sus4', '1 4 5 b7', 'A dominant that floats instead of pushing.'],
    ['add9', 'Added 9th', 'add9', '1 3 5 9', 'A major chord with sparkle. No 7th.'],
    ['9', 'Dominant 9th', '9', '1 3 5 b7 9', 'Funk in one chord.'],
    ['maj9', 'Major 9th', 'maj9', '1 3 5 7 9', 'Plush and modern.'],
    ['m9', 'Minor 9th', 'm9', '1 b3 5 b7 9', 'Neo-soul velvet.'],
    ['7#9', 'Dominant 7 ♯9', '7♯9', '1 3 5 b7 #9', 'Major and minor 3rd at once. The “Purple Haze” chord.'],
  ].map(([id, name, sym, d, mood]) => ({ id, name, sym, degs: d.split(' '), mood }));
  const chord = id => CHORDS.find(c => c.id === id);
  const symbol = (root, q) => name(root) + chord(q).sym;
  const notesOf = (root, degs) => degs.map(d => add(root, d));

  /* Inversions keep the spelling and lift the lowest notes an octave. */
  const invert = (notes, n) => {
    let v = [...notes].sort((a, b) => midi(a) - midi(b));
    for (let i = 0; i < n; i++) {
      const low = v.shift(); let up = { ...low, o: low.o + 1 };
      v = [...v, up].sort((a, b) => midi(a) - midi(b));
    }
    return v;
  };
  /* The inversion and octave that move least from the previous voicing. */
  const smooth = (root, q, prev, lo = 53, hi = 79) => {
    const base = notesOf({ ...root, o: 3 }, chord(q).degs), all = [];
    for (let i = 0; i < base.length; i++) for (let k = 0; k < 3; k++) {
      const v = invert(base, i).map(n => ({ ...n, o: n.o + k })), m = v.map(midi);
      if (m[0] >= lo && m[m.length - 1] <= hi) all.push(v);
    }
    const target = prev && prev.length ? prev.map(midi) : [60, 64, 67];
    const near = (x, set) => Math.min(...set.map(y => Math.abs(x - y)));
    const cost = v => {
      const m = v.map(midi), avg = a => a.reduce((s, x) => s + x, 0) / a.length;
      return m.reduce((s, x) => s + near(x, target), 0) + target.reduce((s, x) => s + near(x, m), 0) + Math.abs(avg(m) - avg(target)) * .5 + Math.abs(avg(m) - 65) * .15;
    };
    return all.sort((a, b) => cost(a) - cost(b))[0] || base;
  };

  /* Name whatever is being held. */
  const detect = midis => {
    const ms = [...new Set(midis)].sort((a, b) => a - b);
    if (!ms.length) return null;
    const bass = mod(ms[0], 12), pcs = [...new Set(ms.map(m => mod(m, 12)))];
    if (pcs.length === 1) return { kind: 'note', title: name(bestRoot(bass)), notes: ms.map(fromMidi), sub: ms.length > 1 ? 'The same note in different octaves' : 'A single note' };
    if (pcs.length === 2 && ms.length === 2) {
      const s = ms[1] - ms[0], i = INTERVALS[s > 12 ? s - 12 : s], r = { ...bestRoot(bass, ['1', i.d]), o: 4 };
      r.o += Math.round((ms[0] - midi(r)) / 12);
      const top = add(r, i.d); if (s > 12) top.o++;
      return { kind: 'interval', title: i.name + (s > 12 ? ' + octave' : ''), notes: [r, top], sub: `${s} semitone${s > 1 ? 's' : ''}, ${name(r)} up to ${name(top)}` };
    }
    let best = null;
    pcs.forEach(root => CHORDS.forEach((c, ci) => {
      const want = [...new Set(c.degs.map(d => mod(deg(d).semis, 12)))].map(s => mod(root + s, 12));
      const missing = want.filter(p => !pcs.includes(p));
      if (pcs.some(p => !want.includes(p))) return;
      // a 5th may be left out of a chord of four or more notes
      const fifth = mod(root + 7, 12);
      if (missing.length && !(missing.length === 1 && missing[0] === fifth && want.length > 3 && pcs.length > 2)) return;
      const score = (root === bass ? 0 : 20) + missing.length * 8 + ci * .1 + (/sus|aug|dim7/.test(c.id) && root !== bass ? 3 : 0);
      if (!best || score < best.score) best = { score, root, c, no5: missing.length > 0 };
    }));
    if (!best) return { kind: 'cluster', title: 'Cluster', notes: ms.map(fromMidi), sub: 'No common chord name for this set. Try lifting one note.' };
    const r = bestRoot(best.root, best.c.degs), spelled = notesOf(r, best.c.degs);
    const notes = ms.map(m => {
      const s = spelled.find(n => pc(n) === mod(m, 12)), n = { ...s, o: 4 };
      n.o += Math.round((m - midi(n)) / 12); return n;
    });
    const slash = best.root !== bass, at = best.c.degs.findIndex(d => mod(deg(d).semis, 12) === mod(bass - best.root, 12));
    return {
      kind: 'chord', root: r, q: best.c.id, notes,
      title: symbol(r, best.c.id) + (slash ? '/' + name(notes[0]) : ''),
      sub: `${name(r)} ${best.c.name.toLowerCase()}` + (slash ? `, ${['root position', '1st', '2nd', '3rd', '4th'][at]} inversion` : '') + (best.no5 ? ', 5th left out' : ''),
      degs: best.c.degs,
    };
  };

  /* Keys. sig is sharps (+) or flats (-) in the key signature. */
  const MAJOR_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
  const MINOR_KEYS = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'D#', 'Bb', 'F', 'C', 'G', 'D'];
  const sig = (root, minor) => {
    const s = scale(minor ? 'minor' : 'major').degs.map(d => add(root, d).a);
    return s.reduce((t, x) => t + x, 0);
  };
  const SHARPS = [3, 0, 4, 1, 5, 2, 6], FLATS = [6, 2, 5, 1, 4, 0, 3]; // letters, in signature order
  const sigLetters = n => n > 0 ? SHARPS.slice(0, n) : FLATS.slice(0, -n);

  const DIATONIC = {
    major: { tri: ['1:maj', '2:min', '3:min', '4:maj', '5:maj', '6:min', '7:dim'], sev: ['1:maj7', '2:m7', '3:m7', '4:maj7', '5:7', '6:m7', '7:m7b5'],
      extra: [['2:7', 'Points to V'], ['3:7', 'Points to vi'], ['6:7', 'Points to ii'], ['1:7', 'Points to IV'], ['4:min', 'Borrowed from minor'], ['b7:maj', 'Borrowed from minor'], ['b6:maj', 'Borrowed from minor'], ['b3:maj', 'Borrowed from minor']] },
    minor: { tri: ['1:min', '2:dim', 'b3:maj', '4:min', '5:min', 'b6:maj', 'b7:maj'], sev: ['1:m7', '2:m7b5', 'b3:maj7', '4:m7', '5:m7', 'b6:maj7', 'b7:7'],
      extra: [['5:maj', 'Harmonic minor V'], ['5:7', 'Harmonic minor V7'], ['7:dim7', 'Leading-note chord'], ['4:maj', 'Dorian colour'], ['b2:maj', 'Neapolitan'], ['1:7', 'Points to iv'], ['1:maj', 'Picardy ending'], ['2:7', 'Points to V']] },
  };
  const ROM = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const roman = (tok, minorKey) => {
    const [d, q] = tok.split(':'), m = /^([b#]*)(\d)$/.exec(d), low = /^(min|m|dim)/.test(q) && q !== 'maj' && !/^maj/.test(q);
    let r = ROM[m[2] - 1]; if (low) r = r.toLowerCase();
    // in a minor key III, VI and VII are already the lowered degrees
    const flat = m[1] && !(minorKey && 'b3 b6 b7'.includes(d)) ? prettyDeg(m[1]) : '';
    const tail = { maj: '', min: '', dim: '°', aug: '+', m7: '7', m7b5: 'ø7', dim7: '°7', 7: '7', maj7: 'maj7', m6: '6', m9: '9', mM7: '(maj7)' }[q] ?? chord(q).sym;
    return flat + r + tail;
  };
  const tokRoot = (key, tok) => add({ ...key, o: 3 }, tok.split(':')[0]);
  const tokChord = (key, tok) => { const root = tokRoot(key, tok), q = tok.split(':')[1]; return { root, q, tok, sym: symbol(root, q), notes: notesOf(root, chord(q).degs) }; };

  /* Guitar. Open shapes first, then movable shapes rooted on string 6 (E) or 5 (A). null = muted. */
  const x = null;
  const OPEN = {
    'C:maj': [x, 3, 2, 0, 1, 0], 'A:maj': [x, 0, 2, 2, 2, 0], 'G:maj': [3, 2, 0, 0, 0, 3], 'E:maj': [0, 2, 2, 1, 0, 0], 'D:maj': [x, x, 0, 2, 3, 2],
    'A:min': [x, 0, 2, 2, 1, 0], 'E:min': [0, 2, 2, 0, 0, 0], 'D:min': [x, x, 0, 2, 3, 1],
    'C:7': [x, 3, 2, 3, 1, 0], 'A:7': [x, 0, 2, 0, 2, 0], 'G:7': [3, 2, 0, 0, 0, 1], 'E:7': [0, 2, 0, 1, 0, 0], 'D:7': [x, x, 0, 2, 1, 2], 'B:7': [x, 2, 1, 2, 0, 2],
    'C:maj7': [x, 3, 2, 0, 0, 0], 'A:maj7': [x, 0, 2, 1, 2, 0], 'G:maj7': [3, 2, 0, 0, 0, 2], 'D:maj7': [x, x, 0, 2, 2, 2], 'F:maj7': [x, x, 3, 2, 1, 0], 'E:maj7': [0, 2, 1, 1, 0, 0],
    'A:m7': [x, 0, 2, 0, 1, 0], 'E:m7': [0, 2, 0, 0, 0, 0], 'D:m7': [x, x, 0, 2, 1, 1],
    'D:sus4': [x, x, 0, 2, 3, 3], 'D:sus2': [x, x, 0, 2, 3, 0], 'A:sus4': [x, 0, 2, 2, 3, 0], 'A:sus2': [x, 0, 2, 2, 0, 0], 'E:sus4': [0, 2, 2, 2, 0, 0],
    'C:add9': [x, 3, 2, 0, 3, 0], 'G:6': [3, 2, 0, 0, 0, 0], 'D:6': [x, x, 0, 2, 0, 2], 'C:6': [x, 3, 2, 2, 1, 0], 'D:m6': [x, x, 0, 2, 0, 1],
  };
  const SHAPE_E = { maj: [0, 2, 2, 1, 0, 0], min: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0], maj7: [0, x, 1, 1, 0, x], sus4: [0, 2, 2, 2, 0, 0], '7sus4': [0, 2, 0, 2, 0, 0], 5: [0, 2, 2, x, x, x] };
  const SHAPE_A = {
    maj: [x, 0, 2, 2, 2, 0], min: [x, 0, 2, 2, 1, 0], dim: [x, 0, 1, 2, 1, x], aug: [x, 0, 3, 2, 2, x], 5: [x, 0, 2, 2, x, x], sus2: [x, 0, 2, 2, 0, 0], sus4: [x, 0, 2, 2, 3, 0],
    6: [x, 0, 2, 2, 2, 2], m6: [x, 0, 2, 2, 1, 2], 7: [x, 0, 2, 0, 2, 0], maj7: [x, 0, 2, 1, 2, 0], m7: [x, 0, 2, 0, 1, 0], mM7: [x, 0, 2, 1, 1, 0], m7b5: [x, 0, 1, 0, 1, x], dim7: [x, 0, 1, -1, 1, x],
    '7sus4': [x, 0, 2, 0, 3, 0], add9: [x, 0, -1, -3, 0, x], 9: [x, 0, -1, 0, 0, 0], maj9: [x, 0, -1, 1, 0, x], m9: [x, 0, -2, 0, 0, x], '7#9': [x, 0, -1, 0, 1, x],
  };
  const TUNING = [40, 45, 50, 55, 59, 64];
  const guitar = (root, q) => {
    const open = OPEN[ascii(root) + ':' + q]; if (open) return open;
    const p = pc(root), opts = [];
    for (const [shape, base] of [[SHAPE_E[q], 4], [SHAPE_A[q], 9]]) {
      if (!shape) continue;
      let f = mod(p - base, 12); if (f + Math.min(...shape.filter(s => s !== x)) < 0) f += 12;
      opts.push(shape.map(s => s === x ? x : s + f));
    }
    const low = s => Math.min(...s.filter(v => v !== x));
    return opts.sort((a, b) => low(a) - low(b))[0];
  };
  const guitarMidis = frets => frets.map((f, i) => f === x ? null : TUNING[i] + f).filter(m => m !== null);

  return { LET, SEMI, mod, parse, midi, pc, name, ascii, deg, add, prettyDeg, bestRoot, fromMidi, INTERVALS, SCALES, scale, CHORDS, chord, symbol, notesOf, invert, smooth, detect, MAJOR_KEYS, MINOR_KEYS, sig, sigLetters, DIATONIC, roman, tokRoot, tokChord, guitar, guitarMidis, TUNING };
})();
