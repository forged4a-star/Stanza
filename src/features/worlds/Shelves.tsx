/** The Story and Comics parts of a world's page: start one, open one, rename, set goals and reading order, delete with undo. */
import { useCallback, useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { alpha } from '../../ui/color';
import { Pressable, Reveal } from '../../ui/motion';
import { router, useFocusEffect } from 'expo-router';
import { getDb } from '../../db/client';
import { createComic, deleteComic, listComics, restoreComic, updateComic, type ComicSummary } from '../../db/comics';
import { createStory, deleteStory, listStories, restoreStory, updateStory, type StorySummary } from '../../db/stories';
import { askText, choose, toast } from '../../ui/Dialogs';
import { Icon, IconButton, Row, type IconName } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** A part of a world's page: a big heading, what it does, and its contents. It settles in as you reach it. */
export function Part({ title, action, children, testID }: { title: string; action?: ReactNode; children: ReactNode; testID?: string }) {
  const t = useTheme();
  return (
    <Reveal testID={testID} style={{ gap: space.xs, marginTop: space.xxl + space.lg }}>
      <Row>
        <Text style={[{ flex: 1, color: t.text }, displayText(t, 32)]} accessibilityRole="header">
          {title}
        </Text>
        {action}
      </Row>
      {children}
    </Reveal>
  );
}

export function Tile({ icon, color, title, sub, onPress, onMenu, testID, menuID }: { icon: IconName; color: string; title: string; sub: string; onPress: () => void; onMenu?: () => void; testID?: string; menuID?: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} onLongPress={onMenu} accessibilityRole="button" accessibilityLabel={title} testID={testID} style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 72 }, pressed && { opacity: 0.75 }]}>
      <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(color, 0.16) }}>
        <Icon name={icon} size={22} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[{ color: t.text }, displayText(t, 19)]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>{sub}</Text>
      </View>
      {onMenu ? <IconButton icon="ellipsis-horizontal" label={`More for ${title}`} onPress={onMenu} testID={menuID} /> : <Icon name="chevron-forward" size={18} color={t.textDim} />}
    </Pressable>
  );
}

function Note({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 23 }}>{children}</Text>;
}

export function StoryShelf({ world }: { world: string }) {
  const t = useTheme();
  const [items, setItems] = useState<StorySummary[] | null>(null);
  const load = useCallback(async () => setItems(await listStories(await getDb(), world)), [world]);
  useFocusEffect(useCallback(() => void load(), [load]));
  const create = async () => {
    const title = await askText('New story', '', { placeholder: 'e.g. The Long Wash', ok: 'Create' });
    if (title === null) return;
    router.push(`/story/${(await createStory(await getDb(), { world, title })).id}`);
  };
  const menu = async (st: StorySummary) => {
    const pick = await choose(st.title, [
      { label: 'Rename', value: 'rename' },
      { label: st.goalWords ? `Word goal (${st.goalWords})` : 'Set a word goal', value: 'goal' },
      { label: 'Delete', value: 'delete', danger: true },
    ]);
    const db = await getDb();
    if (pick === 'rename') {
      const title = await askText('Rename story', st.title, { ok: 'Rename' });
      if (title?.trim()) await updateStory(db, st.id, { title });
    } else if (pick === 'goal') {
      const g = await askText('Word goal', st.goalWords ? String(st.goalWords) : '', { placeholder: 'e.g. 50000 (0 for none)', ok: 'Set' });
      if (g !== null) await updateStory(db, st.id, { goalWords: Number(g.replace(/\D/g, '')) || 0 });
    } else if (pick === 'delete') {
      await deleteStory(db, st.id);
      toast(`Deleted ${st.title}`, { label: 'Undo', run: () => void getDb().then((d) => restoreStory(d, st.id)).then(load) });
    }
    void load();
  };
  return (
    <Part title="Story" testID="stories-page" action={<IconButton icon="add" label="New story" onPress={() => void create()} testID="new-story" />}>
      {items?.length === 0 && <Note>Folders, chapters and scenes, written as prose or as an outline, with a plot map beside them.</Note>}
      {(items ?? []).map((st) => (
        <Tile key={st.id} icon="book-outline" color={t.preset.spaces.story} title={st.title} sub={`${plural(st.sections, 'section')} · ${plural(st.words, 'word')}${st.goalWords ? ` of ${st.goalWords}` : ''}`} onPress={() => router.push(`/story/${st.id}`)} onMenu={() => void menu(st)} testID={`story-${st.title}`} menuID={`story-menu-${st.title}`} />
      ))}
    </Part>
  );
}

export function ComicShelf({ world }: { world: string }) {
  const t = useTheme();
  const [items, setItems] = useState<ComicSummary[] | null>(null);
  const load = useCallback(async () => setItems(await listComics(await getDb(), world)), [world]);
  useFocusEffect(useCallback(() => void load(), [load]));
  const create = async () => {
    const title = await askText('New comic', '', { placeholder: 'e.g. This is Soap #1', ok: 'Create' });
    if (title === null) return;
    router.push(`/comic/${(await createComic(await getDb(), { world, title })).id}`);
  };
  const menu = async (c: ComicSummary) => {
    const pick = await choose(c.title, [
      { label: 'Rename', value: 'rename' },
      { label: c.manga ? 'Read left to right (comic)' : 'Read right to left (manga)', value: 'order' },
      { label: 'Delete', value: 'delete', danger: true },
    ]);
    const db = await getDb();
    if (pick === 'rename') {
      const title = await askText('Rename comic', c.title, { ok: 'Rename' });
      if (title?.trim()) await updateComic(db, c.id, { title });
    } else if (pick === 'order') await updateComic(db, c.id, { manga: !c.manga });
    else if (pick === 'delete') {
      await deleteComic(db, c.id);
      toast(`Deleted ${c.title}`, { label: 'Undo', run: () => void getDb().then((d) => restoreComic(d, c.id)).then(load) });
    }
    void load();
  };
  return (
    <Part title="Comics and manga" testID="comics-page" action={<IconButton icon="add" label="New comic" onPress={() => void create()} testID="new-comic" />}>
      {items?.length === 0 && <Note>Pages of numbered panels: what's drawn, the dialogue, captions and sound effects, with your own art on any of them.</Note>}
      {(items ?? []).map((c) => (
        <Tile key={c.id} icon={c.manga ? 'book-outline' : 'grid-outline'} color={t.preset.spaces.comics} title={c.title} sub={`${plural(c.pages, 'page')} · ${plural(c.panels, 'panel')}${c.manga ? ' · Manga (right to left)' : ''}`} onPress={() => router.push(`/comic/${c.id}`)} onMenu={() => void menu(c)} testID={`comic-${c.title}`} menuID={`comic-menu-${c.title}`} />
      ))}
    </Part>
  );
}
