/**
 * Backing band: drums and bass join the chords, following the song's parts.
 * Pick a feel, set each part's energy, balance the three players, play it,
 * and save the whole song as a take to sing over or put under a lyric video.
 */
import { repeatsOf } from '../../core/song/repeats';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { now as audioNow, outputRate, playPcm, stopAll } from '../../audio/engine';
import { loadInstruments } from '../../audio/instruments';
import { writeAudio } from '../../audio/storage';
import { encodeWav } from '../../audio/wav';
import { INSTRUMENTS } from '../../core/audio/synth';
import { arrange } from '../../core/band/arrange';
import { bounce } from '../../core/band/bounce';
import { ENERGIES, FEELS, FEEL_NAMES, type Energy } from '../../core/band/grooves';
import { BAND_PARTS, defaultBand, energyFor, parseBand, type BandPart, type BandSettings } from '../../core/band/settings';
import { sectionDisplayNames, type SongDoc } from '../../core/model';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushSaves, useSong } from '../../store/song';
import { toast } from '../../ui/Dialogs';
import { Button, Chip, IconButton, Row, SectionTitle, Slider, Toggle, cardStyle, pageStyle } from '../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';
import { openSong } from '../nav/openSong';

const ENERGY_NAMES: Record<Energy, string> = { low: 'Low', mid: 'Mid', high: 'High' };
const PART_NAMES: Record<BandPart, string> = { drums: 'Drums', bass: 'Bass', chords: 'Chords' };
const BOUNCE_RATE = 44100;

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export function BandScreen({ songId }: { songId: string }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [doc, setDoc] = useState<SongDoc | null>(null);
  const [band, setBand] = useState<BandSettings | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const voices = useRef<{ stop: () => void }[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bandRef = useRef(band);
  bandRef.current = band;

  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    voices.current.forEach((v) => v.stop());
    voices.current = [];
    setPlaying(null);
  };

  useEffect(() => {
    let alive = true;
    void (async () => {
      await flushSaves();
      const db = await getDb();
      const [d, raw] = await Promise.all([repo.loadSong(db, songId), repo.getBand(db, songId)]);
      if (!alive) return;
      if (!d) {
        toast('That song is gone');
        router.back();
        return;
      }
      setDoc(d);
      const b = raw ? parseBand(raw) : defaultBand(d);
      setBand(b);
    })();
    return () => {
      alive = false;
      stop();
      if (saveTimer.current && bandRef.current) {
        clearTimeout(saveTimer.current);
        const b = bandRef.current;
        void getDb().then((db) => repo.saveBand(db, songId, b));
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songId]);

  const change = (patch: Partial<BandSettings>) => {
    if (!band) return;
    const next = { ...band, ...patch };
    bandRef.current = next;
    setBand(next);
    if (playing) stop();
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      void getDb().then((db) => repo.saveBand(db, songId, next));
    }, 400);
  };

  const arr = useMemo(() => (doc && band ? arrange(doc, band) : null), [doc, band]);
  const names = useMemo(() => (doc ? sectionDisplayNames(doc.sections) : []), [doc]);

  /** render part by part, starting each on the audio clock as soon as it is mixed */
  const play = (which: string, sectionIds?: string[]) => {
    if (!doc || !band) return;
    stop();
    const a = arrange(doc, band, { sectionIds });
    if (!a.parts.length) return;
    setPlaying(which);
    const sr = outputRate();
    const t0 = audioNow() + 0.25;
    let k = 0;
    const next = () => {
      if (k >= a.parts.length) return;
      const p = a.parts[k++];
      const pcm = bounce(a, sr, band, { start: p.start, end: p.end });
      voices.current.push(playPcm(pcm, t0 + p.start));
      // mix the next part while this one plays
      timers.current.push(setTimeout(next, 30));
    };
    next();
    timers.current.push(setTimeout(() => setPlaying(null), (a.length + 1.6) * 1000 + 250));
  };

  const saveTake = async () => {
    if (!doc || !band || !arr) return;
    stop();
    setBusy(true);
    try {
      await new Promise((r) => setTimeout(r, 30));
      await loadInstruments(['bass', band.chordSound]);
      const pcm = bounce(arr, BOUNCE_RATE, band);
      const file = await writeAudio(encodeWav(pcm, BOUNCE_RATE), 'wav');
      const db = await getDb();
      await repo.addRecording(db, { songId, title: `Band – ${FEEL_NAMES[band.feel]}`, file, mime: 'audio/wav', durationMs: Math.round((pcm.length / BOUNCE_RATE) * 1000) });
      if (useSong.getState().doc?.song.id === songId) await useSong.getState().reloadRecordings();
      toast(`Saved as a take: Band – ${FEEL_NAMES[band.feel]}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save the take');
    } finally {
      setBusy(false);
    }
  };

  const leave = () => {
    stop();
    stopAll();
    if (router.canGoBack()) router.back();
    else openSong(songId);
  };

  if (!doc || !band || !arr) return <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="band" />;
  const withChords = doc.sections.map((s, i) => ({ s, i })).filter(({ s }) => s.bars.length);

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="band">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back to the song" onPress={leave} testID="band-back" />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, font.title)]} numberOfLines={1} accessibilityRole="header">
          Backing band
        </Text>
      </Row>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl * 2, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        {!withChords.length ? (
          <Text style={{ color: t.text, marginTop: space.lg }} testID="band-empty">
            Add chords to a part (Music › Chords) and the band will play along with them.
          </Text>
        ) : (
          <>
            <Text style={{ color: t.textDim, fontSize: font.small }} testID="band-summary">
              {arr.parts.length} {arr.parts.length === 1 ? 'part' : 'parts'} · {arr.barTimes.length} bars · {doc.song.bpm} bpm · {fmt(arr.length)}
            </Text>
            <Row style={{ gap: space.sm, marginTop: space.md }}>
              <Button kind="primary" icon={playing === 'all' ? 'stop' : 'play'} title={playing === 'all' ? 'Stop' : 'Play the song'} onPress={() => (playing ? stop() : play('all'))} testID="band-play" />
              <Button icon="download-outline" title="Save as a take" busy={busy} onPress={() => void saveTake()} testID="band-bounce" />
            </Row>

            <SectionTitle>Feel</SectionTitle>
            <Row style={{ flexWrap: 'wrap', gap: space.xs }}>
              {FEELS.map((f) => (
                <Chip key={f} label={FEEL_NAMES[f]} selected={band.feel === f} onPress={() => change({ feel: f })} testID={`band-feel-${f}`} />
              ))}
            </Row>

            <SectionTitle>Energy of each part</SectionTitle>
            <Text style={{ color: t.textDim, fontSize: font.small, marginBottom: space.sm }}>Low: kick and hat, held bass. Mid: the full groove. High: busier, a crash at the start and a fill into the next part.</Text>
            {withChords.map(({ s, i }) => {
              const e = energyFor(s, band);
              return (
                <View key={s.id} style={[cardStyle(t, { padded: true }), { marginBottom: space.xs }]} testID={`band-part-${i}`}>
                  <Row style={{ gap: space.xs, alignItems: 'center' }}>
                    <Text style={{ color: t.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                      {names[i]} · {s.bars.length} {s.bars.length === 1 ? 'bar' : 'bars'}
                      {repeatsOf(s) > 1 ? ` ×${repeatsOf(s)}` : ''}
                    </Text>
                    <IconButton icon={playing === s.id ? 'stop' : 'play'} label={playing === s.id ? 'Stop' : `Play the ${names[i]}`} onPress={() => (playing === s.id ? stop() : play(s.id, [s.id]))} testID={`band-play-${i}`} />
                  </Row>
                  <Row style={{ gap: space.xs, marginTop: space.xs }}>
                    {ENERGIES.map((en) => (
                      <Chip key={en} label={ENERGY_NAMES[en]} selected={e === en} onPress={() => change({ energy: { ...band.energy, [s.id]: en } })} testID={`band-energy-${i}-${en}`} />
                    ))}
                  </Row>
                </View>
              );
            })}

            <SectionTitle>Players</SectionTitle>
            {BAND_PARTS.map((p) => (
              <View key={p} style={{ marginBottom: space.sm }}>
                <Row style={{ gap: space.sm, alignItems: 'center' }}>
                  <Text style={{ color: band.mute[p] ? t.textFaint : t.text, fontWeight: '600', width: 64 }}>{PART_NAMES[p]}</Text>
                  <View style={{ flex: 1 }}>
                    <Slider value={band.level[p]} onChange={(v) => change({ level: { ...band.level, [p]: Math.round(v * 20) / 20 } })} label={`${PART_NAMES[p]} level`} testID={`band-level-${p}`} />
                  </View>
                  <Pressable
                    accessibilityRole="switch"
                    accessibilityLabel={`${PART_NAMES[p]} on`}
                    accessibilityState={{ checked: !band.mute[p] }}
                    aria-checked={!band.mute[p]}
                    onPress={() => change({ mute: { ...band.mute, [p]: !band.mute[p] } })}
                    hitSlop={8}
                    testID={`band-mute-${p}`}
                  >
                    <Toggle value={!band.mute[p]} />
                  </Pressable>
                </Row>
              </View>
            ))}
            <Text style={{ color: t.textDim, fontSize: font.small, marginTop: space.xs }}>Chord sound</Text>
            <Row style={{ flexWrap: 'wrap', gap: space.xs, marginTop: space.xs }}>
              {INSTRUMENTS.map((ins) => (
                <Chip key={ins.id} label={ins.label} selected={band.chordSound === ins.id} onPress={() => change({ chordSound: ins.id })} testID={`band-sound-${ins.id}`} />
              ))}
            </Row>
            <Text style={{ color: t.textFaint, fontSize: font.small, marginTop: space.lg }}>The drums are made by the app (no recordings), so they sound like a demo, not a studio kit. A saved take can be sung over in Record the full song, or used as the sound of a lyric video.</Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}
