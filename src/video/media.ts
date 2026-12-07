/**
 * Clips and imported sound files for lyric videos (phone). Picked clips are
 * copied once into the app's own storage, so a video keeps working after the
 * gallery copy is edited or deleted.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { newId } from '../core/util/id';
import type { ClipRef } from '../core/video/types';
import { decodeStored } from '../audio/decode';
import { writeAudio } from '../audio/storage';
import { pickFile } from '../platform/share';
import { toast } from '../ui/Dialogs';

export const MAX_CLIP_BYTES = 1024 * 1024 * 1024; // 1 GB: a phone copy, not loaded into memory

function clipsDir(): Directory {
  const d = new Directory(Paths.document, 'clips');
  if (!d.exists) d.create();
  return d;
}

const extOf = (uri: string, fallback: string) => {
  const m = /\.([a-z0-9]{2,5})(?:\?|$)/i.exec(uri);
  return (m?.[1] ?? fallback).toLowerCase();
};

export async function pickClips(): Promise<ClipRef[]> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    toast('Stanza needs access to your photos and videos to add clips');
    return [];
  }
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, quality: 1 });
  if (res.canceled) return [];
  const out: ClipRef[] = [];
  for (const a of res.assets) {
    const video = a.type === 'video';
    const name = `${newId()}.${extOf(a.uri, video ? 'mp4' : 'jpg')}`;
    try {
      new File(a.uri).copySync(new File(clipsDir(), name));
      out.push({ id: newId(), kind: video ? 'video' : 'photo', file: name, duration: video ? (a.duration ?? 0) / 1000 : 0 });
    } catch {
      toast('One clip could not be copied and was skipped');
    }
  }
  return out;
}

export async function pickSoundFile(): Promise<{ file: string; duration: number } | null> {
  const picked = await pickFile(['audio/*']);
  if (!picked) return null;
  const file = await writeAudio(picked.bytes, extOf(picked.name, 'm4a'));
  const pcm = await decodeStored(file);
  return { file, duration: pcm.samples.length / pcm.sampleRate };
}

export async function clipUri(file: string): Promise<string> {
  return new File(clipsDir(), file).uri;
}

export async function clipExists(file: string): Promise<boolean> {
  return new File(clipsDir(), file).exists;
}

export async function deleteClipFiles(files: string[]): Promise<void> {
  for (const f of files) {
    try {
      const x = new File(clipsDir(), f);
      if (x.exists) x.delete();
    } catch {
      // already gone
    }
  }
}
