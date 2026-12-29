/** The song parts of a world's page. Each takes the loaded data and draws itself. */
import { useSettings } from '../../store/settings';
import type { ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Fill, Pressable } from '../../ui/motion';
import { router } from 'expo-router';
import { describeDue } from '../../core/song/goals';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { Icon, Row, cardStyle } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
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

