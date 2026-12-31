/**
 * A song's band parts as a link. Everything is in the part after "#", squeezed small: browsers never send that
 * to the site, so the song is only ever in the message itself.
 */
import { deflateSync, inflateSync } from 'fflate';
import { ENERGIES, FEELS, type Energy, type Feel } from '../band/grooves';
import { cleanSong } from '../share/code';
import { PLAYS } from '../studio/plays';
import type { Chair, PartsSong } from './parts';

export const SITE = 'https://forged4a-star.github.io/Stanza';

const toB64 = (b: Uint8Array) => {
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

export function partsLink(ps: PartsSong, { chair, words = true, site = SITE }: { chair?: Chair | null; words?: boolean; site?: string } = {}): string {
  const song = { ...ps.song, sections: ps.song.sections.map((s) => ({ ...s, lines: words ? s.lines : s.lines.filter((l) => l.chords.length).map((l) => ({ text: '', chords: l.chords })) })) };
  const body = deflateSync(new TextEncoder().encode(JSON.stringify({ v: 1, s: song, f: ps.feel, e: ps.energy })), { level: 9 });
  return `${site}/parts#${chair ?? 'all'}.${toB64(body)}`;
}

/** Reads what a link carries. Anything odd in it is dropped, never trusted. */
export function readParts(hash: string): { ps: PartsSong; chair: Chair | null } | { error: string } {
  const m = /^#?(\w+)\.([\w-]+)$/.exec(hash.trim());
  if (!m) return { error: 'This link is missing its song. Ask for it again, and open the whole link.' };
  try {
    const raw = inflateSync(fromB64(m[2]), { out: new Uint8Array(2_000_000) });
    const d = JSON.parse(new TextDecoder().decode(raw)) as { v?: number; s?: object; f?: string; e?: unknown[] };
    if (d.v !== 1) return { error: 'This link is from a newer Stanza. Open it again in a day or two, or ask for a new one.' };
    const song = cleanSong((d.s ?? {}) as never);
    return {
      ps: { song, feel: FEELS.includes(d.f as Feel) ? (d.f as Feel) : 'pop', energy: song.sections.map((_, i) => (ENERGIES.includes(d.e?.[i] as Energy) ? (d.e![i] as Energy) : 'mid')) },
      chair: PLAYS.find(([x]) => x === m[1])?.[0] as Chair ?? null,
    };
  } catch {
    return { error: 'This link was cut off on the way. Ask for it again.' };
  }
}
