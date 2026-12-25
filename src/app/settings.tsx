import { openCode } from '../features/share/openCode';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dumpLibrary } from '../db/repo';
import { getDb } from '../db/client';
import { shareFile } from '../platform/share';
import { useSettings } from '../store/settings';
import { askText, toast } from '../ui/Dialogs';
import { makeSyncFile, openSyncFile } from '../features/sync/syncFileActions';
import { VolumeSlider } from '../features/chords/VolumeSlider';
import { engineStats, previewChord } from '../audio/engine';
import { useEffect, useState } from 'react';
import { loadSyncConfig, runSync, saveSyncConfig, startAutoSync, useSync } from '../sync/runner';
import { Button, Field, pageStyle } from '../ui/kit';
import { IconButton, ListItem, Row, SectionTitle, Segmented, ToggleRow } from '../ui/kit';
import { font, space, TAP, useTheme, displayText } from '../ui/theme';

export default function SettingsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const s = useSettings();
  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]}>
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, font.title + 2)]} accessibilityRole="header">
          Settings
        </Text>
      </Row>
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <ListItem icon="color-palette-outline" title="Appearance" subtitle="Backgrounds, light or dark, accent, type, and which tools show" onPress={() => router.push('/appearance')} testID="open-appearance" />
        <ToggleRow label="Daily card" hint="A writing prompt one day, a practice tip the next. Prompts only; never lyrics." value={s.dailyIdea} onChange={(v) => s.set({ dailyIdea: v, ideaHiddenDay: null })} testID="toggle-daily-idea" />
        <View style={{ paddingHorizontal: space.lg }}>
          <SectionTitle>Lyric cards</SectionTitle>
          <Field label="Artist name on cards" value={s.artistName} onChangeText={(v) => s.setLive({ artistName: v })} placeholder="e.g. Sam Rivers" testID="settings-artist" />
          <Field label="Handle on cards" value={s.handle} onChangeText={(v) => s.setLive({ handle: v })} placeholder="@yourname" autoCapitalize="none" autoCorrect={false} testID="settings-handle" />
          <SectionTitle>Chord player</SectionTitle>
          <VolumeSlider />
          <Text style={{ color: t.textDim, fontSize: font.small, marginTop: space.sm }}>Sound output</Text>
          <Segmented
            value={s.audioMode}
            onChange={(v) => s.set({ audioMode: v })}
            options={[
              { value: 'smooth', label: 'Smooth (recommended)' },
              { value: 'fast', label: 'Fastest response' },
            ]}
            testID="audio-mode"
          />
          <Text style={{ color: t.textFaint, fontSize: font.small, marginTop: 4 }}>
            Smooth uses bigger audio buffers so playback never crackles. Fastest response reacts a little quicker to taps but can crackle on some phones.
          </Text>
          <AudioInfo />
        </View>
        <ListItem icon="stats-chart-outline" title="Your progress" subtitle="Writing, practice and your streak" onPress={() => router.push('/progress' as never)} testID="open-progress" />
        <View style={{ paddingHorizontal: space.lg }}>
          <SectionTitle>Help from the app</SectionTitle>
          <Text style={{ color: t.textDim, fontSize: font.small, lineHeight: 19 }}>
            By default the app only looks things up (rhymes, words, chords) and asks questions to help you say what you mean. It never writes or finishes lyrics for you.
          </Text>
        </View>
        <ToggleRow
          label="Let AI write or complete lyrics"
          hint="Off. No lyric-writing model is installed in this version, so turning this on changes nothing yet."
          value={s.aiWritesLyrics}
          onChange={(v) => s.set({ aiWritesLyrics: v })}
          testID="ai-writes-toggle"
        />
        <SyncSettings />
        <View style={{ paddingHorizontal: space.lg }}>
          <SectionTitle>Your data</SectionTitle>
        </View>
        <ListItem
          icon="phone-portrait-outline"
          title="Make a sync file"
          subtitle="Every song, take, idea, setlist and your progress in one file. Send it to your tablet or PC (Quick Share, Drive, USB) and open it there."
          onPress={async () => {
            try {
              toast(`Sync file made: ${await makeSyncFile()}`);
            } catch (e) {
              toast(String((e as Error).message ?? e));
            }
          }}
          testID="make-sync-file"
        />
        <ListItem
          icon="git-merge-outline"
          title="Open a sync file"
          subtitle="Merge one made on another device. Newer copies win; yours are kept in Versions."
          onPress={async () => {
            try {
              const done = await openSyncFile();
              if (done) toast(done);
            } catch (e) {
              toast(String((e as Error).message ?? e));
            }
          }}
          testID="open-sync-file"
        />
        <ListItem
          icon="gift-outline"
          title="Paste a code"
          subtitle="Songs, macros, strums or card styles from a friend, another Stanza, or the piano chord app."
          onPress={async () => {
            const text = await askText('Paste a code', '', { ok: 'Open', placeholder: 'STZ1.…', multiline: true });
            if (text) await openCode(text);
          }}
          testID="paste-code"
        />
        <ListItem
          icon="cloud-download-outline"
          title="Back up all songs (JSON)"
          subtitle="Everything except audio. Use Project ZIP per song for takes."
          onPress={async () => {
            const dump = await dumpLibrary(await getDb());
            await shareFile(`stanza-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', JSON.stringify(dump));
            toast(`Backed up ${dump.songs.length} songs`);
          }}
        />
        <Text style={{ color: t.textFaint, fontSize: font.small, padding: space.lg }}>
          Everything is stored on this device and works without internet. Rhyme and pronunciation data: CMU Pronouncing Dictionary. Thesaurus and definitions: Princeton WordNet.
        </Text>
      </ScrollView>
    </View>
  );
}

function SyncSettings() {
  const t = useTheme();
  const sync = useSync();
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [name, setName] = useState('');
  useEffect(() => {
    void loadSyncConfig().then((c) => {
      setUrl(c.url);
      setToken(c.token);
      setName(c.name);
    });
  }, []);
  const save = async () => {
    await saveSyncConfig({ url: url.trim().replace(/\/+$/, ''), token: token.trim(), name: name.trim() });
    await startAutoSync();
  };
  const when = sync.config.lastSyncAt ? new Date(sync.config.lastSyncAt).toLocaleString() : 'never';
  return (
    <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
      <SectionTitle>Backup, sync and co-writing (optional)</SectionTitle>
      <Text style={{ color: t.textDim, fontSize: font.small }}>Everything works offline. To back up, sync between devices and share songs for co-writing, run a Stanza server (see server/README) and enter it here.</Text>
      <Field label="Server address" value={url} onChangeText={setUrl} onBlur={save} placeholder="https://songs.example.com" autoCapitalize="none" autoCorrect={false} testID="sync-url" />
      <Field label="Sync key" value={token} onChangeText={setToken} onBlur={save} placeholder="the server's STANZA_TOKEN" autoCapitalize="none" autoCorrect={false} secureTextEntry testID="sync-token" />
      <Field label="Your name for co-writers" value={name} onChangeText={setName} onBlur={save} placeholder="e.g. Sam" testID="sync-name" />
      <ToggleRow label="Sync automatically" hint="On start, every 5 minutes and when you leave the app" value={sync.config.enabled} onChange={async (v) => (await saveSyncConfig({ enabled: v }), await startAutoSync())} testID="sync-auto" />
      <Row>
        <Button title="Sync now" icon="sync" busy={sync.status === 'syncing'} onPress={async () => (await save(), await runSync())} disabled={!url || !token} testID="sync-now" />
        <Text style={{ color: sync.status === 'error' ? t.danger : t.textDim, fontSize: font.small, flex: 1 }} testID="sync-status">
          {sync.status === 'ok' ? `Synced: ${sync.message}` : sync.message || `Last sync: ${when}`}
        </Text>
      </Row>
    </View>
  );
}

/** What the audio engine is doing: useful when something sounds wrong. */
function AudioInfo() {
  const t = useTheme();
  const [info, setInfo] = useState('');
  return (
    <View style={{ gap: space.sm }}>
      <Button
        compact
        title="Play a test chord"
        icon="musical-note-outline"
        onPress={() => {
          previewChord('C', useSettings.getState().instrument);
          const e = engineStats();
          setInfo(`Output ${e.sampleRate} Hz · ${e.latency === 'playback' ? 'smooth' : 'fast'} mode · ${e.buffers} sounds ready · ${e.voices} sources playing · volume ${Math.round(e.volume * 100)}%`);
        }}
        testID="audio-test"
      />
      {!!info && (
        <Text style={{ color: t.textDim, fontSize: font.small }} testID="audio-info">
          {info}
        </Text>
      )}
    </View>
  );
}
