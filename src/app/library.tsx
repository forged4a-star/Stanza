import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { openSong } from '../features/nav/openSong';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SONG_STATUSES, type Folder, type SongStatus } from '../core/model';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { importProject } from '../features/export/exportActions';
import { IdeaCard } from '../features/ideas/IdeaCard';
import { ImportSheet } from '../features/import/ImportSheet';
import { deleteAudio } from '../audio/storage';
import { songProgress } from '../core/song/progress';
import { askText, choose, confirm, toast } from '../ui/Dialogs';
import { ProgressRing } from '../ui/ProgressRing';
import { Chip, Empty, Icon, IconButton, Row, pageStyle, cardStyle } from '../ui/kit';
import { ACCENT_SWATCHES } from '../ui/looks';
import { displayText, font, radius, space, TAP, useTheme } from '../ui/theme';
import { groupSongs, nextStatus, sortSongs, type LibraryPrefs, type SavedView } from '../core/library/view';
import { newId } from '../core/util/id';
import { SongBoard, SongGrid, Shelves, ViewBar } from '../features/library/views';
import { useSettings } from '../store/settings';
import { AppNav } from '../ui/AppNav';
import { MoreButton, MoreSheet, useSlot } from '../ui/modules';
import { currentWorldId } from '../store/world';

/** each song gets its own colour, so the list is easy to scan */
const songColor = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return ACCENT_SWATCHES[h % ACCENT_SWATCHES.length];
};

const ago = (ms: number) => {
  const d = Date.now() - ms;
  if (d < 60000) return 'just now';
  if (d < 3600000) return `${Math.floor(d / 60000)} min ago`;
  if (d < 86400000) return `${Math.floor(d / 3600000)} h ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export default function Library() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const params = useLocalSearchParams<{ status?: string; import?: string; search?: string }>();
  const [status, setStatus] = useState<SongStatus | null>(SONG_STATUSES.includes(params.status as SongStatus) ? (params.status as SongStatus) : null);
  const { width } = useWindowDimensions();
  const lib = useSettings((x) => x.library);
  const setLib = (patch: Partial<LibraryPrefs>) => useSettings.getState().set({ library: { ...useSettings.getState().library, ...patch } });
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [folder, setFolder] = useState<string | null | 'all'>('all');
  const [tag, setTag] = useState<string | null>(null);
  const [trash, setTrash] = useState(false);
  const [songs, setSongs] = useState<repo.SongListItem[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [tags, setTags] = useState<{ tag: string; count: number }[]>([]);
  const [counts, setCounts] = useState({ inbox: 0, scraps: 0, sets: 0 });
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (SONG_STATUSES.includes(params.status as SongStatus)) setStatus(params.status as SongStatus);
    if (params.import === '1') setImporting(true);
    if (params.search === '1') setTimeout(() => searchRef.current?.focus(), 300);
  }, [params.status, params.import, params.search]);
  const sorted = useMemo(() => sortSongs(songs, lib.sort), [songs, lib.sort]);
  const open = (s: repo.SongListItem) => (trash ? void songMenu(s) : openSong(s.id));
  const cycleStatus = async (s: repo.SongListItem) => {
    await repo.updateSong(await getDb(), s.id, { status: nextStatus(s.status) });
    void load();
  };
  const saveView = async () => {
    const name = await askText('Save this view', '', { placeholder: 'e.g. Drafts for the EP', ok: 'Save' });
    if (!name?.trim()) return;
    const v: SavedView = { id: newId(), name: name.trim().slice(0, 40), query, status, tag, folder, view: lib.view, sort: lib.sort, group: lib.group };
    setLib({ saved: [...lib.saved, v].slice(-20) });
  };
  const applyView = (v: SavedView) => {
    setQuery(v.query);
    setStatus(v.status);
    setTag(v.tag);
    setFolder(v.folder);
    setLib({ view: v.view, sort: v.sort, group: v.group });
  };
  const deleteView = async (v: SavedView) => {
    if (await confirm(`Delete the view “${v.name}”?`, undefined, 'Delete', true)) setLib({ saved: useSettings.getState().library.saved.filter((x) => x.id !== v.id) });
  };

  const load = useCallback(async () => {
    const db = await getDb();
    setSongs(await repo.listSongs(db, { query, status, folderId: folder, tag, trash, world: currentWorldId() }));
    setFolders(await repo.listFolders(db));
    setTags(await repo.allTags(db, currentWorldId()));
    setCounts({ inbox: (await repo.listIdeas(db, false, currentWorldId())).length, scraps: (await repo.listScraps(db, '', 10000)).length, sets: (await repo.listSetlists(db, currentWorldId())).length });
  }, [query, status, folder, tag, trash]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  useEffect(() => {
    void load();
  }, [load]);

  const newSong = async () => {
    const db = await getDb();
    const doc = await repo.createSong(db, { folderId: folder && folder !== 'all' ? folder : null, world: currentWorldId() });
    openSong(doc.song.id);
  };

  const songMenu = async (s: repo.SongListItem) => {
    const db = await getDb();
    if (trash) {
      const v = await choose(s.title || 'Untitled', [
        { label: 'Restore', value: 'restore' },
        { label: 'Delete forever', value: 'purge', danger: true },
      ]);
      if (v === 'restore') await repo.restoreSong(db, s.id);
      if (v === 'purge' && (await confirm('Delete forever?', 'The song and its takes are removed from this device. This cannot be undone.', 'Delete', true))) {
        for (const f of await repo.purgeSong(db, s.id)) await deleteAudio(f);
      }
      return load();
    }
    const v = await choose(s.title || 'Untitled', [
      { label: s.pinned ? 'Unpin' : 'Pin to top', value: 'pin' },
      { label: 'Move to folder', value: 'folder' },
      { label: 'Duplicate', value: 'dup' },
      { label: 'Move to Trash', value: 'trash', danger: true },
    ]);
    if (v === 'pin') await repo.updateSong(db, s.id, { pinned: !s.pinned });
    if (v === 'dup') await repo.duplicateSong(db, s.id);
    if (v === 'trash') {
      await repo.trashSong(db, s.id);
      toast('Moved to Trash', { label: 'Undo', run: () => void repo.restoreSong(db, s.id).then(load) });
    }
    if (v === 'folder') {
      const f = await choose('Move to folder', [{ label: 'No folder', value: '' }, ...folders.map((x) => ({ label: x.name, value: x.id }))]);
      if (f !== null) await repo.updateSong(db, s.id, { folderId: f || null });
    }
    void load();
  };

  const folderMenu = async (f: Folder) => {
    const db = await getDb();
    const v = await choose(f.name, [
      { label: 'Rename', value: 'rename' },
      { label: 'Delete folder (songs stay)', value: 'delete', danger: true },
    ]);
    if (v === 'rename') {
      const n = await askText('Folder name', f.name);
      if (n?.trim()) await repo.renameFolder(db, f.id, n);
    }
    if (v === 'delete') {
      await repo.deleteFolder(db, f.id);
      if (folder === f.id) setFolder('all');
    }
    void load();
  };

  const lc = useSlot('library.controls');
  const [more, setMore] = useState(false);
  const headerControl = (x: string) => {
    if (x === 'status')
      return (
        <ScrollView testID="library-status" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}>
          {SONG_STATUSES.map((s) => (
            <Chip key={s} label={s[0].toUpperCase() + s.slice(1)} selected={status === s} onPress={() => setStatus(status === s ? null : s)} />
          ))}
          {tags.map((x) => (
            <Chip key={x.tag} label={`#${x.tag}`} selected={tag === x.tag} onPress={() => setTag(tag === x.tag ? null : x.tag)} />
          ))}
        </ScrollView>
      );
    if (x === 'folders')
      return (
        <ScrollView testID="library-folders" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}>
          <Chip label="All songs" selected={folder === 'all'} onPress={() => setFolder('all')} />
          {folders.map((f) => (
            <Chip key={f.id} label={f.name} selected={folder === f.id} onPress={() => setFolder(f.id)} onLongPress={() => folderMenu(f)} />
          ))}
          <Chip
            label="+ Folder"
            onPress={async () => {
              const n = await askText('New folder');
              if (n?.trim()) {
                const f = await repo.createFolder(await getDb(), n);
                setFolder(f.id);
              }
            }}
          />
        </ScrollView>
      );
    if (x === 'views' && !trash)
      return (
        <View testID="library-views">
          <ViewBar view={lib.view} sort={lib.sort} group={lib.group} saved={lib.saved} onView={(v) => setLib({ view: v })} onSort={(x) => setLib({ sort: x })} onGroup={(g) => setLib({ group: g })} onApply={applyView} onSave={() => void saveView()} onDelete={(v) => void deleteView(v)} />
        </View>
      );
    return null;
  };
  const shortcutRows = () => (
    <>
              <Row style={{ marginBottom: space.sm }}>
                <Shortcut icon="file-tray-outline" label="Inbox" count={counts.inbox} onPress={() => (setMore(false), router.push('/inbox'))} testID="open-inbox-screen" />
                <Shortcut icon="trash-bin-outline" label="Scrapyard" count={counts.scraps} onPress={() => (setMore(false), router.push('/scrapyard'))} testID="open-scrapyard" />
              </Row>
              <Row style={{ marginBottom: space.sm }}>
                <Shortcut icon="list-outline" label="Setlists" count={counts.sets} onPress={() => (setMore(false), router.push('/setlists'))} testID="open-setlists" />
              </Row>
    </>
  );
  const trashButton = () => (
        <Pressable onPress={() => (setMore(false), setTrash(!trash))} style={[styles.pill, { backgroundColor: t.surface, borderColor: t.border, borderRadius: t.r.pill }]} accessibilityRole="button" testID="toggle-trash">
          <Icon name={trash ? 'musical-notes-outline' : 'trash-outline'} size={18} color={t.textDim} />
          <Text style={{ color: t.textDim }}>{trash ? 'Songs' : 'Trash'}</Text>
        </Pressable>
  );
  const importButton = () => (
        <Pressable
          onPress={async () => {
            setMore(false);
            const v = await choose('Import', [
              { label: 'Paste lyrics', value: 'text' },
              { label: 'Project ZIP (.stanza.zip)', value: 'zip' },
            ]);
            if (v === 'text') setImporting(true);
            if (v !== 'zip') return;
            try {
              const id = await importProject();
              if (id) {
                toast('Project imported');
                openSong(id);
              }
            } catch (e) {
              toast(String((e as Error).message ?? e));
            }
          }}
          testID="import"

          style={[styles.pill, { backgroundColor: t.surface, borderColor: t.border, borderRadius: t.r.pill }]}
          accessibilityRole="button"
        >
          <Icon name="download-outline" size={18} color={t.textDim} />
          <Text style={{ color: t.textDim }}>Import</Text>
        </Pressable>
  );

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]}>
      <View style={styles.top}>
        <IconButton icon="arrow-back" label="Back to song" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <View style={{ flex: 1, paddingHorizontal: space.sm }}>
          <Text style={[{ color: t.text }, displayText(t, 28)]} accessibilityRole="header">
            {trash ? 'Trash' : 'Your songs'}
          </Text>
          <Text style={{ color: t.textDim, fontSize: font.small }} testID="library-count">
            {songs.length} {songs.length === 1 ? 'song' : 'songs'}
            {!trash && songs.length > 0 ? ` · ${songs.filter((x) => x.status === 'finished').length} finished` : ''}
          </Text>
        </View>
        <IconButton icon="color-palette-outline" label="Look and feel" onPress={() => router.push('/appearance')} testID="open-appearance-lib" />
        <IconButton icon="settings-outline" label="Settings" onPress={() => router.push('/settings')} testID="open-settings" />
      </View>
      <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
        <View style={[styles.search, cardStyle(t), { borderRadius: t.r.lg, paddingLeft: space.md }]}>
          <Icon name="search" size={18} color={t.textDim} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search lyrics, titles, transcripts"
            placeholderTextColor={t.textFaint}
            style={{ flex: 1, color: t.text, fontSize: font.body, minHeight: TAP }}
            ref={searchRef}
            testID="library-search"
            autoCorrect={false}
          />
          {!!query && <IconButton icon="close" label="Clear search" size={18} onPress={() => setQuery('')} />}
          <MoreButton slot="library" label="" onPress={() => setMore(true)} />
        </View>
        {lc.shown.map((x) => (
          <Fragment key={x}>{headerControl(x)}</Fragment>
        ))}
      </View>
      {!trash && lib.view !== 'list' ? (
        <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl }}>
          {!sorted.length ? (
            <Empty icon={query ? 'search' : 'musical-notes-outline'} title={query ? 'Nothing matches' : 'No songs here yet'} />
          ) : lib.view === 'grid' ? (
            <SongGrid songs={sorted} width={Math.min(width, 900)} group={lib.group} folders={folders} onOpen={open} onMenu={(x) => void songMenu(x)} />
          ) : lib.view === 'board' ? (
            <SongBoard songs={sorted} onOpen={open} onMenu={(x) => void songMenu(x)} onStatus={(x) => void cycleStatus(x)} />
          ) : (
            <Shelves songs={sorted} folders={folders} onOpen={open} onMenu={(x) => void songMenu(x)} />
          )}
        </ScrollView>
      ) : (
      <FlatList
        data={lib.group === 'none' || trash ? sorted : groupedFlat(sorted, lib.group, folders)}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xl, gap: space.sm }}
        ListHeaderComponent={
          !trash && !query && (lc.has('idea') || lc.has('shortcuts')) ? (
            <View>
              {lc.shown.map((x) => (x === 'idea' ? <IdeaCard key={x} onStart={() => void newSong()} /> : x === 'shortcuts' ? <Fragment key={x}>{shortcutRows()}</Fragment> : null))}
            </View>
          ) : undefined
        }
        ListEmptyComponent={<Empty icon={query ? 'search' : 'musical-notes-outline'} title={query ? 'Nothing matches' : trash ? 'Trash is empty' : 'No songs here yet'} />}
        renderItem={({ item: s }) =>
          'header' in s ? (
            <Text style={[{ color: t.textDim, marginTop: space.sm }, displayText(t, 16)]}>{s.header}</Text>
          ) : (
          <Pressable
            onPress={() => (trash ? songMenu(s) : openSong(s.id))}
            onLongPress={() => songMenu(s)}
            style={({ pressed }) => [cardStyle(t, { accentEdge: songColor(s.id), padded: true }), pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityHint="Long-press for options"
            testID={`song-${s.title || 'untitled'}`}
          >
            <Row>
              {s.pinned && <Icon name="pin" size={14} color={t.accent} />}
              <Text style={[{ color: t.text, flex: 1 }, displayText(t, 18)]} numberOfLines={1}>
                {s.title || 'Untitled'}
              </Text>
              <Text style={{ color: t.textFaint, fontSize: font.small }}>{ago(s.updatedAt)}</Text>
            </Row>
            <Text style={[{ color: t.textDim, fontSize: font.body, marginTop: 4 }, t.fonts.lyric ? { fontFamily: t.fonts.lyric } : null]} numberOfLines={2}>
              {s.match ?? (s.preview || 'Empty')}
            </Text>
            <Row style={{ marginTop: 6 }}>
              <ProgressRing {...(({ done, total }) => ({ done, total }))(songProgress({ title: s.title, ...s.progress }))} size={24} />
              <Text style={[styles.badge, { color: t.textDim, borderColor: t.border }]}>{s.status}</Text>
              {s.tags.slice(0, 3).map((x) => (
                <Text key={x} style={{ color: t.textFaint, fontSize: font.small }}>
                  #{x}
                </Text>
              ))}
            </Row>
          </Pressable>
          )
        }
      />
      )}
      <ImportSheet visible={importing} onClose={() => setImporting(false)} mode="new" onImported={() => void load()} />
      <View style={styles.bottom} pointerEvents="box-none">
        {(lc.has('trash') || trash) && trashButton()}
        {lc.has('import') && importButton()}
        <Pressable onPress={newSong} style={[styles.pill, { backgroundColor: t.accent, borderColor: t.accent, borderRadius: t.r.pill }, ({ backgroundImage: t.gradient, boxShadow: t.shadow.glow } as object)]} accessibilityRole="button" testID="new-song">
          <Icon name="add" size={20} color={t.accentText} />
          <Text style={{ color: t.accentText, fontWeight: '700' }}>New song</Text>
        </Pressable>
      </View>
      <MoreSheet visible={more} onClose={() => setMore(false)} slots={['library.controls', 'app.nav']} empty={!lc.hidden.length}>
        {lc.hidden.map((x) =>
          x === 'idea' ? (
            <IdeaCard key={x} onStart={() => (setMore(false), void newSong())} />
          ) : x === 'shortcuts' ? (
            <Fragment key={x}>{shortcutRows()}</Fragment>
          ) : x === 'trash' ? (
            <View key={x} style={{ flexDirection: 'row' }}>{trashButton()}</View>
          ) : x === 'import' ? (
            <View key={x} style={{ flexDirection: 'row' }}>{importButton()}</View>
          ) : (
            <Fragment key={x}>{headerControl(x)}</Fragment>
          )
        )}
      </MoreSheet>
      <AppNav active="songs" />
    </View>
  );
}

/** list rows with a header row before each group */
function groupedFlat(items: repo.SongListItem[], by: 'status' | 'folder', folders: Folder[]): (repo.SongListItem | { id: string; header: string })[] {
  return groupSongs(items, by, folders).flatMap((g) => [{ id: `h-${g.key}`, header: g.title }, ...g.items]);
}

function Shortcut({ icon, label, count, onPress, testID }: { icon: 'file-tray-outline' | 'trash-bin-outline' | 'list-outline'; label: string; count: number; onPress: () => void; testID?: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={[styles.shortcut, cardStyle(t), { borderRadius: t.r.lg }]} accessibilityRole="button" testID={testID}>
      <Icon name={icon} size={20} color={t.accent} />
      <Text style={{ color: t.text, fontSize: font.body, flex: 1 }}>{label}</Text>
      <Text style={{ color: t.textFaint }}>{count}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs, minHeight: TAP + 20, paddingTop: 6 },
  h1: { flex: 1, fontSize: font.title, fontWeight: '700', paddingHorizontal: space.sm },
  search: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, paddingLeft: space.md, gap: space.sm },
  card: { borderRadius: radius.md, padding: space.lg, borderWidth: StyleSheet.hairlineWidth },
  badge: { fontSize: font.tiny, textTransform: 'uppercase', letterSpacing: 0.6, borderWidth: 1, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden' },
  bottom: { flexDirection: 'row', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.sm },
  pill: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: TAP, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  shortcut: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: TAP + 4, paddingHorizontal: space.md, borderRadius: radius.md },
});
