/**
 * Lyric Card Studio: the card on top, five panels below (looks, words,
 * colours, extras, credits). Everything is undoable and saved with the song.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layoutCard } from '../../core/cards/layout';
import { buildScene } from '../../core/cards/scene';
import { SHAPE_HEIGHT } from '../../core/cards/spec';
import { ColoursPanel } from '../../features/cards/studio/ColoursPanel';
import { CreditsPanel } from '../../features/cards/studio/CreditsPanel';
import { ExportSheet } from '../../features/cards/studio/ExportSheet';
import { ExtrasPanel } from '../../features/cards/studio/ExtrasPanel';
import { PresetsPanel } from '../../features/cards/studio/PresetsPanel';
import { TextPanel } from '../../features/cards/studio/TextPanel';
import { SceneSvg } from '../../features/cards/SceneSvg';
import { enableRealMeasuring } from '../../features/cards/measure';
import { openSong } from '../../features/nav/openSong';
import { useCardStudio } from '../../store/cardStudio';
import { toast } from '../../ui/Dialogs';
import { Button, IconButton, Row, pageStyle } from '../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';

enableRealMeasuring();

type Panel = 'presets' | 'text' | 'colours' | 'extras' | 'credits';
const PANELS: { id: Panel; label: string }[] = [
  { id: 'presets', label: 'Presets' },
  { id: 'text', label: 'Text' },
  { id: 'colours', label: 'Colours' },
  { id: 'extras', label: 'Extras' },
  { id: 'credits', label: 'Credits' },
];

export default function CardStudioPage() {
  const { songId, section } = useLocalSearchParams<{ songId: string; section?: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const status = useCardStudio((s) => s.status);
  const spec = useCardStudio((s) => s.spec);
  const content = useCardStudio((s) => s.content);
  const canUndo = useCardStudio((s) => s.history.length > 0);
  const canRedo = useCardStudio((s) => s.future.length > 0);
  const [panel, setPanel] = useState<Panel>('presets');
  const [exporting, setExporting] = useState(false);
  const ref = useRef<unknown>(null);

  useEffect(() => {
    useCardStudio
      .getState()
      .load(songId!, { sectionId: section })
      .catch(() => {
        toast('That song is gone');
        router.back();
      });
  }, [songId, section]);

  const layout = useMemo(() => layoutCard(spec, content), [spec, content]);
  const ops = useMemo(() => buildScene(spec, content, layout, { photoUri: spec.background.photo }), [spec, content, layout]);
  const H = SHAPE_HEIGHT[spec.canvas.shape];
  const boxW = Math.min(width, 720) - space.lg * 2;
  const boxH = Math.max(180, height * 0.36);
  const scale = Math.min(boxW / 1080, boxH / H);

  const leave = async () => {
    await useCardStudio.getState().save();
    useCardStudio.getState().close();
    if (router.canGoBack()) router.back();
    else if (songId) openSong(songId);
  };

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="card-studio">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back to the song" onPress={() => void leave()} testID="card-back" />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, font.title)]} numberOfLines={1} accessibilityRole="header">
          Lyric card
        </Text>
        <IconButton icon="arrow-undo" label="Undo" disabled={!canUndo} onPress={() => useCardStudio.getState().undo()} testID="undo" />
        <IconButton icon="arrow-redo" label="Redo" disabled={!canRedo} onPress={() => useCardStudio.getState().redo()} testID="redo" />
        <Button compact kind="primary" icon="download-outline" title="Save" disabled={status !== 'ready'} onPress={() => setExporting(true)} testID="open-card-export" />
      </Row>
      {status === 'ready' && (
        <>
          <View style={{ alignItems: 'center', paddingVertical: space.sm }}>
            {content.lineIds.length ? (
              <SceneSvg ref={ref} ops={ops} width={1080} height={H} scale={scale} testID="card-preview" />
            ) : (
              <Text style={{ color: t.textDim, padding: space.xl }}>Write some lines in the song first, then make a card from them.</Text>
            )}
            {layout.truncated && (
              <Text style={{ color: t.textDim, fontSize: font.small, marginTop: space.xs, textAlign: 'center' }} testID="card-truncated">
                Too many lines for one card at a readable size: the end is cut. Save as a carousel, or pick fewer lines.
              </Text>
            )}
          </View>
          <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: t.border, paddingHorizontal: space.sm }} accessibilityRole="tablist">
            {PANELS.map((p) => {
              const on = p.id === panel;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => setPanel(p.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  aria-selected={on}
                  accessibilityLabel={p.label}
                  testID={`tab-${p.id}`}
                  style={{ flex: 1, alignItems: 'center', paddingVertical: space.sm, borderBottomWidth: 3, borderBottomColor: on ? t.accent : 'transparent' }}
                >
                  <Text style={{ color: on ? t.text : t.textDim, fontWeight: on ? '700' : '500', fontSize: font.small + 1 }} numberOfLines={1}>
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flex: 1, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
            {panel === 'presets' && <PresetsPanel />}
            {panel === 'text' && <TextPanel />}
            {panel === 'colours' && <ColoursPanel />}
            {panel === 'extras' && <ExtrasPanel />}
            {panel === 'credits' && <CreditsPanel />}
          </View>
          <ExportSheet visible={exporting} onClose={() => setExporting(false)} />
        </>
      )}
    </View>
  );
}
