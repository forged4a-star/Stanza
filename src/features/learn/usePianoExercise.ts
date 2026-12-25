/** The piano opens for an exercise, hears every key, and goes back to how it was afterwards. */
import { useEffect, useRef } from 'react';
import { useIsFocused } from 'expo-router';
import { usePiano } from '../piano/store';

export function usePianoExercise(on: boolean, hit: (midi: number) => void, from?: number) {
  const latest = useRef(hit);
  latest.current = hit;
  const focused = useIsFocused();
  useEffect(() => {
    if (!on || !focused) return;
    const was = usePiano.getState().open;
    const listener = (m: number) => latest.current(m);
    usePiano.setState({ open: true, listener, ...(from !== undefined && { lo: Math.floor(from / 12) * 12 }) });
    return () => {
      if (usePiano.getState().listener !== listener) return;
      usePiano.setState({ listener: null, open: was, glow: [] });
    };
  }, [on, focused, from]);
}
