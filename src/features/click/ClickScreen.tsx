/**
 * The vanishing click: two bars of click, then silence while you keep playing. The click comes back, and the page
 * says how far you had drifted. Hold it and the silence doubles, up to sixteen bars.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { drumAt, liveNow, stopPhrase, wake } from '../../audio/live';
import { stopTransport } from '../../audio/engine';
import { startMic } from '../../audio/mic';
import { advice, beatsIn, best, CLICK_BARS, Hits, judge, LONGEST, nextSilence, say, type Round, type Stage } from '../../core/click/vanish';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { toast } from '../../ui/Dialogs';
import { alpha } from '../../ui/color';
import { Button, cardStyle, Icon, Row, Segmented } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { LearnPage } from '../learn/parts';

type How = 'tap' | 'mic';
interface Saved {
  bars: number;
  bpm: number;
}
const KEY = 'vanishingClick';
const AHEAD = 0.2;
const bars = (n: number) => `${n} bar${n === 1 ? '' : 's'}`;

interface Run {
  stages: Stage[];
  rounds: Round[];
  hits: number[];
  /** when the first click is, on the sound clock and on the page's */
  t0: number;
  p0: number;
  /** next beat to give a click */
  beat: number;
  timer: ReturnType<typeof setInterval>;
}

export function ClickScreen() {
  const t = useTheme();
  const [how, setHow] = useState<How>('tap');
  const [bpm, setBpm] = useState(90);
  const [beats, setBeats] = useState<'3' | '4'>('4');
  const [state, setState] = useState<'ready' | 'on' | 'done'>('ready');
  const [view, setView] = useState<{ quiet: boolean; beat: number; silent: number }>({ quiet: false, beat: 0, silent: 1 });
  const [rounds, setRounds] = useState<Round[]>([]);
  const [hit, setHit] = useState(false);
  const [record, setRecord] = useState<Saved | null>(null);
  const run = useRef<Run | null>(null);
  const mic = useRef<(() => void) | null>(null);
  const flash = useRef<ReturnType<typeof setTimeout> | null>(null);
  const turn = useRef(0);
  const per = Number(beats);

  useEffect(() => {
    void (async () => setRecord(await repo.getSetting<Saved | null>(await getDb(), KEY, null)))();
  }, []);

  const halt = useCallback(() => {
    turn.current++;
    if (run.current) clearInterval(run.current.timer);
    run.current = null;
    mic.current?.();
    mic.current = null;
  }, []);
  const stop = useCallback(() => {
    const had = run.current?.rounds.length;
    halt();
    setState(had ? 'done' : 'ready');
  }, [halt]);
  useFocusEffect(useCallback(() => stop, [stop]));

  // the screen stays on while the hands are busy
  useEffect(() => {
    if (state !== 'on') return;
    let off: (() => void) | null = null;
    let gone = false;
    void import('expo-keep-awake').then(async (m) => {
      await m.activateKeepAwakeAsync('click').catch(() => {});
      off = () => void m.deactivateKeepAwake('click').catch(() => {});
      if (gone) off();
    }, () => {});
    return () => {
      gone = true;
      off?.();
    };
  }, [state]);

  const show = () => {
    setHit(true);
    if (flash.current) clearTimeout(flash.current);
    flash.current = setTimeout(() => setHit(false), 90);
  };

  const finish = async (r: Run) => {
    halt();
    setState('done');
    const got = best(r.rounds);
    if (got && (!record || got > record.bars)) {
      const now = { bars: got, bpm };
      setRecord(now);
      await repo.setSetting(await getDb(), KEY, now);
    }
  };

  const tick = () => {
    const r = run.current;
    if (!r) return;
    const spb = 60 / bpm;
    const at = liveNow() - r.t0;
    const s = r.stages[r.stages.length - 1];
    const quiet = s.from + CLICK_BARS * per;
    const end = s.from + beatsIn(s, per);
    // clicks for this round, and the ones that end its silence
    while (r.beat * spb < at + AHEAD) {
      if (r.beat < quiet || r.beat >= end) drumAt((r.beat - s.from) % per ? 'tick' : 'tick1', r.t0 + r.beat * spb, (r.beat - s.from) % per ? 0.7 : 1);
      r.beat++;
    }
    const now = at / spb;
    const b = Math.max(0, Math.floor(now));
    // no counting on the screen during the silence: that would be a click for the eyes
    setView((v) => {
      const q = b >= quiet && b < end;
      const n = { quiet: q, beat: q ? -1 : (b - s.from) % per, silent: s.silent };
      return v.quiet === n.quiet && v.beat === n.beat && v.silent === n.silent ? v : n;
    });
    // half a beat after the click is back, the last hit has been heard
    if (now < end + 0.5) return;
    r.rounds.push(judge(r.hits, r.stages, r.stages.length - 1, { bpm, beats: per, half: how === 'mic' }));
    setRounds([...r.rounds]);
    const next = nextSilence(r.rounds);
    if (next === null) return void finish(r);
    r.stages.push({ from: end, silent: next });
  };

  const start = async () => {
    halt();
    const my = turn.current;
    stopTransport();
    stopPhrase();
    wake();
    setRounds([]);
    const r: Run = { stages: [{ from: 0, silent: 1 }], rounds: [], hits: [], t0: 0, p0: 0, beat: 0, timer: 0 as never };
    if (how === 'mic') {
      let ears: Hits | null = null;
      let base = 0;
      let heard = 0;
      try {
        const close = await startMic((x, sr) => {
          if (my !== turn.current || !r.p0) return;
          const now = performance.now() / 1000 - r.p0;
          // sound that went missing on the way would shift everything after it
          if (!ears || Math.abs(now - (base + heard + x.length / sr)) > 0.3) {
            ears = new Hits(sr);
            base = now - x.length / sr;
            heard = 0;
          }
          const got = ears.push(x);
          heard += x.length / sr;
          if (!got.length) return;
          r.hits.push(...got.map((h) => base + h));
          show();
        });
        if (my !== turn.current) return close();
        mic.current = close;
      } catch (e) {
        return toast(e instanceof Error && e.message ? e.message : 'The microphone is not available');
      }
    }
    r.t0 = liveNow() + 0.6;
    r.p0 = performance.now() / 1000 + 0.6;
    r.timer = setInterval(tickNow, 25);
    run.current = r;
    setView({ quiet: false, beat: 0, silent: 1 });
    setState('on');
  };
  const latest = useRef(tick);
  latest.current = tick;
  const tickNow = () => latest.current();

  const tap = () => {
    const r = run.current;
    if (!r || how !== 'tap') return;
    r.hits.push(performance.now() / 1000 - r.p0);
    show();
  };

  const change = (by: number) => setBpm((b) => Math.max(40, Math.min(220, b + by)));
  const on = state === 'on';
  const got = best(rounds);
  return (
    <LearnPage title="Vanishing click" testID="click">
      <View style={{ gap: space.xs }}>
        <Text style={[{ color: t.text }, displayText(t, 32)]} accessibilityRole="header">
          {on ? (view.quiet ? 'Keep going' : rounds.length || view.beat >= 0 ? 'With the click' : '') : state === 'done' ? (got ? `You held ${bars(got)}` : 'Not this time') : 'Do you need the click?'}
        </Text>
        <Text style={{ color: t.textDim, fontSize: 17, lineHeight: 25 }} testID="click-say">
          {on
            ? view.quiet
              ? `${bars(view.silent)} on your own.`
              : rounds.length
                ? say(rounds[rounds.length - 1], bpm)
                : `Lock in. Then it goes silent for ${bars(view.silent)}.`
            : state === 'done'
              ? advice(rounds)
              : `Two bars of click, then silence while you keep playing. When it comes back you find out if you were still in time. Hold it and the silence doubles, up to ${LONGEST} bars.`}
        </Text>
      </View>

      {on ? (
        <>
          <View testID="click-dots" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, justifyContent: 'center', minHeight: 34, opacity: view.quiet ? 0.25 : 1 }}>
            {Array.from({ length: per }, (_, i) => (
              <View key={i} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: view.beat === i ? t.accent : t.surface2 }} />
            ))}
          </View>
          {/* the raw touch, not a press: a press waits a moment to see if you meant to scroll, and drops the quickest taps */}
          <View
            onStartShouldSetResponder={() => true}
            onResponderStart={tap}
            onResponderTerminationRequest={() => false}
            accessible
            accessibilityRole="button"
            accessibilityLabel={how === 'tap' ? 'Tap the beat here' : 'Listening to you play'}
            testID="click-pad"
            style={{ height: 260, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: space.sm, backgroundColor: hit ? alpha(t.accent, 0.55) : view.quiet ? alpha(t.accent, 0.18) : t.surface2 }}
          >
            <Icon name={how === 'tap' ? 'hand-left-outline' : 'mic-outline'} size={44} color={t.text} />
            <Text style={{ color: t.text, fontSize: 19, fontWeight: '700' }}>{how === 'tap' ? 'Tap every beat' : hit ? 'I hear you' : 'Play every beat, or eighths'}</Text>
          </View>
          <Button icon="stop" title="Stop" onPress={stop} testID="click-stop" />
        </>
      ) : (
        <>
          <View style={[cardStyle(t, { padded: true }), { gap: space.lg }]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Button title="−5" onPress={() => change(-5)} testID="click-slower" />
              <View style={{ alignItems: 'center' }}>
                <Text style={[{ color: t.text, fontVariant: ['tabular-nums'] }, displayText(t, 40)]} testID="click-bpm">
                  {bpm}
                </Text>
                <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>beats a minute</Text>
              </View>
              <Button title="+5" onPress={() => change(5)} testID="click-faster" />
            </Row>
            <Segmented value={beats} onChange={setBeats} options={[{ value: '4', label: '4 in a bar' }, { value: '3', label: '3 in a bar' }]} testID="click-beats" />
            <Segmented value={how} onChange={setHow} options={[{ value: 'tap', label: 'I tap' }, { value: 'mic', label: 'I play or clap' }]} testID="click-how" />
            {how === 'mic' && <Text style={{ color: t.textDim, fontSize: 15, lineHeight: 22 }}>It listens with the microphone. Muted strings, one chord a beat, a drum or a clap all work.</Text>}
            <Button kind="primary" icon="play" title={state === 'done' ? 'Go again' : 'Start'} onPress={() => void start()} testID="click-start" />
          </View>
          {!!record && (
            <Text style={{ color: t.textDim, fontSize: font.body }} testID="click-best">
              Your longest: {bars(record.bars)} of silence at {record.bpm}.
            </Text>
          )}
        </>
      )}

      {rounds.length > 0 && (
        <View style={{ gap: space.md }} testID="click-rounds">
          {[...rounds].reverse().map((r, i) => (
            <Lane key={rounds.length - i} r={r} bpm={bpm} n={rounds.length - i} />
          ))}
        </View>
      )}
    </LearnPage>
  );
}

/** One silence: early to the left, late to the right, with the part that counts as in time shaded. */
function Lane({ r, bpm, n }: { r: Round; bpm: number; n: number }) {
  const t = useTheme();
  const beat = 60000 / bpm;
  const at = r.drift === null ? null : Math.max(-1, Math.min(1, r.drift / (beat / 2)));
  return (
    <View style={[cardStyle(t, { padded: true }), { gap: space.sm }]} testID={`round-${n}`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ color: t.text, fontSize: 17, fontWeight: '700' }}>{bars(r.silent)} of silence</Text>
        <Icon name={r.held ? 'checkmark-circle' : 'close-circle'} size={22} color={r.held ? t.ok : t.danger} />
      </Row>
      <View style={{ height: 14, justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={{ height: 4, borderRadius: 2, backgroundColor: t.surface2 }} />
        <View style={{ position: 'absolute', left: '40%', right: '40%', height: 10, borderRadius: 5, backgroundColor: alpha(t.ok, 0.35) }} />
        {at !== null && <View style={{ position: 'absolute', left: `${50 + at * 48}%`, marginLeft: -7, width: 14, height: 14, borderRadius: 7, backgroundColor: r.held ? t.ok : t.danger }} />}
      </View>
      <Text style={{ color: t.textDim, fontSize: 15, lineHeight: 22 }}>{say(r, bpm)}</Text>
    </View>
  );
}
