import { openCode } from '../features/share/openCode';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { dumpLibrary } from '../db/repo';
import { getDb } from '../db/client';
import { shareFile } from '../platform/share';
import { useSettings } from '../store/settings';
import { askText, toast } from '../ui/Dialogs';
import { makeSyncFile, openSyncFile } from '../features/sync/syncFileActions';
import { shareSafetyCopy } from '../features/page/safety';
import { VolumeSlider } from '../features/chords/VolumeSlider';
import { engineStats, previewChord } from '../audio/engine';
import { useEffect, useState } from 'react';
import { loadSyncConfig, runSync, saveSyncConfig, startAutoSync, useSync } from '../sync/runner';
import { Button, Field, Group, ListItem, Row, Segmented, ToggleRow } from '../ui/kit';
import { Page } from '../ui/Page';
import { font, space, useTheme } from '../ui/theme';

export default function SettingsScreen() {
  const t = useTheme();
  const s = useSettings();
  return (
    <Page title="Settings" home="/" gap={0}>
      <Group>
        <ListItem icon="color-palette-outline" title="Appearance" subtitle="Backgrounds, light or dark, accent, type, and which tools show" onPress={() => router.push('/appearance')} testID="open-appearance" />
        <ToggleRow icon="sparkles-outline" label="Daily card" hint="A writing prompt one day, a practice tip the next. Prompts only; never lyrics." value={s.dailyIdea} onChange={(v) => s.set({ dailyIdea: v, ideaHiddenDay: null })} testID="toggle-daily-idea" />
        <ListItem icon="stats-chart-outline" title="Your progress" subtitle="Writing, practice and your streak" onPress={() => router.push('/progress' as never)} testID="open-progress" />
      </Group>
      <Group title="Writing screen" pad>
        <Segmented
          value={s.writingPage}
          onChange={(v) => s.set({ writingPage: v })}
          options={[
            { value: 'new', label: 'Quiet page' },
            { value: 'old', label: 'Tabs and tools' },
          ]}
          testID="writing-page"
        />
        <Text style={{ color: t.textFaint, fontSize: font.small, marginTop: 4 }}>The same songs either way.</Text>
      </Group>
      <Group title="Lyric cards" pad>
          <Field label="Artist name on cards" value={s.artistName} onChangeText={(v) => s.setLive({ artistName: v })} placeholder="e.g. Sam Rivers" testID="settings-artist" />
          <Field label="Handle on cards" value={s.handle} onChangeText={(v) => s.setLive({ handle: v })} placeholder="@yourname" autoCapitalize="none" autoCorrect={false} testID="settings-handle" />
      </Group>
      <Group title="Chord player" pad>
          <VolumeSlider />
          <Text style={{ color: t.textDim, fontSize: font.small, marginTop: space.sm }}>Sound output</Text>
          <Segmented
            value={s.audioMode}
            onChange={(v) => s.set({ audioMode: v })}
            options={[
              { value: 'smooth', label: 'Smooth' },
              { value: 'fast', label: 'Fastest' },
            ]}
            testID="audio-mode"
          />
          <Text style={{ color: t.textFaint, fontSize: font.small, marginTop: 4 }}>
            Smooth is recommended: it uses bigger audio buffers so playback never crackles. Fastest reacts a little quicker to taps but can crackle on some phones.
          </Text>
          <AudioInfo />
      </Group>
      <Group title="Help from the app">
        <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20, paddingHorizontal: space.lg, paddingTop: space.md }}>
          By default the app only looks things up (rhymes, words, chords) and asks questions to help you say what you mean. It never writes or finishes lyrics for you.
        </Text>
        <ToggleRow
          label="Let AI write or complete lyrics"
          hint="Off. No lyric-writing model is installed in this version, so turning this on changes nothing yet."
          value={s.aiWritesLyrics}
          onChange={(v) => s.set({ aiWritesLyrics: v })}
          testID="ai-writes-toggle"
        />
      </Group>
      <SyncSettings />
      <Group title="Your data">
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
        {s.safetyCopy && (
          <ListItem
            icon="shield-checkmark-outline"
            title="Copy from before the quiet page"
            subtitle={`${s.safetyCopy.songs} ${s.safetyCopy.songs === 1 ? 'song' : 'songs'} as they were on ${new Date(s.safetyCopy.at).toLocaleDateString()}. Opens like a sync file. Audio is not in it.`}
            onPress={() => void shareSafetyCopy().catch(() => toast('That copy could not be opened.'))}
            testID="safety-copy"
          />
        )}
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
      </Group>
      <Text style={{ color: t.textFaint, fontSize: font.small, lineHeight: 19, marginTop: space.xl }}>
          Everything is stored on this device and works without internet. Rhyme and pronunciation data: CMU Pronouncing Dictionary. Thesaurus and definitions: Princeton WordNet.
      </Text>
    </Page>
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
    <Group title="Backup, sync and co-writing (optional)" pad>
      <Text style={{ color: t.textDim, fontSize: font.small + 1, lineHeight: 20 }}>Everything works offline. To back up, sync between devices and share songs for co-writing, run a Stanza server (see server/README) and enter it here.</Text>
      <Field label="Server address" value={url} onChangeText={setUrl} onBlur={save} placeholder="https://songs.example.com" autoCapitalize="none" autoCorrect={false} testID="sync-url" />
      <Field label="Sync key" value={token} onChangeText={setToken} onBlur={save} placeholder="the server's STANZA_TOKEN" autoCapitalize="none" autoCorrect={false} secureTextEntry testID="sync-token" />
      <Field label="Your name for co-writers" value={name} onChangeText={setName} onBlur={save} placeholder="e.g. Sam" testID="sync-name" />
      <ToggleRow flush label="Sync automatically" hint="On start, every 5 minutes and when you leave the app" value={sync.config.enabled} onChange={async (v) => (await saveSyncConfig({ enabled: v }), await startAutoSync())} testID="sync-auto" />
      <Row>
        <Button title="Sync now" icon="sync" busy={sync.status === 'syncing'} onPress={async () => (await save(), await runSync())} disabled={!url || !token} testID="sync-now" />
        <Text style={{ color: sync.status === 'error' ? t.danger : t.textDim, fontSize: font.small, flex: 1 }} testID="sync-status">
          {sync.status === 'ok' ? `Synced: ${sync.message}` : sync.message || `Last sync: ${when}`}
        </Text>
      </Row>
    </Group>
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
