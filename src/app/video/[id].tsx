/**
 * The lyric video editor. A new video starts on the set-up step (part of the
 * song, sound, stretch, then "Time my lyrics"); after that it opens straight
 * into the editor.
 */
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openSong } from '../../features/nav/openSong';
import { SetupStep } from '../../features/video/SetupStep';
import { VideoEditor } from '../../features/video/VideoEditor';
import { useVideo } from '../../store/video';
import { toast } from '../../ui/Dialogs';
import { Button, IconButton, Row, pageStyle } from '../../ui/kit';
import { displayText, font, space, TAP, useTheme } from '../../ui/theme';

export default function VideoPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const project = useVideo((s) => s.project);
  const status = useVideo((s) => s.status);
  const [step, setStep] = useState<'setup' | 'edit' | null>(null);

  useEffect(() => {
    let dead = false;
    setStep(null);
    useVideo
      .getState()
      .open(id!)
      .then(() => {
        if (dead) return;
        const p = useVideo.getState().project;
        setStep(p && p.timings.length ? 'edit' : 'setup');
      })
      .catch(() => {
        toast('That video is gone');
        router.back();
      });
    return () => {
      dead = true;
    };
  }, [id]);

  const leave = async () => {
    const songId = useVideo.getState().project?.songId;
    await useVideo.getState().flush();
    useVideo.getState().close();
    if (router.canGoBack()) router.back();
    else if (songId) openSong(songId);
  };

  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]}>
      <Row style={{ minHeight: TAP + 4, paddingHorizontal: space.xs }}>
        <IconButton icon="arrow-back" label="Back to the song" onPress={() => void leave()} testID="video-back" />
        <Text style={[{ flex: 1, color: t.text }, displayText(t, font.title)]} numberOfLines={1} accessibilityRole="header">
          {project?.title ?? 'Lyric video'}
        </Text>
        {step === 'edit' && <Button compact icon="options-outline" title="Part and sound" onPress={() => setStep('setup')} testID="video-to-setup" />}
      </Row>
      {status === 'loading' || step === null ? null : step === 'setup' ? <SetupStep onTimed={() => setStep('edit')} /> : <VideoEditor />}
    </View>
  );
}
