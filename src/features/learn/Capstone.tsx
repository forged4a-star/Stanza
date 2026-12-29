/** The last project: two connected songs. It finishes itself when both have a feeling and a demo and you've done the two checks. */
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import type { TwoSongs } from '../../core/studio/progress';
import type { CraftLesson } from '../../core/studio/songcraft';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { useStudio } from '../../store/studio';
import { Button, cardStyle, Field, Icon, Row, ToggleRow } from '../../ui/kit';
import { displayText, font, space, useTheme } from '../../ui/theme';
import { pickSong } from './openTool';

interface Half {
  title: string;
  feeling: boolean;
  demo: boolean;
}
const EMPTY: TwoSongs = { a: '', b: '', cold: false, shared: '', t: 0 };

async function look(id: string): Promise<Half | null> {
  if (!id) return null;
  const db = await getDb();
  const doc = await repo.loadSong(db, id);
  if (!doc) return null;
  return { title: doc.song.title || 'Untitled', feeling: !!(await repo.getSongNotes(db, id)).feeling.trim(), demo: (await repo.listRecordings(db, id)).length > 0 };
}

export function Capstone({ L }: { L: CraftLesson }) {
  const t = useTheme();
  const two = useStudio((x) => x.s.two) ?? EMPTY;
  const done = useStudio((x) => !!x.s.done[L.id]);
  const edit = useStudio((x) => x.edit);
  const [seen, setSeen] = useState<{ a: Half | null; b: Half | null }>({ a: null, b: null });
  const set = (p: Partial<TwoSongs>) => edit((s) => void (s.two = { ...EMPTY, ...s.two, ...p, t: Date.now() }));
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void Promise.all([look(two.a), look(two.b)]).then(([a, b]) => live && setSeen({ a, b }));
      return () => void (live = false);
    }, [two.a, two.b])
  );
  const ready = [seen.a, seen.b].every((x) => x?.feeling && x.demo) && two.a !== two.b && two.cold && !!two.shared.trim();
  useEffect(() => {
    if (ready && !done) edit((s) => void ((s.done[L.id] = 1), (s.drills[L.id] = 1)));
  }, [ready, done, edit, L.id]);

  const tick = (on: boolean, text: string) => (
    <Row style={{ gap: space.sm }}>
      <Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={19} color={on ? t.ok : t.textDim} />
      <Text style={{ color: on ? t.text : t.textDim, fontSize: font.body }}>{text}</Text>
    </Row>
  );
  const half = (k: 'a' | 'b', name: string) => {
    const h = seen[k];
    return (
      <View style={[cardStyle(t, { padded: true }), { gap: space.md, padding: space.lg, borderRadius: t.r.xl }]} testID={`capstone-${k}`}>
        <Text style={[{ color: t.text }, displayText(t, 21)]}>{h?.title ?? name}</Text>
        {h && tick(h.feeling, 'Its feeling, in one line')}
        {h && tick(h.demo, 'A demo recorded')}
        <Row style={{ flexWrap: 'wrap' }}>
          {h && <Button compact kind="primary" title="Open it" onPress={() => router.push(`/song/${two[k]}?open=song` as never)} />}
          <Button
            compact
            title={h ? 'Choose another' : 'Choose a song'}
            onPress={async () => {
              const id = await pickSong(name, [two[k === 'a' ? 'b' : 'a']]);
              if (id) set({ [k]: id });
            }}
            testID={`capstone-${k}-pick`}
          />
        </Row>
      </View>
    );
  };
  return (
    <View style={{ gap: space.md, marginTop: space.lg }}>
      {half('a', 'The first song')}
      {half('b', 'The second song')}
      <ToggleRow flush label="Both pass the cold test" hint="Each one landed for someone who hadn’t heard the other" value={two.cold} onChange={(cold) => set({ cold })} testID="capstone-cold" />
      <Field label="What do they share?" value={two.shared} onChangeText={(shared) => set({ shared })} placeholder="A sound, a phrase or an image that lives in both" testID="capstone-shared" />
      {done && (
        <Text style={[{ color: t.text }, displayText(t, 24)]} testID="lesson-result">
          Both demos are in. You finished the track.
        </Text>
      )}
    </View>
  );
}
