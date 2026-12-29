/**
 * The comic editor: a strip of pages along the top, then one page at a time:
 * its art and notes, warnings, and its numbered panels. Each panel holds its
 * art, what is drawn, shot and size, and ordered lines (dialogue tied to a
 * character, caption, SFX, thought). Everything saves as you type.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from '../../ui/motion';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { comicScript, letteringList, pageWarnings, panelWords, scriptHtml } from '../../core/comics/script';
import { getDb } from '../../db/client';
import * as C from '../../db/comics';
import { listEntities, type WorldEntity } from '../../db/worlds';
import { ArtThumb, pickArt } from '../../features/comics/art';
import { SaveField } from '../../features/comics/SaveField';
import { LinksBlock } from '../../features/stories/LinksBlock';
import { shareFile, sharePdf } from '../../platform/share';
import { askText, choose, confirm, toast } from '../../ui/Dialogs';
import { alpha } from '../../ui/color';
import { Button, Chip, Empty, Icon, IconButton, Row, cardStyle, pageStyle } from '../../ui/kit';
import { enterWorld } from '../../store/world';
import { displayText, font, space, TAP, useTheme, type Theme } from '../../ui/theme';

const SHOTS = ['Wide', 'Medium', 'Close-up', 'Extreme close-up', "Bird's eye", 'Low angle', 'Over the shoulder'];
const SIZES = ['Splash', 'Full width', 'Half page', 'Third', 'Small', 'Inset'];
const KIND_LABEL: Record<C.LineKind, string> = { dialogue: 'Dialogue', caption: 'Caption', sfx: 'SFX', thought: 'Thought' };
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const fileName = (s: string) => s.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'comic';

export default function ComicEditor() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id, page: pageParam } = useLocalSearchParams<{ id: string; page?: string }>();
  const [data, setData] = useState<C.ComicFull | null | undefined>(undefined);
  const [cast, setCast] = useState<WorldEntity[]>([]);
  const [pageIx, setPageIx] = useState(Math.max(0, Number(pageParam ?? 1) - 1) || 0);

  const load = useCallback(async () => {
    const db = await getDb();
    const full = await C.loadComic(db, id);
    setData(full);
    enterWorld(full?.comic.worldId);
    if (full) setCast(await listEntities(db, full.comic.worldId, 'character'));
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const pages = data?.pages ?? [];
  const ix = Math.min(pageIx, Math.max(0, pages.length - 1));
  const page = pages[ix];
  const names = useMemo(() => Object.fromEntries(cast.map((c) => [c.id, c.name])), [cast]);
  useEffect(() => {
    if (pageIx !== ix) setPageIx(ix);
  }, [ix, pageIx]);

  /** run a change, then reload; `go` picks the page to show afterwards */
  const act = async (fn: (db: Awaited<ReturnType<typeof getDb>>) => Promise<unknown>, go?: (pages: C.ComicPage[]) => number) => {
    const db = await getDb();
    await fn(db);
    const full = await C.loadComic(db, id);
    setData(full);
    if (full && go) setPageIx(Math.max(0, Math.min(full.pages.length - 1, go(full.pages))));
  };

  if (data === null)
    return (
      <View style={[pageStyle(t), { paddingTop: insets.top, justifyContent: 'center' }]} testID="comic-page">
        <Empty icon="grid-outline" title="This comic is gone" hint="It may have been deleted." />
      </View>
    );
  if (!data) return <View style={pageStyle(t)} testID="comic-page" />;
  const { comic } = data;

  const exportIt = async () => {
    const kind = await choose('Export', [
      { label: 'Script (text)', value: 'script' },
      { label: 'Script (printable PDF)', value: 'pdf' },
      { label: 'Lettering list by character', value: 'letter' },
    ]);
    if (!kind) return;
    const base = fileName(comic.title);
    try {
      if (kind === 'script') await shareFile(`${base}-script.txt`, 'text/plain', comicScript(data, names));
      else if (kind === 'letter') await shareFile(`${base}-lettering.txt`, 'text/plain', letteringList(data, names));
      else await sharePdf(scriptHtml(data, names), `${base}-script.pdf`);
    } catch (e) {
      toast(`Could not export: ${String(e)}`);
    }
  };

  const comicMenu = async () => {
    const pick = await choose(comic.title, [
      { label: 'Rename', value: 'rename' },
      { label: comic.manga ? 'Read left to right (comic)' : 'Read right to left (manga)', value: 'order' },
      { label: 'Export…', value: 'export' },
    ]);
    if (pick === 'rename') {
      const title = await askText('Rename comic', comic.title, { ok: 'Rename' });
      if (title?.trim()) await act((db) => C.updateComic(db, id, { title }));
    } else if (pick === 'order') await act((db) => C.updateComic(db, id, { manga: !comic.manga }));
    else if (pick === 'export') await exportIt();
  };

  const attach = async (target: { page: string } | { panel: string }, has: boolean) => {
    if (has) {
      const pick = await choose('Art', [
        { label: 'Replace image…', value: 'replace' },
        { label: 'Remove image', value: 'remove', danger: true },
      ]);
      if (!pick) return;
      if (pick === 'remove') {
        await act((db) => ('page' in target ? C.updatePage(db, target.page, { art: null }) : C.updatePanel(db, target.panel, { art: null })));
        return;
      }
    }
    const name = await pickArt();
    if (!name) return;
    await act((db) => ('page' in target ? C.updatePage(db, target.page, { art: name }) : C.updatePanel(db, target.panel, { art: name })));
    toast('Art attached');
  };

  const pageMenu = async () => {
    if (!page) return;
    const pick = await choose(`Page ${ix + 1}`, [
      { label: 'Add a page after this one', value: 'add' },
      { label: page.art ? 'Page art…' : 'Attach page art…', value: 'art' },
      { label: 'Duplicate page', value: 'dup' },
      ...(ix > 0 ? [{ label: 'Move page earlier', value: 'left' }] : []),
      ...(ix < pages.length - 1 ? [{ label: 'Move page later', value: 'right' }] : []),
      { label: 'Delete page', value: 'delete', danger: true },
    ]);
    if (pick === 'add') await act((db) => C.addPage(db, id, page.id), () => ix + 1);
    else if (pick === 'art') await attach({ page: page.id }, !!page.art);
    else if (pick === 'dup') await act((db) => C.duplicatePage(db, page.id), () => ix + 1);
    else if (pick === 'left') await act((db) => C.movePage(db, page.id, -1), () => ix - 1);
    else if (pick === 'right') await act((db) => C.movePage(db, page.id, 1), () => ix + 1);
    else if (pick === 'delete') {
      if (pages.length === 1 && !(await confirm('Delete the only page?', 'The comic keeps no pages until you add one.', 'Delete', true))) return;
      const gone = page.id;
      await act((db) => C.deletePage(db, gone), () => ix - 1);
      toast(`Deleted page ${ix + 1}`, { label: 'Undo', run: () => void act((db) => C.restorePage(db, gone), (ps) => ps.findIndex((p) => p.id === gone)) });
    }
  };

  const warnings = page ? pageWarnings(page.panels.map((p) => ({ words: panelWords(p.lines) }))) : [];
  const totalPanels = pages.reduce((n, p) => n + p.panels.length, 0);

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID="comic-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/world/${comic.worldId}/comics`))} testID="comic-back" />
        <Pressable style={{ flex: 1 }} onPress={() => void comicMenu()} accessibilityRole="button" accessibilityLabel={`${comic.title}. Comic options`}>
          <Text style={[{ color: t.text }, displayText(t, 20)]} numberOfLines={1} testID="comic-title">
            {comic.title}
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.small }}>{`${plural(pages.length, 'page')} · ${plural(totalPanels, 'panel')}${comic.manga ? ' · Manga, right to left' : ''}`}</Text>
        </Pressable>
        <IconButton icon="share-outline" label="Export" onPress={() => void exportIt()} testID="comic-export" />
        <IconButton icon="ellipsis-horizontal" label="Comic options" onPress={() => void comicMenu()} testID="comic-menu" />
      </Row>

      <View style={{ borderBottomWidth: t.preset.line, borderBottomColor: t.border }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.md, paddingVertical: space.sm, gap: space.xs, flexDirection: comic.manga ? 'row-reverse' : 'row' }} testID="page-strip">
          {pages.map((p, i) => {
            const on = i === ix;
            return (
              <Pressable
                key={p.id}
                onPress={() => setPageIx(i)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                aria-selected={on}
                accessibilityLabel={`Page ${i + 1}, ${plural(p.panels.length, 'panel')}`}
                testID={`page-chip-${i + 1}`}
                style={{ width: 46, height: 58, borderWidth: on ? 2 : t.preset.line, borderColor: on ? t.preset.ink : t.border, borderRadius: t.r.sm, backgroundColor: on ? alpha(t.accent, 0.12) : t.surface, alignItems: 'center', justifyContent: 'center', gap: 2 }}
              >
                <Text style={{ color: on ? t.text : t.textDim, fontWeight: '700', fontSize: font.body }}>{i + 1}</Text>
                <Text style={{ color: t.textFaint, fontSize: font.tiny }}>{p.panels.length}p</Text>
              </Pressable>
            );
          })}
          <Pressable onPress={() => void act((db) => C.addPage(db, id), (ps) => ps.length - 1)} accessibilityRole="button" accessibilityLabel="Add a page" testID="add-page" style={{ width: 46, height: 58, borderWidth: t.preset.line, borderStyle: 'dashed', borderColor: t.border, borderRadius: t.r.sm, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="add" size={22} color={t.textDim} />
          </Pressable>
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 120 + insets.bottom, gap: space.md, maxWidth: 820, width: '100%', alignSelf: 'center' }} keyboardShouldPersistTaps="handled" testID="comic-scroll">
        {!page ? (
          <Empty icon="document-outline" title="No pages" hint="Add a page to start." />
        ) : (
          <>
            <Row style={{ alignItems: 'center' }}>
              <Text style={[{ flex: 1, color: t.text }, displayText(t, 24)]} accessibilityRole="header" testID="page-title">{`Page ${ix + 1}`}</Text>
              <Text style={{ color: t.textDim, fontSize: font.small }}>{plural(page.panels.length, 'panel')}</Text>
              <IconButton icon={page.art ? 'image' : 'image-outline'} label={page.art ? 'Page art' : 'Attach page art'} onPress={() => void attach({ page: page.id }, !!page.art)} testID="page-attach" />
              <IconButton icon="ellipsis-horizontal" label="Page options" onPress={() => void pageMenu()} testID="page-menu" />
            </Row>
            {page.art && <ArtThumb name={page.art} height={260} label={`Page ${ix + 1} art`} testID="page-art" />}
            <SaveField key={`notes-${page.id}`} value={page.notes} onSave={(notes) => void getDb().then((db) => C.updatePage(db, page.id, { notes }))} placeholder="Page notes: pacing, the page turn, what this page is for" multiline style={{ minHeight: 44, textAlignVertical: 'top', paddingTop: space.sm }} testID="page-notes" />
            <LinksBlock key={`links-${page.id}`} worldId={comic.worldId} of={{ type: 'comic_page', id: page.id }} types={['section', 'beat', 'song']} title="Adapts" hint="Link the story sections or plot beats this page shows." testID="page-links" />
            {warnings.length > 0 && (
              <View style={[cardStyle(t, { padded: true, accentEdge: t.warn }), { gap: 4 }]} testID="page-warnings">
                {warnings.map((w) => (
                  <Text key={w} style={{ color: t.text, fontSize: font.small }}>
                    {w}
                  </Text>
                ))}
              </View>
            )}
            {page.panels.map((panel, i) => (
              <PanelCard
                key={panel.id}
                t={t}
                n={i + 1}
                panel={panel}
                last={i === page.panels.length - 1}
                cast={cast}
                onChange={() => void load()}
                act={act}
                onAttach={() => void attach({ panel: panel.id }, !!panel.art)}
                pageIx={ix}
              />
            ))}
            <Button icon="add" title="Add panel" onPress={() => void act((db) => C.addPanel(db, page.id))} testID="add-panel" />
            <Row style={{ justifyContent: 'space-between' }}>
              <Button compact kind="ghost" icon={comic.manga ? 'arrow-forward' : 'arrow-back'} title="Previous page" disabled={ix === 0} onPress={() => setPageIx(ix - 1)} testID="prev-page" />
              {ix < pages.length - 1 ? (
                <Button compact kind="ghost" icon={comic.manga ? 'arrow-back' : 'arrow-forward'} title="Next page" onPress={() => setPageIx(ix + 1)} testID="next-page" />
              ) : (
                <Button compact kind="ghost" icon="add" title="New page" onPress={() => void act((db) => C.addPage(db, id), (ps) => ps.length - 1)} testID="next-page-new" />
              )}
            </Row>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function PanelCard({
  t,
  n,
  panel,
  last,
  cast,
  act,
  onAttach,
  pageIx,
}: {
  t: Theme;
  n: number;
  panel: C.ComicPanel;
  last: boolean;
  cast: WorldEntity[];
  onChange: () => void;
  act: (fn: (db: Awaited<ReturnType<typeof getDb>>) => Promise<unknown>, go?: (pages: C.ComicPage[]) => number) => Promise<void>;
  onAttach: () => void;
  pageIx: number;
}) {
  const label = { color: t.preset.ink, fontSize: font.tiny + 1, letterSpacing: 1.2, textTransform: 'uppercase' as const, ...(t.preset.labelFont ? { fontFamily: t.preset.labelFont } : { fontWeight: '700' as const }) };
  const save = (patch: Parameters<typeof C.updatePanel>[2]) => void getDb().then((db) => C.updatePanel(db, panel.id, patch));
  const words = panelWords(panel.lines);

  const menu = async () => {
    const pick = await choose(`Panel ${n}`, [
      { label: panel.art ? 'Panel art…' : 'Attach art…', value: 'art' },
      { label: 'Duplicate panel', value: 'dup' },
      ...(n > 1 ? [{ label: 'Move up', value: 'up' }] : []),
      ...(!last ? [{ label: 'Move down', value: 'down' }] : []),
      ...(n > 1 ? [{ label: 'Start a new page here', value: 'split' }] : []),
      { label: 'Delete panel', value: 'delete', danger: true },
    ]);
    if (pick === 'art') onAttach();
    else if (pick === 'dup') await act((db) => C.duplicatePanel(db, panel.id));
    else if (pick === 'up') await act((db) => C.movePanel(db, panel.id, -1));
    else if (pick === 'down') await act((db) => C.movePanel(db, panel.id, 1));
    else if (pick === 'split') {
      await act((db) => C.splitPage(db, panel.pageId, panel.id), () => pageIx + 1);
      toast(`Panel ${n} now starts a new page`);
    } else if (pick === 'delete') {
      await act((db) => C.deletePanel(db, panel.id));
      toast(`Deleted panel ${n}`, { label: 'Undo', run: () => void act((db) => C.restorePanel(db, panel.id)) });
    }
  };

  const lineMenu = async (l: C.ComicLine, i: number) => {
    const pick = await choose(KIND_LABEL[l.kind], [
      ...C.LINE_KINDS.filter((k) => k !== l.kind).map((k) => ({ label: `Make it ${KIND_LABEL[k].toLowerCase()}`, value: `kind:${k}` })),
      ...(l.kind === 'dialogue' || l.kind === 'thought' ? [{ label: 'Who says it…', value: 'who' }] : []),
      ...(i > 0 ? [{ label: 'Move up', value: 'up' }] : []),
      ...(i < panel.lines.length - 1 ? [{ label: 'Move down', value: 'down' }] : []),
      { label: 'Delete line', value: 'delete', danger: true },
    ]);
    if (!pick) return;
    if (pick.startsWith('kind:')) await act((db) => C.updateLine(db, l.id, { kind: pick.slice(5) as C.LineKind }));
    else if (pick === 'who') await pickSpeaker(l);
    else if (pick === 'up') await act((db) => C.moveLine(db, l.id, -1));
    else if (pick === 'down') await act((db) => C.moveLine(db, l.id, 1));
    else if (pick === 'delete') {
      await act((db) => C.deleteLine(db, l.id));
      toast('Line deleted', { label: 'Undo', run: () => void act((db) => C.restoreLine(db, l.id)) });
    }
  };

  const pickSpeaker = async (l: C.ComicLine) => {
    if (!cast.length) {
      toast('Add characters to this world first (world home → Cast)');
      return;
    }
    const who = await choose('Who says it?', [...cast.map((c) => ({ label: c.name, value: c.id })), { label: 'No one yet', value: '' }]);
    if (who === null) return;
    await act((db) => C.updateLine(db, l.id, { characterId: who || null }));
  };

  const addLine = async (kind: C.LineKind) => {
    // dialogue goes to the last speaker in this panel, or the world's first character
    const lastSpeaker = [...panel.lines].reverse().find((l) => l.characterId && (l.kind === 'dialogue' || l.kind === 'thought'))?.characterId ?? null;
    await act((db) => C.addLine(db, panel.id, kind, kind === 'dialogue' || kind === 'thought' ? lastSpeaker ?? cast[0]?.id ?? null : null));
  };

  return (
    <View style={[cardStyle(t, { padded: true }), { gap: space.sm }]} testID={`panel-${n}`}>
      <Row style={{ alignItems: 'center' }}>
        <Text style={[label, { flex: 1 }]}>{`Panel ${n}${words ? ` · ${words} words` : ''}`}</Text>
        <IconButton icon={panel.art ? 'image' : 'image-outline'} label={panel.art ? `Panel ${n} art` : `Attach art to panel ${n}`} onPress={onAttach} testID={`panel-attach-${n}`} />
        <IconButton icon="ellipsis-horizontal" label={`Panel ${n} options`} onPress={() => void menu()} testID={`panel-menu-${n}`} />
      </Row>
      {panel.art && <ArtThumb name={panel.art} label={`Panel ${n} art`} testID={`panel-art-${n}`} />}
      <SaveField key={`d-${panel.id}`} value={panel.description} onSave={(description) => save({ description })} placeholder="What's drawn: who, where, what they're doing" multiline style={{ minHeight: 64, textAlignVertical: 'top', paddingTop: space.sm }} testID={`panel-desc-${n}`} accessibilityLabel={`Panel ${n} description`} />
      <ChipRow t={t} label="Shot" options={SHOTS} value={panel.shot} onPick={(shot) => void act((db) => C.updatePanel(db, panel.id, { shot }))} testID={`panel-shot-${n}`} />
      <ChipRow t={t} label="Size" options={SIZES} value={panel.size} onPick={(size) => void act((db) => C.updatePanel(db, panel.id, { size }))} testID={`panel-size-${n}`} />
      {panel.lines.map((l, i) => {
        const who = l.kind === 'dialogue' || l.kind === 'thought' ? cast.find((c) => c.id === l.characterId)?.name ?? 'No one yet' : null;
        return (
          <View key={l.id} style={{ gap: 4, paddingLeft: space.sm, borderLeftWidth: 2, borderLeftColor: l.kind === 'sfx' ? t.preset.spaces.comics : l.kind === 'caption' ? t.textFaint : t.preset.ink }}>
            <Row style={{ alignItems: 'center', gap: space.xs }}>
              <Pressable onPress={() => void lineMenu(l, i)} accessibilityRole="button" accessibilityLabel={`${KIND_LABEL[l.kind]} line ${i + 1} options`} testID={`line-kind-${n}-${i + 1}`} hitSlop={6}>
                <Text style={label}>{KIND_LABEL[l.kind]}</Text>
              </Pressable>
              {who !== null && (
                <Pressable onPress={() => void pickSpeaker(l)} accessibilityRole="button" accessibilityLabel={`Speaker: ${who}. Change`} testID={`line-who-${n}-${i + 1}`} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <Text style={{ color: t.text, fontSize: font.small, fontWeight: '700' }}>{who}</Text>
                  <Icon name="chevron-down" size={14} color={t.textDim} />
                </Pressable>
              )}
              <View style={{ flex: 1 }} />
              <IconButton icon="close" size={18} label={`Delete line ${i + 1}`} onPress={() => void act((db) => C.deleteLine(db, l.id)).then(() => toast('Line deleted', { label: 'Undo', run: () => void act((db) => C.restoreLine(db, l.id)) }))} testID={`line-delete-${n}-${i + 1}`} style={{ width: 36, height: 36 }} />
            </Row>
            <SaveField key={`l-${l.id}`} value={l.text} onSave={(text) => void act((db) => C.updateLine(db, l.id, { text }))} placeholder={l.kind === 'sfx' ? 'The sound, e.g. THUNK' : l.kind === 'caption' ? 'Caption text' : 'What they say'} multiline testID={`line-text-${n}-${i + 1}`} accessibilityLabel={`${KIND_LABEL[l.kind]} ${i + 1} text`} />
          </View>
        );
      })}
      <Row style={{ flexWrap: 'wrap', gap: space.xs }}>
        {C.LINE_KINDS.map((k) => (
          <Button key={k} compact icon="add" title={KIND_LABEL[k]} onPress={() => void addLine(k)} testID={`add-${k}-${n}`} />
        ))}
      </Row>
    </View>
  );
}

function ChipRow({ t, label, options, value, onPick, testID }: { t: Theme; label: string; options: string[]; value: string; onPick: (v: string) => void; testID: string }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" testID={testID}>
      <Row style={{ gap: space.xs }}>
        <Text style={{ color: t.textDim, fontSize: font.small, minWidth: 34 }}>{label}</Text>
        {options.map((o) => (
          <Chip key={o} label={o} selected={value === o} onPress={() => onPick(value === o ? '' : o)} testID={`${testID}-${o}`} />
        ))}
      </Row>
    </ScrollView>
  );
}
