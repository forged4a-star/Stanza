/** The lyric video editor body (filled in by the preview and timeline). */
import { ScrollView, Text, View } from 'react-native';
import { useVideo } from '../../store/video';
import { font, space, useTheme } from '../../ui/theme';

export function VideoEditor() {
  const t = useTheme();
  const { project, lines } = useVideo();
  if (!project) return null;
  return (
    <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.sm }} testID="video-editor">
      <View testID="timeline-words" style={{ gap: space.xs }}>
        {lines.map((l, li) => {
          const state = project.lines.find((x) => x.lineId === l.lineId);
          return (
            <View key={l.lineId} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
              {state?.untimed ? (
                <Text style={{ color: t.warn, fontSize: font.small }} testID={`line-untimed-${li}`}>
                  {l.text}: needs timing
                </Text>
              ) : (
                l.words.map((w, wi) => {
                  const tm = project.timings.find((x) => x.lineId === l.lineId && x.word === wi);
                  return tm ? (
                    <Text key={wi} style={{ color: t.text, fontSize: font.small }} testID={`word-${li}-${wi}`} accessibilityLabel={`${w.text}, starts at ${tm.start.toFixed(2)} s`}>
                      {w.text}
                    </Text>
                  ) : null;
                })
              )}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}
