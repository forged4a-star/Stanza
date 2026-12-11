/** A text field that saves itself: a moment after typing stops, when it loses focus, and when it goes away. */
import { useEffect, useRef, useState } from 'react';
import type { TextInputProps } from 'react-native';
import { Field } from '../../ui/kit';

export function SaveField({ value, onSave, onLive, ...rest }: Omit<TextInputProps, 'value' | 'onChangeText'> & { value: string; onSave: (v: string) => void; onLive?: (v: string) => void; label?: string }) {
  const [text, setText] = useState(value);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const save = useRef(onSave);
  save.current = onSave;
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null) {
      const v = pending.current;
      pending.current = null;
      save.current(v);
    }
  };
  useEffect(() => flush, []);
  return (
    <Field
      {...rest}
      value={text}
      onChangeText={(v) => {
        setText(v);
        onLive?.(v);
        pending.current = v;
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(flush, 500);
      }}
      onBlur={(e) => {
        flush();
        rest.onBlur?.(e);
      }}
    />
  );
}
