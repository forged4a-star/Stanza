/** Places on a page that something can take you back to, by name. */
import { useCallback, useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import type { ScrollView, ViewInstance } from 'react-native';
import { still } from '../../ui/motion';

type Scroller = ComponentRef<typeof ScrollView>;

export function useSpots(scroll: RefObject<Scroller | null>, at?: string) {
  const spots = useRef(new Map<string, ViewInstance>());
  const see = useCallback(
    (name: string) => {
      const page = scroll.current;
      const inner = page?.getInnerViewRef();
      if (!page || !inner) return;
      // measured when asked: the page may have grown since
      spots.current.get(name)?.measureLayout(inner as never, (_x, y) => page.scrollTo({ y: Math.max(0, y - 12), animated: !still() }), () => {});
    },
    [scroll]
  );
  useEffect(() => {
    if (!at) return;
    // once the parts of the page are in place
    const id = setTimeout(() => see(at), 450);
    return () => clearTimeout(id);
  }, [at, see]);
  /** the first of a name counts */
  const mark = (name: string) => ({
    ref: (v: ViewInstance | null) => {
      if (!v) return;
      if (!spots.current.has(name)) spots.current.set(name, v);
      return () => void (spots.current.get(name) === v && spots.current.delete(name));
    },
    collapsable: false,
  });
  return { mark, see };
}
