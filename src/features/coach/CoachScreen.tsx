/**
 * Sing-along Coach: pick a part, hear the tune, sing after a count-in while
 * your pitch is drawn over the target notes, then see a score, a score per
 * line, the notes to work on, and how you have done over time. Parts with no
 * drawn melody are scored on staying in the song's key. A take already
 * recorded can be scored the same way.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { decodeStored } from '../../audio/decode';
import { now as audioNow, playNote } from '../../audio/engine';
import { startMic } from '../../audio/mic';
import { describeMiss, keyTargets, liveReading, melodyTargets, scoreKeyRun, scoreRun, weakest, type Frame, type RunResult, type Target } from '../../core/coach/score';
import { pitchTrack, yin } from '../../core/dsp/pitch';
import { sectionDisplayNames, type Recording, type SectionWithLines, type SongDoc } from '../../core/model';
import { sectionSyllables } from '../../core/music/melody';
import { midiName } from '../../core/music/theory';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushSaves } from '../../store/song';
import { toast } from '../../ui/Dialogs';
import { Button, Chip, IconButton, Row, SectionTitle, cardStyle, pageStyle } from '../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';
import { openSong } from '../nav/openSong';

type Phase = 'idle' | 'count' | 'sing' | 'scoring';
const MAX_SECONDS = 60;
const LEAD = 0.5;

/** halve the sample rate of loud phones/PCs (44.1/48 kHz) so the pitch tracker reaches low voices */
function toTrackRate(samples: Float32Array, sr: number): { x: Float32Array; sr: number } {
  if (sr < 30000) return { x: samples, sr };
  const x = new Float32Array(samples.length >> 1);
  for (let i = 0; i < x.length; i++) x[i] = 0.5 * (samples[2 * i] + samples[2 * i + 1]);
  return { x, sr: sr / 2 };
}

function framesOf(samples: Float32Array, sr: number): Frame[] {
  const { x, sr: r } = toTrackRate(samples, sr);
  return pitchTrack(x, r, { minHz: 70, maxHz: 1000 }).map((f) => ({ time: f.time, freq: f.freq }));
}

const join = (chunks: Float32Array[]) => {
  const out = new Float32Array(chunks.reduce((s, c) => s + c.length, 0));
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
};

const hasWords = (s: SectionWithLines) => s.lines.some((l) => l.text.trim());

export function CoachScreen({ songId }: { songId: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [doc, setDoc] = useState<SongDoc | null>(null);
  const [recs, setRecs] = useState<Recording[]>([]);
  const [part, setPart] = useState(0);
  const [onlyLine, setOnlyLine] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [beat, setBeat] = useState(0);
  const [trace, setTrace] = useState<Frame[]>([]);
  const [live, setLive] = useState<{ cents: number; band: string; note: string } | null>(null);
  const [result, setResult] = useState<{ r: RunResult; from: string } | null>(null);
  const [history, setHistory] = useState<repo.CoachRun[]>([]);
  const stopRef = useRef<(() => void) | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const chunks = useRef<Float32Array[]>([]);
  const rate = useRef(44100);

  useEffect(() => {
    let alive = true;
    void (async () => {
      await flushSaves();
      const db = await getDb();
      const [d, r] = await Promise.all([repo.loadSong(db, songId), repo.listRecordings(db, songId)]);
      if (!alive) return;
      if (!d) {
        toast('That song is gone');
        router.back();
        return;
      }
      setDoc(d);
      setRecs(r);
      // start on the first part with a melody, else the first with words
      const i = d.sections.findIndex((s) => s.melody.length && hasWords(s));
      setPart(Math.max(0, i >= 0 ? i : d.sections.findIndex(hasWords)));
    })();
    return () => {
      alive = false;
      stopRef.current?.();
      timers.current.forEach(clearTimeout);
    };
  }, [songId]);

  const section = doc?.sections[part] ?? null;
  const names = useMemo(() => (doc ? sectionDisplayNames(doc.sections) : []), [doc]);
  const keyPcs = keyTargets(doc?.song.key);
  const mode: 'melody' | 'key' | null = section?.melody.length ? 'melody' : keyPcs ? 'key' : null;
  const bpm = doc?.song.bpm ?? 90;

  const targets: Target[] = useMemo(() => {
    if (!section || mode !== 'melody') return [];
    let ts = melodyTargets(section, bpm);
    if (onlyLine != null) ts = ts.filter((x) => x.line === onlyLine);
    if (!ts.length) return [];
    const shift = ts[0].start - LEAD;
    return ts.map((x) => ({ ...x, start: x.start - shift, end: x.end - shift }));
  }, [section, mode, bpm, onlyLine]);
  const length = targets.length ? targets[targets.length - 1].end + 0.6 : MAX_SECONDS;

  const loadHistory = async () => {
    if (!section) return;
    setHistory(await repo.listCoachRuns(await getDb(), songId, section.id));
  };
  useEffect(() => {
    setResult(null);
    setTrace([]);
    void loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section?.id]);

  const syllableText = useMemo(() => {
    const m = new Map<string, string>();
    if (section) for (const s of sectionSyllables(section.lines)) m.set(`${s.lineId}:${s.syl}`, s.text);
    return m;
  }, [section]);

  const score = (frames: Frame[], search: number): RunResult => (mode === 'melody' ? scoreRun(frames, targets, { search }) : scoreKeyRun(frames, keyPcs ?? []));

  const finish = async (frames: Frame[], from: string) => {
    if (!section) return;
    const r = score(frames, from === 'live' ? 0.4 : 2);
    setResult({ r, from });
    setTrace(frames.map((f) => ({ time: f.time - r.offset, freq: f.freq })));
    setPhase('idle');
    await repo.addCoachRun(await getDb(), { songId, sectionId: section.id, score: r.score, data: { mode, from, lines: r.lines, coverage: r.coverage } });
    await loadHistory();
  };

  const stopSinging = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    stopRef.current?.();
    stopRef.current = null;
    setLive(null);
    if (phase !== 'sing' && !chunks.current.length) {
      setPhase('idle');
      return;
    }
    setPhase('scoring');
    const samples = join(chunks.current);
    chunks.current = [];
    void finish(framesOf(samples, rate.current), 'live');
  };
  const stopRefFn = useRef(stopSinging);
  stopRefFn.current = stopSinging;

  const start = async () => {
    setResult(null);
    setTrace([]);
    chunks.current = [];
    const spb = 60 / Math.max(40, Math.min(200, bpm));
    // count-in: four clicks, the first higher
    setPhase('count');
    const t0 = audioNow();
    for (let i = 0; i < 4; i++) {
      playNote(i === 0 ? 84 : 79, 0.06, 'piano', t0 + 0.05 + i * spb);
      timers.current.push(setTimeout(() => setBeat(4 - i), i * spb * 1000));
    }
    try {
      let startedAt = 0;
      let lastDraw = 0;
      const liveFrames: Frame[] = [];
      stopRef.current = await startMic((frame, sr) => {
        rate.current = sr;
        if (!startedAt) return;
        chunks.current.push(new Float32Array(frame));
        const nowMs = Date.now();
        const tSec = (nowMs - startedAt) / 1000;
        let e = 0;
        for (let i = 0; i < frame.length; i++) e += frame[i] * frame[i];
        const [hz, conf] = Math.sqrt(e / frame.length) > 0.01 ? yin(frame.subarray(0, Math.min(frame.length, 2048)), sr, 70, 1000) : [0, 0];
        const f = conf > 0.6 ? hz : 0;
        liveFrames.push({ time: tSec, freq: f });
        if (nowMs - lastDraw > 90) {
          lastDraw = nowMs;
          setTrace([...liveFrames]);
          const target = mode === 'melody' ? targets.find((x) => x.start <= tSec && tSec < x.end) : null;
          const midi = f > 0 ? Math.round(69 + 12 * Math.log2(f / 440)) : 0;
          const reading = f > 0 ? liveReading(f, target ? target.midi : midi) : null;
          setLive(reading ? { cents: reading.cents, band: target || mode === 'key' ? reading.band : 'none', note: midiName(midi) } : null);
        }
      });
      timers.current.push(
        setTimeout(() => {
          startedAt = Date.now();
          setPhase('sing');
          timers.current.push(setTimeout(() => stopRefFn.current(), length * 1000));
        }, 4 * spb * 1000)
      );
    } catch (e) {
      setPhase('idle');
      toast(e instanceof Error ? e.message : 'The microphone is not available');
    }
  };

  const hear = () => {
    const t0 = audioNow() + 0.05;
    for (const x of targets) playNote(x.midi, Math.max(0.1, x.end - x.start - 0.03), 'piano', t0 + x.start - LEAD);
  };

  const scoreTake = async (rec: Recording) => {
    setPhase('scoring');
    try {
      const pcm = await decodeStored(rec.file);
      await finish(framesOf(pcm.samples, pcm.sampleRate), 'take');
    } catch {
      setPhase('idle');
      toast('Could not read that take');
    }
  };

  const leave = () => {
    stopRef.current?.();
    if (router.canGoBack()) router.back();
    else openSong(songId);
  };

  if (!doc || !section) return <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="coach" />;

  const takes = recs.filter((r) => r.sectionId === section.id);
  const colour = (band: string) => (band === 'green' ? t.ok : band === 'amber' ? t.warn : band === 'red' ? t.danger : t.textFaint);

  // the lane: target bars by time and pitch, the sung trace over them
  const laneH = 150;
  const span = mode === 'melody' ? length : Math.max(8, trace.length ? trace[trace.length - 1].time + 1 : 8);
  const sungMidis = trace.filter((f) => f.freq > 0).map((f) => 69 + 12 * Math.log2(f.freq / 440));
  const pitches = [...targets.map((x) => x.midi), ...(targets.length ? [] : sungMidis)];
  const lo = (pitches.length ? Math.min(...pitches) : 57) - 3;
  const hi = (pitches.length ? Math.max(...pitches) : 69) + 3;
  const yOf = (m: number) => laneH - ((m - lo) / (hi - lo)) * laneH;
  /** fold a sung pitch into the octave nearest the targets (octaves are forgiven) */
  const fold = (m: number) => {
    const mid = (lo + hi) / 2;
    return m + 12 * Math.round((mid - m) / 12);
  };

  const lineText = (i: number) => section.lines[i]?.text.trim() || `Line ${i + 1}`;
  const best = history.length ? Math.max(...history.map((h) => h.score)) : 0;

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="coach">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back to the song" onPress={leave} testID="coach-back" />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, font.title)]} numberOfLines={1} accessibilityRole="header">
          Sing-along coach
        </Text>
      </Row>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl * 2, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Row style={{ gap: space.xs }}>
            {doc.sections.map((s, i) =>
              hasWords(s) ? (
                <Chip
                  key={s.id}
                  label={`${names[i]}${s.melody.length ? ' ♪' : ''}`}
                  selected={i === part}
                  onPress={() => {
                    if (phase !== 'idle') return;
                    setPart(i);
                    setOnlyLine(null);
                  }}
                  testID={`coach-part-${i}`}
                />
              ) : null
            )}
          </Row>
        </ScrollView>
        <Text style={{ color: t.textDim, fontSize: font.small, marginTop: space.sm }} testID="coach-mode">
          {mode === 'melody'
            ? `Sing the melody you drew${onlyLine != null ? `, just “${lineText(onlyLine)}”` : ''}. Green is within half a step, amber within a whole step (a step is one piano key). Singing an octave up or down is fine.`
            : mode === 'key'
              ? `No melody drawn for this part, so each note you hold is checked against the key of ${doc.song.key}. Sing it your way, then press Stop.`
              : 'Draw a melody for this part (Music › Melody) or set the song’s key, and the coach can score you.'}
        </Text>

        {mode && (
          <>
            <View style={[cardStyle(t, { padded: false }), { height: laneH + 16, marginTop: space.md, overflow: 'hidden', paddingVertical: 8 }]} testID="coach-lane">
              <View style={{ height: laneH }}>
                {targets.map((x, i) => {
                  const note = result?.r.notes[i];
                  return (
                    <View
                      key={i}
                      style={{ position: 'absolute', left: `${(x.start / span) * 100}%`, width: `${((x.end - x.start) / span) * 100}%`, top: yOf(x.midi) - 5, height: 10, borderRadius: 5, backgroundColor: note ? colour(note.band) : t.surface2, borderWidth: 1, borderColor: t.border, opacity: note ? 0.85 : 1 }}
                    />
                  );
                })}
                {trace.map((f, i) =>
                  f.freq > 0 && f.time >= 0 && f.time <= span && i % 2 === 0 ? (
                    <View key={i} style={{ position: 'absolute', left: `${(f.time / span) * 100}%`, top: yOf(fold(69 + 12 * Math.log2(f.freq / 440))) - 2, width: 4, height: 4, borderRadius: 2, backgroundColor: t.accent }} />
                  ) : null
                )}
              </View>
            </View>
            <Row style={{ marginTop: space.sm, gap: space.sm, alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                {phase === 'count' ? (
                  <Text style={[{ color: t.text }, displayText(t, 28)]} testID="coach-count">
                    {beat}
                  </Text>
                ) : phase === 'sing' ? (
                  <Text style={{ color: live ? colour(live.band) : t.textDim, fontSize: font.title, fontWeight: '700' }} testID="coach-live">
                    {live ? `${live.note} ${live.cents > 0 ? '+' : ''}${Math.round(live.cents)}¢` : 'Listening…'}
                  </Text>
                ) : phase === 'scoring' ? (
                  <Text style={{ color: t.textDim }}>Scoring…</Text>
                ) : null}
              </View>
              {mode === 'melody' && phase === 'idle' && <Button compact icon="volume-high-outline" title="Hear it" onPress={hear} testID="coach-hear" />}
              {phase === 'idle' || phase === 'scoring' ? (
                <Button kind="primary" icon="mic-outline" title="Sing" disabled={phase === 'scoring'} onPress={() => void start()} testID="coach-start" />
              ) : (
                <Button kind="primary" icon="stop" title="Stop" onPress={() => stopSinging()} testID="coach-stop" />
              )}
            </Row>

            {result && (
              <View style={[cardStyle(t, { padded: true }), { marginTop: space.md }]} testID="coach-result">
                <Row style={{ alignItems: 'baseline', gap: space.sm }}>
                  <Text style={[{ color: t.text }, displayText(t, 40)]} testID="coach-score">
                    {result.r.score}
                  </Text>
                  <Text style={{ color: t.textDim, flex: 1 }}>
                    out of 100{result.from === 'take' ? ' · from a take' : ''}
                    {result.r.coverage < 0.3 ? ' · could hardly hear you' : ''}
                  </Text>
                </Row>
                {result.r.lines
                  .filter((l) => l.line >= 0)
                  .map((l) => (
                    <Row key={l.line} style={{ marginTop: space.xs, gap: space.sm }}>
                      <Text style={{ color: t.text, flex: 1 }} numberOfLines={1} testID={`coach-line-${l.line}`}>
                        {lineText(l.line)} · {l.score}
                      </Text>
                      <Button compact title="Again" icon="repeat" onPress={() => setOnlyLine(l.line)} testID={`coach-again-${l.line}`} />
                    </Row>
                  ))}
                {weakest(result.r, 3).length > 0 && <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '700', marginTop: space.md }}>TO WORK ON</Text>}
                {weakest(result.r, 3).map((n, i) => {
                  const word = n.lineId != null && n.syl != null ? syllableText.get(`${n.lineId}:${n.syl}`) : null;
                  const at = word ? `“${word}” in “${lineText(n.line)}”` : `${midiName(n.midi)} at ${n.start.toFixed(1)}s`;
                  return (
                    <Text key={i} style={{ color: t.text, marginTop: 2 }} testID={`coach-weak-${i}`}>
                      {at}: {describeMiss(n.centsAvg)}
                    </Text>
                  );
                })}
                {onlyLine != null && <Button compact title="Back to the whole part" onPress={() => setOnlyLine(null)} style={{ alignSelf: 'flex-start', marginTop: space.sm }} testID="coach-whole" />}
              </View>
            )}

            <SectionTitle>Over time</SectionTitle>
            {history.length ? (
              <View testID="coach-history">
                <Text style={{ color: t.textDim, fontSize: font.small }} testID="coach-history-count">
                  {history.length} {history.length === 1 ? 'run' : 'runs'} · best {best}
                </Text>
                <Row style={{ alignItems: 'flex-end', gap: 3, height: 64, marginTop: space.xs }}>
                  {history.slice(-24).map((h) => (
                    <View key={h.id} style={{ flex: 1, maxWidth: 18, height: Math.max(3, (h.score / 100) * 64), borderRadius: 3, backgroundColor: h.score >= 80 ? t.ok : h.score >= 50 ? t.warn : t.danger }} accessibilityLabel={`${h.score} on ${new Date(h.createdAt).toLocaleDateString()}`} />
                  ))}
                </Row>
              </View>
            ) : (
              <Text style={{ color: t.textDim, fontSize: font.small }}>Your scores for this part will show here.</Text>
            )}

            <SectionTitle>Score a take</SectionTitle>
            {takes.length ? (
              takes.slice(0, 6).map((r, i) => <Button key={r.id} compact icon="pulse-outline" title={r.title || `Take ${r.takeNo}`} disabled={phase !== 'idle'} onPress={() => void scoreTake(r)} style={{ alignSelf: 'flex-start', marginBottom: space.xs }} testID={`coach-take-${i}`} />)
            ) : (
              <Text style={{ color: t.textDim, fontSize: font.small }}>Takes you record of this part can be scored here too.</Text>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}
