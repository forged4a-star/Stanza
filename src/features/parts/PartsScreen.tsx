/**
 * Band parts: pick a chair and see what that person plays in every section, hear it, or play along to the
 * rest of the band. The same page shows a song of yours (with a button to send it) and one somebody sent you.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { Platform, Share, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { hush as quiet, LearnPage, Rich } from '../learn/parts';
import { LessonBlock } from '../learn/LessonBlock';
import { copyWithToast } from '../export/exportActions';
import { loadInstrument } from '../../audio/instruments';
import { playPhrase, wake } from '../../audio/live';
import { hasBank, isSampled } from '../../core/audio/samples';
import { partsLink } from '../../core/parts/link';
import { hasChords, keyLine, partFor, type Chair, type PartSection, type PartsSong } from '../../core/parts/parts';
import type { Phrase } from '../../core/studio/phrase';
import { PLAYS } from '../../core/studio/plays';
import { useSettings } from '../../store/settings';
import { Button, Chip, Empty, Row, Segmented, ToggleRow, cardStyle } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';

/** "the drum part" */
const nameOf = (c: Chair) => ({ sfx: 'SFX', drums: 'drum', vocals: 'vocal' } as Partial<Record<Chair, string>>)[c] ?? c;
const BIG = { low: 'Quiet', mid: 'Medium', high: 'Big' };
const COUNT = 4;

export function PartsScreen({ ps, start, songId }: { ps: PartsSong; start: Chair | null; /** set when it is one of your own songs */ songId?: string }) {
  const t = useTheme();
  const mine = useSettings((s) => s.plays);
  const [chair, setChair] = useState<Chair>(start ?? ((mine && mine !== 'together' ? mine : 'lead') as Chair));
  const [words, setWords] = useState(true);
  const [speed, setSpeed] = useState<'60' | '80' | '100'>('100');
  const [on, setOn] = useState<string | null>(null);
  const turn = useRef(0);
  const part = useMemo(() => partFor(ps, chair), [ps, chair]);
  const ready = hasChords(ps.song);
  const rate = Number(speed) / 100;

  const stop = useCallback(() => {
    turn.current++;
    quiet();
    setOn(null);
  }, []);
  useFocusEffect(useCallback(() => stop, [stop]));

  const play = async (id: string, p: Phrase, times: number) => {
    if (on === id) return stop();
    stop();
    const my = turn.current;
    wake();
    setOn(id);
    const need = [...new Set(p.flatMap((e) => (e.as && isSampled(e.as) && !hasBank(e.as) ? [e.as] : [])))];
    await Promise.all(need.map((x) => loadInstrument(x)));
    if (my !== turn.current) return;
    const beat = 60 / ps.song.bpm;
    const bar = (ps.song.timeSig[0] * 4) / ps.song.timeSig[1];
    const long = Math.max(...p.map((e) => (Math.floor(e.t / (beat * bar) + 1e-6) + 1) * beat * bar));
    const count: Phrase = Array.from({ length: COUNT }, (_, i) => ({ t: (i * beat) / rate, drum: i ? 'tick' : 'tick1', vel: 0.8 }));
    const all = Array.from({ length: times }, (_, k) => p.map((e) => ({ ...e, t: (COUNT * beat + k * long + e.t) / rate, ...(e.dur && { dur: e.dur / rate }) }))).flat();
    playPhrase([...count, ...all], { onEnd: () => my === turn.current && setOn(null) });
  };

  const send = async (to: Chair | null) => {
    const url = partsLink(ps, { chair: to, words });
    const title = ps.song.title || 'Untitled';
    const text = `${title}: ${to ? `your ${nameOf(to)} part` : 'everyone’s parts'}. Tap to see it and play along: ${url}`;
    if (Platform.OS !== 'web') {
      try {
        await Share.share({ message: text });
        return;
      } catch {
        // no share sheet: the clipboard still works
      }
    }
    await copyWithToast(text, 'Link copied');
  };

  return (
    <LearnPage title="Band parts" testID="parts" home={songId ? `/song/${songId}` : '/'}>
      <View style={{ gap: 2 }}>
        <Text style={[{ color: t.text }, displayText(t, 32)]} accessibilityRole="header" testID="parts-title">
          {ps.song.title || 'Untitled'}
        </Text>
        <Text style={{ color: t.textDim, fontSize: font.body }}>{keyLine(ps)}</Text>
      </View>
      {!ready ? (
        <Empty icon="musical-notes-outline" title="This song has no chords yet" hint="The parts are worked out from the chords. Add them on the Chords page and come back." />
      ) : (
        <>
          <Row style={{ flexWrap: 'wrap', gap: space.sm }}>
            {PLAYS.map(([id, label]) => (
              <Chip key={id} label={label} selected={chair === id} onPress={() => (stop(), setChair(id as Chair))} testID={`chair-${id}`} />
            ))}
          </Row>
          {!!songId && (
            <View style={[cardStyle(t, { padded: true }), { gap: space.md }]}>
              <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 23 }}>They get a link that opens this page on any phone. No app and no account.</Text>
              <Row style={{ flexWrap: 'wrap', gap: space.sm }}>
                <Button icon="send-outline" title={`Send the ${nameOf(chair)} part`} kind="primary" onPress={() => void send(chair)} testID="parts-send" />
                <Button title="Send all of them" onPress={() => void send(null)} testID="parts-send-all" />
              </Row>
              <ToggleRow flush label="Include the words" hint={words ? undefined : 'They get chords and parts, no lyrics.'} value={words} onChange={setWords} testID="parts-words" />
            </View>
          )}
          <View style={{ gap: space.md }}>
            {part.intro.map((b, i) => (
              <LessonBlock key={`${chair}-${i}`} b={b} id={`intro-${i}`} onMiss={() => {}} onSee={() => {}} />
            ))}
          </View>
          <View style={{ gap: space.xs }}>
            <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>Speed to practise at</Text>
            <Segmented value={speed} onChange={(v) => (stop(), setSpeed(v))} options={[{ value: '60', label: 'Slow' }, { value: '80', label: 'Nearly' }, { value: '100', label: 'Full speed' }]} testID="parts-speed" />
          </View>
          {part.sections.map((s, i) => (
            <Section key={`${chair}-${i}`} s={s} i={i} chair={chair} on={on} play={play} />
          ))}
          <Rich html={`Stanza worked these out from the chords${ps.song.sections.some((s) => s.melody.length) ? ', the tune' : ''} and how big each part is. Take them as a starting point and change what you like.`} style={{ color: t.textDim, fontSize: 15, lineHeight: 22 }} />
          {!songId && <Button title="What is Stanza?" onPress={() => router.replace('/')} style={{ alignSelf: 'flex-start' }} testID="parts-stanza" />}
        </>
      )}
    </LearnPage>
  );
}

function Section({ s, i, chair, on, play }: { s: PartSection; i: number; chair: Chair; on: string | null; play: (id: string, p: Phrase, times: number) => void }) {
  const t = useTheme();
  const Play = ({ id, label, p, times }: { id: string; label: string; p: Phrase; times: number }) => (
    <Button icon={on === id ? 'stop' : 'play'} title={on === id ? 'Stop' : label} kind={on === id ? 'primary' : 'plain'} compact onPress={() => play(id, p, times)} testID={id} />
  );
  return (
    <View style={{ gap: space.md, marginTop: space.xl }} testID={`part-${i}`}>
      <View>
        <Text style={[{ color: t.text }, displayText(t, 25)]} accessibilityRole="header">
          {s.name}
        </Text>
        <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>
          {[s.bars && `${s.bars} bar${s.bars === 1 ? '' : 's'}`, s.times > 1 && `played ${s.times} times`, BIG[s.energy]].filter(Boolean).join(' · ')}
        </Text>
      </View>
      {s.blocks.map((b, k) => (
        <LessonBlock key={k} b={b} id={`${i}-${k}`} onMiss={() => {}} onSee={() => {}} />
      ))}
      {s.full.length > 0 && (
        <Row style={{ flexWrap: 'wrap', gap: space.sm }}>
          <Play id={`without-${i}`} label={chair === 'vocals' ? 'Sing with the band' : 'Play along with the band'} p={s.without} times={chair === 'vocals' ? 1 : 4} />
          <Play id={`full-${i}`} label="Hear everyone" p={s.full} times={1} />
        </Row>
      )}
    </View>
  );
}
