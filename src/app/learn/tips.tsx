/** Practice, writing and listening tips. */
import { useState } from 'react';
import { View } from 'react-native';
import { TIPS } from '../../core/studio/content';
import { LearnPage } from '../../features/learn/parts';
import { TipCard } from '../../features/learn/TipCard';
import { Chip } from '../../ui/kit';
import { space } from '../../ui/theme';

export default function Tips() {
  const [cat, setCat] = useState('All');
  return (
    <LearnPage title="Tips" testID="tips-page">
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {['All', ...new Set(TIPS.map((x) => x[0]))].map((c) => (
          <Chip key={c} label={c} selected={c === cat} onPress={() => setCat(c)} testID={`tips-${c}`} />
        ))}
      </View>
      {TIPS.filter((x) => cat === 'All' || x[0] === cat).map((x) => (
        <TipCard key={x[1]} tip={x} />
      ))}
    </LearnPage>
  );
}
