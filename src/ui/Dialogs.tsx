/**
 * App-wide confirm / text prompt / choice / toast, rendered by one host so
 * they look the same on iOS, Android and web (RN's Alert can't prompt on
 * Android and does nothing on web).
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { Animated, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { glide, Pressable, still, useValue } from './motion';
import { FONT_FAMILIES, QUIET_ITALIC } from './fontFamilies';
import { Button } from './kit';
import { create } from 'zustand';
import { font, radius, space, TAP, useTheme, displayText } from './theme';

type Request =
  | { kind: 'confirm'; title: string; message?: string; ok: string; danger?: boolean; resolve: (v: boolean) => void }
  | { kind: 'prompt'; title: string; message?: string; value: string; ok: string; placeholder?: string; multiline?: boolean; resolve: (v: string | null) => void }
  | { kind: 'choose'; title: string; message?: string; options: { label: string; value: string; danger?: boolean }[]; quiet?: boolean; resolve: (v: string | null) => void };

interface DialogStore {
  queue: Request[];
  /** how much of the bottom the piano takes, so messages sit above it */
  lift: number;
  toast: { text: string; action?: { label: string; run: () => void }; id: number } | null;
}

export const useDialogs = create<DialogStore>(() => ({ lift: 0, queue: [], toast: null }));

const enqueue = (r: Request) => {
  // On web a closing modal returns focus to whatever opened it, which would
  // steal focus from a line the action just focused. Let go of it up front.
  if (Platform.OS === 'web' && typeof document !== 'undefined') (document.activeElement as HTMLElement | null)?.blur?.();
  useDialogs.setState((s) => ({ queue: [...s.queue, r] }));
};
const dequeue = () => useDialogs.setState((s) => ({ queue: s.queue.slice(1) }));

export function confirm(title: string, message?: string, ok = 'OK', danger = false): Promise<boolean> {
  return new Promise((resolve) => enqueue({ kind: 'confirm', title, message, ok, danger, resolve }));
}

export function askText(title: string, value = '', opts: { message?: string; ok?: string; placeholder?: string; multiline?: boolean } = {}): Promise<string | null> {
  return new Promise((resolve) => enqueue({ kind: 'prompt', title, value, ok: opts.ok ?? 'Save', message: opts.message, placeholder: opts.placeholder, multiline: opts.multiline, resolve }));
}

export function choose(title: string, options: { label: string; value: string; danger?: boolean }[], message?: string, /** a few large words, low on the screen; tap outside to leave */ quiet = false): Promise<string | null> {
  return new Promise((resolve) => enqueue({ kind: 'choose', title, options, message, quiet, resolve }));
}

let toastId = 0;
export function toast(text: string, action?: { label: string; run: () => void }) {
  const id = ++toastId;
  useDialogs.setState({ toast: { text, action, id } });
  setTimeout(() => {
    if (useDialogs.getState().toast?.id === id) useDialogs.setState({ toast: null });
  }, action ? 4500 : 2600);
}

export function DialogHost() {
  const t = useTheme();
  const req = useDialogs((s) => s.queue[0]);
  const tst = useDialogs((s) => s.toast);
  const [text, setText] = useState('');
  const fade = useValue(0);
  const pop = useValue(0);

  useEffect(() => {
    if (req?.kind === 'prompt') setText(req.value);
  }, [req]);
  useLayoutEffect(() => {
    if (tst && !still()) fade.setValue(0);
    glide(fade, tst ? 1 : 0, 260);
  }, [tst, fade]);
  useLayoutEffect(() => {
    if (!req) return;
    if (!still()) pop.setValue(0);
    glide(pop, 1, 260);
  }, [req, pop]);

  const quiet = req?.kind === 'choose' && !!req.quiet;
  const lift = useDialogs((s) => s.lift);
  const close = (v: unknown) => {
    if (!req) return;
    (req.resolve as (x: unknown) => void)(v);
    dequeue();
  };

  return (
    <>
      {tst && (
        <Animated.View pointerEvents="box-none" style={[styles.toastWrap, { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }, lift > 0 && { bottom: lift + 72 }]}>
          <View style={[styles.toast, { backgroundColor: t.dark ? '#f1efe9' : '#222', borderRadius: t.r.pill }]} accessibilityLiveRegion="polite">
            <Text style={{ color: t.dark ? '#111' : '#fff', fontSize: font.small + 1, flexShrink: 1 }}>{tst.text}</Text>
            {tst.action && (
              <Pressable
                onPress={() => {
                  tst.action!.run();
                  useDialogs.setState({ toast: null });
                }}
                hitSlop={14}
                accessibilityRole="button"
                testID="toast-action"
              >
                <Text style={{ color: t.dark ? '#111' : '#fff', textDecorationLine: 'underline', fontWeight: '700', fontSize: font.small + 1 }}>{tst.action.label}</Text>
              </Pressable>
            )}
          </View>
        </Animated.View>
      )}
      {/* mounted only while needed so it stacks above any open sheet */}
      {req && (
      <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => close(req?.kind === 'confirm' ? false : null)}>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: pop }]}>
          <Pressable fixed style={[StyleSheet.absoluteFill, { backgroundColor: t.backdrop }]} onPress={() => close(req?.kind === 'confirm' ? false : null)} accessibilityRole="button" accessibilityLabel="Cancel" testID="dialog-outside" />
        </Animated.View>
        {req && (
          <View style={[styles.center, quiet && styles.low]} pointerEvents="box-none">
            <Animated.View style={[styles.box, quiet && styles.airy, { backgroundColor: t.surface, borderRadius: t.r.xl, opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }, ({ boxShadow: '0 20px 60px rgba(0,0,0,0.35)' } as object)]} accessibilityViewIsModal testID="dialog">
              <Text style={quiet ? { color: t.textDim, fontFamily: QUIET_ITALIC, fontSize: 17, lineHeight: 26 } : [{ color: t.text }, displayText(t, 23)]} accessibilityRole="header">
                {req.title}
              </Text>
              {!!req.message && <Text style={{ color: t.textDim, fontSize: font.body, marginTop: space.sm }}>{req.message}</Text>}
              {req.kind === 'prompt' && (
                <TextInput
                  testID="dialog-input"
                  autoFocus
                  value={text}
                  onChangeText={setText}
                  placeholder={req.placeholder}
                  placeholderTextColor={t.textFaint}
                  multiline={req.multiline}
                  onSubmitEditing={() => !req.multiline && close(text)}
                  style={[styles.input, { color: t.text, backgroundColor: t.surface2, borderColor: t.accent, borderRadius: t.r.md }, req.multiline && { minHeight: 110, textAlignVertical: 'top', paddingTop: space.md }]}
                />
              )}
              {req.kind === 'choose' ? (
                <ScrollView style={styles.options} showsVerticalScrollIndicator={false}>
                  {req.options.map((o) => (
                    <Pressable key={o.value} onPress={() => close(o.value)} style={({ pressed }) => [styles.choice, quiet && styles.roomy, { borderRadius: t.r.md }, pressed && { backgroundColor: t.surface2 }]} accessibilityRole="button" testID={`choice-${o.value}`}>
                      <Text style={quiet ? [displayText(t, 21), { fontFamily: FONT_FAMILIES.display.regular, color: o.danger ? t.danger : t.text }] : { color: o.danger ? t.danger : t.text, fontSize: font.body + 1, fontWeight: '600' }}>{o.label}</Text>
                    </Pressable>
                  ))}
                  {!quiet && (
                    <Pressable onPress={() => close(null)} style={styles.choice} accessibilityRole="button">
                      <Text style={{ color: t.textDim, fontSize: font.body }}>Cancel</Text>
                    </Pressable>
                  )}
                </ScrollView>
              ) : (
                <View style={styles.actions}>
                  <Button kind="ghost" title="Cancel" onPress={() => close(req.kind === 'confirm' ? false : null)} testID="dialog-cancel" />
                  <Button kind={req.kind === 'confirm' && req.danger ? 'danger' : 'primary'} title={req.ok} onPress={() => close(req.kind === 'confirm' ? true : text)} testID="dialog-ok" />
                </View>
              )}
            </Animated.View>
          </View>
        )}
      </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  low: { justifyContent: 'flex-end', paddingBottom: 72 },
  airy: { paddingHorizontal: 32, paddingTop: 28, paddingBottom: 20 },
  options: { marginTop: space.md, flexGrow: 0, flexShrink: 1 },
  roomy: { minHeight: 62 },
  box: { width: '100%', maxHeight: '100%', maxWidth: 420, borderRadius: radius.lg, padding: space.xl },
  input: { marginTop: space.lg, minHeight: TAP, borderRadius: radius.md, paddingHorizontal: space.md, fontSize: font.body, borderWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', marginTop: space.xl, gap: space.sm },
  choice: { minHeight: TAP + 4, justifyContent: 'center', marginHorizontal: -space.md, paddingHorizontal: space.md },
  toastWrap: { position: 'absolute', left: 0, right: 0, bottom: 110, alignItems: 'center', zIndex: 1000, elevation: 20 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.pill, maxWidth: 520, marginHorizontal: space.lg },
});
