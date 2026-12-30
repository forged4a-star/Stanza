/** Make a sync file: everything, or only some worlds, albums, songs or recordings. */
import { useEffect, useMemo, useState } from 'react';
import { Text } from 'react-native';
import { audioSize } from '../audio/storage';
import { listAlbums } from '../db/albums';
import { getDb } from '../db/client';
import * as repo from '../db/repo';
import { listWorlds } from '../db/worlds';
import { makeSyncFile } from '../features/sync/syncFileActions';
import { flushSaves } from '../store/song';
import { previewScope, type ScopeKind, type SyncScope } from '../sync/scope';
import { toast } from '../ui/Dialogs';
import { Button, Empty, Field, Group, Icon, ListItem, ToggleRow } from '../ui/kit';
import { Page } from '../ui/Page';
import { font, space, useTheme } from '../ui/theme';

interface Item {
  id: string;
  name: string;
  hint: string;
}
type Lists = Record<Exclude<ScopeKind, 'all'>, Item[]>;

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
const mb = (bytes: number) => (bytes < 100_000 ? 'under 0.1 MB' : `about ${bytes < 10_000_000 ? (bytes / 1_000_000).toFixed(1) : Math.round(bytes / 1_000_000)} MB`);

const KINDS: { kind: ScopeKind; title: string; hint: string }[] = [
  { kind: 'all', title: 'Everything', hint: 'All of Stanza on this device' },
  { kind: 'worlds', title: 'Worlds', hint: 'Songs, albums, ideas, characters, stories and comics' },
  { kind: 'albums', title: 'Albums', hint: 'An album, its order and its songs' },
  { kind: 'songs', title: 'Songs', hint: 'With their versions, notes, cards and videos' },
  { kind: 'recordings', title: 'Just recordings', hint: 'Only the takes, no lyrics' },
];
const NONE: Record<keyof Lists, string> = { worlds: 'No worlds yet', albums: 'No albums yet', songs: 'No songs yet', recordings: 'No recordings yet' };

async function load(): Promise<Lists> {
  await flushSaves();
  const db = await getDb();
  const [worlds, songs] = [await listWorlds(db), await repo.listSongs(db)];
  const worldName = new Map(worlds.map((w) => [w.id, w.name]));
  const albums: Item[] = [];
  for (const w of worlds) for (const a of await listAlbums(db, w.id)) albums.push({ id: a.id, name: a.name, hint: `${count(a.songIds.length, 'song')} · ${w.name}` });
  const item = (s: repo.SongListItem, hint: string): Item => ({ id: s.id, name: s.title || 'Untitled', hint });
  return {
    worlds: worlds.map((w) => ({ id: w.id, name: w.name, hint: count(w.songs, 'song') })),
    albums,
    songs: songs.map((s) => item(s, worldName.get(s.worldId) ?? '')),
    recordings: songs.filter((s) => s.progress.takes).map((s) => item(s, count(s.progress.takes, 'take'))),
  };
}

export default function SyncFileScreen() {
  const t = useTheme();
  const [lists, setLists] = useState<Lists | null>(null);
  const [kind, setKind] = useState<ScopeKind>('all');
  const [picked, setPicked] = useState<string[]>([]);
  const [allTakes, setAllTakes] = useState(true);
  const [recordings, setRecordings] = useState(true);
  const [find, setFind] = useState('');
  const [sum, setSum] = useState<{ songs: number; takes: number; bytes: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    load().then(setLists, (e) => toast(String((e as Error).message ?? e)));
  }, []);

  const scope = useMemo<SyncScope>(() => {
    const whole = kind === 'all' || (kind === 'recordings' && allTakes);
    return { kind, ids: whole ? null : picked, recordings: kind === 'recordings' || recordings };
  }, [kind, picked, allTakes, recordings]);
  const ready = scope.ids === null || scope.ids.length > 0;

  useEffect(() => {
    let on = true;
    setSum(null);
    if (!ready) return;
    void (async () => {
      const p = await previewScope(await getDb(), scope);
      let bytes = 0;
      for (const f of p.files) {
        if (!on) return;
        bytes += await audioSize(f);
      }
      if (on) setSum({ songs: p.songs, takes: p.takes, bytes });
    })().catch(() => {});
    return () => {
      on = false;
    };
  }, [scope, ready]);

  const choose = (k: ScopeKind) => {
    setKind(k);
    setPicked([]);
    setAllTakes(true);
    setFind('');
  };
  const items = !lists || kind === 'all' || (kind === 'recordings' && allTakes) ? null : lists[kind];
  const shown = items?.filter((i) => i.name.toLowerCase().includes(find.trim().toLowerCase())) ?? [];
  const everyShown = shown.length > 0 && shown.every((i) => picked.includes(i.id));
  const nothing = !!sum && !sum.songs && !sum.takes && kind !== 'all' && kind !== 'worlds';

  const make = async () => {
    setBusy(true);
    try {
      toast(`Sync file made. ${await makeSyncFile(scope)}`);
    } catch (e) {
      toast(String((e as Error).message ?? e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title="Make a sync file" home="/settings" sub="For your other devices. Your versions and notes go along, so it isn't for sharing with other people." testID="sync-file">
      <Group title="What do you want to sync?">
        {KINDS.map((k) => (
          <ListItem key={k.kind} title={k.title} subtitle={k.hint} onPress={() => choose(k.kind)} right={<Icon name={kind === k.kind ? 'radio-button-on' : 'radio-button-off'} color={kind === k.kind ? t.accent : t.textFaint} />} testID={`sync-kind-${k.kind}`} />
        ))}
      </Group>
      {kind === 'recordings' && (
        <Group>
          <ToggleRow label="Every recording" hint="Off: pick the songs whose takes you want" value={allTakes} onChange={(v) => (setAllTakes(v), setPicked([]))} testID="sync-all-takes" />
        </Group>
      )}
      {items && (
        <Group title={kind === 'recordings' ? 'From which songs?' : 'Which ones?'}>
          {items.length > 8 && <Field value={find} onChangeText={setFind} placeholder="Find by name" autoCorrect={false} testID="sync-find" />}
          {items.length === 0 && <Empty icon="file-tray-outline" title={NONE[kind as keyof Lists]} />}
          {shown.length > 1 && (
            <ListItem
              title={everyShown ? 'Clear all' : 'Pick all'}
              onPress={() => {
                const these = shown.map((i) => i.id);
                setPicked(everyShown ? picked.filter((x) => !these.includes(x)) : [...new Set([...picked, ...these])]);
              }}
              testID="sync-pick-all"
            />
          )}
          {shown.map((i) => {
            const on = picked.includes(i.id);
            return <ListItem key={i.id} title={i.name} subtitle={i.hint} onPress={() => setPicked(on ? picked.filter((x) => x !== i.id) : [...picked, i.id])} right={<Icon name={on ? 'checkbox' : 'square-outline'} color={on ? t.accent : t.textFaint} />} testID={`sync-pick-${i.name}`} />;
          })}
        </Group>
      )}
      {kind !== 'recordings' && (
        <Group>
          <ToggleRow label="Include recordings" hint="Off makes a much smaller file. Studio sessions stay behind too." value={recordings} onChange={setRecordings} testID="sync-recordings" />
        </Group>
      )}
      <Text style={{ color: t.textDim, fontSize: font.small + 1, paddingHorizontal: space.sm }} testID="sync-summary">
        {!ready ? 'Pick at least one.' : !sum ? 'Adding it up…' : `${[kind !== 'recordings' && count(sum.songs, 'song'), scope.recordings && count(sum.takes, 'take')].filter(Boolean).join(', ')}, ${mb(sum.bytes)}`}
      </Text>
      <Button kind="primary" icon="share-outline" title={busy ? 'Making it…' : 'Make sync file'} disabled={!ready || busy || nothing} onPress={() => void make()} testID="sync-make" />
    </Page>
  );
}
