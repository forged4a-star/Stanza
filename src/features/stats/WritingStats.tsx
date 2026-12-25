/** Your writing this week: minutes, lines written, lines scrapped. */
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { fmtDuration, summarize } from '../../core/stats/writing';
import { getDb } from '../../db/client';
import * as repo from '../../db/repo';
import { useWriting } from '../../store/writing';
import { SectionTitle } from '../../ui/kit';
import { WeekBars } from './WeekBars';
import { font, radius, space, useTheme } from '../../ui/theme';

export function WritingStats() {
  const t = useTheme();
  const log = useWriting((s) => s.log);
  const [scraps, setScraps] = useState<number[]>([]);
  useEffect(() => {
    void useWriting.getState().load();
    void getDb()
      .then((db) => repo.listScraps(db, '', 5000))
      .then((rows) => setScraps(rows.map((r) => r.createdAt)))
      .catch(() => {});
  }, []);
  const sum = useMemo(() => summarize(log, scraps), [log, scraps]);
  return (
    <View testID="writing-stats">
      <SectionTitle>Writing this week</SectionTitle>
      <WeekBars label="Writing time per day" days={sum.days.map((d) => ({ key: d.key, label: d.label, value: d.ms, say: fmtDuration(d.ms) }))} least={60000} />
      <View style={{ marginTop: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: t.surface2, gap: 2 }}>
        <Text style={{ color: t.text, fontSize: font.body }} testID="stat-time">
          {fmtDuration(sum.totalMs)} writing
        </Text>
        <Text style={{ color: t.text, fontSize: font.body }} testID="stat-lines">
          {sum.written} {sum.written === 1 ? 'line' : 'lines'} written, {sum.scrapped} sent to the scrapyard
        </Text>
      </View>
      <Text style={{ color: t.textFaint, fontSize: font.small, marginTop: space.xs }}>Counted on this device only. Time counts while you are editing, not while the app sits open.</Text>
    </View>
  );
}
