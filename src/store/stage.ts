/** How near the world stands behind the song you are in. The page says what you are doing; the wallpaper follows. */
import { create } from 'zustand';
import type { Stage } from '../ui/motionMath';

export const useStage = create<{ stage: Stage }>(() => ({ stage: 'arrive' }));
export const setStage = (stage: Stage) => {
  if (useStage.getState().stage !== stage) useStage.setState({ stage });
};
