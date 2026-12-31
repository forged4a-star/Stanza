/**
 * One share code for everything: macros, songs, strums and card styles. All of
 * it is inside the code, so no server is needed. A checksum catches a code that
 * was changed or cut off on the way. Codes from the piano chord app (MTS1.),
 * and Stanza's older strum and card codes, still open.
 */
import { decodeStyle, parseSpec, type CardSpec } from '../cards/spec';
import { decodeStrum } from '../audio/strumCode';
import { STRUM_STEPS, stepsFor, type CustomStrum } from '../audio/strums';
import { importLyrics } from '../lyrics/importText';
import { SECTION_KINDS, type LineChord, type SectionKind } from '../model';
import { parseChord } from '../music/theory';
import { cleanMacroName, cleanNotes, cleanStudio, type Studio } from '../studio/progress';
import { newId } from '../util/id';

export interface SharedMacro {
  name: string;
  n: number[];
}
export interface SharedSection {
  kind: SectionKind;
  label: string;
  repeats: number;
  bars: string[][];
  lines: { text: string; chords: LineChord[] }[];
  melody: { pitch: number; start: number; length: number }[];
}
export interface SharedSong {
  title: string;
  key: string | null;
  bpm: number;
  capo: number;
  timeSig: [number, number];
  /** backing pattern the song was written with; '' = whatever is chosen */
  feel: string;
  sections: SharedSection[];
}
export interface Shared {
  macros: SharedMacro[];
  songs: SharedSong[];
  strums: CustomStrum[];
  cards: { name: string; spec: CardSpec }[];
  /** learning progress, from "Copy everything" */
  progress?: Studio;
}

const DAMAGED = 'This code was changed or cut off on the way. Copy the whole code and paste it again.';

const checksum = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};
const toB64 = (s: string) => {
  let bin = '';
  for (const b of new TextEncoder().encode(s)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)));

export function encodeShare(x: Partial<Shared>): string {
  const body = toB64(JSON.stringify({ m: x.macros, s: x.songs, t: x.strums, c: x.cards?.map((c) => ({ name: c.name, spec: { ...c.spec, background: { ...c.spec.background, photo: null } } })), p: x.progress }));
  return `STZ1.${body}.${checksum(body)}~`;
}

type Obj = Record<string, unknown>;
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or);
const KEY = /^[A-G][#b]?m?$/;
const chordsIn = (v: unknown) => (Array.isArray(v) ? v : []).filter((c): c is string => typeof c === 'string' && c.length < 24 && !!parseChord(c)).slice(0, 4);

export function cleanSong(s: Obj): SharedSong {
  const [a, b] = Array.isArray(s.timeSig) ? s.timeSig : [];
  return {
    title: str(s.title, 200).trim(),
    key: typeof s.key === 'string' && KEY.test(s.key) ? s.key : null,
    bpm: int(s.bpm, 30, 300, 100),
    capo: int(s.capo, 0, 11, 0),
    timeSig: [int(a, 1, 15, 4), [2, 4, 8, 16].includes(b) ? b : 4],
    feel: str(s.feel, 40),
    sections: list(s.sections).slice(0, 80).map((p) => ({
      kind: SECTION_KINDS.includes(p.kind as SectionKind) ? (p.kind as SectionKind) : 'custom',
      label: str(p.label, 60),
      repeats: int(p.repeats, 1, 4, 1),
      bars: (Array.isArray(p.bars) ? p.bars : []).slice(0, 256).map(chordsIn).filter((x) => x.length),
      lines: list(p.lines).slice(0, 400).map((l) => ({
        text: str(l.text, 1000),
        chords: list(l.chords).filter((c) => Number.isInteger(c.syl) && (c.syl as number) >= 0 && chordsIn([c.chord]).length).map((c) => ({ syl: c.syl as number, chord: c.chord as string })),
      })),
      melody: list(p.melody).slice(0, 2000).filter((n) => Number.isFinite(n.start) && Number.isFinite(n.length)).map((n) => ({ pitch: int(n.pitch, 0, 127, 60), start: int(n.start, 0, 1e5, 0), length: int(n.length, 1, 1024, 4) })),
    })),
  };
}

const PARTS: Record<string, SectionKind> = { Intro: 'intro', Verse: 'verse', 'Pre-chorus': 'pre', Chorus: 'chorus', 'Post-chorus': 'post', Bridge: 'bridge', Outro: 'outro' };

/** A song from the piano chord app: parts with bars, and words with chords typed above them. */
function fromTune(s: Obj): SharedSong {
  return cleanSong({
    ...s,
    title: s.name,
    sections: list(s.parts).map((p) => {
      const name = str(p.n, 40);
      const words = str(p.w, 4000).split('\n').filter((l) => l.trim()).join('\n');
      const got = words ? importLyrics(`[Verse]\n${words}`).sections : [];
      return {
        kind: PARTS[name] ?? 'custom',
        label: PARTS[name] ? '' : name,
        repeats: p.x,
        bars: [...(Array.isArray(p.c) ? p.c.map((b) => String(b).split(' ')) : []), ...got.flatMap((g) => g.bars.map((c) => [c]))],
        lines: got.flatMap((g) => g.lines),
      };
    }),
  });
}

function cleanStrum(s: Obj): CustomStrum | null {
  const resolution = s.resolution === 'sixteenth' ? 'sixteenth' : 'eighth';
  const steps = (Array.isArray(s.steps) ? s.steps : []) as CustomStrum['steps'];
  if (steps.length !== stepsFor(resolution) || !steps.every((x) => STRUM_STEPS.includes(x))) return null;
  return { id: newId(), name: str(s.name, 24).trim() || 'Shared strum', resolution, steps, spread: s.spread === 'tight' || s.spread === 'slow' ? s.spread : 'normal' };
}

const none = (): Shared => ({ macros: [], songs: [], strums: [], cards: [] });

/** null when there is no code in the text at all */
export function decodeShare(text: string): Shared | { error: string } | null {
  if (/stanza-look\//.test(text)) return { error: 'This is a look code from an older Stanza. Looks are gone: each world has its own background now.' };
  if (/stanza-strum\//.test(text)) {
    const r = decodeStrum(text);
    return r.ok ? { ...none(), strums: [r.strum] } : { error: r.error };
  }
  const card = /stanza-card\/\S+/.exec(text);
  if (card) {
    const r = decodeStyle(card[0]);
    return r.ok ? { ...none(), cards: [{ name: r.name, spec: r.spec }] } : { error: r.error };
  }
  const start = /(MTS|STZ)(\d+)\./.exec(text);
  if (!start) return null;
  if (start[2] !== '1') return { error: 'This code is from a newer version of Stanza. Update the app to open it.' };
  try {
    const m = /^(MTS|STZ)1\.([\w-]+)\.([a-z0-9]+)~$/.exec(/^[^~]*~/.exec(text.slice(start.index))![0].replace(/\s+/g, ''))!;
    if (checksum(m[2]) !== m[3]) return { error: DAMAGED };
    const d = JSON.parse(fromB64(m[2])) as Obj;
    return {
      macros: list(d.m).map((x) => ({ name: cleanMacroName(x.name), n: cleanNotes(x.n) })).filter((x) => x.n.length),
      songs: list(d.s).slice(0, 500).map(m[1] === 'MTS' ? fromTune : cleanSong),
      strums: list(d.t).map(cleanStrum).filter((x) => x !== null),
      cards: list(d.c).filter((c) => c.spec).map((c) => {
        const spec = parseSpec(c.spec);
        spec.background.photo = null;
        return { name: str(c.name, 60).trim() || 'Shared style', spec };
      }),
      ...(d.p ? { progress: cleanStudio(d.p) } : {}),
    };
  } catch {
    return { error: DAMAGED };
  }
}

/** "2 songs, 1 macro" */
export function describeShared(s: Shared): string {
  const n = (k: number, one: string, many: string) => (k ? [`${k} ${k === 1 ? one : many}`] : []);
  return [...n(s.songs.length, 'song', 'songs'), ...n(s.macros.length, 'macro', 'macros'), ...n(s.strums.length, 'strum', 'strums'), ...n(s.cards.length, 'card style', 'card styles'), ...(s.progress ? ['your learning progress'] : [])].join(', ') || 'nothing';
}
