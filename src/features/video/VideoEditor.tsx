/**
 * The lyric video editor: preview on top, play controls and background
 * choice, any lines that still need timing, then the timeline. The sound
 * plays through the audio player, and its position is the clock everything
 * else follows.
 */
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { playableUri } from '../../audio/storage';
import type { Background } from '../../core/video/types';
import { useVideo } from '../../store/video';
import { alpha } from '../../ui/color';
import { Button, Chip, Icon, IconButton, Row } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { ClipsPanel } from './ClipsPanel';
import { ExportSheet } from './ExportSheet';
import { LineSheet } from './LineSheet';
import { LookPanel, type LookMode } from './LookPanel';
import { Preview } from './Preview';
import { clock } from './SetupStep';
import { Timeline } from './Timeline';
import { WordSheet } from './WordSheet';

const BACKGROUNDS: { id: Background; label: string }[] = [
  { id: 'clips', label: 'Clips' },
  { id: 'green', label: 'Green' },
  { id: 'black', label: 'Black' },
  { id: 'transparent', label: 'Clear' },
];

export function VideoEditor() {
  const t = useTheme();
  const { width: winW, height: winH } = useWindowDimensions();
  const { project, lines, plan, planError, update } = useVideo();
  const player = useAudioPlayer(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [word, setWord] = useState<{ lineId: string; word: number } | null>(null);
  const [line, setLine] = useState<string | null>(null);
  const [look, setLook] = useState<LookMode | null>(null);
  const [clipsOpen, setClipsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const raf = useRef(0);
  const sound = project?.sound ?? null;
  const duration = sound ? sound.end - sound.start : 0;

  // load the sound
  useEffect(() => {
    if (!sound) return;
    let dead = false;
    void (async () => {
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      const uri = await playableUri(sound.file);
      if (!dead) player.replace({ uri });
    })();
    return () => {
      dead = true;
    };
  }, [sound?.file]); // eslint-disable-line react-hooks/exhaustive-deps

  // the clock: follow the audio player while playing
  useEffect(() => {
    if (!playing || !sound) return;
    const tick = () => {
      const now = player.currentTime - sound.start;
      if (now >= duration - 0.02) {
        player.pause();
        setPlaying(false);
        setTime(duration);
        return;
      }
      setTime(Math.max(0, now));
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, sound?.start, duration]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => void player.pause(), []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!project) return null;

  const play = async () => {
    if (!sound) return;
    if (playing) {
      player.pause();
      setPlaying(false);
      return;
    }
    const from = time >= duration - 0.05 ? 0 : time;
    await player.seekTo(sound.start + from);
    player.play();
    setTime(from);
    setPlaying(true);
  };
  const seek = (s: number) => {
    if (!Number.isFinite(s)) return;
    const v = Math.max(0, Math.min(duration, s));
    setTime(v);
    if (sound) void player.seekTo(sound.start + v);
  };
  const placeByHand = (lineId: string) => {
    const l = lines.find((x) => x.lineId === lineId);
    if (!l) return;
    const start = Math.min(time, Math.max(0, duration - l.words.length * 0.4));
    const timings = l.words.map((_, i) => ({ lineId, word: i, start: Math.round((start + i * 0.4) * 1000) / 1000, end: Math.round((start + (i + 1) * 0.4) * 1000) / 1000 }));
    update({ timings: [...project.timings.filter((x) => x.lineId !== lineId), ...timings], lines: project.lines.map((x) => (x.lineId === lineId ? { ...x, untimed: undefined } : x)) });
  };

  const previewW = Math.min(winW - space.lg * 2, (winH * 0.42 * 1080) / 1920);
  const untimed = lines.map((l, i) => ({ l, i })).filter(({ l }) => project.lines.find((x) => x.lineId === l.lineId)?.untimed);

  return (
    <ScrollView contentContainerStyle={{ paddingVertical: space.sm, gap: space.sm, paddingBottom: 140 }} testID="video-editor">
      <Preview plan={plan} time={time} playing={playing} width={previewW} solid={plan?.solid ?? '#111111'} clips={project.clips} />
      {planError === 'too-long' && <Text style={{ color: t.warn, textAlign: 'center' }}>Pick up to 90 seconds (Part and sound).</Text>}

      <Row style={{ justifyContent: 'center', gap: space.md }}>
        <IconButton icon="play-skip-back" label="Back to the start" onPress={() => seek(0)} />
        <View style={{ borderRadius: 30, backgroundColor: t.accent }}>
          <IconButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} color={t.accentText} onPress={() => void play()} testID="preview-play" />
        </View>
        <Text style={{ color: t.textDim, fontSize: font.small, minWidth: 90 }} testID="preview-time">{`${clock(time)} / ${clock(duration)}`}</Text>
      </Row>

      <View style={{ paddingHorizontal: space.lg, gap: space.xs }}>
        <Row style={{ flexWrap: 'wrap' }}>
          {BACKGROUNDS.map((b) => (
            <Chip key={b.id} label={b.label} selected={project.background === b.id} onPress={() => update({ background: b.id })} testID={`bg-${b.id}`} />
          ))}
        </Row>
        <Row style={{ flexWrap: 'wrap' }}>
          <Button compact icon="text" title="Look" onPress={() => setLook({ kind: 'base' })} testID="open-look" />
          <Button compact icon="film-outline" title={`Clips (${project.clips.length})`} onPress={() => setClipsOpen(true)} testID="open-clips" />
          <Button compact icon="remove" title="" onPress={() => setZoom((z) => Math.max(0.25, z / 1.5))} testID="zoom-out" />
          <Button compact icon="add" title="" onPress={() => setZoom((z) => Math.min(4, z * 1.5))} testID="zoom-in" />
          <Button compact kind="primary" icon="share-outline" title="Export" onPress={() => (player.pause(), setPlaying(false), setExportOpen(true))} testID="open-export" />
        </Row>
      </View>

      {untimed.length > 0 && (
        <View style={{ marginHorizontal: space.lg, padding: space.md, borderRadius: t.r.md, backgroundColor: alpha(t.warn, 0.12), gap: 4 }}>
          <Text style={{ color: t.text, fontWeight: '700' }}>We couldn't hear these lines</Text>
          {untimed.map(({ l, i }) => (
            <Row key={l.lineId}>
              <Icon name="alert-circle-outline" size={16} color={t.warn} />
              <Text style={{ flex: 1, color: t.text, fontSize: font.small + 1 }} numberOfLines={1} testID={`line-untimed-${i}`}>
                {l.text}
              </Text>
              <Button compact title="Place by hand" onPress={() => placeByHand(l.lineId)} testID={`place-${i}`} />
            </Row>
          ))}
          <Text style={{ color: t.textDim, fontSize: font.small }}>Place by hand puts the line at the playhead; then drag the words into place.</Text>
        </View>
      )}

      <View style={{ paddingLeft: space.sm }}>
        <Timeline
          project={project}
          lines={lines}
          duration={duration}
          time={time}
          zoom={zoom}
          onSeek={seek}
          onTimings={(timings) => update({ timings })}
          onWord={(lineId, w) => setWord({ lineId, word: w })}
          onLine={setLine}
          onShiftAt={(at) => setLook({ kind: 'new', at })}
          onShift={(index) => setLook({ kind: 'edit', index })}
          onClips={() => setClipsOpen(true)}
        />
      </View>
      <Text style={{ color: t.textFaint, fontSize: font.small, paddingHorizontal: space.lg }}>Drag a word to move it, drag its right edge to stretch it, tap it for an accent. Tap a line's energy bar for its intensity.</Text>

      <WordSheet target={word} onClose={() => setWord(null)} onShow={(s) => (player.pause(), setPlaying(false), seek(Math.ceil(s * 30 - 1e-6) / 30 + 0.001))} />
      <LineSheet lineId={line} onClose={() => setLine(null)} />
      <LookPanel mode={look} onClose={() => setLook(null)} />
      <ClipsPanel visible={clipsOpen} onClose={() => setClipsOpen(false)} />
      <ExportSheet visible={exportOpen} onClose={() => setExportOpen(false)} />
    </ScrollView>
  );
}
