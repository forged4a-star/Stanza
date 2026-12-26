/** The song parts of a world's page. Each takes the loaded data and draws itself. */
import { SongLine } from '../library/SongLine';
import { useSettings } from '../../store/settings';
import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Fill, Pressable } from '../../ui/motion';
import { router } from 'expo-router';
import { SONG_STATUSES } from '../../core/model';
import { describeDue } from '../../core/song/goals';
import { songProgress } from '../../core/song/progress';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { Icon, Row, cardStyle, type IconName } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { startCapture } from '../capture/capture';
import { IdeaCard } from '../ideas/IdeaCard';
import type { HomeData } from './useHomeData';
import { currentWorldId } from '../../store/world';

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
export function BlockFrame({ kind, title, action, children }: { kind: string; title: string; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  const t = useTheme();
  return (
    <View testID={`block-${kind}`} style={{ marginTop: space.xl }}>
      <Row style={{ marginBottom: space.sm, alignItems: 'center' }}>
        <Text style={[{ flex: 1, color: t.text }, displayText(t, 22)]} accessibilityRole="header">{title}</Text>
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

/** The one big thing on a world's page: the song you were in, one tap away. */
export function ContinueBlock({ data }: { data: HomeData }) {
  const t = useTheme();
  const s = data.songs.find((x) => x.id === data.lastId);
  const p = s && songProgress({ title: s.title, ...s.progress });
  const on = t.accentText;
  return (
    <View testID="block-continue">
      <Pressable
        onPress={() => (s ? openSongFromHome(s.id) : void newSongFromHome())}
        accessibilityRole="button"
        accessibilityLabel={s ? `Continue ${s.title || 'Untitled'}` : 'Start a song'}
        testID="continue-open"
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.xl, borderRadius: t.r.xl, backgroundColor: t.accent }}
      >
        <View style={{ flex: 1 }}>
          <Text style={[{ color: on }, displayText(t, 26)]} numberOfLines={2}>
            {s ? s.title || 'Untitled' : 'Start a song'}
          </Text>
          <Text style={[{ color: on, fontSize: font.body, marginTop: 2 }, s && t.fonts.lyric ? { fontFamily: t.fonts.lyric } : null]} numberOfLines={2}>
            {s ? s.preview || 'No words yet' : 'No songs yet. Your first one is a tap away.'}
          </Text>
          {p?.next && <Text style={{ color: on, fontSize: font.small + 1, marginTop: space.md, fontWeight: '700' }}>Next: {p.next.hint}</Text>}
        </View>
        <Icon name={s ? 'arrow-forward' : 'add'} size={28} color={on} />
      </Pressable>
    </View>
  );
}

export function QuickBlock() {
  const t = useTheme();
  const items: { icon: IconName; label: string; onPress: () => void; id: string }[] = [
    { icon: 'create-outline', label: 'Song', onPress: () => void newSongFromHome(), id: 'quick-new' },
    { icon: 'document-outline', label: 'Draft', onPress: () => void newSongFromHome({ draft: true }), id: 'quick-draft' },
    { icon: 'mic-outline', label: 'Record', onPress: () => startCapture({ songId: null, label: 'Idea' }), id: 'quick-record' },
    { icon: 'download-outline', label: 'Import', onPress: () => router.push({ pathname: '/library', params: { import: '1' } }), id: 'quick-import' },
    { icon: 'search', label: 'Search', onPress: () => router.push({ pathname: '/library', params: { search: '1' } }), id: 'quick-search' },
  ];
  return (
    <View testID="block-quick" style={[cardStyle(t), { flexDirection: 'row', marginTop: space.md, borderRadius: t.r.xl, paddingHorizontal: space.xs }]}>
      {items.map((it) => (
        <Pressable key={it.id} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={it.label} testID={it.id} style={({ pressed }) => [{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 76 }, pressed && { opacity: 0.7 }]}>
          <Icon name={it.icon} size={23} color={t.accent} />
          <Text style={{ color: t.text, fontSize: font.small, fontWeight: '600' }} numberOfLines={1}>
            {it.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function SongList({ items, prefix }: { items: repo.SongListItem[]; prefix: string }) {
  return (
    <View style={{ gap: space.xs }}>
      {items.map((s, i) => (
        <SongLine key={s.id} s={s} onPress={() => openSongFromHome(s.id)} testID={`${prefix}-${i}`} />
      ))}
    </View>
  );
}

export function RecentBlock({ data }: { data: HomeData }) {
  return (
    <BlockFrame kind="recent" title="Recent" action={{ label: 'All songs', onPress: () => router.push('/library') }}>
      <SongList items={data.songs.slice(0, 5)} prefix="recent" />
    </BlockFrame>
  );
}

export function PinnedBlock({ data }: { data: HomeData }) {
  return (
    <BlockFrame kind="pinned" title="Pinned">
      <SongList items={data.songs.filter((s) => s.pinned)} prefix="pinned" />
    </BlockFrame>
  );
}

/** Three numbers in a row, each a way into the song list. */
export function StatusBlock({ data }: { data: HomeData }) {
  const t = useTheme();
  const names = { idea: ['idea', 'ideas'], draft: ['draft', 'drafts'], finished: ['finished', 'finished'] };
  return (
    <View testID="block-status" style={{ flexDirection: 'row', gap: space.xl, marginTop: space.xl }}>
      {SONG_STATUSES.map((s) => {
        const n = data.songs.filter((x) => x.status === s).length;
        return (
          <Pressable key={s} onPress={() => router.push({ pathname: '/library', params: { status: s } })} accessibilityRole="button" accessibilityLabel={`${n} ${names[s][n === 1 ? 0 : 1]}`} testID={`status-${s}`} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={[{ color: n ? t.text : t.textDim }, displayText(t, 34)]}>{n}</Text>
            <Text style={{ color: t.textDim, fontSize: font.body }}>{names[s][n === 1 ? 0 : 1]}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function IdeaBlock() {
  return (
    <View testID="block-idea">
      <IdeaCard onStart={() => void newSongFromHome()} />
    </View>
  );
}

export function InboxBlock({ data }: { data: HomeData }) {
  const t = useTheme();
  return (
    <BlockFrame kind="inbox" title={`Inbox${data.ideaCount ? ` · ${data.ideaCount}` : ''}`} action={{ label: 'Open', onPress: () => router.push('/inbox') }}>
      {data.ideas.length ? (
        data.ideas.map((i) => (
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

export function SetsBlock({ data }: { data: HomeData }) {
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

export function GoalsBlock({ data }: { data: HomeData }) {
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
            <Fill value={g.progress.fraction} height={5} color={g.progress.status === 'done' ? t.ok : t.accent} track={t.surface2} style={{ marginTop: space.sm }} />
          </Pressable>
        ))
      ) : (
        <Hint>Set a goal on a song (Shape tab) and it shows here.</Hint>
      )}
    </BlockFrame>
  );
}

export function MadeBlock({ data }: { data: HomeData }) {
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

