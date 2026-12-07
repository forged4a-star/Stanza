/**
 * Save the card: one picture, or the whole passage as a carousel of cards
 * that each fit at a readable size. Also copies the words as text.
 */
import { createRef, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { layoutCard, paginate } from '../../../core/cards/layout';
import { buildScene } from '../../../core/cards/scene';
import { SHAPE_HEIGHT, SHAPE_NAMES } from '../../../core/cards/spec';
import { safeFileName } from '../../../core/export/formats';
import { copyToClipboard } from '../../../platform/clipboard';
import { useCardStudio } from '../../../store/cardStudio';
import { BottomSheet } from '../../../ui/BottomSheet';
import { toast } from '../../../ui/Dialogs';
import { Button, Row } from '../../../ui/kit';
import { font, space, useTheme } from '../../../ui/theme';
import { exportCards, savesToGallery, type CardPage } from '../exportCard';
import { SceneSvg } from '../SceneSvg';

export function ExportSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const t = useTheme();
  const spec = useCardStudio((s) => s.spec);
  const content = useCardStudio((s) => s.content);
  const [busy, setBusy] = useState<'one' | 'all' | null>(null);
  const W = 1080;
  const H = SHAPE_HEIGHT[spec.canvas.shape];
  const photoUri = spec.background.photo;

  const one: CardPage = useMemo(() => ({ ops: buildScene(spec, content, layoutCard(spec, content), { photoUri }), width: W, height: H, ref: createRef() }), [spec, content, photoUri, H]);
  const pages: CardPage[] = useMemo(() => {
    if (!visible) return [];
    const parts = paginate(spec, content);
    return parts.map((c, i) => ({ ops: buildScene(spec, c, layoutCard(spec, c), { photoUri, page: { n: i + 1, of: parts.length } }), width: W, height: H, ref: createRef() }));
  }, [visible, spec, content, photoUri, H]);
  const name = safeFileName(`${content.title || 'lyrics'} - card`);

  const run = async (which: 'one' | 'all') => {
    setBusy(which);
    try {
      const r = await exportCards(which === 'one' ? [one] : pages, name);
      if (r.where === 'gallery' && which === 'all') toast(r.saved ? `Saved ${r.saved} ${r.saved === 1 ? 'card' : 'cards'} to your photos` : 'Could not save to your photos');
      else if (r.where === 'downloads') toast(r.saved === 1 ? 'Picture downloaded' : `${r.saved} pictures downloaded`);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not make the picture');
    } finally {
      setBusy(null);
    }
  };

  const copyText = async () => {
    const lines = content.lineIds.map((id) => content.lines.find((l) => l.id === id)?.text ?? '').filter(Boolean);
    const credit = [content.title, content.artist].filter(Boolean).join(' · ');
    const ok = await copyToClipboard(lines.join('\n') + (credit ? `\n\n— ${credit}` : ''));
    toast(ok ? 'Words copied' : 'Could not copy');
  };

  const thumb = 0.16;
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Save the card" height={0.75} testID="card-export">
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl }}>
        <Text style={{ color: t.textDim, fontSize: font.small }}>
          {SHAPE_NAMES[spec.canvas.shape]} · {W}×{H} · {savesToGallery ? 'saved to your photos or shared' : 'downloaded as PNG'}
        </Text>
        <Row style={{ marginTop: space.md, gap: space.md, alignItems: 'flex-start' }}>
          <SceneSvg ref={one.ref} ops={one.ops} width={W} height={H} scale={thumb} />
          <View style={{ flex: 1, gap: space.sm }}>
            <Button kind="primary" icon="image-outline" title="Save picture" busy={busy === 'one'} onPress={() => void run('one')} testID="export-png" />
            <Button icon="copy-outline" title="Copy the words" onPress={() => void copyText()} testID="copy-text" />
          </View>
        </Row>
        {pages.length > 1 ? (
          <>
            <Text style={{ color: t.text, fontSize: font.body, fontWeight: '700', marginTop: space.lg }}>Carousel</Text>
            <Text style={{ color: t.textDim, fontSize: font.small, marginBottom: space.sm }}>The lines split over {pages.length} cards, each big enough to read. Post them as one swipeable post.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Row style={{ gap: space.sm }}>
                {pages.map((p, i) => (
                  <SceneSvg key={i} ref={p.ref} ops={p.ops} width={W} height={H} scale={0.12} />
                ))}
              </Row>
            </ScrollView>
            <Button icon="albums-outline" title={`Save all ${pages.length} cards`} busy={busy === 'all'} onPress={() => void run('all')} style={{ marginTop: space.sm }} testID="export-carousel" />
          </>
        ) : (
          <Text style={{ color: t.textDim, fontSize: font.small, marginTop: space.lg }}>These lines fit on one card. Pick more lines for a carousel.</Text>
        )}
      </ScrollView>
    </BottomSheet>
  );
}
