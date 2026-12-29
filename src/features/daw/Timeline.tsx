/** The timeline: parts of the song along the top, one row a track, clips you can drag, trim and drop files on. */
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as PE, type RefObject } from 'react';
import * as K from '../../core/daw/project';
import { askText } from '../../ui/Dialogs';
import * as E from './engine';
import { HEAD, ROW } from './css';
import { addNewTrack, bringBand, edit, endGesture, importFiles, newNotes, pick, recordedFrom, toggleRecord, useDaw } from './store';

const c = (color: string) => ({ '--c': color }) as CSSProperties;

/** Follow the pointer until it is let go. */
export function follow(e: PE, move: (dx: number, dy: number, e: PointerEvent) => void, done?: (moved: boolean) => void) {
  const x = e.clientX;
  const y = e.clientY;
  let moved = false;
  const on = (ev: PointerEvent) => {
    if (!moved && Math.hypot(ev.clientX - x, ev.clientY - y) < 3) return;
    moved = true;
    move(ev.clientX - x, ev.clientY - y, ev);
  };
  const off = () => {
    window.removeEventListener('pointermove', on);
    window.removeEventListener('pointerup', off);
    window.removeEventListener('pointercancel', off);
    endGesture();
    done?.(moved);
  };
  window.addEventListener('pointermove', on);
  window.addEventListener('pointerup', off);
  window.addEventListener('pointercancel', off);
}
let gesture = 0;
export const newGesture = () => `!${++gesture}`;

/** What is inside a clip: a waveform (with its fades) or its notes. */
const Inside = memo(function Inside({ clip, width, drums }: { clip: K.Clip; width: number; drums: boolean; loaded: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = Math.max(1, Math.min(4000, Math.round(width)));
  const h = ROW - 28;
  const file = clip.kind === 'audio' ? clip.file : '';
  const shape = file ? E.shapeOf(file) : null;
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const k = Math.min(2, window.devicePixelRatio || 1);
    cv.width = w * k;
    cv.height = h * k;
    const g = cv.getContext('2d')!;
    g.scale(k, k);
    g.fillStyle = 'rgba(255,255,255,.82)';
    if (clip.kind === 'audio') {
      if (!shape) return;
      for (let x = 0; x < w; x++) {
        const t = (x / w) * clip.dur;
        const a = Math.floor((clip.from + t) * 100);
        const b = Math.max(a + 1, Math.floor((clip.from + t + clip.dur / w) * 100));
        let m = 0;
        for (let i = a; i < b && i < shape.length; i++) m = Math.max(m, shape[i]);
        const fade = Math.min(1, clip.fadeIn ? t / clip.fadeIn : 1, clip.fadeOut ? (clip.dur - t) / clip.fadeOut : 1);
        const y = Math.max(0.6, Math.min(1, Math.sqrt(m) * clip.gain) * fade * (h / 2));
        g.fillRect(x, h / 2 - y, 1, y * 2);
      }
      return;
    }
    const on = K.heard({ ...clip, at: 0 });
    const lo = drums ? 0 : Math.min(...on.map((n) => n.p));
    const hi = drums ? 5 : Math.max(lo + 7, ...on.map((n) => n.p));
    const row = (h - 4) / (hi - lo + 1);
    for (const n of on) g.fillRect((n.at / clip.len) * w, 2 + (hi - n.p) * row, Math.max(2, ((drums ? 0.6 : n.end - n.at) / clip.len) * w - 1), Math.max(2, Math.min(6, row - 1)));
  }, [clip, w, h, shape, drums]);
  return <canvas ref={ref} />;
});

function ClipBox({ clip, track, row, zoom, bpm, on, loaded }: { clip: K.Clip; track: K.Track; row: number; zoom: number; bpm: number; on: boolean; loaded: number }) {
  const width = K.clipLen(clip, { bpm }) * zoom;
  const down = (e: PE) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const s = useDaw.getState();
    const more = e.shiftKey || e.ctrlKey || e.metaKey;
    const ids = more ? (on ? s.picked.filter((x) => x !== clip.id) : [...s.picked, clip.id]) : on ? s.picked : [clip.id];
    pick(ids, track.id);
    const base = s.p!;
    const key = newGesture();
    const edge = (e.target as HTMLElement).dataset.edge as 'start' | 'end' | undefined;
    const from = edge === 'end' ? K.clipEnd(clip, base) : clip.at;
    follow(
      e,
      (dx, dy, ev) => {
        const to = K.snapTo(from + dx / zoom, ev.altKey ? 0 : base.snap);
        edit(() => (edge ? K.trimClip(base, clip.id, edge, to) : K.moveClips(base, ids, to - from, Math.round(dy / ROW))), key);
      },
      (moved) => !moved && !more && pick([clip.id], track.id)
    );
  };
  return (
    <div className={on ? 'clip on' : 'clip'} data-testid={`clip-${row}-${track.clips.indexOf(clip)}`} style={{ ...c(track.color), left: clip.at * zoom, width: Math.max(4, width) }} onPointerDown={down} onDoubleClick={(e) => (e.stopPropagation(), clip.kind === 'notes' ? useDaw.setState({ editing: clip.id, notes: [] }) : useDaw.setState({ side: 'track' }))}>
      <Inside clip={clip} width={width} drums={track.kind === 'drums'} loaded={loaded} />
      <b>{clip.name}</b>
      <span className="e l" data-edge="start" />
      <span className="e r" data-edge="end" />
    </div>
  );
}

function Head({ track, row, on }: { track: K.Track; row: number; on: boolean }) {
  const set = (x: Partial<K.Track>, key = '') => edit((p) => K.patchTrack(p, track.id, x), key);
  const rename = async () => {
    const name = await askText('Track name', track.name);
    if (name?.trim()) set({ name: name.trim() });
  };
  return (
    <div className={on ? 'head on' : 'head'} style={c(track.color)} data-testid={`track-${row}`} onPointerDown={() => useDaw.setState({ trackId: track.id })}>
      <div className="t">
        <span className="n" title="Double-click to rename" onDoubleClick={() => void rename()}>
          {track.name}
        </span>
        <button className={track.mute ? 'm' : ''} aria-pressed={track.mute} aria-label={`Mute ${track.name}`} title="Mute" data-testid={`mute-${row}`} onClick={() => set({ mute: !track.mute })}>
          M
        </button>
        <button className={track.solo ? 's' : ''} aria-pressed={track.solo} aria-label={`Solo ${track.name}`} title="Solo: hear only this" data-testid={`solo-${row}`} onClick={() => set({ solo: !track.solo })}>
          S
        </button>
      </div>
      <input type="range" min={0} max={1.25} step={0.01} value={track.vol} aria-label={`Volume of ${track.name}`} onChange={(e) => set({ vol: Number(e.target.value) }, `vol${track.id}`)} />
      <div className="meter">
        <i data-meter={track.id} />
      </div>
    </div>
  );
}

function Loop({ p, zoom }: { p: K.Project; zoom: number }) {
  const { on, a, b } = p.loop;
  if (!on) return null;
  const down = (e: PE) => {
    e.stopPropagation();
    const edge = (e.target as HTMLElement).dataset.edge;
    const key = newGesture();
    const grid = K.beatSteps(p);
    follow(e, (dx) => {
      const by = K.snapTo(dx / zoom, grid);
      edit((q) => ({ ...q, loop: edge === 'a' ? { on, a: Math.max(0, Math.min(b - grid, a + by)), b } : edge === 'b' ? { on, a, b: Math.max(a + grid, b + by) } : { on, a: Math.max(0, a + by), b: b + Math.max(-a, by) } }), key);
    });
  };
  return (
    <div className="loop" data-testid="loop-region" style={{ left: a * zoom, width: (b - a) * zoom }} onPointerDown={down}>
      <i data-edge="a" style={{ left: -4 }} />
      <i data-edge="b" style={{ right: -4 }} />
    </div>
  );
}

export function Timeline({ scroller }: { scroller: RefObject<HTMLDivElement | null> }) {
  const p = useDaw((s) => s.p)!;
  const { zoom, picked, trackId, loaded, recording } = useDaw();
  const [over, setOver] = useState(false);
  const bar = K.barSteps(p);
  const beat = K.beatSteps(p);
  const parts = Math.max(0, ...p.markers.map((m) => m.at + m.len));
  const total = Math.ceil(Math.max(bar * 24, K.songEnd(p) + bar * 8, parts + bar * 4, p.loop.b + bar * 2) / bar) * bar;
  const width = total * zoom;
  const every = [1, 2, 4, 8, 16, 32].find((n) => n * bar * zoom >= 46) ?? 64;
  const lines = useMemo<CSSProperties>(() => {
    const at = (px: number, color: string) => `repeating-linear-gradient(90deg, ${color} 0 1px, transparent 1px ${px}px)`;
    return { backgroundImage: [at(bar * every * zoom, 'var(--line2)'), ...(bar * zoom > 14 ? [at(bar * zoom, 'var(--line)')] : []), ...(beat * zoom > 14 ? [at(beat * zoom, 'var(--line)')] : [])].join(',') };
  }, [bar, beat, zoom, every]);
  const stepAt = (e: { clientX: number; currentTarget: EventTarget }) => Math.max(0, (e.clientX - (e.currentTarget as HTMLElement).getBoundingClientRect().left) / zoom);
  const scrub = (e: PE) => {
    if (useDaw.getState().recording) return;
    const from = stepAt(e);
    const to = (x: number, free: boolean) => E.seek(K.snapTo(Math.max(0, x), free ? 0 : p.snap));
    to(from, e.altKey);
    follow(e, (dx, _dy, ev) => to(from + dx / zoom, ev.altKey));
  };
  const loopPart = (m: K.Marker) => edit((q) => ({ ...q, loop: { on: true, a: m.at, b: m.at + m.len } }));
  const none = !p.tracks.length;
  return (
    <div
      className="scroll"
      ref={scroller}
      data-testid="timeline"
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const box = scroller.current!.getBoundingClientRect();
        const at = K.snapTo(Math.max(0, (e.clientX - box.left + scroller.current!.scrollLeft - HEAD) / zoom), p.snap);
        const t = p.tracks[Math.floor((e.clientY - box.top + scroller.current!.scrollTop - 52) / ROW)];
        void importFiles([...e.dataTransfer.files], at, t?.kind === 'audio' ? t.id : null);
      }}
      style={over ? { boxShadow: 'inset 0 0 0 3px var(--accent)' } : undefined}
    >
      <div className="grid" style={{ width: width + HEAD }}>
        <div className="top">
          <div className="corner">
            <span style={{ color: 'var(--dim)' }}>{none ? 'No tracks yet' : p.tracks.length === 1 ? '1 track' : `${p.tracks.length} tracks`}</span>
          </div>
          <div className="ruler" data-testid="ruler" onPointerDown={scrub}>
            {Array.from({ length: Math.ceil(total / bar / every) }, (_, i) => (
              <span key={i} className="num" style={{ left: i * every * bar * zoom }}>
                {i * every + 1}
              </span>
            ))}
            {p.markers.map((m) => (
              <div key={m.id} className="part" style={{ left: m.at * zoom, width: m.len * zoom - 1, pointerEvents: 'auto' }} title="Double-click to loop this part" onDoubleClick={() => loopPart(m)}>
                {m.name}
              </div>
            ))}
            <Loop p={p} zoom={zoom} />
          </div>
        </div>
        {p.tracks.map((t, i) => (
          <div className="row" key={t.id}>
            <Head track={t} row={i} on={t.id === trackId} />
            <div
              className="lane"
              data-testid={`lane-${i}`}
              style={lines}
              onPointerDown={(e) => {
                if (e.button) return;
                pick([], t.id);
                useDaw.setState({ editing: null });
                scrub(e);
              }}
              onDoubleClick={(e) => t.kind !== 'audio' && newNotes(t.id, stepAt(e))}
            >
              {t.clips.map((x) => (
                <ClipBox key={x.id} clip={x} track={t} row={i} zoom={zoom} bpm={p.bpm} on={picked.includes(x.id)} loaded={loaded} />
              ))}
              {recording && t.id === trackId && <Live zoom={zoom} />}
            </div>
          </div>
        ))}
        {none && (
          <div className="empty">
            <h2>Start with whatever you have</h2>
            <p>Sing over a click, or let the song’s own chords play as a band and build on that. Everything saves as you go.</p>
          </div>
        )}
        <div className="add" style={none ? { paddingLeft: 28 } : undefined}>
          {none && (
            <>
              <button className="main" data-testid="bring-band" onClick={() => void bringBand()}>
                Bring in the song’s chords
              </button>
              <button data-testid="start-voice" onClick={() => void toggleRecord()}>
                Record your voice
              </button>
            </>
          )}
          <button className={none ? '' : 'plain'} data-testid="add-audio" onClick={() => addNewTrack('audio')}>
            + Audio track
          </button>
          <button className={none ? '' : 'plain'} data-testid="add-drums" onClick={() => addNewTrack('drums')}>
            + Drums
          </button>
          <button className={none ? '' : 'plain'} data-testid="add-keys" onClick={() => addNewTrack('synth')}>
            + Instrument
          </button>
          {!none && (
            <button className="plain" data-testid="bring-band" title="Drums, bass and chords made from the chords you wrote" onClick={() => void bringBand()}>
              + Band from the song’s chords
            </button>
          )}
        </div>
        {!none && <div className="head1" id="daw-playhead" />}
      </div>
    </div>
  );
}

/** The clip being recorded, drawn as it comes in. */
function Live({ zoom }: { zoom: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const at = recordedFrom();
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const el = ref.current;
      const p = useDaw.getState().p;
      if (!el || !p) return;
      const w = E.rolling() ? Math.max(0, (E.position() - at) * zoom) : 0;
      el.style.width = `${Math.max(3, w)}px`;
      const cv = el.querySelector('canvas')!;
      const { points, each } = E.recordingShape();
      const h = ROW - 28;
      cv.width = Math.max(1, Math.min(4000, w));
      cv.height = h;
      const g = cv.getContext('2d')!;
      g.fillStyle = 'rgba(255,255,255,.85)';
      const px = (each / K.stepSec(p)) * zoom * (cv.width / Math.max(1, w));
      points.forEach((v, i) => {
        const y = Math.max(0.6, Math.min(1, Math.sqrt(v)) * (h / 2));
        g.fillRect(i * px, h / 2 - y, Math.max(1, px - 0.5), y * 2);
      });
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [zoom, at]);
  return (
    <div ref={ref} className="clip live" data-testid="live-clip" style={{ left: at * zoom }}>
      <canvas />
    </div>
  );
}
