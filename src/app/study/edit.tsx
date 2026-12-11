/** Paste a song onto the Study shelf, or edit one that is there. */
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from '../../db/client';
import { addStudy, getStudy, updateStudy } from '../../db/studies';
import { readClipboard } from '../../platform/clipboard';
import { toast } from '../../ui/Dialogs';
import { Button, Field, IconButton, Row, pageStyle } from '../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';

export default function StudyEdit() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [text, setText] = useState('');
  useEffect(() => {
    if (!id) return;
    void getDb()
      .then((db) => getStudy(db, id))
      .then((s) => {
        if (!s) return;
        setTitle(s.title);
        setArtist(s.artist);
        setText(s.text);
      });
  }, [id]);

  const save = async () => {
    const db = await getDb();
    if (id) {
      await updateStudy(db, id, { title, artist, text });
      router.back();
    } else {
      const s = await addStudy(db, { title, artist, text });
      router.replace(`/study/${s.id}`);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[pageStyle(t), { paddingTop: insets.top }]} testID="study-edit-page">
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="close" label="Cancel" onPress={() => (router.canGoBack() ? router.back() : router.replace('/study'))} testID="study-cancel" />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, 20)]}>{id ? 'Edit study' : 'Paste a song'}</Text>
        <Button compact kind="primary" icon="checkmark" title={id ? 'Save' : 'Study it'} disabled={!text.trim()} onPress={() => void save()} testID="study-save" />
      </Row>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl + insets.bottom, maxWidth: 760, width: '100%', alignSelf: 'center' }}>
        <Field label="Title" value={title} onChangeText={setTitle} placeholder="Taken from the first line if left empty" testID="study-title" />
        <Field label="Artist" value={artist} onChangeText={setArtist} placeholder="Who wrote or sang it" testID="study-artist" />
        <View style={{ gap: 4 }}>
          <Row>
            <Text style={{ flex: 1, color: t.textDim, fontSize: font.small, fontWeight: '600' }}>Lyrics</Text>
            <Button
              compact
              icon="clipboard-outline"
              title="Paste"
              onPress={async () => {
                const clip = await readClipboard();
                if (clip?.trim()) setText(clip);
                else toast('The clipboard is empty.');
              }}
              testID="study-paste-clip"
            />
          </Row>
          <Field
            value={text}
            onChangeText={setText}
            multiline
            placeholder={'Paste the lyrics here. Labels like [Chorus] help, but sections are also found from blank lines and repeats.'}
            accessibilityLabel="Lyrics"
            testID="study-text"
            style={{ minHeight: 320, textAlignVertical: 'top', paddingTop: space.sm }}
          />
        </View>
        <Text style={{ color: t.textFaint, fontSize: font.small }}>Songs on the shelf stay on this device and in your own sync file. They never mix with your songs.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
