/** Export: the finished video, or the lyrics alone as an overlay for CapCut. */
import { useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { buildPlan } from '../../core/video/plan';
import type { Background } from '../../core/video/types';
import { shareFile } from '../../platform/share';
import { useVideo } from '../../store/video';
import { BottomSheet } from '../../ui/BottomSheet';
import { toast } from '../../ui/Dialogs';
import { alpha } from '../../ui/color';
import { Button, SectionTitle } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { canExport, exportVideo, type ExportResult } from '../../video/exporter';
import { clipExists } from '../../video/media';
import { saveToGallery, savesToGallery, shareVideo } from '../../video/save';

const PLAN_ERRORS = { 'too-long': 'Pick up to 90 seconds first (Part and sound).', 'no-sound': 'Pick a sound first.', 'nothing-timed': 'Time your lyrics first.' };

export function ExportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const { project, lines, doc } = useVideo();
  const [busy, setBusy] = useState<Background | null>(null);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState<ExportResult | null>(null);
  const abort = useRef<AbortController | null>(null);
  if (!project) return null;

  const run = async (bg: Background) => {
    // clips whose files are gone are left out (their time goes to the neighbours) and listed afterwards
    const missing: string[] = [];
    const clips = await Promise.all(
      project.clips.map(async (c) => {
        const ok = await clipExists(c.file).catch(() => false);
        if (!ok) missing.push(c.file);
        return ok ? { ...c, missing: undefined } : { ...c, missing: true };
      })
    );
    const plan = buildPlan({ ...project, clips, background: bg }, lines);
    if ('error' in plan) return toast(PLAN_ERRORS[plan.error]);
    setBusy(bg);
    setDone(null);
    setProgress(0);
    abort.current = new AbortController();
    try {
      const name = `${doc?.song.title.trim() || 'Untitled'} - ${project.title}`;
      const r = await exportVideo(plan, setProgress, abort.current.signal, name);
      r.skipped = [...new Set([...missing, ...r.skipped])];
      setDone(r);
      if (Platform.OS === 'web' && r.bytes) await shareFile(r.name, r.mime, r.bytes);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast(String((e as Error).message || e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={() => (abort.current?.abort(), onClose())} title="Export" height={0.72} testID="export-sheet">
      <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
        <SectionTitle>Ready to post</SectionTitle>
        <Button kind="primary" icon="film" title={project.background === 'clips' ? 'Video with your clips' : 'Video'} onPress={() => void run(project.background)} disabled={!!busy} testID="export-video" />
        <Text style={{ color: t.textDim, fontSize: font.small }}>Vertical 1080×1920, ready for Reels.</Text>
        <SectionTitle>Lyrics only, for CapCut</SectionTitle>
        <Button icon="color-filter-outline" title="Green screen" onPress={() => void run('green')} disabled={!!busy} testID="export-green" />
        <Button icon="contrast-outline" title="Black (Screen blend)" onPress={() => void run('black')} disabled={!!busy} testID="export-black" />
        {canExport('transparent') && <Button icon="layers-outline" title="Transparent (PC only)" onPress={() => void run('transparent')} disabled={!!busy} testID="export-transparent" />}
        <Text style={{ color: t.textDim, fontSize: font.small }}>In CapCut: green screen goes under Chroma key; black goes under Blend → Screen.</Text>

        {busy && (
          <View style={{ gap: 6, marginTop: space.sm }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: t.surface2, overflow: 'hidden' }}>
              <View style={{ width: `${Math.round(progress * 100)}%`, height: 8, backgroundColor: t.accent }} />
            </View>
            <Text style={{ color: t.textDim, fontSize: font.small }} testID="export-progress">{`Making your video… ${Math.round(progress * 100)}%`}</Text>
            <Button compact title="Cancel" onPress={() => abort.current?.abort()} testID="export-cancel" />
          </View>
        )}
        {done && (
          <View style={{ gap: space.xs, marginTop: space.sm, padding: space.md, borderRadius: t.r.md, backgroundColor: alpha(t.ok, 0.12) }} testID="export-done">
            <Text style={{ color: t.text, fontWeight: '700' }}>{Platform.OS === 'web' ? `Downloaded: ${done.name}` : 'Your video is ready'}</Text>
            {done.skipped.length > 0 && <Text style={{ color: t.warn, fontSize: font.small }}>{`Skipped ${done.skipped.length} clip${done.skipped.length === 1 ? '' : 's'} that couldn't be read`}</Text>}
            {savesToGallery && (
              <Button
                kind="primary"
                icon="download-outline"
                title="Save to gallery"
                onPress={async () => toast((await saveToGallery(done.uri)) ? 'Saved to your gallery' : 'Stanza needs permission to save to your gallery')}
                testID="export-save"
              />
            )}
            {savesToGallery && <Button icon="share-outline" title="Share" onPress={() => void shareVideo(done.uri, done.mime)} testID="export-share" />}
          </View>
        )}
      </View>
    </BottomSheet>
  );
}
