/** A still frame from a video at a time (phone), cached. Used by the preview during rapid-fire bursts. */
import * as VideoThumbnails from 'expo-video-thumbnails';

const cache = new Map<string, string>();

export async function stillFrame(uri: string, seconds: number): Promise<string | null> {
  const key = `${uri}@${Math.round(seconds * 10)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  try {
    const { uri: still } = await VideoThumbnails.getThumbnailAsync(uri, { time: Math.max(0, Math.round(seconds * 1000)), quality: 0.6 });
    if (cache.size > 200) cache.clear();
    cache.set(key, still);
    return still;
  } catch {
    return null;
  }
}
