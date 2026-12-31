import { useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { readParts } from '../../core/parts/link';
import { PartsScreen } from '../../features/parts/PartsScreen';
import { Empty } from '../../ui/kit';
import { Page } from '../../ui/Page';

/** The parts someone sent as a link. Everything shown comes out of the address itself; nothing is saved. */
export default function SentParts() {
  const [hash, setHash] = useState(() => (Platform.OS === 'web' ? window.location.hash : ''));
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const change = () => setHash(window.location.hash);
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  const got = useMemo(() => readParts(hash), [hash]);
  if ('error' in got)
    return (
      <Page title="Band parts" home="/" testID="parts-bad">
        <Empty icon="link-outline" title="This link doesn’t open" hint={got.error} />
      </Page>
    );
  return <PartsScreen key={hash} ps={got.ps} start={got.chair} />;
}
