/**
 * Make and open sync files from the app: share one to the other device
 * (Quick Share, Drive, USB, email), then open it there to merge.
 */
import { Dimensions, Platform } from 'react-native';
import { hasAudio, readAudio, writeAudioNamed } from '../../audio/storage';
import { getDb } from '../../db/client';
import { pickFile, shareFile } from '../../platform/share';
import { flushSaves } from '../../store/song';
import { useSettings, type Settings } from '../../store/settings';
import { choose, confirm } from '../../ui/Dialogs';
import { normalizeHome } from '../../core/home/blocks';
import { normalizeLibraryPrefs } from '../../core/library/view';
import { normalizeModules } from '../../core/ui/modules';
import { sanitizeCustom } from '../../ui/lookCode';
import { lookById } from '../../ui/looks';
import { presetById } from '../../ui/presets';
import { flushStudio, useStudio } from '../../store/studio';
import { collectSync, describeMerge, mergeSync, packSync, unpackSync } from '../../sync/syncFile';

const blobs = { read: readAudio, write: writeAudioNamed, has: hasAudio };

/** the look and the screen layout: what "use this device's look" copies */
const LOOK_KEYS = ['preset', 'theme', 'look', 'custom', 'palette', 'modules', 'home', 'library', 'navLabels', 'startScreen'] as const satisfies readonly (keyof Settings)[];

/** the other device's look, with the same checks a normal start-up applies */
export function cleanLook(p: Record<string, unknown>): Partial<Settings> {
  const out: Partial<Settings> = {};
  if (p.theme === 'light' || p.theme === 'dark' || p.theme === 'system') out.theme = p.theme;
  if (typeof p.look === 'string') out.look = lookById(p.look).id;
  if (typeof p.preset === 'string') out.preset = presetById(p.preset).id;
  if ('custom' in p) out.custom = sanitizeCustom(p.custom);
  if (p.palette === 'calm' || p.palette === 'vivid' || p.palette === 'colorblind') out.palette = p.palette;
  if ('modules' in p) out.modules = normalizeModules(p.modules);
  if ('home' in p) out.home = normalizeHome(p.home);
  if ('library' in p) out.library = normalizeLibraryPrefs(p.library);
  if (typeof p.navLabels === 'boolean') out.navLabels = p.navLabels;
  if (p.startScreen === 'home' || p.startScreen === 'write') out.startScreen = p.startScreen;
  return out;
}

export function deviceKind(): string {
  if (Platform.OS === 'web') return 'computer';
  const { width, height } = Dimensions.get('window');
  return Math.min(width, height) >= 600 ? 'tablet' : 'phone';
}

export async function makeSyncFile(): Promise<string> {
  await flushSaves();
  await flushStudio();
  const s = useSettings.getState();
  const prefs = Object.fromEntries(LOOK_KEYS.map((k) => [k, s[k]]));
  const { bundle, audio } = await collectSync(await getDb(), blobs, { device: deviceKind(), prefs });
  const zip = packSync(bundle, audio);
  await shareFile(`stanza-${deviceKind()}-${new Date().toISOString().slice(0, 10)}.stanza-sync`, 'application/zip', zip);
  const live = bundle.songs.filter((x) => x.deletedAt === null).length;
  return `${live} ${live === 1 ? 'song' : 'songs'}, ${bundle.recordings.length} ${bundle.recordings.length === 1 ? 'take' : 'takes'}`;
}

/** Returns a one-line summary for a toast, or null if nothing was opened. */
export async function openSyncFile(): Promise<string | null> {
  const picked = await pickFile(['application/zip', 'application/octet-stream', '*/*']);
  if (!picked) return null;
  const { bundle, audio } = unpackSync(picked.bytes);
  const live = bundle.songs.filter((x) => x.deletedAt === null).length;
  const when = new Date(bundle.exportedAt).toLocaleString();
  const go = await confirm(
    `Merge from your ${bundle.device}?`,
    `${live} songs and ${bundle.recordings.length} takes, made ${when}.\n\nNewer copies win. When a song here gets replaced, your copy is kept in its Versions first. Nothing is deleted except songs you deleted on the other device after editing them here.`,
    'Merge'
  );
  if (!go) return null;
  await flushSaves();
  await flushStudio();
  const report = await mergeSync(await getDb(), bundle, { audio, blobs });
  await useStudio.getState().load();
  if (report.prefs) {
    const look = await choose(`Also use the look from your ${bundle.device}?`, [
      { label: 'Yes: same look and screen layout', value: 'yes' },
      { label: 'No, keep this device as it is', value: 'no' },
    ]);
    if (look === 'yes') {
      useSettings.getState().set(cleanLook(report.prefs));
    }
  }
  return describeMerge(report);
}
