/** Beside the timeline: the selected track's knobs, the words, or the song's takes. */
import { useEffect, useState } from 'react';
import * as K from '../../core/daw/project';
import { sectionDisplayNames } from '../../core/model';
import { useSong } from '../../store/song';
import { confirm, toast } from '../../ui/Dialogs';
import * as E from './engine';
import { addTake, edit, importFiles, useDaw, type Side as Tab } from './store';

export function SidePanel({ now }: { now: string | null }) {
  const side = useDaw((s) => s.side);
  const tabs: [Tab, string][] = [['lyrics', 'Words'], ['track', 'Track'], ['takes', 'Takes']];
  return (
    <div className="side">
      <div className="tabs" role="tablist">
        {tabs.map(([id, name]) => (
          <button key={id} role="tab" aria-selected={side === id} className={side === id ? 'on' : ''} data-testid={`side-${id}`} onClick={() => useDaw.setState({ side: id })}>
            {name}
          </button>
        ))}
      </div>
      <div className="body">{side === 'lyrics' ? <Words now={now} /> : side === 'track' ? <TrackKnobs /> : <Takes />}</div>
    </div>
  );
}

function Words({ now }: { now: string | null }) {
  const doc = useSong((s) => s.doc);
  const markers = useDaw((s) => s.p?.markers) ?? [];
  if (!doc) return null;
  const names = sectionDisplayNames(doc.sections);
  return (
    <>
      {doc.sections.map((s, i) => (
        <div key={s.id} className={s.id === now ? 'words now' : 'words'} data-testid={`words-${i}`}>
          <button title="Go there" onClick={() => E.seek(markers.find((m) => m.sectionId === s.id)?.at ?? 0)}>
            {names[i]}
          </button>
          <Part id={s.id} text={s.lines.map((l) => l.text).join('\n')} />
        </div>
      ))}
      <button className="plain" data-testid="words-add" onClick={() => useSong.getState().addSection(doc.sections.length % 2 ? 'chorus' : 'verse')}>
        + Another part
      </button>
    </>
  );
}
function Part({ id, text }: { id: string; text: string }) {
  const [v, setV] = useState(text);
  useEffect(() => setV(text), [text]);
  return (
    <textarea
      value={v}
      rows={Math.max(1, v.split('\n').length)}
      placeholder="Write here"
      spellCheck
      data-testid={`words-text-${id}`}
      onChange={(e) => {
        if (useSong.getState().setSectionText(id, e.target.value)) setV(e.target.value);
        else toast('That line is locked. Unlock it on the writing page to change it.');
      }}
    />
  );
}

const db = (v: number) => (v ? `${v > 0 ? '+' : ''}${v} dB` : '0 dB');
const pct = (v: number) => `${Math.round(v * 100)}%`;
function Knob({ name, value, min, max, step, show, set, reset = 0, testID }: { name: string; value: number; min: number; max: number; step: number; show: string; set: (v: number) => void; reset?: number; testID?: string }) {
  return (
    <div className="knob" title="Double-click to put it back" onDoubleClick={() => set(reset)}>
      <span>{name}</span>
      <input type="range" min={min} max={max} step={step} value={value} aria-label={name} data-testid={testID} onChange={(e) => set(Number(e.target.value))} />
      <output>{show}</output>
    </div>
  );
}

function TrackKnobs() {
  const { p, trackId, picked } = useDaw();
  const t = p?.tracks.find((x) => x.id === trackId);
  if (!p || !t) return <p style={{ color: 'var(--dim)' }}>Pick a track to change how it sounds.</p>;
  const set = (x: Partial<K.Track>) => edit((q) => K.patchTrack(q, t.id, x), Object.keys(x)[0] + t.id);
  const clip = picked.length === 1 ? K.findClip(p, picked[0])?.clip : null;
  const setClip = (x: Partial<K.AudioClip>) => edit((q) => K.patchClip(q, clip!.id, (c) => ({ ...c, ...x }) as K.Clip), Object.keys(x)[0] + clip!.id);
  const pan = t.pan ? `${Math.round(Math.abs(t.pan) * 100)} ${t.pan < 0 ? 'L' : 'R'}` : 'Middle';
  return (
    <>
      <h3>{t.name}</h3>
      {t.kind === 'synth' && (
        <div className="knob" style={{ gridTemplateColumns: '76px 1fr' }}>
          <span>Sound</span>
          <select data-testid="track-sound" value={t.sound} onChange={(e) => set({ sound: e.target.value as K.Sound })}>
            {K.SOUNDS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <Knob name="Volume" value={t.vol} min={0} max={1.25} step={0.01} reset={0.8} show={pct(t.vol)} set={(vol) => set({ vol })} />
      <Knob name="Side" value={t.pan} min={-1} max={1} step={0.05} show={pan} set={(x) => set({ pan: x })} testID="knob-pan" />
      <h3>Tone</h3>
      <Knob name="Low" value={t.low} min={-18} max={18} step={1} show={db(t.low)} set={(low) => set({ low })} testID="knob-low" />
      <Knob name="Middle" value={t.mid} min={-18} max={18} step={1} show={db(t.mid)} set={(mid) => set({ mid })} />
      <Knob name="High" value={t.high} min={-18} max={18} step={1} show={db(t.high)} set={(high) => set({ high })} />
      <h3>Feel</h3>
      <Knob name="Even out" value={t.squeeze} min={0} max={1} step={0.05} show={pct(t.squeeze)} set={(squeeze) => set({ squeeze })} />
      <Knob name="Reverb" value={t.reverb} min={0} max={1} step={0.05} show={pct(t.reverb)} set={(reverb) => set({ reverb })} testID="knob-reverb" />
      <Knob name="Echo" value={t.echo} min={0} max={1} step={0.05} show={pct(t.echo)} set={(echo) => set({ echo })} />
      {clip?.kind === 'audio' && (
        <>
          <h3>The selected clip</h3>
          <Knob name="Loudness" value={clip.gain} min={0} max={3} step={0.05} reset={1} show={pct(clip.gain)} set={(gain) => setClip({ gain })} />
          <Knob name="Fade in" value={clip.fadeIn} min={0} max={Math.max(0.1, Math.min(10, clip.dur / 2))} step={0.05} show={`${clip.fadeIn.toFixed(1)} s`} set={(fadeIn) => setClip({ fadeIn })} />
          <Knob name="Fade out" value={clip.fadeOut} min={0} max={Math.max(0.1, Math.min(10, clip.dur / 2))} step={0.05} show={`${clip.fadeOut.toFixed(1)} s`} set={(fadeOut) => setClip({ fadeOut })} />
        </>
      )}
      {t.kind === 'audio' && <Mic />}
      <h3>Track</h3>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {K.COLORS.map((x) => (
          <button key={x} className="sq" aria-label={`Color ${x}`} style={{ width: 26, minHeight: 26, background: x, outline: x === t.color ? '2px solid var(--text)' : undefined }} onClick={() => set({ color: x })} />
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
        <button onClick={() => edit((q) => K.moveTrack(q, t.id, -1))}>Up</button>
        <button onClick={() => edit((q) => K.moveTrack(q, t.id, 1))}>Down</button>
        <button className="rec" data-testid="remove-track" onClick={async () => (!t.clips.length || (await confirm(`Remove ${t.name}?`, 'You can undo this. Recordings stay in the song’s takes.', 'Remove', true))) && edit((q) => K.removeTrack(q, t.id))}>
          Remove track
        </button>
      </div>
    </>
  );
}

function Mic() {
  const [list, setList] = useState<MediaDeviceInfo[]>([]);
  const [id, setId] = useState(E.getInput());
  const [late, setLate] = useState(E.getNudge());
  const recording = useDaw((s) => s.recording);
  useEffect(() => void navigator.mediaDevices?.enumerateDevices().then((d) => setList(d.filter((x) => x.kind === 'audioinput' && x.deviceId && x.label))), [recording]);
  return (
    <>
      <h3>Microphone</h3>
      <select style={{ width: '100%' }} aria-label="Microphone" value={id} onChange={(e) => (E.setInput(e.target.value), setId(e.target.value))}>
        <option value="">The computer’s usual one</option>
        {list.filter((d) => d.deviceId !== 'default').map((d) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label}
          </option>
        ))}
      </select>
      <Knob name="Move takes" value={late} min={-200} max={200} step={5} show={`${late} ms`} set={(v) => (E.setNudge(v), setLate(v))} />
      <p style={{ color: 'var(--dim)', margin: '4px 0' }}>If what you record lands late, slide this right. Wear headphones, or the microphone hears the other tracks too.</p>
    </>
  );
}

function Takes() {
  const list = useSong((s) => s.recordings);
  return (
    <>
      <label className="f" style={{ marginBottom: 10 }}>
        <input
          type="file"
          accept="audio/*,.wav,.mp3,.m4a,.ogg,.flac"
          multiple
          hidden
          id="daw-file"
          data-testid="sound-file"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = '';
            void importFiles(files, K.snapTo(E.position(), useDaw.getState().p!.snap));
          }}
        />
        <button onClick={() => document.getElementById('daw-file')!.click()}>Add a sound file</button>
        or drop it on a track
      </label>
      {!list.length && <p style={{ color: 'var(--dim)' }}>Nothing recorded for this song yet.</p>}
      {list.map((r, i) => (
        <div className="take" key={r.id} data-testid={`take-${i}`}>
          <div>
            {r.title || `Take ${r.takeNo}`}
            <br />
            <small>
              {Math.floor(r.durationMs / 60000)}:{String(Math.floor((r.durationMs % 60000) / 1000)).padStart(2, '0')}, {new Date(r.createdAt).toLocaleDateString()}
            </small>
          </div>
          <button title="Put it on the timeline at the playhead" onClick={() => void addTake(r)}>
            Use
          </button>
        </div>
      ))}
    </>
  );
}
