/**
 * Clips and imported sound files for lyric videos (browser and desktop).
 * Bytes live in the app's database like takes do; very large files are
 * refused because a browser holds them in memory.
 */
import { newId } from '../core/util/id';
import type { ClipRef } from '../core/video/types';
import { decodeStored } from '../audio/decode';
import { writeAudio } from '../audio/storage';
import { getDb } from '../db/client';
import { toast } from '../ui/Dialogs';

export const MAX_CLIP_BYTES = 200 * 1024 * 1024;

const urls = new Map<string, string>();

function pickBrowserFiles(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.style.display = 'none';
    input.onchange = () => {
      resolve(Array.from(input.files ?? []));
      input.remove();
    };
    // a cancelled picker never fires change; nothing is waiting on it in that case
    document.body.appendChild(input);
    input.click();
  });
}

function videoDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? v.duration : 0);
    v.onerror = () => resolve(0);
    v.src = url;
  });
}

export async function addClipFiles(files: File[]): Promise<ClipRef[]> {
  const db = await getDb();
  const out: ClipRef[] = [];
  for (const f of files) {
    if (f.size > MAX_CLIP_BYTES) {
      toast(`That clip is too big (over 200 MB): ${f.name}`);
      continue;
    }
    const video = f.type.startsWith('video/');
    const ext = (f.name.split('.').pop() ?? (video ? 'mp4' : 'jpg')).toLowerCase();
    const name = `clip-${newId()}.${ext}`;
    const bytes = new Uint8Array(await f.arrayBuffer());
    await db.run(`INSERT INTO blobs (name, mime, data) VALUES (?, ?, ?)`, [name, f.type || (video ? 'video/mp4' : 'image/jpeg'), bytes]);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: f.type }));
    urls.set(name, url);
    out.push({ id: newId(), kind: video ? 'video' : 'photo', file: name, duration: video ? await videoDuration(url) : 0 });
  }
  return out;
}

export async function pickClips(): Promise<ClipRef[]> {
  return addClipFiles(await pickBrowserFiles('video/*,image/*', true));
}

export async function pickSoundFile(): Promise<{ file: string; duration: number } | null> {
  const [f] = await pickBrowserFiles('audio/*', false);
  if (!f) return null;
  const ext = (f.name.split('.').pop() ?? 'm4a').toLowerCase();
  const file = await writeAudio(new Uint8Array(await f.arrayBuffer()), ext);
  const pcm = await decodeStored(file);
  return { file, duration: pcm.samples.length / pcm.sampleRate };
}

export async function clipUri(file: string): Promise<string> {
  const cached = urls.get(file);
  if (cached) return cached;
  const db = await getDb();
  const r = await db.first<{ data: Uint8Array; mime: string }>(`SELECT data, mime FROM blobs WHERE name = ?`, [file]);
  if (!r) throw new Error('Clip not found');
  const url = URL.createObjectURL(new Blob([new Uint8Array(r.data) as BlobPart], { type: r.mime }));
  urls.set(file, url);
  return url;
}

export async function clipExists(file: string): Promise<boolean> {
  const db = await getDb();
  return !!(await db.first(`SELECT 1 AS x FROM blobs WHERE name = ?`, [file]));
}

export async function deleteClipFiles(files: string[]): Promise<void> {
  const db = await getDb();
  for (const f of files) {
    await db.run(`DELETE FROM blobs WHERE name = ?`, [f]);
    const u = urls.get(f);
    if (u) URL.revokeObjectURL(u);
    urls.delete(f);
  }
}
