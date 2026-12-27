/** Under the timeline: the notes of one clip. A piano roll for instruments, a step grid for drums. */
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as PE } from 'react';
import { DRUM_KINDS } from '../../core/band/drums';
import { ENERGIES, FEEL_NAMES, FEELS, GROOVES, type Energy, type Feel } from '../../core/band/grooves';
import * as K from '../../core/daw/project';
import { newId } from '../../core/util/id';
import { edit, lift, press, useDaw } from './store';
import { follow, newGesture } from './Timeline';

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const DRUM_NAMES = ['Kick', 'Snare', 'Hat', 'Open hat', 'Crash', 'Tom'];
const TOP = 96;
const LOW = 24;
const H = 14;
const PX = 24;
const tap = (id: string, p: number, v?: number) => {
  press(id, p, v);
  setTimeout(() => lift(id), 260);
};

export function Editor() {
  const p = useDaw((s) => s.p)!;
  const id = useDaw((s) => s.editing);
  const hit = K.findClip(p, id);
  if (!hit || hit.clip.kind !== 'notes') return null;
  const { clip, track } = hit;
  const bar = K.barSteps(p);
  return (
    <div className="under" data-testid="note-editor" style={{ '--c': track.color } as CSSProperties}>
      <div className="bar">
        <b>
          {track.name}
          {clip.name ? `, ${clip.name}` : ''}
        </b>
        <label className="f">
          Bars
          <input type="number" min={1} max={64} data-testid="clip-bars" value={Math.round((clip.len / bar) * 100) / 100} onChange={(e) => Number(e.target.value) >= 0.25 && edit((q) => K.patchClip(q, clip.id, (c) => (c.kind === 'notes' ? { ...c, len: Math.min(64, Number(e.target.value)) * bar } : c)), 'bars')} />
        </label>
        {track.kind === 'drums' ? <Beats clip={clip} bar={bar} /> : <Tools clip={clip} />}
        <span className="gap" />
        <button className="plain" data-testid="editor-close" onClick={() => useDaw.setState({ editing: null, notes: [] })}>
          Close
        </button>
      </div>
      {track.kind === 'drums' ? <Steps clip={clip} beat={K.beatSteps(p)} /> : <Roll key={clip.id} clip={clip} p={p} />}
    </div>
  );
}

function Beats({ clip, bar }: { clip: K.NoteClip; bar: number }) {
  const [energy, setEnergy] = useState<Energy>('mid');
  const [feel, setFeel] = useState<Feel | ''>('');
  const fill = (f: Feel, en: Energy) => {
    const g = GROOVES[f][en];
    const notes: K.DawNote[] = [];
    for (let s = 0; s < clip.len; s++) {
      const k = s % bar;
      (['kick', 'snare', 'hat', 'open'] as const).forEach((d) => g[d][k] && notes.push({ id: newId(), p: DRUM_KINDS.indexOf(d), s: s + clip.from, l: 1, v: g[d][k] * 0.9 }));
    }
    edit((q) => K.setNotes(q, clip.id, () => notes));
  };
  return (
    <>
      <label className="f">
        Beat
        <select data-testid="beat-feel" value={feel} onChange={(e) => (setFeel(e.target.value as Feel), e.target.value && fill(e.target.value as Feel, energy))}>
          <option value="">Your own</option>
          {FEELS.map((f) => (
            <option key={f} value={f}>
              {FEEL_NAMES[f]}
            </option>
          ))}
        </select>
      </label>
      <select aria-label="How busy" value={energy} onChange={(e) => (setEnergy(e.target.value as Energy), feel && fill(feel, e.target.value as Energy))}>
        {ENERGIES.map((x) => (
          <option key={x} value={x}>
            {{ low: 'Sparse', mid: 'Steady', high: 'Busy' }[x]}
          </option>
        ))}
      </select>
      <span style={{ color: 'var(--dim)' }}>Click once for loud, again for soft, again for none</span>
    </>
  );
}

function Steps({ clip, beat }: { clip: K.NoteClip; beat: number }) {
  const n = Math.ceil(clip.len);
  const at = (d: number, s: number) => clip.notes.find((x) => x.p === d && Math.round(x.s - clip.from) === s);
  const turn = (d: number, s: number) => {
    const now = at(d, s);
    const v = !now ? 0.9 : now.v > 0.6 ? 0.45 : 0;
    if (v) tap('grid', d, v);
    edit((p) => K.setNotes(p, clip.id, (all) => [...all.filter((x) => x !== now), ...(v ? [{ id: now?.id ?? newId(), p: d, s: s + clip.from, l: 1, v }] : [])]));
  };
  return (
    <div className="roll" style={{ paddingTop: 8 }}>
      {DRUM_KINDS.map((_, d) => (
        <div className="dr" key={d} style={{ width: 92 + n * 28 }}>
          <span onPointerDown={() => tap('grid', d)}>{DRUM_NAMES[d]}</span>
          {Array.from({ length: n }, (_x, s) => {
            const on = at(d, s);
            return <button key={s} aria-label={`${DRUM_NAMES[d]} step ${s + 1}`} aria-pressed={!!on} data-testid={`step-${d}-${s}`} className={on ? (on.v > 0.6 ? 'x' : 'o') : Math.floor(s / beat) % 2 ? '' : 'b'} onClick={() => turn(d, s)} />;
          })}
        </div>
      ))}
    </div>
  );
}

function Tools({ clip }: { clip: K.NoteClip }) {
  const picked = useDaw((s) => s.notes);
  const mine = (n: K.DawNote) => !picked.length || picked.includes(n.id);
  const change = (fn: (n: K.DawNote) => K.DawNote, key = '') => edit((p) => K.setNotes(p, clip.id, (all) => all.map((n) => (mine(n) ? fn(n) : n))), key);
  const loud = clip.notes.find(mine)?.v ?? 0.8;
  const what = picked.length ? 'the selected notes' : 'every note';
  return (
    <>
      <button title={`Move ${what} onto the nearest sixteenth`} data-testid="tidy" onClick={() => change((n) => K.quantize([n], 1)[0])}>
        Tidy timing
      </button>
      <button title={`Move ${what} up an octave`} onClick={() => change((n) => ({ ...n, p: Math.min(TOP, n.p + 12) }))}>
        Octave up
      </button>
      <button title={`Move ${what} down an octave`} onClick={() => change((n) => ({ ...n, p: Math.max(LOW, n.p - 12) }))}>
        Octave down
      </button>
      <label className="f" style={{ width: 170 }}>
        Loudness
        <input type="range" min={0.1} max={1} step={0.05} value={loud} onChange={(e) => change((n) => ({ ...n, v: Number(e.target.value) }), 'loud')} />
      </label>
    </>
  );
}

function Roll({ clip, p }: { clip: K.NoteClip; p: K.Project }) {
  const box = useRef<HTMLDivElement>(null);
  const picked = useDaw((s) => s.notes);
  const last = useRef(2);
  useEffect(() => {
    const ps = clip.notes.map((n) => n.p);
    const mid = ps.length ? (Math.min(...ps) + Math.max(...ps)) / 2 : 62;
    box.current!.scrollTop = (TOP - mid) * H - 100;
    // where it opens, not every time a note moves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const w = clip.len * PX;
  const grid = Math.min(p.snap || 0.25, 1);
  const where = (e: { clientX: number; clientY: number; currentTarget: EventTarget }) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { s: (e.clientX - r.left) / PX, p: TOP - Math.floor((e.clientY - r.top) / H) };
  };
  const add = (e: PE) => {
    if (e.button) return;
    const at = where(e);
    const n: K.DawNote = { id: newId(), p: at.p, s: Math.floor(at.s / grid) * grid + clip.from, l: last.current, v: 0.8 };
    const key = newGesture();
    edit((q) => K.setNotes(q, clip.id, (all) => [...all, n]), key);
    useDaw.setState({ notes: [n.id] });
    tap('roll', n.p);
    // keep dragging to make it longer
    follow(e, (dx) => {
      last.current = Math.max(grid, K.snapTo(at.s + dx / PX - (n.s - clip.from), grid));
      edit((q) => K.setNotes(q, clip.id, (all) => all.map((x) => (x.id === n.id ? { ...x, l: last.current } : x))), key);
    });
  };
  const grab = (e: PE, n: K.DawNote) => {
    e.stopPropagation();
    if (e.button) return;
    const s = useDaw.getState().notes;
    const ids = e.shiftKey ? [...s, n.id] : s.includes(n.id) ? s : [n.id];
    useDaw.setState({ notes: ids });
    const base = clip.notes;
    const key = newGesture();
    const size = (e.target as HTMLElement).tagName === 'I';
    let heard = n.p;
    tap('roll', n.p, n.v);
    follow(e, (dx, dy) => {
      const by = K.snapTo(dx / PX, grid);
      const up = -Math.round(dy / H);
      if (size) last.current = Math.max(grid, n.l + by);
      else if (n.p + up !== heard) tap('roll', (heard = n.p + up), n.v);
      edit((q) => K.setNotes(q, clip.id, () => base.map((x) => (!ids.includes(x.id) ? x : size ? { ...x, l: Math.max(grid, x.l + by) } : { ...x, s: Math.max(clip.from, x.s + by), p: Math.max(LOW, Math.min(TOP, x.p + up)) }))), key);
    });
  };
  const drop = (n: K.DawNote) => (edit((q) => K.setNotes(q, clip.id, (all) => all.filter((x) => x.id !== n.id))), useDaw.setState({ notes: [] }));
  const rows = Array.from({ length: TOP - LOW + 1 }, (_, i) => TOP - i);
  const black = (m: number) => [1, 3, 6, 8, 10].includes(m % 12);
  const stripes = [
    `repeating-linear-gradient(90deg, var(--line2) 0 1px, transparent 1px ${K.beatSteps(p) * PX}px)`,
    `repeating-linear-gradient(90deg, var(--line) 0 1px, transparent 1px ${PX}px)`,
    // the black keys' rows, an octave at a time from the top C
    `repeating-linear-gradient(180deg, ${Array.from({ length: 12 }, (_, i) => `${black(TOP - i) ? 'rgba(0,0,0,.2)' : 'transparent'} ${i * H}px ${(i + 1) * H}px`).join(',')})`,
  ].join(',');
  return (
    <div className="roll" ref={box} data-testid="roll">
      <div className="in" style={{ width: w + 64, height: rows.length * H }}>
        <div className="pk">
          {rows.map((m) => (
            <div key={m} className={black(m) ? 'k' : ''} onPointerDown={() => tap('roll', m)}>
              {m % 12 === 0 ? `C${m / 12 - 1}` : ''}
            </div>
          ))}
        </div>
        <div className="notes" data-testid="roll-notes" style={{ width: w, height: rows.length * H, backgroundImage: stripes }} onPointerDown={add}>
          {clip.notes
            .filter((n) => n.s >= clip.from - 1e-6 && n.s < clip.from + clip.len)
            .map((n) => (
              <div key={n.id} className={picked.includes(n.id) ? 'note on' : 'note'} title={`${NAMES[n.p % 12]}${Math.floor(n.p / 12) - 1}. Double-click to remove`} style={{ left: (n.s - clip.from) * PX, top: (TOP - n.p) * H, width: Math.max(5, n.l * PX - 1), opacity: 0.45 + n.v * 0.55 }} onPointerDown={(e) => grab(e, n)} onDoubleClick={() => drop(n)} onContextMenu={(e) => (e.preventDefault(), drop(n))}>
                <i />
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
