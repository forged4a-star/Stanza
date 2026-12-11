/** Everything Home shows, loaded each time Home comes into view. */
import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { goalProgress, type GoalProgress } from '../../core/song/goals';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushSaves } from '../../store/song';
import { currentWorldId } from '../../store/world';

export interface HomeData {
  loaded: boolean;
  songs: repo.SongListItem[];
  lastId: string | null;
  ideas: { id: string; text: string; kind: string }[];
  ideaCount: number;
  sets: repo.SetlistSummary[];
  goals: { songId: string; title: string; progress: GoalProgress }[];
  made: repo.MadeItem[];
}

const EMPTY: HomeData = { loaded: false, songs: [], lastId: null, ideas: [], ideaCount: 0, sets: [], goals: [], made: [] };

export function useHomeData(): { data: HomeData; reload: () => void } {
  const [data, setData] = useState<HomeData>(EMPTY);
  const seq = useRef(0);
  const load = useCallback(async () => {
    // only the newest load may show; a slower earlier one must not overwrite it
    const mine = ++seq.current;
    await flushSaves();
    const db = await getDb();
    const world = currentWorldId();
    const [songs, lastId, ideas, sets, goalRows, made] = await Promise.all([repo.listSongs(db, { world }), repo.lastOpenedSongId(db, world), repo.listIdeas(db, false, world), repo.listSetlists(db, world), repo.listGoals(db), repo.listRecentMade(db)]);
    const goals: HomeData['goals'] = [];
    for (const g of goalRows) {
      const doc = await repo.loadSong(db, g.songId);
      if (!doc) continue;
      const takes = (await repo.listRecordings(db, g.songId)).length;
      goals.push({ songId: g.songId, title: doc.song.title || 'Untitled', progress: goalProgress(g.goal, doc, takes) });
    }
    if (mine !== seq.current) return;
    setData({
      loaded: true,
      songs,
      lastId: lastId && songs.some((s) => s.id === lastId) ? lastId : (songs[0]?.id ?? null),
      ideas: ideas.slice(0, 3).map((i) => ({ id: i.id, text: i.text || (i.recording ? 'A recorded idea' : ''), kind: i.kind })),
      ideaCount: ideas.length,
      sets,
      goals,
      made,
    });
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  return { data, reload: () => void load() };
}
