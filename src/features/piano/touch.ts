/**
 * Several fingers at once. React Native's buttons take one touch at a time, so
 * keys and macros listen to the raw touches; a mouse counts as one finger.
 */
import { Platform } from 'react-native';

interface Point {
  id: string;
  x: number;
  y: number;
}
interface RawTouch {
  identifier: number | string;
  pageX: number;
  pageY: number;
}
interface TouchEventLike {
  nativeEvent: { changedTouches?: ArrayLike<RawTouch> };
}

export function touchHandlers({ down, move, up }: { down: (p: Point) => void; move?: (p: Point) => void; up: (id: string) => void }) {
  const each = (e: TouchEventLike, f: (p: Point) => void) => {
    for (const t of Array.from(e.nativeEvent.changedTouches ?? [])) f({ id: `t${t.identifier}`, x: t.pageX, y: t.pageY });
  };
  const lift = (e: TouchEventLike) => each(e, (p) => up(p.id));
  const touch = { onTouchStart: (e: TouchEventLike) => each(e, down), onTouchMove: (e: TouchEventLike) => move && each(e, move), onTouchEnd: lift, onTouchCancel: lift };
  if (Platform.OS !== 'web') return touch as object;
  type P = { nativeEvent: { pointerType: string; pageX: number; pageY: number; buttons: number; button: number }; currentTarget: { setPointerCapture?: (id: number) => void } };
  const mouse = (f: (p: Point) => void) => (e: P) => e.nativeEvent.pointerType === 'mouse' && f({ id: 'mouse', x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
  return {
    ...touch,
    onPointerDown: (e: P) => e.nativeEvent.button === 0 && mouse(down)(e),
    onPointerMove: (e: P) => e.nativeEvent.buttons & 1 && move && mouse(move)(e),
    onPointerUp: mouse((p) => up(p.id)),
    onPointerLeave: mouse((p) => up(p.id)),
  } as object;
}
