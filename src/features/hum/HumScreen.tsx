/**
 * Hum to find: hum a bit of a tune and Stanza looks for it in the melodies you drew and the recordings you
 * made, plays you the spot, and opens the song. Nothing is listened to until you ask, and each recording is
 * only worked through once.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { decodeStored } from '../../audio/decode';
import { playPhrase, stopPhrase } from '../../audio/live';
import { startMic } from '../../audio/mic';
import { playableUri } from '../../audio/storage';
import { contourInSteps, contourOf, contourOfNotes, enough, findIn, pack, sureness, unpack, type Contour } from '../../core/hum/match';
import type { Phrase } from '../../core/studio/phrase';
import { sectionDisplayNames, type Recording } from '../../core/model';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushSaves } from '../../store/song';
import { toast } from '../../ui/Dialogs';
import { alpha } from '../../ui/color';
import { Button, cardStyle, Icon, IconButton, Row } from '../../ui/kit';
import { Pressable } from '../../ui/motion';
import { Page } from '../../ui/Page';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { openSong } from '../nav/openSong';

const MOST = 12;
const RATE = 11025;
const INDEX = 'humIndex';

interface Found {
  /** results from one song count as one */
  id: string;
  songId: string | null;
  title: string;
  where: string;
  cost: number;
  from: number;
  to: number;
  rec?: Recording;
  notes?: Phrase;
}
type Phase = 'idle' | 'open' | 'hum' | 'look' | 'done';

const breathe = () => new Promise<void>((r) => setTimeout(r, 0));
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function HumScreen() {
  const t = useTheme();
  const [phase, setPhase] = useState<Phase>('idle');
  const [loud, setLoud] = useState(0);
  const [left, setLeft] = useState(MOST);
  const [found, setFound] = useState<Found[]>([]);
  const [note, setNote] = useState('');
  const [progress, setProgress] = useState('');
  const [playing, setPlaying] = useState<string | null>(null);
  const run = useRef(0);
  const mic = useRef<(() => void) | null>(null);
  const heard = useRef<{ x: Float32Array[]; sr: number; from: number }>({ x: [], sr: RATE, from: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);

  const closeMic = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    mic.current?.();
    mic.current = null;
  };
  const hush = useCallback(() => {
    stopPhrase();
    try {
      player.pause();
    } catch {
      // the player is already gone when the page closes
    }
    setPlaying(null);
  }, [player]);
  useFocusEffect(
    useCallback(
      () => () => {
        run.current++;
        closeMic();
        hush();
        setPhase((p) => (p === 'done' ? p : 'idle'));
      },
      [hush]
    )
  );
  useEffect(() => {
    if (status.didJustFinish) setPlaying(null);
  }, [status.didJustFinish]);

  const listen = async () => {
    hush();
    const my = ++run.current;
    setNote('');
    setFound([]);
    setPhase('open');
    heard.current = { x: [], sr: RATE, from: 0 };
    let drawn = 0;
    try {
      const stop = await startMic((x, sr) => {
        if (my !== run.current) return;
        const h = heard.current;
        const now = Date.now();
        h.from ||= now;
        h.sr = sr;
        h.x.push(new Float32Array(x));
        if (now - drawn < 80) return;
        drawn = now;
        let e = 0;
        for (const v of x) e += v * v;
        setLoud(Math.min(1, Math.sqrt(e / x.length) * 8));
        setLeft(Math.max(0, MOST - (now - h.from) / 1000));
      });
      if (my !== run.current) return stop();
      mic.current = stop;
      setPhase('hum');
      timer.current = setTimeout(() => void look(), MOST * 1000);
    } catch (e) {
      setPhase('idle');
      toast(e instanceof Error && e.message ? e.message : 'The microphone is not available');
    }
  };

  const look = async () => {
    const my = run.current;
    closeMic();
    const { x, sr } = heard.current;
    const all = new Float32Array(x.reduce((n, c) => n + c.length, 0));
    x.reduce((at, c) => (all.set(c, at), at + c.length), 0);
    setPhase('look');
    setProgress('Working out your tune');
    await breathe();
    const q = contourOf(all, sr);
    const say = enough(q);
    if (say !== 'ok') {
      setPhase('done');
      return setNote(say === 'short' ? 'I didn’t hear enough of a tune. Hum for four seconds or more, close to the phone.' : 'That was nearly one note. Hum a part that goes up and down.');
    }
    const live = () => my === run.current;
    const got: Found[] = [];
    const add = (f: Found) => {
      const old = got.findIndex((g) => g.id === f.id);
      if (old >= 0 && got[old].cost <= f.cost) return;
      if (old >= 0) got.splice(old, 1);
      got.push(f);
      got.sort((a, b) => a.cost - b.cost);
      setFound(got.filter((g) => sureness(g.cost)).slice(0, 5));
    };
    try {
      await flushSaves();
      const db = await getDb();
      const songs = await repo.listSongs(db);
      const titles = new Map(songs.map((s) => [s.id, s.title || 'Untitled']));
      setProgress('Looking in the melodies you drew');
      for (const s of songs) {
        await breathe();
        if (!live()) return;
        const doc = await repo.loadSong(db, s.id);
        if (!doc) continue;
        const names = sectionDisplayNames(doc.sections);
        doc.sections.forEach((sec, i) => {
          if (sec.melody.length < 4) return;
          const m = findIn(q, contourOfNotes(sec.melody, doc.song.bpm));
          if (!m) return;
          const s16 = 15 / doc.song.bpm;
          const notes: Phrase = sec.melody.filter((n) => (n.start + n.length) * s16 > m.from - 0.05 && n.start * s16 < m.to + 1).map((n) => ({ t: Math.max(0, n.start * s16 - m.from), m: [n.pitch], dur: n.length * s16, vel: 0.8 }));
          add({ id: s.id, songId: s.id, title: titles.get(s.id)!, where: `${names[i]}, the melody you drew`, notes, ...m });
        });
      }
      const recs = await repo.listAllRecordings(db);
      const kept = await repo.getSetting<Record<string, string>>(db, INDEX, {});
      const index: Record<string, string> = {};
      for (const r of recs) if (typeof kept[r.id] === 'string') index[r.id] = kept[r.id];
      let fresh = 0;
      const store = () => repo.setSetting(db, INDEX, index);
      for (const [i, r] of recs.entries()) {
        setProgress(`Listening to recording ${i + 1} of ${recs.length}`);
        await breathe();
        if (!live()) return void (fresh && (await store()));
        let c: Contour | null = null;
        if (index[r.id] !== undefined) c = unpack(index[r.id]);
        else {
          try {
            const pcm = await decodeStored(r.file, RATE);
            c = await contourInSteps(pcm.samples, pcm.sampleRate, { go: async () => (await breathe(), live()) });
          } catch {
            // the file is missing or can't be read: there is nothing to compare
            continue;
          }
          if (!c) return void (fresh && (await store()));
          index[r.id] = pack(c);
          if (++fresh % 10 === 0) await store();
        }
        const m = findIn(q, c);
        if (m) add({ id: r.songId ?? r.id, songId: r.songId && titles.has(r.songId) ? r.songId : null, title: (r.songId && titles.get(r.songId)) || r.title || 'Loose idea', where: `${r.songId ? r.title || 'A take' : 'Loose idea'}, at ${clock(m.from)}`, rec: r, ...m });
      }
      if (fresh || Object.keys(kept).length !== Object.keys(index).length) await store();
      if (!live()) return;
      setPhase('done');
      if (!got.some((g) => sureness(g.cost))) setNote(songs.length || recs.length ? 'Nothing here sounds like that. Try another part of the tune, or hum it a little slower.' : 'There is nothing to look in yet. Record something or draw a melody first.');
    } catch {
      if (!live()) return;
      setPhase('done');
      setNote('Something went wrong while looking. Try once more.');
    }
  };

  const play = async (f: Found) => {
    const was = playing === f.id;
    hush();
    if (was) return;
    setPlaying(f.id);
    if (f.notes) return playPhrase(f.notes, { inst: 'piano', onEnd: () => setPlaying((p) => (p === f.id ? null : p)) });
    try {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      player.replace({ uri: await playableUri(f.rec!.file) });
      await player.seekTo(Math.max(0, f.from - 0.4));
      player.play();
    } catch {
      setPlaying(null);
      toast('Could not play that recording');
    }
  };

  const humming = phase === 'hum';
  const press = () => (humming ? void look() : phase === 'look' || phase === 'open' ? undefined : void listen());
  const next = (f: Found) => found.find((g) => g.id !== f.id)?.cost;
  return (
    <Page title="Hum to find" sub="Hum a bit of a tune. I’ll find the song or recording it’s in." home="/search" testID="hum" backID="hum-back">
      <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.lg }}>
        <View style={{ width: 190, height: 190, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute', width: 132 + loud * 58, height: 132 + loud * 58, borderRadius: 100, backgroundColor: alpha(t.accent, humming ? 0.22 : 0) }} />
          <Pressable
            onPress={press}
            disabled={phase === 'look' || phase === 'open'}
            accessibilityRole="button"
            accessibilityLabel={humming ? 'Stop and look for it' : 'Start humming'}
            testID="hum-go"
            style={{ width: 124, height: 124, borderRadius: 62, backgroundColor: humming ? t.record : t.accent, alignItems: 'center', justifyContent: 'center' }}
          >
            {phase === 'look' || phase === 'open' ? <ActivityIndicator color={t.accentText} size="large" /> : <Icon name={humming ? 'stop' : 'mic'} size={50} color={t.accentText} />}
          </Pressable>
        </View>
        <Text style={{ color: t.text, fontSize: 18, fontWeight: '600', textAlign: 'center' }} accessibilityLiveRegion="polite" testID="hum-say">
          {humming ? `Humming… ${Math.ceil(left)}. Tap when you’re done` : phase === 'look' ? progress : phase === 'open' ? 'One moment' : phase === 'done' ? 'Tap to hum again' : 'Tap, then hum'}
        </Text>
        {phase === 'look' && (
          <Button
            compact
            title="Stop looking"
            onPress={() => {
              run.current++;
              setPhase('done');
            }}
            testID="hum-stop"
          />
        )}
      </View>
      {!!note && (
        <Text style={{ color: t.text, fontSize: 17, lineHeight: 25 }} testID="hum-note">
          {note}
        </Text>
      )}
      {found.map((f, i) => {
        const sure = sureness(f.cost, i ? found[0].cost : next(f)) === 'strong' && i === 0 && phase === 'done';
        return (
          <View key={f.id} style={[cardStyle(t, { padded: true, ...(sure && { accentEdge: t.accent }) }), { gap: space.sm }]} testID={`hum-hit-${i}`}>
            <Row style={{ gap: space.md }}>
              <IconButton icon={playing === f.id ? 'stop' : 'play'} label={playing === f.id ? 'Stop' : `Play ${f.title} from there`} onPress={() => void play(f)} testID={`hum-play-${i}`} />
              <View style={{ flex: 1 }}>
                <Text style={[{ color: t.text }, displayText(t, 21)]} numberOfLines={2}>
                  {f.title}
                </Text>
                <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>{f.where}</Text>
              </View>
              <Text style={{ color: sure ? t.accent : t.textDim, fontSize: font.small + 1, fontWeight: '700' }} testID={`hum-sure-${i}`}>
                {sure ? 'That’s it' : 'Could be'}
              </Text>
            </Row>
            {(f.songId || f.rec) && <Button compact title={f.songId ? 'Open the song' : 'Open the inbox'} onPress={() => (f.songId ? openSong(f.songId) : router.push('/inbox'))} style={{ alignSelf: 'flex-start' }} testID={`hum-open-${i}`} />}
          </View>
        );
      })}
      <Text style={{ color: t.textDim, fontSize: 15, lineHeight: 22, marginTop: space.md }}>
        Any key and any speed will do. It works best on recordings of one voice or one instrument. The first search takes longer, because every recording has to be heard once. It all stays on this device.
      </Text>
    </Page>
  );
}
