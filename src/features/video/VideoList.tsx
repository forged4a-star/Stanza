/** The song's saved lyric videos, and the button to make a new one. */
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { flushSaves } from '../../store/song';
import { useVideo } from '../../store/video';
import { choose, confirm } from '../../ui/Dialogs';
import { Button, ListItem } from '../../ui/kit';
import { font, useTheme } from '../../ui/theme';
import { deleteClipFiles } from '../../video/media';

export async function makeVideo(songId: string, recordingId?: string) {
  await flushSaves();
  const id = await useVideo.getState().create(songId, { recordingId });
  router.push(`/video/${id}`);
}

export function VideoList({ songId }: { songId: string }) {
  const t = useTheme();
  const [videos, setVideos] = useState<{ id: string; title: string; updatedAt: number }[]>([]);
  const load = useCallback(async () => setVideos(await repo.listVideos(await getDb(), songId)), [songId]);
  // reload whenever the song screen comes back into view (a video was just made or deleted)
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );
  const menu = async (v: { id: string; title: string }) => {
    const c = await choose(v.title, [{ label: 'Delete video', value: 'delete', danger: true }]);
    if (c !== 'delete') return;
    if (!(await confirm('Delete this video?', 'The song and its takes stay.', 'Delete', true))) return;
    const db = await getDb();
    const gone = await repo.deleteVideo(db, v.id);
    if (gone?.clips.length && (await confirm('Also delete its clips from Stanza?', 'Your gallery copies are not touched.', 'Delete clips', true))) await deleteClipFiles(gone.clips.map((c) => c.file));
    void load();
  };
  return (
    <View>
      <Button kind="primary" icon="film-outline" title="Make a lyric video" onPress={() => void makeVideo(songId)} testID="make-video" />
      {videos.map((v) => (
        <ListItem key={v.id} icon="film-outline" title={v.title} subtitle={`Edited ${new Date(v.updatedAt).toLocaleDateString()}`} onPress={() => router.push(`/video/${v.id}`)} onLongPress={() => void menu(v)} testID={`video-${v.title}`} />
      ))}
      {videos.length > 0 && <Text style={{ color: t.textFaint, fontSize: font.small }}>Long-press a video to delete it.</Text>}
    </View>
  );
}
