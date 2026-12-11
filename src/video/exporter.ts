/**
 * Phone export: hands the render plan to the native encoder
 * (modules/stanza-video, Media3 on Android), with the files it needs: the
 * clips, the sound and the bundled fonts.
 */
import { Asset } from 'expo-asset';
import { File, Paths } from 'expo-file-system';
import StanzaVideo from '../../modules/stanza-video';
import { playableUri } from '../audio/storage';
import { safeFileName } from '../core/export/formats';
import { LOOKS } from '../core/video/looks';
import { fontFor } from '../core/video/measure';
import { planForNative, type RenderPlan } from '../core/video/plan';
import type { Background } from '../core/video/types';
import { ASSETS } from '../ui/fonts';
import { clipUri } from './media';

export interface ExportResult {
  uri: string;
  name: string;
  mime: string;
  skipped: string[];
  bytes?: Uint8Array;
}

/** The phone cannot write a transparent video, and needs the native encoder (not in Expo Go). */
export const canExport = (background: Background) => background !== 'transparent' && !!StanzaVideo;

async function fontPaths(plan: RenderPlan): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const families = new Set<string>();
  for (const l of plan.lines) for (const w of [1, 2, 3] as const) families.add(fontFor(LOOKS[l.look], w));
  for (const f of families) {
    const mod = (ASSETS as Record<string, number>)[f];
    if (!mod) continue;
    try {
      const a = Asset.fromModule(mod);
      await a.downloadAsync();
      if (a.localUri) out[f] = a.localUri;
    } catch {
      // that family falls back to the system font
    }
  }
  return out;
}

export async function exportVideo(plan: RenderPlan, onProgress: (f: number) => void, signal: AbortSignal, name = 'Lyric video'): Promise<ExportResult> {
  const native = StanzaVideo;
  if (!native) throw new Error('Video export needs the full Stanza app (it is not available in Expo Go).');
  if (plan.solid === 'transparent') throw new Error('Phones cannot save a transparent video. Use the green screen or black overlay.');
  const clipUris = await Promise.all(plan.clips.map((c) => clipUri(c.file).catch(() => '')));
  const soundUri = plan.sound ? await playableUri(plan.sound.file) : null;
  const fonts = await fontPaths(plan);
  const file = `${safeFileName(name)}${plan.background === 'green' ? ' (green screen)' : plan.background === 'black' ? ' (black)' : ''}.mp4`;
  const out = new File(Paths.cache, file);
  const sub = native.addListener('progress', (e) => onProgress(Math.max(0, Math.min(1, e.fraction))));
  const onAbort = () => native.cancel();
  signal.addEventListener('abort', onAbort);
  try {
    await native.export(planForNative(plan), out.uri, clipUris, soundUri, fonts);
    if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
  } catch (e) {
    if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError');
    throw e;
  } finally {
    sub.remove();
    signal.removeEventListener('abort', onAbort);
  }
  onProgress(1);
  return { uri: out.uri, name: file, mime: 'video/mp4', skipped: [] };
}
