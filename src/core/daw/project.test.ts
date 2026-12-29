import { describe, expect, it } from 'vitest';
import { defaultBand } from '../band/settings';
import type { SongDoc } from '../model';
import { addClip, addTrack, audible, bandTracks, barBeat, cleanProject, clipEnd, clipLen, emptyProject, findClip, heard, markersOf, moveClips, newTrack, patchTrack, quantize, removeClips, repeatClips, songEnd, splitClips, stepSec, trimClip, type AudioClip, type NoteClip, type Project } from './project';
import { encodeWav24, peaks } from './wav';

const audio = (over: Partial<AudioClip> = {}): AudioClip => ({ id: 'a', kind: 'audio', name: 'take', at: 16, file: 'x.wav', from: 0, dur: 4, full: 6, gain: 1, fadeIn: 0.1, fadeOut: 0.2, ...over });
const notes = (over: Partial<NoteClip> = {}): NoteClip => ({ id: 'n', kind: 'notes', name: 'riff', at: 0, len: 16, from: 0, notes: [{ id: '1', p: 60, s: 0, l: 4, v: 1 }, { id: '2', p: 64, s: 12, l: 8, v: 0.5 }], ...over });
// 120 bpm: a step is an eighth of a second, a bar is 2 s
const base = (): Project => {
  let p = emptyProject(120);
  p = addTrack(p, newTrack('audio', 0, { id: 'T1', clips: [audio()] }));
  p = addTrack(p, newTrack('synth', 1, { id: 'T2', clips: [notes()] }));
  return addTrack(p, newTrack('audio', 2, { id: 'T3' }));
};
const clip = <C>(p: Project, id: string) => findClip(p, id)!.clip as C;

describe('clips', () => {
  it('a recording is as long as its seconds, whatever the tempo', () => {
    expect(clipLen(audio(), { bpm: 120 })).toBe(32);
    expect(clipLen(audio(), { bpm: 60 })).toBe(16);
    expect(songEnd(base())).toBe(48);
  });
  it('move along, never before the start, and only onto a track of the same kind', () => {
    expect(clip<AudioClip>(moveClips(base(), ['a'], -4), 'a').at).toBe(12);
    expect(clip<AudioClip>(moveClips(base(), ['a'], -99), 'a').at).toBe(0);
    expect(findClip(moveClips(base(), ['a'], 0, 2), 'a')!.track.id).toBe('T3');
    expect(findClip(moveClips(base(), ['a'], 0, 1), 'a')!.track.id).toBe('T1');
    // together, they keep their distance
    const p = moveClips(base(), ['a', 'n'], -8);
    expect([clip<AudioClip>(p, 'a').at, clip<NoteClip>(p, 'n').at]).toEqual([16, 0]);
  });
  it('trim hides, and pulling back out shows it again', () => {
    let p = trimClip(base(), 'a', 'start', 24);
    expect(clip<AudioClip>(p, 'a')).toMatchObject({ at: 24, from: 1, dur: 3 });
    p = trimClip(p, 'a', 'start', 0);
    expect(clip<AudioClip>(p, 'a')).toMatchObject({ at: 16, from: 0, dur: 4 });
    p = trimClip(p, 'a', 'end', 999);
    expect(clip<AudioClip>(p, 'a').dur).toBe(6);
    const q = trimClip(base(), 'n', 'start', 8);
    expect(clip<NoteClip>(q, 'n')).toMatchObject({ at: 8, from: 8, len: 8 });
    expect(heard(clip<NoteClip>(q, 'n'))).toEqual([{ p: 64, v: 0.5, at: 12, end: 16 }]);
  });
  it('split plays back exactly what was there', () => {
    const p = splitClips(base(), ['a', 'n'], 24);
    const [l, r] = p.tracks[0].clips as AudioClip[];
    expect([l.dur, r.from, r.dur, r.at]).toEqual([1, 1, 3, 24]);
    expect([l.fadeIn, l.fadeOut, r.fadeIn, r.fadeOut]).toEqual([0.1, 0, 0, 0.2]);
    expect(p.tracks[1].clips).toHaveLength(1); // 24 is past its end
    const q = splitClips(base(), ['n'], 8);
    expect(q.tracks[1].clips.flatMap((c) => heard(c as NoteClip))).toEqual(heard(notes()));
  });
  it('repeat lands on the next bar line', () => {
    const r = repeatClips(base(), ['n']);
    expect(clip<NoteClip>(r.p, r.ids[0]).at).toBe(16);
    const s = repeatClips(trimClip(base(), 'n', 'end', 6), ['n']);
    expect(clip<NoteClip>(s.p, s.ids[0]).at).toBe(8);
    expect(new Set(r.p.tracks[1].clips.flatMap((c) => (c as NoteClip).notes.map((n) => n.id))).size).toBe(4);
  });
  it('remove, solo and quantize', () => {
    expect(songEnd(removeClips(base(), ['a']))).toBe(16);
    expect(audible(patchTrack(base(), 'T2', { solo: true })).map((t) => t.id)).toEqual(['T2']);
    expect(audible(patchTrack(base(), 'T2', { mute: true })).map((t) => t.id)).toEqual(['T1', 'T3']);
    expect(quantize([{ id: 'q', p: 1, s: 3.6, l: 1.2, v: 1 }], 2)[0]).toMatchObject({ s: 4, l: 2 });
  });
  it('bars and beats', () => {
    expect([0, 15, 16, 22].map((s) => barBeat(emptyProject(), s))).toEqual(['1.1.1', '1.4.4', '2.1.1', '2.2.3']);
    expect(barBeat(emptyProject(90, [6, 8]), 12)).toBe('2.1.1');
  });
});

describe('from a song', () => {
  const sec = (id: string, kind: string, chords: string[], over = {}) => ({ id, songId: 's', kind, label: '', sort: 0, collapsed: false, feeling: '', intensity: null, bars: chords.map((c) => ({ chords: [c] })), melody: [], lines: [{ id: id + 'l', sectionId: id, sort: 0, text: 'words', locked: false, alts: [], chords: [] }], ...over });
  const doc = (sig: [number, number] = [4, 4]) =>
    ({ song: { id: 's', title: 'T', bpm: 100, timeSig: sig, capo: 0 }, sections: [sec('v', 'verse', ['Am', 'F', 'C', 'G']), sec('p', 'bridge', []), sec('c', 'chorus', ['C', 'G'], { repeats: 2, melody: [{ id: 'm', pitch: 72, start: 4, length: 4 }] })] }) as unknown as SongDoc;
  it('every part has its place, with or without chords, and repeats are written out', () => {
    expect(markersOf(doc()).map((m) => [m.name, m.at, m.len])).toEqual([['Verse', 0, 64], ['Bridge', 64, 64], ['Chorus', 128, 64]]);
    expect(markersOf(doc([6, 8])).map((m) => m.at)).toEqual([0, 48, 96]);
  });
  it('the band lines up with the parts', () => {
    const tracks = bandTracks(doc(), defaultBand(doc()));
    expect(tracks.map((t) => t.name)).toEqual(['Drums', 'Bass', 'Chords', 'Melody']);
    expect(tracks[0].clips.map((c) => [c.name, c.at])).toEqual([['Verse', 0], ['Bridge', 64], ['Chorus', 128]]);
    expect(tracks[1].clips.map((c) => c.name)).toEqual(['Verse', 'Chorus']);
    expect((tracks[3].clips[0] as NoteClip).notes.map((n) => n.s)).toEqual([4, 36]);
    for (const t of tracks) for (const c of t.clips) for (const n of (c as NoteClip).notes) expect(n.s).toBeLessThan((c as NoteClip).len);
  });
});

describe('saving', () => {
  it('comes back the same', () => {
    const p = addClip(base(), 'T3', audio({ id: 'b', at: 3.5 }));
    expect(cleanProject(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });
  it('nonsense is turned into something that opens', () => {
    expect(cleanProject(null)).toBeNull();
    const p = cleanProject({ bpm: 'fast', sig: [0, 3], tracks: [{ kind: 'zither', clips: [{ kind: 'audio' }, 7] }, null], loop: { on: true, a: 9, b: 2 } })!;
    expect(p).toMatchObject({ bpm: 90, sig: [4, 4], loop: { on: false } });
    expect(p.tracks[0].clips).toEqual([]);
    expect(clipEnd(audio(), p)).toBeGreaterThan(16);
    expect(stepSec(p)).toBeCloseTo(1 / 6);
  });
  it('a stereo 24-bit file', () => {
    const w = encodeWav24([new Float32Array([0, 1, -1]), new Float32Array([0, 0.5, 2])], 44100);
    const v = new DataView(w.buffer);
    expect([w.length, v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true), v.getUint32(40, true)]).toEqual([62, 2, 44100, 24, 18]);
    expect([...w.slice(50, 53)]).toEqual([255, 255, 127]);
    expect([...peaks(new Float32Array([0, -1, 0.5, 0.25]), 2)]).toEqual([1, 0.5]);
  });
});
