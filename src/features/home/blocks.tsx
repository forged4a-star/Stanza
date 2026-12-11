/**
 * The blocks Home is built from. Each takes the loaded data and its size and
 * draws itself; adding a block is one component here plus one entry in
 * core/home/blocks.ts.
 */
import { useSettings } from '../../store/settings';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SONG_STATUSES } from '../../core/model';
import type { BlockKind, BlockSize } from '../../core/home/blocks';
import { describeDue } from '../../core/song/goals';
import { songProgress } from '../../core/song/progress';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { Button, Icon, Row, cardStyle, type IconName } from '../../ui/kit';
import { ACCENT_SWATCHES } from '../../ui/looks';
import { ProgressRing } from '../../ui/ProgressRing';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { startCapture } from '../capture/capture';
import { IdeaCard } from '../ideas/IdeaCard';
import { WritingStats } from '../stats/WritingStats';
import type { HomeData } from './useHomeData';
import { currentWorldId } from '../../store/world';

const songColor = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return ACCENT_SWATCHES[h % ACCENT_SWATCHES.length];
};

export const openSongFromHome = (id: string) => router.push(`/song/${id}`);

export async function newSongFromHome(opts: { draft?: boolean } = {}) {
  const doc = await repo.createSong(await getDb(), { world: currentWorldId() });
  if (opts.draft) {
    const st = useSettings.getState();
    st.set({ drafts: [...st.drafts, doc.song.id] });
  }
  router.push(`/song/${doc.song.id}`);
}

/** The frame every block sits in: a title row and its body. */
export function BlockFrame({ kind, title, action, children }: { kind: BlockKind; title: string; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  const t = useTheme();
  return (
    <View testID={`block-${kind}`} style={{ marginBottom: space.lg }}>
      <Row style={{ marginBottom: space.sm, alignItems: 'center' }}>
        <Text style={[{ flex: 1, color: t.text }, displayText(t, 19)]}>{title}</Text>
        {action && (
          <Pressable onPress={action.onPress} hitSlop={8} accessibilityRole="button">
            <Text style={{ color: t.accent, fontSize: font.small + 1, fontWeight: '600' }}>{action.label}</Text>
          </Pressable>
        )}
      </Row>
      {children}
    </View>
  );
}

function Hint({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text style={{ color: t.textDim, fontSize: font.small + 1 }}>{children}</Text>;
}

function SongCard({ s, width, testID }: { s: repo.SongListItem; width: number; testID: string }) {
  const t = useTheme();
  const p = songProgress({ title: s.title, ...s.progress });
  return (
    <Pressable onPress={() => openSongFromHome(s.id)} accessibilityRole="button" accessibilityLabel={s.title || 'Untitled'} testID={testID} style={[cardStyle(t, { accentEdge: songColor(s.id), padded: true }), { width, minHeight: 104, borderRadius: t.r.lg }]}>
      <Row style={{ alignItems: 'flex-start' }}>
        <Text style={[{ flex: 1, color: t.text }, displayText(t, 16)]} numberOfLines={2}>
          {s.title || 'Untitled'}
        </Text>
        <ProgressRing done={p.done} total={p.total} size={22} label={false} />
      </Row>
      <Text style={{ color: t.textDim, fontSize: font.small, marginTop: 4 }} numberOfLines={2}>
        {s.preview || 'No words yet'}
      </Text>
    </Pressable>
  );
}

function SongRow({ items, prefix, size }: { items: repo.SongListItem[]; prefix: string; size: BlockSize }) {
  const w = size === 'large' ? 180 : 150;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <Row style={{ gap: space.sm, paddingRight: space.lg }}>
        {items.map((s, i) => (
          <SongCard key={s.id} s={s} width={w} testID={`${prefix}-${i}`} />
        ))}
      </Row>
    </ScrollView>
  );
}

function ContinueBlock({ data, size }: { data: HomeData; size: BlockSize }) {
  const t = useTheme();
  const s = data.songs.find((x) => x.id === data.lastId);
  if (!s)
    return (
      <BlockFrame kind="continue" title="Start writing">
        <View style={[cardStyle(t, { padded: true }), { borderRadius: t.r.lg }]}>
          <Hint>No songs yet. Your first one is a tap away.</Hint>
          <Button kind="primary" icon="create-outline" title="Start a song" onPress={() => void newSongFromHome()} style={{ marginTop: space.md }} testID="continue-open" />
        </View>
      </BlockFrame>
    );
  const p = songProgress({ title: s.title, ...s.progress });
  return (
    <BlockFrame kind="continue" title="Continue writing">
      <Pressable onPress={() => openSongFromHome(s.id)} accessibilityRole="button" testID="continue-open" style={[cardStyle(t, { accentEdge: songColor(s.id), padded: true }), { borderRadius: t.r.lg }]}>
        <Row>
          <Text style={[{ flex: 1, color: t.text }, displayText(t, size === 'large' ? 26 : 20)]} numberOfLines={1}>
            {s.title || 'Untitled'}
          </Text>
          <ProgressRing done={p.done} total={p.total} size={size === 'large' ? 36 : 28} />
        </Row>
        <Text style={[{ color: t.textDim, fontSize: font.body, marginTop: space.xs }, t.fonts.lyric ? { fontFamily: t.fonts.lyric } : null]} numberOfLines={size === 'large' ? 3 : 1}>
          {s.preview || 'No words yet'}
        </Text>
        {size === 'large' && p.next && (
          <Text style={{ color: t.accent, fontSize: font.small + 1, marginTop: space.sm, fontWeight: '600' }}>
            Next: {p.next.hint}
          </Text>
        )}
      </Pressable>
    </BlockFrame>
  );
}

function QuickBlock() {
  const t = useTheme();
  const items: { icon: IconName; label: string; onPress: () => void; id: string; hot?: boolean }[] = [
    { icon: 'create-outline', label: 'New song', onPress: () => void newSongFromHome(), id: 'quick-new', hot: true },
    { icon: 'document-outline', label: 'Draft', onPress: () => void newSongFromHome({ draft: true }), id: 'quick-draft' },
    { icon: 'mic-outline', label: 'Record', onPress: () => startCapture({ songId: null, label: 'Idea' }), id: 'quick-record' },
    { icon: 'download-outline', label: 'Import', onPress: () => router.push({ pathname: '/library', params: { import: '1' } }), id: 'quick-import' },
    { icon: 'search', label: 'Search', onPress: () => router.push({ pathname: '/library', params: { search: '1' } }), id: 'quick-search' },
  ];
  return (
    <BlockFrame kind="quick" title="Quick">
      <Row style={{ gap: space.sm }}>
        {items.map((it) => (
          <Pressable key={it.id} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={it.label} testID={it.id} style={[cardStyle(t, { padded: true }), { flex: 1, alignItems: 'center', paddingVertical: space.md, paddingHorizontal: 4, borderRadius: t.r.lg }, it.hot && { backgroundColor: t.accent, borderColor: t.accent }]}>
            <Icon name={it.icon} size={22} color={it.hot ? t.accentText : t.text} />
            <Text style={{ color: it.hot ? t.accentText : t.text, fontSize: font.small, marginTop: 4, fontWeight: '600' }} numberOfLines={1}>
              {it.label}
            </Text>
          </Pressable>
        ))}
      </Row>
    </BlockFrame>
  );
}

function RecentBlock({ data, size }: { data: HomeData; size: BlockSize }) {
  const list = data.songs.slice(0, size === 'large' ? 8 : 4);
  return (
    <BlockFrame kind="recent" title="Recent" action={{ label: 'All songs', onPress: () => router.push('/library') }}>
      {list.length ? <SongRow items={list} prefix="recent" size={size} /> : <Hint>Songs you write show up here.</Hint>}
    </BlockFrame>
  );
}

function PinnedBlock({ data, size }: { data: HomeData; size: BlockSize }) {
  const list = data.songs.filter((s) => s.pinned);
  return (
    <BlockFrame kind="pinned" title="Pinned">
      {list.length ? <SongRow items={list} prefix="pinned" size={size} /> : <Hint>Pin a song from its menu in Songs to keep it here.</Hint>}
    </BlockFrame>
  );
}

function StatusBlock({ data }: { data: HomeData }) {
  const t = useTheme();
  const names = { idea: 'Ideas', draft: 'Drafts', finished: 'Finished' };
  return (
    <BlockFrame kind="status" title="Where things stand">
      <Row style={{ gap: space.sm }}>
        {SONG_STATUSES.map((s) => (
          <Pressable key={s} onPress={() => router.push({ pathname: '/library', params: { status: s } })} accessibilityRole="button" testID={`status-${s}`} style={[cardStyle(t, { padded: true }), { flex: 1, alignItems: 'center', borderRadius: t.r.lg }]}>
            <Text style={[{ color: t.text }, displayText(t, 28)]}>{data.songs.filter((x) => x.status === s).length}</Text>
            <Text style={{ color: t.textDim, fontSize: font.small }}>{names[s]}</Text>
          </Pressable>
        ))}
      </Row>
    </BlockFrame>
  );
}

function IdeaBlock() {
  return (
    <View testID="block-idea">
      <IdeaCard onStart={() => void newSongFromHome()} />
    </View>
  );
}

function InboxBlock({ data, size }: { data: HomeData; size: BlockSize }) {
  const t = useTheme();
  return (
    <BlockFrame kind="inbox" title={`Inbox${data.ideaCount ? ` · ${data.ideaCount}` : ''}`} action={{ label: 'Open', onPress: () => router.push('/inbox') }}>
      {data.ideas.length ? (
        data.ideas.slice(0, size === 'large' ? 3 : 1).map((i) => (
          <Pressable key={i.id} onPress={() => router.push('/inbox')} style={[cardStyle(t, { padded: true }), { borderRadius: t.r.md, marginBottom: space.xs }]}>
            <Text style={{ color: t.text }} numberOfLines={2}>
              {i.text || 'An idea'}
            </Text>
          </Pressable>
        ))
      ) : (
        <Hint>Loose lines and recorded ideas wait here until they find a song.</Hint>
      )}
    </BlockFrame>
  );
}

function SetsBlock({ data }: { data: HomeData }) {
  const t = useTheme();
  return (
    <BlockFrame kind="sets" title="Setlists" action={{ label: 'All sets', onPress: () => router.push('/setlists') }}>
      {data.sets.length ? (
        data.sets.slice(0, 3).map((s) => (
          <Pressable key={s.id} onPress={() => router.push(`/setlist/${s.id}`)} style={[cardStyle(t, { padded: true }), { borderRadius: t.r.md, marginBottom: space.xs, flexDirection: 'row', alignItems: 'center' }]}>
            <Icon name="list-outline" size={18} color={t.accent} />
            <Text style={{ color: t.text, flex: 1, marginLeft: space.sm }}>{s.name}</Text>
            <Text style={{ color: t.textDim }}>
              {s.songs} {s.songs === 1 ? 'song' : 'songs'}
            </Text>
          </Pressable>
        ))
      ) : (
        <Hint>Build a set for your next show in Sets.</Hint>
      )}
    </BlockFrame>
  );
}

function StatsBlock() {
  return (
    <BlockFrame kind="stats" title="Your writing">
      <WritingStats />
    </BlockFrame>
  );
}

function GoalsBlock({ data }: { data: HomeData }) {
  const t = useTheme();
  return (
    <BlockFrame kind="goals" title="Goals">
      {data.goals.length ? (
        data.goals.map((g) => (
          <Pressable key={g.songId} onPress={() => openSongFromHome(g.songId)} style={[cardStyle(t, { padded: true }), { borderRadius: t.r.md, marginBottom: space.xs }]}>
            <Row>
              <Text style={{ color: t.text, flex: 1, fontWeight: '600' }} numberOfLines={1}>
                {g.title}
              </Text>
              <Text style={{ color: g.progress.status === 'overdue' ? t.danger : t.textDim, fontSize: font.small }}>{describeDue(g.progress.daysLeft)}</Text>
            </Row>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: t.surface2, marginTop: space.sm, overflow: 'hidden' }}>
              <View style={{ width: `${Math.round(g.progress.fraction * 100)}%`, height: 6, backgroundColor: g.progress.status === 'done' ? t.ok : t.accent }} />
            </View>
          </Pressable>
        ))
      ) : (
        <Hint>Set a goal on a song (Shape tab) and it shows here.</Hint>
      )}
    </BlockFrame>
  );
}

function MadeBlock({ data }: { data: HomeData }) {
  const t = useTheme();
  return (
    <BlockFrame kind="made" title="Videos and cards">
      {data.made.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Row style={{ gap: space.sm }}>
            {data.made.map((m) => (
              <Pressable key={`${m.kind}-${m.id}`} onPress={() => router.push(m.kind === 'video' ? `/video/${m.id}` : `/card/${m.songId}`)} style={[cardStyle(t, { padded: true }), { width: 140, borderRadius: t.r.lg }]}>
                <Icon name={m.kind === 'video' ? 'film-outline' : 'image-outline'} size={22} color={t.accent} />
                <Text style={{ color: t.text, marginTop: space.xs }} numberOfLines={2}>
                  {m.title || 'Untitled'}
                </Text>
                <Text style={{ color: t.textDim, fontSize: font.small }}>{m.kind === 'video' ? 'Lyric video' : 'Lyric card'}</Text>
              </Pressable>
            ))}
          </Row>
        </ScrollView>
      ) : (
        <Hint>Lyric videos and cards you make from a song's Export tab show up here.</Hint>
      )}
    </BlockFrame>
  );
}

export function HomeBlock({ kind, size, data }: { kind: BlockKind; size: BlockSize; data: HomeData }) {
  switch (kind) {
    case 'continue':
      return <ContinueBlock data={data} size={size} />;
    case 'quick':
      return <QuickBlock />;
    case 'recent':
      return <RecentBlock data={data} size={size} />;
    case 'pinned':
      return <PinnedBlock data={data} size={size} />;
    case 'status':
      return <StatusBlock data={data} />;
    case 'idea':
      return <IdeaBlock />;
    case 'inbox':
      return <InboxBlock data={data} size={size} />;
    case 'sets':
      return <SetsBlock data={data} />;
    case 'stats':
      return <StatsBlock />;
    case 'goals':
      return <GoalsBlock data={data} />;
    case 'made':
      return <MadeBlock data={data} />;
  }
}
