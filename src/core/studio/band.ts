/** The Band track: a section for every player, and one for all of them together. */
import data from './content/band.json';
import { DRILLS } from './drills';
import { LESSONS, plain, type Block, type Lesson } from './content';
import type { Studio } from './progress';
import { SONGCRAFT } from './songcraft';

export interface BandLesson extends Lesson {
  part: BandPartId;
}
export type BandPartId = 'sfx' | 'lead' | 'rhythm' | 'keys' | 'drums' | 'bass' | 'vocals' | 'together';
export interface BandPart {
  id: BandPartId;
  name: string;
  about: string;
  icon: string;
}

export const BAND_PARTS: BandPart[] = [
  { id: 'sfx', name: 'SFX guitar', about: 'Pedals, textures and sounds that don’t sound like a guitar', icon: 'pulse-outline' },
  { id: 'lead', name: 'Lead guitar', about: 'Theory you can solo with, famous solos taken apart, and when not to play', icon: 'flame-outline' },
  { id: 'rhythm', name: 'Rhythm guitar', about: 'The right hand, voicings, and holding the song together', icon: 'repeat-outline' },
  { id: 'keys', name: 'Keys', about: 'Voicings, pads, hooks and staying out of the guitars’ way', icon: 'musical-notes-outline' },
  { id: 'drums', name: 'Drums', about: 'Time, grooves, ghost notes, fills and playing the song', icon: 'disc-outline' },
  { id: 'bass', name: 'Bass', about: 'Roots, movement, and locking with the kick', icon: 'git-commit-outline' },
  { id: 'vocals', name: 'Vocals', about: 'Breath, range, tone, phrasing, harmonies and the mic', icon: 'mic-outline' },
  { id: 'together', name: 'Playing together', about: 'For everyone: space, dynamics, parts and rehearsals', icon: 'people-outline' },
];

/** each part goes from nothing to master class; a lesson's `u` is its level */
export const BAND_LEVELS: [string, string][] = [
  ['From zero', 'Never done it? Start here.'],
  ['Solid player', 'What a band needs from you every week.'],
  ['Advanced', 'The techniques behind parts people remember.'],
  ['Master class', 'How particular musicians do it, and how to make it yours.'],
];

export const BAND = data as unknown as BandLesson[];
export const bandPart = (id: string | undefined) => BAND_PARTS.find((p) => p.id === id) ?? null;
export const inPart = (id: BandPartId) => BAND.filter((l) => l.part === id);
export const bandDone = (s: Studio, id?: BandPartId) => BAND.filter((l) => (!id || l.part === id) && s.done[l.id]).length;

export interface Place {
  /** where it is: "Music theory", "Ear training"… */
  from: string;
  title: string;
  route: string;
}
/**
 * "modes@Making a mode stick" → that heading of that lesson, whichever track it is in; "ear:chords" → that exercise.
 * Null when there is no such place (a test keeps that from shipping).
 */
export function placeOf(ref: string): Place | null {
  if (ref.startsWith('ear:')) {
    const d = DRILLS.find((x) => x.id === ref.slice(4));
    return d ? { from: 'Ear training', title: d.name, route: `/learn/ear?drill=${d.id}` } : null;
  }
  const [id, at] = ref.split('@');
  const music = LESSONS.find((l) => l.id === id);
  const craft = SONGCRAFT.find((l) => l.id === id);
  const band = BAND.find((l) => l.id === id);
  const l = music ?? craft ?? band;
  if (!l) return null;
  const spots = craft ? craft.covers.map((c) => c[0]) : (l as Lesson).body.flatMap((b) => (typeof b === 'object' && 'h' in b ? [b.h] : []));
  if (at && !spots.includes(at)) return null;
  return {
    from: music ? 'Music theory' : craft ? 'Songwriting' : `Band · ${bandPart(band!.part)!.name}`,
    title: plain(at ? `${l.t}: ${at}` : l.t),
    route: `/learn/lesson/${id}${at ? `?at=${encodeURIComponent(at)}` : ''}`,
  };
}

const refsOf = (b: Block) => (typeof b === 'object' && 'uses' in b ? b.uses.map((u) => u[0]) : []);
/** songwriting everyone in a band meets: what sections are for, making a chorus lift, arranging, writing together */
const BAND_CRAFT = ['song-1-2', 'song-2-7', 'song-4-10', 'song-5-9'];
const NEEDED = new Map<BandPartId, { music: Lesson[]; craft: typeof SONGCRAFT; ear: typeof DRILLS }>();
/**
 * What this player needs from the rest of Learn: everything their lessons link to, and whatever music theory
 * that builds on, so nothing on the list is out of reach.
 */
export function neededFor(id: BandPartId) {
  const had = NEEDED.get(id);
  if (had) return had;
  const refs = new Set(inPart(id).flatMap((l) => l.body.flatMap(refsOf)).map((r) => r.split('@')[0]));
  const music = new Set<string>();
  const add = (x: string) => {
    const l = LESSONS.find((y) => y.id === x);
    if (!l || music.has(x)) return;
    music.add(x);
    l.pre?.forEach(add);
  };
  refs.forEach(add);
  const all = {
    music: LESSONS.filter((l) => music.has(l.id)),
    craft: SONGCRAFT.filter((l) => refs.has(l.id) || BAND_CRAFT.includes(l.id)),
    ear: DRILLS.filter((d) => refs.has(`ear:${d.id}`)),
  };
  NEEDED.set(id, all);
  return all;
}

/** Band lessons that put this lesson to use. */
export const usedBy = (id: string): BandLesson[] => BAND.filter((l) => l.id !== id && l.body.some((b) => refsOf(b).some((r) => r.split('@')[0] === id)));
