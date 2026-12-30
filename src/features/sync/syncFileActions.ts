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
import { normalizeLibraryPrefs } from '../../core/library/view';
import { normalizeModules } from '../../core/ui/modules';
import { cleanTweaks } from '../../ui/tweaks';
import { useBackgrounds } from '../../store/backgrounds';
import { flushStudio, useStudio } from '../../store/studio';
import { EVERYTHING, type SyncScope } from '../../sync/scope';
import { collectSync, describeBundle, describeMerge, mergeSync, packSync, unpackSync } from '../../sync/syncFile';

const blobs = { read: readAudio, write: writeAudioNamed, has: hasAudio };

/** the look and the screen layout: what "use this device's look" copies */
const LOOK_KEYS = ['theme', 'custom', 'palette', 'modules', 'library'] as const satisfies readonly (keyof Settings)[];

/** the other device's look, with the same checks a normal start-up applies */
export function cleanLook(p: Record<string, unknown>): Partial<Settings> {
  const out: Partial<Settings> = {};
  if (p.theme === 'light' || p.theme === 'dark' || p.theme === 'system') out.theme = p.theme;
  if ('custom' in p) out.custom = cleanTweaks(p.custom);
  if (p.palette === 'calm' || p.palette === 'vivid' || p.palette === 'colorblind') out.palette = p.palette;
  if ('modules' in p) out.modules = normalizeModules(p.modules);
  if ('library' in p) out.library = normalizeLibraryPrefs(p.library);
  return out;
}

export function deviceKind(): string {
  if (Platform.OS === 'web') return 'computer';
  const { width, height } = Dimensions.get('window');
  return Math.min(width, height) >= 600 ? 'tablet' : 'phone';
}

/** "stanza-computer-…" for everything; a part of it is named after what it holds */
function fileName(scope: SyncScope, names: string[]): string {
  const slug = (names.length === 1 ? names[0] : '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  const what = scope.kind === 'all' ? '' : scope.kind === 'recordings' ? `recordings${slug ? `-${slug}` : ''}-` : `${slug || scope.kind}-`;
  return `stanza-${what}${deviceKind()}-${new Date().toISOString().slice(0, 10)}.stanza-sync`;
}

export async function makeSyncFile(scope: SyncScope = EVERYTHING): Promise<string> {
  await flushSaves();
  await flushStudio();
  const s = useSettings.getState();
  const prefs = Object.fromEntries(LOOK_KEYS.map((k) => [k, s[k]]));
  const { bundle, audio } = await collectSync(await getDb(), blobs, { device: deviceKind(), prefs, scope });
  const zip = packSync(bundle, audio);
  await shareFile(fileName(scope, bundle.scope?.names ?? []), 'application/zip', zip);
  return describeBundle(bundle);
}

/** Returns a one-line summary for a toast, or null if nothing was opened. */
export async function openSyncFile(): Promise<string | null> {
  const picked = await pickFile(['application/zip', 'application/octet-stream', '*/*']);
  if (!picked) return null;
  const { bundle, audio } = unpackSync(picked.bytes);
  const when = new Date(bundle.exportedAt).toLocaleString();
  const go = await confirm(
    `Merge from your ${bundle.device}?`,
    `${describeBundle(bundle)}, made ${when}.\n\n${
      bundle.scope?.kind === 'recordings'
        ? 'Only recordings are added. Your songs stay as they are. A take whose song is not on this device goes to the Inbox.'
        : `Newer copies win. When a song here gets replaced, your copy is kept in its Versions first. ${bundle.scope ? 'Nothing else on this device changes.' : 'Nothing is deleted except songs you deleted on the other device after editing them here.'}`
    }`,
    'Merge'
  );
  if (!go) return null;
  await flushSaves();
  await flushStudio();
  const report = await mergeSync(await getDb(), bundle, { audio, blobs });
  await useStudio.getState().load();
  await useBackgrounds.getState().load();
  if (report.prefs) {
    const look = await choose(`Also use the type and tools from your ${bundle.device}?`, [
      { label: 'Yes: same accent, type and tools', value: 'yes' },
      { label: 'No, keep this device as it is', value: 'no' },
    ]);
    if (look === 'yes') {
      useSettings.getState().set(cleanLook(report.prefs));
    }
  }
  return describeMerge(report);
}
