/**
 * The preset gallery: hundreds of looks by category, search, favourites,
 * shuffle and remix, and the writer's own saved styles (shareable as a code).
 */
import { getDb } from '../../../db/client';
import * as repo from '../../../db/repo';
import { openCode } from '../../share/openCode';
import { encodeShare } from '../../../core/share/code';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { CATEGORIES, allPresets, remixColours, searchPresets, shufflePreset, type Category, type Preset } from '../../../core/cards/presets';
import { type CardContent } from '../../../core/cards/spec';
import { copyToClipboard } from '../../../platform/clipboard';
import { useCardStudio } from '../../../store/cardStudio';
import { useSettings } from '../../../store/settings';
import { askText, confirm, toast } from '../../../ui/Dialogs';
import { Button, Chip, IconButton, Row } from '../../../ui/kit';
import { font, space, useTheme } from '../../../ui/theme';
import { Label } from './parts';
import { Thumb } from './Thumb';

type Cat = Category | 'All' | 'Favourites';
const COLS = 3;
const GAP = 10;

export function PresetsPanel() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const spec = useCardStudio((s) => s.spec);
  const content = useCardStudio((s) => s.content);
  const styles = useCardStudio((s) => s.styles);
  const favs = useSettings((s) => s.cardFavs);
  const [cat, setCat] = useState<Cat>('All');
  const [q, setQ] = useState('');

  const list: Preset[] = useMemo(() => {
    if (cat === 'Favourites') return searchPresets(q).filter((p) => favs.includes(p.id));
    return q.trim() ? searchPresets(q, cat === 'All' ? undefined : cat) : cat === 'All' ? allPresets() : allPresets().filter((p) => p.category === cat);
  }, [cat, q, favs]);

  // the thumbnails show the first lines of the writer's own card
  const sample: CardContent = useMemo(() => {
    const ids = content.lineIds.slice(0, 3);
    return ids.length ? { ...content, lineIds: ids, highlights: [] } : { ...content, lineIds: ['s'], lines: [{ id: 's', text: 'your words here', chords: [] }], highlights: [] };
  }, [content]);
  const sampleKey = sample.lineIds.map((id) => sample.lines.find((l) => l.id === id)?.text ?? '').join('\n') + '|' + content.title;

  const thumbW = Math.floor((Math.min(width, 720) - space.lg * 2 - GAP * (COLS - 1)) / COLS);
  const pick = useCallback((id: string) => useCardStudio.getState().applyPreset(id), []);
  const fav = useCallback((id: string) => {
    const cur = useSettings.getState().cardFavs;
    useSettings.getState().set({ cardFavs: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  }, []);

  const saveStyle = async () => {
    const name = await askText('Save this style', '', { placeholder: 'e.g. My release look', ok: 'Save' });
    if (name === null) return;
    await useCardStudio.getState().saveStyle(name || 'My style');
    toast('Style saved');
  };
  const importStyle = async () => {
    const code = await askText('Paste a code', '', { ok: 'Use it', placeholder: 'STZ1.…' });
    if (!code) return;
    const got = await openCode(code);
    if (!got) return;
    useCardStudio.setState({ styles: await repo.listCardStyles(await getDb()) });
    if (got.cards[0]) useCardStudio.getState().applySpec(got.cards[0].spec);
  };

  const header = (
    <View>
      <Row style={{ gap: space.xs, flexWrap: 'wrap' }}>
        <Button compact icon="shuffle" title="Surprise me" onPress={() => useCardStudio.getState().applyPreset(shufflePreset(cat === 'All' || cat === 'Favourites' ? null : cat, Date.now()).id)} testID="shuffle" />
        <Button compact icon="color-palette-outline" title="New colours" onPress={() => useCardStudio.getState().applySpec(remixColours(useCardStudio.getState().spec, Date.now()))} testID="remix" />
        <Button compact icon="bookmark-outline" title="Save style" onPress={() => void saveStyle()} testID="save-style" />
        <Button compact icon="download-outline" title="Use a code" onPress={() => void importStyle()} testID="import-style" />
      </Row>
      {styles.length > 0 && (
        <>
          <Label>Your styles</Label>
          {styles.map((s, i) => (
            <Row key={s.id} style={{ gap: space.xs }}>
              <Chip label={s.name} onPress={() => useCardStudio.getState().applySpec(s.spec)} testID={`style-${i}`} />
              <View style={{ flex: 1 }} />
              <IconButton
                icon="copy-outline"
                label={`Copy the code for ${s.name}`}
                onPress={() => void copyToClipboard(encodeShare({ cards: [{ name: s.name, spec: s.spec }] })).then((ok) => toast(ok ? 'Style code copied: share it with anyone' : 'Could not copy'))}
                testID={`style-code-${i}`}
              />
              <IconButton
                icon="trash-outline"
                label={`Delete ${s.name}`}
                onPress={() => void confirm(`Delete “${s.name}”?`, undefined, 'Delete', true).then((ok) => (ok ? useCardStudio.getState().deleteStyle(s.id) : undefined))}
                testID={`style-del-${i}`}
              />
            </Row>
          ))}
        </>
      )}
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search looks: neon, film, sunset…"
        placeholderTextColor={t.textDim}
        autoCorrect={false}
        testID="preset-search"
        style={{ marginTop: space.md, height: 42, borderRadius: 10, borderWidth: 1, borderColor: t.border, color: t.text, paddingHorizontal: space.md, fontSize: font.body }}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space.sm }} keyboardShouldPersistTaps="handled">
        <Row style={{ gap: space.xs, paddingRight: space.lg }}>
          {(['All', 'Favourites', ...CATEGORIES] as Cat[]).map((c) => (
            <Chip key={c} label={c === 'Favourites' ? `♥ ${favs.length}` : c} selected={cat === c} onPress={() => setCat(c)} testID={`cat-${c}`} />
          ))}
        </Row>
      </ScrollView>
      <Text style={{ color: t.textDim, fontSize: font.small, marginVertical: space.sm }} testID="preset-count">
        {list.length} {list.length === 1 ? 'look' : 'looks'}
        {cat === 'Favourites' && !favs.length ? ' (tap ♡ under a look to keep it here)' : ''}
      </Text>
    </View>
  );

  return (
    <FlatList
      data={list}
      keyExtractor={(p) => p.id}
      numColumns={COLS}
      columnWrapperStyle={{ gap: GAP }}
      ListHeaderComponent={header}
      contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl }}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={9}
      maxToRenderPerBatch={9}
      windowSize={5}
      removeClippedSubviews
      renderItem={({ item }) => <Thumb preset={item} sample={sample} sampleKey={sampleKey} width={thumbW} selected={spec.presetId === item.id} fav={favs.includes(item.id)} onPick={pick} onFav={fav} />}
    />
  );
}
