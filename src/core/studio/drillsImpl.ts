// @ts-nocheck
// Ear-training exercises as data: what is asked, how it sounds (as a phrase to play) and why each answer is right or wrong.
// The typed surface is in drills.ts.
import { phraseOf } from './phrase';
import { impl as T } from './theoryImpl';

export const setting = { dir: 'up' };
const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), shuffle = a => { a = [...a]; for (let i = a.length; i--;) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rootFrom = (lo, hi, degs) => { const m = rnd(lo, hi), r = T.bestRoot(m % 12, degs); r.o += Math.round((m - T.midi(r)) / 12); return r; };

  const SONG = {
    P1: ['the same note twice', 'the same note twice'], m2: ['the “Jaws” theme', '“Für Elise”'], M2: ['the first two notes of a major scale', '“Mary Had a Little Lamb”'], m3: ['“Greensleeves”', '“Hey Jude”'], M3: ['“When the Saints Go Marching In”', '“Swing Low, Sweet Chariot”'],
    P4: ['“Amazing Grace”', '“Eine kleine Nachtmusik”'], TT: ['“The Simpsons” theme', 'a siren sliding halfway down the octave'], P5: ['“Twinkle, Twinkle, Little Star”', 'the “Flintstones” theme'], m6: ['the big leap in “The Entertainer”', 'the “Love Story” theme'],
    M6: ['“My Bonnie Lies Over the Ocean”', '“Nobody Knows the Trouble I’ve Seen”'], m7: ['“Somewhere” from West Side Story', 'an octave that stops a whole step short'], M7: ['the chorus of “Take On Me”', 'an octave that stops a semitone short'], P8: ['“Somewhere Over the Rainbow”', 'a voice dropping to its lowest “do”'],
  };
  const spots = []; // staff positions used lately
  const DEG = [['1', 'do', 'Home. Completely at rest.'], ['b2', 'ra', 'A semitone above home, pressing down on it.'], ['2', 're', 'One step above home and easy to walk back.'], ['b3', 'me', 'The minor 3rd. Shadowed.'], ['3', 'mi', 'Sweet and stable. The note that says “major”.'], ['4', 'fa', 'Leans down onto 3.'], ['b5', 'se', 'The tritone. Farthest from home.'], ['5', 'sol', 'Strong and open.'], ['b6', 'le', 'Leans down onto 5.'], ['6', 'la', 'Warm and wistful.'], ['b7', 'te', 'Bluesy, wants to relax to 6.'], ['7', 'ti', 'Itching to rise to home.']];
  const PROG = [['1:maj 4:maj 5:maj 1:maj'], ['1:maj 5:maj 6:min 4:maj'], ['1:maj 6:min 4:maj 5:maj'], ['2:min 5:maj 1:maj 1:maj'], ['6:min 4:maj 1:maj 5:maj'], ['1:maj 4:maj 4:min 1:maj'], ['1:maj b7:maj 4:maj 1:maj'], ['1:maj 3:min 4:maj 5:maj'], ['1:maj 5:maj 4:maj 1:maj']].map(([t]) => ({ id: t.replace(/[^\w]/g, '_'), toks: t.split(' '), label: t.split(' ').map(x => T.roman(x)).join('  ') }));

  /* ----- explanations for a wrong pick: w = what was chosen, it = the right answer, c = the question's setting ----- */
  const semis = n => `${n} semitone${n === 1 ? '' : 's'}`, FAM = { P4: 'open', P5: 'open', P8: 'open', M3: 'sweet', m3: 'sweet', M6: 'sweet', m6: 'sweet', m2: 'crunchy', M2: 'crunchy', m7: 'crunchy', M7: 'crunchy', TT: 'crunchy' };
  const lowName = s => s[0].toLowerCase() + s.slice(1), an = s => (/^[aeio]|^8|^11/i.test(s) ? 'an ' : 'a ') + s;
  const whyInterval = (w, it) => {
    const d = w.semis - it.semis, a = `${w.name} is ${semis(w.semis)}, so your pick is ${semis(Math.abs(d))} too ${d > 0 ? 'wide' : 'narrow'}.`;
    if (w.semis + it.semis === 12) return `${a} These two are each other upside down (their semitones add up to 12), which is why they get mixed up.`;
    return FAM[w.id] !== FAM[it.id] ? `${a} Listen to the texture too: ${an(lowName(it.name))} sounds ${FAM[it.id]}, ${an(lowName(w.name))} sounds ${FAM[w.id]}.` : `${a} Both sound ${FAM[it.id]}, so texture won’t separate them. Go by size.`;
  };
  const whyFormula = (w, it) => { // chords and scales: compare the recipes
    const P = x => x.map(T.prettyDeg).join(' '), only = (a, b) => a.degs.filter(d => !b.degs.includes(d)), x = only(it, w), y = only(w, it);
    return `${w.name} is ${P(w.degs)}. ` + (x.length && y.length ? `To be that, it would need ${P(y)}. What you heard has ${P(x)} instead.` : x.length ? `What you heard also has ${P(x)}.` : `What you heard leaves out ${P(y)}.`) + ` ${w.name}: ${lowName(w.mood)}`;
  };
  const whyDegree = (w, it) => { const a = T.midi(T.add(T.parse('C4'), w.id)), b = T.midi(T.add(T.parse('C4'), it.id)); return `${w.label} (${w.sub}) sits ${semis(Math.abs(a - b))} ${a > b ? 'higher' : 'lower'} in the scale. It feels different: ${lowName(w.feel)} To check, hum the note you heard, walk to home and count the steps.`; };
  const whyProg = (w, it, c) => { const i = it.toks.findIndex((t, j) => t !== w.toks[j]), rn = (x, j) => `${T.roman(x.toks[j])} (${T.tokChord(c.key, x.toks[j]).sym})`, dark = x => T.roman(x.toks[i]) !== T.roman(x.toks[i]).toUpperCase(); return `${i ? `Both begin ${it.toks.slice(0, i).map(t => T.roman(t)).join(' ')}. They part at chord ${i + 1}` : 'They differ from the first chord'}: you heard ${rn(it, i)}, your pick has ${rn(w, i)}.` + (dark(it) !== dark(w) ? ` Listen for the color there: ${dark(it) ? 'it turns dark, because that chord is minor' : 'it stays bright, because that chord is major'}.` : ' Both are the same color, so follow the bass note at that spot.'); };
  const whyBar = (w, it) => {
    const hits = s => { let t = 0; const o = []; toItems(s).forEach(x => { if (!x.r) o.push(t); t += LEN[x.d]; }); return o; }, a = hits(it.bar), b = hits(w.bar), at = [...new Set([...a, ...b])].sort((x, y) => x - y).find(t => a.includes(t) !== b.includes(t)), say = t => t % 1 ? `the “and” after ${Math.floor(t) + 1}` : `beat ${t + 1}`;
    return at === undefined ? 'The notes start in the same places. Only their lengths differ.' : `They match up to ${say(at)}. There the bar you heard ${a.includes(at) ? 'has a note' : 'has no new note'}, and your pick ${b.includes(at) ? 'plays one' : 'doesn’t'}.`;
  };
  /* Where a note sits, in words, and the way to work it out from the nearest landmark. */
  const BASE = { treble: 30, bass: 18 }, ORD = ['bottom', 'second', 'middle', 'fourth', 'top'], SP = ['bottom', 'second', 'third', 'top'], num = n => n.o * 7 + n.l;
  const spot = (n, clef) => { const d = num(n) - BASE[clef], led = k => ['first', 'second', 'third', 'fourth'][k - 1] + ' ledger line'; return d >= 0 && d <= 8 ? (d % 2 ? `in the ${SP[(d - 1) / 2]} space` : `on the ${ORD[d / 2]} line`) : d < 0 ? (d === -1 ? 'just under the staff' : d % 2 ? `just under the ${led((-d - 1) / 2)} below the staff` : `on the ${led(-d / 2)} below the staff`) : d === 9 ? 'just on top of the staff' : d % 2 ? `just over the ${led((d - 9) / 2)} above the staff` : `on the ${led((d - 8) / 2)} above the staff`; };
  const MARKS = { treble: ['C4', 'G4', 'C5', 'F5', 'C6'], bass: ['C2', 'G2', 'C3', 'F3', 'C4'] };
  const readOff = (n, clef) => {
    const L = MARKS[clef].map(T.parse).sort((a, b) => Math.abs(num(a) - num(n)) - Math.abs(num(b) - num(n)))[0], d = num(n) - num(L), here = `The note is ${spot(n, clef)}.`; if (!d) return `${here} That is one of the landmarks worth knowing by heart: ${T.LET[L.l]}.`;
    const path = Array.from({ length: Math.abs(d) + 1 }, (_, i) => T.LET[T.mod(num(L) + Math.sign(d) * i, 7)]).join(' '); return `${here} Start from the landmark ${T.LET[L.l]} ${spot(L, clef)} and step ${d > 0 ? 'up' : 'down'} through lines and spaces: ${path}.`;
  };
  const whyNote = (w, it, c) => {
    const n = c.n, m = T.parse(w.n || w.id), other = c.clef === 'treble' ? 'bass' : 'treble', wn = T.name(m); if (m.l === n.l) return `The letter is right, the sign is not. ${n.a ? `There is a ${n.a > 0 ? 'sharp' : 'flat'} in front of this note, so it is ${T.name(n)}.` : 'There is no sharp or flat in front of this note, so it is plain.'}`;
    if (T.pc(m) === T.pc(n)) return `${wn} is the same key on the piano, but the letter comes from where the note sits: ${T.LET[n.l]}, with ${an(n.a > 0 ? 'sharp' : n.a < 0 ? 'flat' : 'natural')}. So it is written ${T.name(n)}.`;
    if (T.mod(BASE[other] + num(n) - BASE[c.clef], 7) === m.l) return `${wn} is what this spot is called in ${other} clef. This staff has ${an(c.clef)} clef, so check the clef before you count.`;
    const d = T.mod(m.l - n.l + 3, 7) - 3, a = Math.abs(d), way = d > 0 ? 'higher' : 'lower'; return a === 1 ? `${wn} is the very next step ${way}. Every line and every space counts as one letter, so slow down on the last step.` : a === 2 ? `${wn} is two steps ${way}: one whole line or space off. Going from line to line skips a letter.` : `${wn} is three steps ${way}. Count from a landmark instead of guessing from the general height.`;
  };
  const whyKey = (w, it) => {
    const s = T.sig(T.parse(it.k), it.minor), v = T.sig(T.parse(w.k), w.minor), L = x => T.sigLetters(x).map(l => T.LET[l] + (x > 0 ? '♯' : '♭')), cnt = x => x ? `${Math.abs(x)} ${x > 0 ? 'sharp' : 'flat'}${Math.abs(x) > 1 ? 's' : ''}` : 'no sharps or flats', a = `${w.label} has ${cnt(v)}. `, last = L(s).at(-1), r = T.name(T.parse(w.k));
    if (it.minor) { const maj = T.name(T.bestRoot(T.mod(T.pc(T.parse(it.k)) + 3, 12), T.scale('major').degs)); return a + (r === maj ? `${maj} is where the matching <em>major</em> key starts. The minor key sits three semitones below it.` : `Find the major key first (${maj}), then go down three semitones.`); }
    if (s && v === -s) return `${a}Right count, wrong sign: look again at whether these are sharps or flats.`; if (s > 0 && last[0] === r[0]) return `${a}${last} is the last sharp, but the last sharp is the 7th note of the key. Home is one semitone above it.`; if (s < 0 && last === r) return `${a}${last} is the last flat. The key is named by the flat <em>before</em> the last one.`;
    return a + (Math.abs(Math.abs(s) - Math.abs(v)) === 1 && s * v >= 0 ? 'You were one step away on the circle of fifths. Count the signs once more.' : `Count first: this one has ${cnt(s)}.`);
  };

  const DRILLS = [
    { id: 'intervals', name: 'Intervals', ask: 'How far apart are the two notes?', levels: ['Wide and clear', 'Thirds and seconds', 'Sixths and sevenths', 'All twelve'],
      how: 'Sing the first note, then slide to the second and count the steps. Or match the leap to the start of a tune you know. For notes played together, listen to the texture first: is it hollow (4ths, 5ths, octaves), sweet (3rds, 6ths) or crunchy (2nds, 7ths, tritone)?',
      items: l => [['P4', 'P5', 'P8'], ['M2', 'm3', 'M3', 'P4', 'P5'], ['m3', 'M3', 'P5', 'm6', 'M6', 'm7', 'M7', 'P8'], T.INTERVALS.slice(1).map(i => i.id)][l].map(id => { const i = T.INTERVALS.find(x => x.id === id); return { ...i, label: i.name }; }),
      ctx: () => ({ root: rootFrom(53, 65, ['1', '3', '5']), dir: setting.dir === 'mix' ? pick(['up', 'down', 'both']) : setting.dir }),
      notes: (it, c) => { const top = T.add(c.root, it.d); return c.dir === 'both' ? [[c.root, top]] : c.dir === 'down' ? [top, c.root] : [c.root, top]; },
      play: (n) => phraseOf(n, { step: .75 }), why: whyInterval, tell: (it, c) => c.dir === 'both' ? `${it.semis} semitones.` : `${it.semis} semitone${it.semis > 1 ? 's' : ''}. Think of ${SONG[it.id][c.dir === 'down' ? 1 : 0]}.` },
    { id: 'chords', name: 'Chord types', ask: 'What kind of chord is this?', levels: ['Major or minor', 'All four triads', 'Seventh chords', 'Everything'],
      how: 'First decide: settled or tense? Settled chords are major (bright) or minor (dark). Tense ones are diminished (shrinking) or augmented (stretching). For sevenths, listen for the top note: a maj7 glows, a dominant 7 itches to move, an m7 is mellow. Use “Broken up” when a chord is too dense to read.',
      items: l => [['maj', 'min'], ['maj', 'min', 'dim', 'aug'], ['maj7', '7', 'm7', 'm7b5', 'dim7'], ['maj', 'min', 'dim', 'aug', 'sus2', 'sus4', 'maj7', '7', 'm7', 'mM7', 'm7b5', 'dim7']][l].map(id => { const c = T.chord(id); return { ...c, label: c.name }; }),
      ctx: () => ({ p: rnd(52, 64) }), notes: (it, c) => { const r = T.bestRoot(c.p % 12, it.degs); r.o += Math.round((c.p - T.midi(r)) / 12); return [T.notesOf(r, it.degs)]; }, alt: ['Broken up', n => phraseOf([...n[0], n[0]], { step: .32 })],
      play: n => phraseOf(n, { last: 2 }), why: whyFormula, tell: it => `${it.degs.map(T.prettyDeg).join(' ')}. ${it.mood}` },
    { id: 'scales', name: 'Scales and modes', ask: 'Which scale is this?', levels: ['Major or minor', 'Pentatonic and friends', 'The modes', 'Everything'],
      how: 'Check the 3rd note first: major or minor? Then the 7th: does it lean into the top note (raised) or sit back (lowered)? Finally hunt for the odd one out, such as the ♯4 of Lydian or the ♭2 of Phrygian. A scale with obvious gaps is pentatonic or blues.',
      items: l => [['major', 'minor'], ['major', 'minor', 'harmonic', 'majpent', 'minpent', 'blues'], ['major', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'minor', 'locrian'], ['major', 'minor', 'harmonic', 'melodic', 'majpent', 'minpent', 'blues', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian', 'whole']][l].map(id => { const s = T.scale(id); return { ...s, label: s.name }; }),
      ctx: () => ({ p: rnd(55, 64) }), notes: (it, c) => { const r = T.bestRoot(c.p % 12, it.degs); r.o += Math.round((c.p - T.midi(r)) / 12); return [...T.notesOf(r, it.degs), T.add(r, '8')]; },
      play: (n, st) => phraseOf(n, { step: .32, staff: st }), why: whyFormula, tell: it => `${it.degs.map(T.prettyDeg).join(' ')}. ${it.mood}` },
    { id: 'degrees', name: 'Scale degrees', ask: 'A short cadence sets the key. Which degree is the last note?', levels: ['1, 3 and 5', 'The first five', 'The whole scale', 'With chromatic notes'], ref: 1,
      how: 'This is the skill that lets you play what you hear. Keep the home note humming in your head and ask how the mystery note feels against it. If you’re unsure, sing from the note down or up to home and count the steps.',
      items: l => DEG.filter(d => [['1', '3', '5'], ['1', '2', '3', '4', '5'], ['1', '2', '3', '4', '5', '6', '7'], DEG.map(x => x[0])][l].includes(d[0])).map(d => ({ id: d[0], label: T.prettyDeg(d[0]), sub: d[1], feel: d[2] })),
      ctx: () => ({ root: rootFrom(55, 65, T.scale('major').degs), up: Math.random() < .3 }), notes: (it, c) => [T.add(c.root, it.id)],
      cad: c => { let p = null; return ['1:maj', '4:maj', '5:7', '1:maj'].map(t => { const x = T.tokChord({ ...c.root, o: 4 }, t); p = T.smooth(x.root, x.q, p, 50, 74); return p; }); },
      play: (n, st, c, again) => { const cd = again === 'note' ? [] : DRILLS.find(d => d.id === 'degrees').cad(c); return phraseOf([...cd, ...(cd.length ? [null] : []), ...n], { step: .5, times: [...cd.map(() => 1), ...(cd.length ? [.6] : []), 2] }); },
      home: c => phraseOf([c.root], { last: 1.2 }), why: whyDegree, tell: it => it.feel, walk: (it, c) => { const k = T.scale('major').degs, i = parseInt(it.id.replace(/\D/g, '')) - 1, path = i >= 4 ? [...k.slice(i + (/^b/.test(it.id) ? 0 : 1)), '8'] : k.slice(0, i).reverse(); return phraseOf([it.id, ...path].map(d => T.add(c.root, d)), { step: .38 }); } },
    { id: 'progs', name: 'Progressions', ask: 'Which progression do you hear?', levels: ['Three classics', 'Five to choose from', 'With borrowed chords'],
      how: 'Follow the bass and hum the root of each chord. Does the third chord turn dark? That’s probably vi. Does the last chord feel unfinished? Then it’s V or IV rather than I. A sudden out-of-key warmth is a borrowed chord.',
      items: l => PROG.slice(0, [3, 5, 9][l]), ctx: () => ({ key: rootFrom(55, 66, T.scale('major').degs) }),
      notes: (it, c) => { let p = null; return it.toks.map(t => { const x = T.tokChord({ ...c.key, o: 4 }, t); p = T.smooth(x.root, x.q, p, 53, 76); return [{ ...x.root, o: T.pc(x.root) > 4 ? 2 : 3 }, ...p]; }); },
      play: (n, st) => phraseOf(n, { step: .95, staff: st }), why: whyProg, tell: (it, c) => `In ${T.name(c.key)} major that’s ${it.toks.map(t => T.tokChord(c.key, t).sym).join('  ')}.` },
    { id: 'melody', name: 'Echo a melody', ask: 'Listen, then play it back on the keyboard. The first note is marked.', levels: ['Three notes', 'Four notes', 'Five notes', 'Six notes with leaps'], custom: 'melody',
      how: 'Sing the whole phrase back before you touch a key. Then work out its shape: up, down or the same? Steps or leaps? Any octave counts as right.' },
    { id: 'rhythm', name: 'Rhythm', ask: 'After four clicks, which bar was played?', levels: ['Quarters, eighths, halves', 'Dots and rests', 'Syncopation'], custom: 'rhythm',
      how: 'Tap the beat with your foot and count “1 and 2 and 3 and 4 and”. Note which numbers have a sound and which don’t. If a sound lands on an “and” with nothing on the next number, you’re hearing syncopation.' },
    { id: 'reading', name: 'Note reading', paper: 1, ask: 'Name this note.', levels: ['Treble clef', 'Bass clef', 'Ledger lines', 'Sharps and flats'],
      how: 'Learn a few landmarks cold: middle C, G on the treble clef’s second line, F on the bass clef’s fourth line. Then read the distance from the nearest landmark instead of counting up every time.',
      items: l => l < 3 ? [...'CDEFGAB'].map(x => ({ id: x, label: x })) : ['C#', 'Db', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G#', 'Ab', 'A#', 'Bb', 'B'].map(x => ({ id: x.replace('#', 's'), label: T.name(T.parse(x)), n: x })),
      ctx: l => ({ clef: l === 1 ? 'bass' : l === 0 ? 'treble' : pick(['treble', 'bass']), l }),
      notes: (it, c) => { if (!c.n) { const base = T.parse(it.n || it.id), lo = c.clef === 'treble' ? (c.l === 2 ? 26 : 30) : (c.l === 2 ? 14 : 18), hi = lo + (c.l === 2 ? 16 : 8), os = [1, 2, 3, 4, 5, 6].filter(o => { const d = o * 7 + base.l; return d >= lo && d <= hi + (c.l === 2 ? 3 : 0) && (c.l !== 2 || d < lo + 4 || d > hi - 4); }); const all = os.length ? os : [c.clef === 'treble' ? 4 : 3], use = o => spots.lastIndexOf(c.clef + base.l + o), old = Math.min(...all.map(use)); c.n = { ...base, o: pick(all.filter(o => use(o) === old)) }; spots.push(c.clef + base.l + c.n.o); if (spots.length > 30) spots.shift(); } return [c.n]; },
      face: (n, c) => ({ clef: c.clef, items: [{ n: n[0], d: 'w' }], min: 170, title: 'A note to name' }), play: n => phraseOf(n), why: whyNote, tell: (it, c) => readOff(c.n, c.clef) + (c.n.a ? ` The ${c.n.a > 0 ? 'sharp' : 'flat'} in front ${c.n.a > 0 ? 'raises' : 'lowers'} it a half step: ${T.name(c.n)}.` : '') },
    { id: 'keysigs', name: 'Key signatures', paper: 1, ask: 'Which key is this?', levels: ['Up to two', 'Up to four', 'All major keys', 'All minor keys'],
      how: 'Sharps: go up a semitone from the last sharp. Flats: the second-to-last flat names the key, and one flat is F. For a minor key, find the major one and drop three semitones.',
      items: l => (l === 3 ? T.MINOR_KEYS : T.MAJOR_KEYS).filter(k => Math.abs(T.sig(T.parse(k), l === 3)) <= [2, 4, 6, 6][l]).map(k => ({ id: k.replace('#', 's') + (l === 3 ? 'm' : ''), k, minor: l === 3, label: `${T.name(T.parse(k))} ${l === 3 ? 'minor' : 'major'}` })),
      ctx: () => ({ clef: pick(['treble', 'bass']) }), notes: it => { const r = T.parse(it.k); r.o = T.pc(r) > 7 ? 3 : 4; return [T.notesOf(r, it.minor ? ['1', 'b3', '5'] : ['1', '3', '5'])]; },
      face: (n, c, it) => ({ clef: c.clef, key: T.sig(T.parse(it.k), it.minor), min: 190, title: 'A key signature to name' }), play: n => phraseOf(n), why: whyKey, tell: it => {
        const s = T.sig(T.parse(it.k), it.minor), L = T.sigLetters(s).map(l => T.LET[l] + (s > 0 ? '♯' : '♭')), maj = T.name(it.minor ? T.bestRoot(T.mod(T.pc(T.parse(it.k)) + 3, 12), T.scale('major').degs) : T.parse(it.k));
        const how = !s ? `No sharps or flats means ${maj} major` : `${Math.abs(s)} ${s > 0 ? 'sharp' : 'flat'}${Math.abs(s) > 1 ? 's' : ''}: ${L.join(' ')}. ` + (s > 0 ? `The last sharp is ${L.at(-1)}, and one semitone above it is ${maj}` : s === -1 ? 'One flat is always F major, the one to memorize' : `The second-to-last flat is ${L.at(-2)}, which names ${maj} major`);
        return how + (it.minor ? `. Three semitones below ${maj} is ${T.name(T.parse(it.k))}, the minor key.` : '.'); } },
  ];

  const CELLS = [[['q', 1], ['ee', 1], ['h', 2]], [['q', 1], ['ee', 1], ['h', 2], ['r', 1], ['de', 2]], [['q', 1], ['ee', 1], ['eqe', 2], ['re', 1], ['de', 2], ['r', 1]]];
  const bar = l => { for (;;) { let left = 4, o = []; while (left) { const c = pick(CELLS[l].filter(c => c[1] <= left)); o.push(c[0]); left -= c[1]; } const s = o.join(' '); if (o[0][0] === 'r' || (l && !/r|de|eqe/.test(s)) || (s.match(/\br\b/g) || []).length > 1) continue; return s; } };
  const toItems = s => s.split(' ').flatMap(c => ({ q: [{ n: 'B4', d: 'q' }], ee: [{ n: 'B4', d: 'e' }, { n: 'B4', d: 'e' }], h: [{ n: 'B4', d: 'h' }], r: [{ r: 1, d: 'q' }], de: [{ n: 'B4', d: 'qd' }, { n: 'B4', d: 'e' }], eqe: [{ n: 'B4', d: 'e' }, { n: 'B4', d: 'q' }, { n: 'B4', d: 'e' }], re: [{ r: 1, d: 'e' }, { n: 'B4', d: 'e' }] })[c].map(x => ({ ...x })));
  const LEN = { w: 4, h: 2, q: 1, qd: 1.5, e: .5 };
  const playBar = s => { const b = .62, ev = []; for (let i = 0; i < 8; i++) ev.push({ t: i * b, drum: i % 4 ? 'tick' : 'tick1', vel: i < 4 ? .8 : .35 }); let t = 4; toItems(s).forEach(x => { if (!x.r) ev.push({ t: t * b, m: [67], dur: LEN[x.d] * b * .85, vel: .85 }); t += LEN[x.d]; }); return ev; };


export { DRILLS, rootFrom, bar, toItems, playBar, whyBar };
