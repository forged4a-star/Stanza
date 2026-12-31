import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { energyFor, defaultBand, parseBand } from '../../core/band/settings';
import type { PartsSong } from '../../core/parts/parts';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { sharedSong } from '../../db/shared';
import { PartsScreen } from '../../features/parts/PartsScreen';
import { flushSaves } from '../../store/song';
import { toast } from '../../ui/Dialogs';

/** The parts of one of your own songs. */
export default function SongParts() {
  const { songId } = useLocalSearchParams<{ songId: string }>();
  const [ps, setPs] = useState<PartsSong | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      await flushSaves();
      const db = await getDb();
      const [doc, raw] = await Promise.all([repo.loadSong(db, songId), repo.getBand(db, songId)]);
      if (!live) return;
      if (!doc) {
        toast('That song is gone');
        return router.replace('/library');
      }
      const band = raw ? parseBand(raw) : defaultBand(doc);
      setPs({ song: sharedSong(doc), feel: band.feel, energy: doc.sections.map((s) => energyFor(s, band)) });
    })();
    return () => {
      live = false;
    };
  }, [songId]);
  return ps && <PartsScreen ps={ps} start={null} songId={songId} />;
}
