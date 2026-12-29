/** Play: the piano, with chords, scales and a loop to play along to. */
import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { stopTransport } from '../audio/engine';
import { stopLoop, stopPhrase } from '../audio/live';
import { ChordsTab } from '../features/play/ChordsTab';
import { GridTab } from '../features/play/GridTab';
import { ScaleTab } from '../features/play/ScaleTab';
import { Segmented } from '../ui/kit';
import { Page } from '../ui/Page';

type Tab = 'chords' | 'scale' | 'loop';

export default function Play() {
  const { tab: want } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(want === 'scale' || want === 'loop' ? want : 'chords');
  return (
    <Page title="Play" home="/" backID="play-back" testID="play-page" scrollID="play-scroll" width={820}>
        <Segmented
          value={tab}
          onChange={(v) => {
            stopTransport();
            stopLoop();
            stopPhrase();
            setTab(v);
          }}
          options={[
            { value: 'chords', label: 'Chords' },
            { value: 'scale', label: 'Scales' },
            { value: 'loop', label: 'Loop' },
          ]}
          testID="play-tabs"
        />
        {tab === 'chords' && <ChordsTab key="chords" />}
        {tab === 'scale' && <ScaleTab key="scale" />}
        {tab === 'loop' && <GridTab key="loop" />}
    </Page>
  );
}
