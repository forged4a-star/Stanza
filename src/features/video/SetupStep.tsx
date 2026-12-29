/** Step 1 of a lyric video: which part of the song, which sound, which stretch of it. Then time the lyrics. */
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { sectionDisplayNames, type Recording } from '../../core/model';
import { consecutive } from '../../core/video/lyrics';
import { MAX_SECONDS } from '../../core/video/types';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { useVideo } from '../../store/video';
import { toast } from '../../ui/Dialogs';
import { alpha } from '../../ui/color';
import { Button, Chip, Icon, Row, SectionTitle } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { pickSoundFile } from '../../video/media';
import { Waveform } from './Waveform';

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function SetupStep({ onTimed }: { onTimed: () => void }) {
  const t = useTheme();
  const { project, doc, status, update, timeLyrics } = useVideo();
  const [takes, setTakes] = useState<Recording[]>([]);
  const [soundLength, setSoundLength] = useState<number>(0);
  useEffect(() => {
    if (project) void getDb().then((db) => repo.listRecordings(db, project.songId)).then(setTakes);
  }, [project?.songId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!project?.sound) return;
    const take = takes.find((r) => r.id === project.sound!.recordingId);
    if (take) setSoundLength(take.durationMs / 1000);
    else if (project.sound.kind === 'file') setSoundLength((l) => Math.max(l, project.sound!.end));
  }, [project?.sound, takes]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!project || !doc) return null;
  const names = sectionDisplayNames(doc.sections);
  const ok = consecutive(doc, project.sectionIds);
  const length = project.sound ? project.sound.end - project.sound.start : 0;
  const tooLong = length > MAX_SECONDS;
  const ready = ok && !!project.sound && length >= 0.5 && !tooLong && status !== 'timing';

  const toggle = (id: string) => {
    const has = project.sectionIds.includes(id);
    update({ sectionIds: has ? project.sectionIds.filter((x) => x !== id) : [...project.sectionIds, id] });
  };
  const useTake = (r: Recording) => {
    const d = r.durationMs / 1000;
    setSoundLength(d);
    update({ sound: { kind: 'take', recordingId: r.id, file: r.file, start: 0, end: Math.min(d, MAX_SECONDS) } });
  };
  const importSound = async () => {
    try {
      const s = await pickSoundFile();
      if (!s) return;
      setSoundLength(s.duration);
      update({ sound: { kind: 'file', file: s.file, start: 0, end: Math.min(s.duration, MAX_SECONDS) } });
    } catch {
      toast('Could not read that audio file');
    }
  };
  const run = async () => {
    try {
      await timeLyrics();
      onTimed();
    } catch (e) {
      console.warn(e);
      toast('Could not read the sound to time the lyrics');
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.sm, paddingBottom: 120 }} testID="video-setup">
      <Text style={{ color: t.textDim, fontSize: font.small }}>Pick the part of the song and a take of you singing it. Stanza listens and puts each word where you sing it; you can fix any of them after.</Text>
      <SectionTitle>Which part</SectionTitle>
      <Row style={{ flexWrap: 'wrap' }}>
        {doc.sections.map((s, i) => (
          <Chip key={s.id} label={names[i]} selected={project.sectionIds.includes(s.id)} onPress={() => toggle(s.id)} testID={`video-section-${i}`} />
        ))}
      </Row>
      {!ok && project.sectionIds.length > 0 && <Text style={{ color: t.warn, fontSize: font.small }}>Pick sections that follow each other</Text>}
      {project.sectionIds.length === 0 && <Text style={{ color: t.textDim, fontSize: font.small }}>Pick at least one section</Text>}

      <SectionTitle>Which sound</SectionTitle>
      {takes.length === 0 && <Text style={{ color: t.textDim, fontSize: font.small }}>No takes in this song yet. Record one, or import an audio file.</Text>}
      {takes.map((r, i) => {
        const on = project.sound?.recordingId === r.id;
        return (
          <Pressable
            key={r.id}
            onPress={() => useTake(r)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: t.r.md, borderWidth: 1, borderColor: on ? t.accent : t.border, backgroundColor: on ? alpha(t.accent, 0.1) : 'transparent' }}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            testID={`sound-take-${i}`}
          >
            <Icon name={on ? 'radio-button-on' : 'radio-button-off'} size={18} color={on ? t.accent : t.textDim} />
            <Text style={{ flex: 1, color: t.text, fontSize: font.body }} numberOfLines={1}>
              {r.title}
            </Text>
            <Text style={{ color: t.textDim, fontSize: font.small }}>{clock(r.durationMs / 1000)}</Text>
          </Pressable>
        );
      })}
      <Button icon="musical-note-outline" title={project.sound?.kind === 'file' ? 'Imported audio (tap to change)' : 'Import an audio file'} onPress={() => void importSound()} testID="sound-import" />

      {project.sound && (
        <>
          <SectionTitle>Which stretch</SectionTitle>
          <Waveform
            file={project.sound.file}
            duration={Math.max(soundLength, project.sound.end)}
            start={project.sound.start}
            end={project.sound.end}
            onChange={(start, end) => update({ sound: { ...project.sound!, start: Math.round(start * 100) / 100, end: Math.round(end * 100) / 100 } })}
            testID="sound-trim"
          />
          <Text style={{ color: tooLong ? t.warn : t.textDim, fontSize: font.small }} testID="sound-range">
            {`${clock(project.sound.start)} – ${clock(project.sound.end)} (${length.toFixed(1)} s)`}
            {tooLong ? '  Pick up to 90 seconds' : ''}
          </Text>
        </>
      )}

      <View style={{ marginTop: space.lg }}>
        {status === 'timing' ? (
          <Row style={{ justifyContent: 'center' }}>
            <ActivityIndicator color={t.accent} />
            <Text style={{ color: t.text }}>Listening to your take…</Text>
          </Row>
        ) : (
          <Button kind="primary" icon="pulse" title="Time my lyrics" onPress={() => void run()} disabled={!ready} testID="time-lyrics" />
        )}
      </View>
    </ScrollView>
  );
}
