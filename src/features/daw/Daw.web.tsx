/**
 * The studio on a computer: a short DAW around one song. It is plain page
 * elements rather than the app's phone components, because it lives on
 * dragging, scrolling two ways and a keyboard.
 */
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { zipSync } from 'fflate';
import { writeAudio } from '../../audio/storage';
import { DRUM_KINDS } from '../../core/band/drums';
import * as K from '../../core/daw/project';
import { encodeWav24 } from '../../core/daw/wav';
import { safeFileName } from '../../core/export/formats';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { shareFile } from '../../platform/share';
import { useSong } from '../../store/song';
import { currentWorldId } from '../../store/world';
import { askText, toast } from '../../ui/Dialogs';
import { useTheme } from '../../ui/theme';
import { css, HEAD, vars } from './css';
import { Editor } from './Editor';
import * as E from './engine';
import { SidePanel } from './Side';
import * as S from './store';
import { Timeline } from './Timeline';

const { useDaw } = S;
declare global {
  interface Window {
    /** the desktop window waits for this before it closes */
    stanzaSettle?: () => Promise<void>;
  }
}

function Shell({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <div className="daw" style={vars(t) as CSSProperties}>
      <style>{css}</style>
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ choosing a song

export function StudioHome() {
  const [list, setList] = useState<{ id: string; title: string; at: number; open: boolean; takes: number }[] | null>(null);
  const [find, setFind] = useState('');
  const load = useCallback(() => {
    void (async () => {
      const db = await getDb();
      const [songs, times] = [await repo.listSongs(db), await repo.studioTimes(db)];
      setList(songs.map((s) => ({ id: s.id, title: s.title || s.preview || 'Untitled', at: Math.max(s.updatedAt, times.get(s.id) ?? 0), open: times.has(s.id), takes: s.progress.takes })).sort((a, b) => Number(b.open) - Number(a.open) || b.at - a.at));
    })();
  }, []);
  // again each time you come back to it
  useFocusEffect(load);
  const open = (id: string) => router.push(`/studio/${id}` as never);
  const make = async () => {
    const title = await askText('Name the song', '', { ok: 'Start', placeholder: 'You can change it later' });
    if (title === null) return;
    open((await repo.createSong(await getDb(), { title: title.trim(), world: currentWorldId() })).song.id);
  };
  const shown = list?.filter((s) => s.title.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <Shell>
      <div className="home" data-testid="studio-home">
        <h1>Studio</h1>
        <p style={{ color: 'var(--dim)', fontSize: 16, margin: '0 0 24px' }}>Record, build the track, and mix, with the words beside you.</p>
        <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
          <button className="main" data-testid="studio-new" style={{ minHeight: 42, padding: '0 20px', fontSize: 15 }} onClick={() => void make()}>
            New song
          </button>
          <button style={{ minHeight: 42 }} data-testid="studio-writing" onClick={() => router.push('/worlds')}>
            Writing side
          </button>
          <span style={{ flex: 1 }} />
          {(list?.length ?? 0) > 6 && <input type="text" placeholder="Find a song" value={find} onChange={(e) => setFind(e.target.value)} style={{ height: 42, width: 220 }} />}
        </div>
        {shown?.map((s, i) => (
          <button key={s.id} className="song" data-testid={`studio-song-${i}`} onClick={() => open(s.id)}>
            <span>{s.title}</span>
            <small>{s.open ? 'In the studio' : s.takes ? (s.takes === 1 ? '1 take' : `${s.takes} takes`) : ''}</small>
            <small style={{ width: 90, textAlign: 'right' }}>{new Date(s.at).toLocaleDateString()}</small>
          </button>
        ))}
        {list && !list.length && <p style={{ color: 'var(--dim)' }}>No songs yet. Start one here, or bring yours from your phone with a sync file (Writing side, Settings).</p>}
      </div>
    </Shell>
  );
}

// ------------------------------------------------------------------ the studio

const ROW1 = 'awsedftgyhujkolp';
let octave = 60;
const noteFor = (key: string, drums: boolean) => {
  const i = drums ? 'asdfgh'.indexOf(key) : ROW1.indexOf(key);
  return i < 0 ? null : drums ? i : octave + i;
};
const GM: Record<number, number> = { 35: 0, 36: 0, 38: 1, 40: 1, 42: 2, 44: 2, 46: 3, 49: 4, 57: 4, 41: 5, 43: 5, 45: 5, 47: 5, 48: 5 };

export function Studio({ id }: { id: string }) {
  const ready = useDaw((s) => s.songId === id && !!s.p);
  const editing = useDaw((s) => s.editing);
  const [missing, setMissing] = useState(false);
  const [now, setNow] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void S.openSession(id).then((ok) => setMissing(!ok));
    window.stanzaSettle = S.settle;
    const hide = () => document.visibilityState === 'hidden' && void S.saveNow();
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.stanzaSettle = undefined;
      void S.closeSession();
    };
  }, [id]);
  useShortcuts(ready);
  useMidi();

  // the playhead, the clock and the meters move by hand: drawing the page 60 times a second would not keep up
  useEffect(() => {
    if (!ready) return;
    let raf = 0;
    let shown: string | null = null;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const { p, zoom, playing } = useDaw.getState();
      if (!p) return;
      const at = E.position();
      const x = at * zoom;
      const head = document.getElementById('daw-playhead');
      if (head) head.style.transform = `translateX(${x}px)`;
      const box = scroller.current;
      if (box && playing) {
        const view = box.clientWidth - HEAD;
        if (x > box.scrollLeft + view * 0.92 || x < box.scrollLeft) box.scrollLeft = Math.max(0, x - view * 0.12);
      }
      const bars = document.getElementById('daw-bars');
      const time = document.getElementById('daw-time');
      if (bars) bars.textContent = K.barBeat(p, at);
      const sec = at * K.stepSec(p);
      if (time) time.textContent = `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`;
      document.querySelectorAll<HTMLElement>('[data-meter]').forEach((m) => {
        const was = Number(m.dataset.v) || 0;
        const v = Math.max(playing ? Math.sqrt(Math.min(1, E.loudness(m.dataset.meter || null))) : 0, was * 0.88);
        if (Math.abs(v - was) < 0.001 && v < 0.001) return;
        m.dataset.v = String(v);
        m.style.clipPath = `inset(0 ${(1 - v) * 100}% 0 0)`;
      });
      const part = p.markers.find((m) => at >= m.at && at < m.at + m.len)?.sectionId ?? null;
      if (part !== shown) setNow((shown = part));
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [ready]);

  if (missing)
    return (
      <Shell>
        <div className="home">
          <h1>That song isn’t here</h1>
          <button onClick={() => router.dismissTo('/studio' as never)}>All songs</button>
        </div>
      </Shell>
    );
  if (!ready) return <Shell>{null}</Shell>;
  return (
    <Shell>
      <Transport />
      <div className="mid" data-testid="studio">
        <Timeline scroller={scroller} />
        <SidePanel now={now} />
      </div>
      {editing && <Editor />}
    </Shell>
  );
}

const zoomBy = (k: number) => useDaw.setState((s) => ({ zoom: Math.max(0.5, Math.min(40, s.zoom * k)) }));
const flip = (k: 'click' | 'countIn') => S.edit((p) => ({ ...p, [k]: !p[k] }));
const loop = () => S.edit((p) => ({ ...p, loop: { ...p.loop, on: !p.loop.on } }));

function useShortcuts(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const held = new Set<string>();
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      return el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'range') || el.isContentEditable;
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return void (e.key === 'Escape' && (e.target as HTMLElement).blur());
      // a dialog is asking something
      if (document.querySelector('[aria-modal="true"]')) return;
      const k = e.key.toLowerCase();
      const go = (f: () => unknown) => (e.preventDefault(), void f());
      if (e.ctrlKey || e.metaKey) {
        if (k === 'z') return go(e.shiftKey ? S.redo : S.undo);
        if (k === 'y') return go(S.redo);
        if (k === 'd') return go(S.repeatPicked);
        if (k === 'c') return go(S.copyPicked);
        if (k === 'v') return go(S.pasteHere);
        return;
      }
      if (k === ' ') return go(() => !e.repeat && S.togglePlay());
      const { keys, p, trackId } = useDaw.getState();
      const t = p!.tracks.find((x) => x.id === trackId);
      if (keys && t && t.kind !== 'audio') {
        if (k === 'z' || k === 'x') return go(() => (octave = Math.max(24, Math.min(84, octave + (k === 'z' ? -12 : 12)))));
        const n = noteFor(k, t.kind === 'drums');
        if (n !== null) return go(() => !held.has(k) && (held.add(k), S.press(`key-${k}`, n)));
      }
      if (e.repeat && !k.startsWith('arrow')) return;
      if (k === 'r') return go(S.toggleRecord);
      if (k === 's') return go(S.splitHere);
      if (k === 'l') return go(loop);
      if (k === 'c') return go(() => flip('click'));
      if (k === 'k') return go(() => useDaw.setState({ keys: !keys }));
      if (k === 'm' && t) return go(() => S.edit((q) => K.patchTrack(q, t.id, { mute: !t.mute })));
      if (k === 'delete' || k === 'backspace') return go(S.removePicked);
      if (k === 'home') return go(S.toStart);
      if (k === '=' || k === '+') return go(() => zoomBy(1.3));
      if (k === '-') return go(() => zoomBy(1 / 1.3));
      if (k === 'escape') return go(() => useDaw.setState((s) => (s.notes.length ? { notes: [] } : s.editing ? { editing: null } : { picked: [] })));
      if ((k === 'arrowleft' || k === 'arrowright') && (e.target as HTMLElement).tagName !== 'INPUT' && !useDaw.getState().recording) {
        const by = e.shiftKey ? K.beatSteps(p!) : K.barSteps(p!);
        return go(() => E.seek(k === 'arrowleft' ? Math.ceil(E.position() / by - 1.001) * by : Math.floor(E.position() / by + 1.001) * by));
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (held.delete(k)) S.lift(`key-${k}`);
    };
    const letGo = () => (held.forEach((k) => S.lift(`key-${k}`)), held.clear());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', letGo);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', letGo);
      letGo();
    };
  }, [on]);
}

/** A piano keyboard plugged into the computer plays the selected track. */
function useMidi() {
  const keys = useDaw((s) => s.keys);
  useEffect(() => {
    if (!keys || !navigator.requestMIDIAccess) return;
    let access: MIDIAccess | null = null;
    let over = false;
    const hear = (e: MIDIMessageEvent) => {
      const [kind, note, v] = e.data ?? [];
      const { p, trackId } = useDaw.getState();
      const drums = p?.tracks.find((t) => t.id === trackId)?.kind === 'drums';
      const n = drums ? (GM[note] ?? note % DRUM_KINDS.length) : note;
      if ((kind & 0xf0) === 0x90 && v > 0) S.press(`midi-${note}`, n, 0.2 + (v / 127) * 0.8);
      else if ((kind & 0xf0) === 0x80 || (kind & 0xf0) === 0x90) S.lift(`midi-${note}`);
    };
    const wire = () => !over && access?.inputs.forEach((i) => (i.onmidimessage = hear));
    navigator.requestMIDIAccess().then(
      (a) => {
        access = a;
        a.onstatechange = wire;
        wire();
      },
      () => {}
    );
    return () => {
      over = true;
      if (access) access.onstatechange = null;
      access?.inputs.forEach((i) => (i.onmidimessage = null));
    };
  }, [keys]);
}

function Transport() {
  const p = useDaw((s) => s.p)!;
  const { playing, recording, keys, undo, redo, trackId } = useDaw();
  const title = useSong((s) => s.doc?.song.title);
  const [bpm, setBpm] = useState<string | null>(null);
  const kind = p.tracks.find((t) => t.id === trackId)?.kind;
  const rename = async () => {
    const x = await askText('Song title', title ?? '');
    if (x !== null) useSong.getState().setTitle(x.trim());
  };
  return (
    <div className="bar" role="toolbar" aria-label="Studio">
      <button className="plain sq" aria-label="All songs" title="All songs" data-testid="studio-back" onClick={() => router.dismissTo('/studio' as never)}>
        <Ico d="M12 4 6 10l6 6" />
      </button>
      <span className="title" title="Double-click to rename" data-testid="studio-title" onDoubleClick={() => void rename()}>
        {title || 'Untitled'}
      </span>
      <button className="sq" aria-label="Back to the start" title="Back to the start (Home)" onClick={S.toStart} disabled={!!recording}>
        <Ico d="M5 4v12M16 4 8 10l8 6z" fill />
      </button>
      <button className={playing && !recording ? 'sq on' : 'sq'} style={{ width: 48 }} aria-label={playing ? 'Stop' : 'Play'} title="Play or stop (Space)" data-testid="studio-play" onClick={() => void S.togglePlay()}>
        <Ico d={playing ? 'M6 5h8v10H6z' : 'M6 4l10 6-10 6z'} fill />
      </button>
      <button className={recording ? 'sq rec on' : 'sq rec'} aria-label={recording ? 'Stop recording' : 'Record'} title={kind === 'synth' || kind === 'drums' ? 'Record what you play on the keyboard (R)' : 'Record the microphone (R)'} data-testid="studio-record" onClick={() => void S.toggleRecord()}>
        <Ico d="M10 4.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11z" fill />
      </button>
      <div className="clock" data-testid="studio-clock">
        <span id="daw-bars">1.1.1</span>
        <span id="daw-time">0:00.0</span>
      </div>
      <label className="f">
        BPM
        <input type="number" min={30} max={300} data-testid="studio-bpm" value={bpm ?? p.bpm} disabled={!!recording} onChange={(e) => setBpm(e.target.value)} onBlur={() => (bpm && S.setTempo(Number(bpm)), setBpm(null))} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLElement).blur()} />
      </label>
      <button className={p.loop.on ? 'on' : ''} aria-pressed={p.loop.on} title="Play one stretch over and over (L). Double-click a part to loop it." data-testid="studio-loop" onClick={loop}>
        Loop
      </button>
      <button className={p.click ? 'on' : ''} aria-pressed={p.click} title="Metronome (C)" data-testid="studio-click" onClick={() => flip('click')}>
        Click
      </button>
      <button className={p.countIn ? 'on' : ''} aria-pressed={p.countIn} title="One bar of clicks before recording starts" onClick={() => flip('countIn')}>
        Count-in
      </button>
      <button className={keys ? 'on' : ''} aria-pressed={keys} title="Play the selected track with your letter keys or a MIDI keyboard (K)" data-testid="studio-keys" onClick={() => useDaw.setState({ keys: !keys })}>
        Keys
      </button>
      <span className="gap" />
      <button className="plain sq" aria-label="Undo" title="Undo (Ctrl+Z)" data-testid="studio-undo" disabled={!undo.length} onClick={S.undo}>
        <Ico d="M7 5 3 9l4 4M3 9h9a4 4 0 0 1 0 8H9" />
      </button>
      <button className="plain sq" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!redo.length} onClick={S.redo}>
        <Ico d="M13 5l4 4-4 4M17 9H8a4 4 0 0 0 0 8h3" />
      </button>
      <select aria-label="Snap to" title="What clips and notes line up with (hold Alt to move freely)" value={p.snap} onChange={(e) => S.edit((q) => ({ ...q, snap: Number(e.target.value) }))}>
        <option value={K.barSteps(p)}>Snap: bar</option>
        {K.barSteps(p) !== 4 && <option value={4}>Snap: quarter</option>}
        {K.barSteps(p) !== 2 && <option value={2}>Snap: eighth</option>}
        <option value={1}>Snap: sixteenth</option>
        <option value={0}>Snap: off</option>
      </select>
      <button className="plain sq" aria-label="Zoom out" title="Zoom out (-)" onClick={() => zoomBy(1 / 1.3)}>
        −
      </button>
      <button className="plain sq" aria-label="Zoom in" title="Zoom in (+)" data-testid="zoom-in" onClick={() => zoomBy(1.3)}>
        +
      </button>
      <div style={{ width: 96 }} title="Volume of the whole song">
        <input type="range" min={0} max={1.25} step={0.01} value={p.master} aria-label="Volume of the whole song" onChange={(e) => S.edit((q) => ({ ...q, master: Number(e.target.value) }), 'master')} />
        <div className="meter">
          <i data-meter="" data-testid="master-meter" />
        </div>
      </div>
      <Menu label="Keys and tips" name="?" testID="studio-help">
        {() => (
          <div className="keyhelp">
            {[['Space', 'Play or stop'], ['R', 'Record'], ['S', 'Cut the clip at the playhead'], ['Ctrl+D', 'Repeat the clip'], ['Ctrl+C, Ctrl+V', 'Copy, paste at the playhead'], ['Delete', 'Remove'], ['L', 'Loop'], ['C', 'Metronome'], ['K', 'Play with your letter keys'], ['Z, X', 'Octave down, up (with Keys on)'], ['M', 'Mute the track'], ['← →', 'Back or on a bar'], ['+ −', 'Zoom'], ['Alt', 'Hold to move without snapping'], ['Double-click', 'A part to loop it, a lane for new notes, a clip to open it']].map(([a, b]) => (
              <span key={a} style={{ display: 'contents' }}>
                <b>{a}</b>
                <span>{b}</span>
              </span>
            ))}
          </div>
        )}
      </Menu>
      <Export />
    </div>
  );
}

const Ico = ({ d, fill }: { d: string; fill?: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={fill ? 1.5 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

function Menu({ label, name, main, testID, children }: { label: string; name: string; main?: boolean; testID: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const off = (e: Event) => (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) && close();
    window.addEventListener('pointerdown', off);
    window.addEventListener('keydown', off);
    return () => {
      window.removeEventListener('pointerdown', off);
      window.removeEventListener('keydown', off);
    };
  }, [open, close]);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button className={main ? 'main' : 'plain'} aria-label={label} aria-expanded={open} title={label} data-testid={testID} onClick={() => setOpen(!open)}>
        {name}
      </button>
      {open && <div className="menu">{children(close)}</div>}
    </div>
  );
}

function Export() {
  const p = useDaw((s) => s.p)!;
  const [busy, setBusy] = useState(false);
  const end = K.songEnd(p);
  const base = () => safeFileName(useSong.getState().doc?.song.title || 'Untitled');
  const wav = (b: AudioBuffer) => encodeWav24([b.getChannelData(0), b.getChannelData(1)], b.sampleRate);
  const run = async (close: () => void, fn: () => Promise<void>) => {
    close();
    setBusy(true);
    try {
      await fn();
    } catch {
      toast('The file could not be made. Try again, or a shorter stretch.');
    } finally {
      setBusy(false);
    }
  };
  const whole = async () => shareFile(`${base()}.wav`, 'audio/wav', wav(await E.bounce(p, 0, end)));
  const part = async () => shareFile(`${base()} (loop).wav`, 'audio/wav', wav(await E.bounce(p, p.loop.a, p.loop.b, undefined, 0)));
  const stems = async () => {
    const files: Record<string, [Uint8Array, { level: 0 }]> = {};
    let n = 0;
    for (const t of p.tracks) if (t.clips.length) files[`${String(++n).padStart(2, '0')} ${safeFileName(t.name)}.wav`] = [wav(await E.bounce(p, 0, end, t.id)), { level: 0 }];
    await shareFile(`${base()} tracks.zip`, 'application/zip', zipSync(files));
  };
  const keep = async () => {
    const id = useDaw.getState().songId;
    const b = await E.bounce(p, 0, end);
    const file = await writeAudio(wav(b), 'wav');
    await repo.addRecording(await getDb(), { songId: id, title: `Mix, ${new Date().toLocaleDateString()}`, file, mime: 'audio/wav', durationMs: b.duration * 1000 });
    await useSong.getState().reloadRecordings();
    toast('The mix is in the song’s takes');
  };
  return (
    <Menu label="Save the song as a file" name={busy ? 'Working…' : 'Export'} main testID="studio-export">
      {(close) =>
        end ? (
          <>
            <button data-testid="export-mix" onClick={() => void run(close, whole)}>
              The whole song (WAV)
            </button>
            {p.loop.on && <button onClick={() => void run(close, part)}>Only the loop (WAV)</button>}
            <button data-testid="export-tracks" onClick={() => void run(close, stems)}>
              Every track on its own (zip)
            </button>
            <button data-testid="export-take" onClick={() => void run(close, keep)}>
              Keep this mix with the song’s takes
            </button>
          </>
        ) : (
          <p>There is nothing on the timeline yet.</p>
        )
      }
    </Menu>
  );
}
