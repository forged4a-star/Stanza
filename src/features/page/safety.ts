/**
 * Before the quiet page is shown for the first time, everything is copied:
 * a named version of every song (Older drafts), and the whole library in one
 * file. Audio is not in the file; nothing here touches the recordings.
 */
import { useEffect, useState } from 'react';
import { readAudio, writeAudioNamed } from '../../audio/storage';
import { getDb } from '../../db/client';
import { shareFile } from '../../platform/share';
import { flushSaves } from '../../store/song';
import { useSettings } from '../../store/settings';
import { COPY_NAME, copyEverything } from '../../sync/safetyCopy';

let running: Promise<void> | null = null;

function run(): Promise<void> {
  running ??= (async () => {
    await flushSaves();
    const songs = await copyEverything(await getDb(), writeAudioNamed, readAudio);
    useSettings.getState().set({ safetyCopy: { at: Date.now(), songs } });
  })().finally(() => (running = null));
  return running;
}

/** 'ready' once the copy exists. 'failed' means: show the older screen this time. */
export function useSafetyCopy(wanted: boolean): 'ready' | 'working' | 'failed' {
  const done = useSettings((s) => !!s.safetyCopy);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted || done) return;
    run().catch((e) => {
      console.warn('Safety copy failed', e);
      setFailed(true);
    });
  }, [wanted, done]);
  return done ? 'ready' : failed ? 'failed' : 'working';
}

export async function shareSafetyCopy(): Promise<void> {
  const bytes = await readAudio(COPY_NAME);
  if (!bytes) throw new Error('missing');
  await shareFile(COPY_NAME, 'application/zip', bytes);
}
