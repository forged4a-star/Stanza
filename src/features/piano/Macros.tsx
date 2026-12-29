/** Any notes on one button: play them, make them, change them, share them. */
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { playPhrase } from '../../audio/live';
import { encodeShare } from '../../core/share/code';
import { cleanMacroName } from '../../core/studio/progress';
import { T } from '../../core/studio/theory';
import { useSettings } from '../../store/settings';
import { useStudio } from '../../store/studio';
import { copyWithToast } from '../export/exportActions';
import { toast } from '../../ui/Dialogs';
import { Button, Field, IconButton, Row } from '../../ui/kit';
import { font, space, useTheme } from '../../ui/theme';
import { macroDown, macroList, macroUp, releaseAll, usePiano } from './store';
import { touchHandlers } from './touch';

function suggest(ns: number[]): string {
  if (!ns.length) return '';
  const d = T.detect(ns)!;
  if (d.kind === 'chord') return d.title;
  const s = d.notes.map((n) => T.name(n, ns.length === 1));
  return s.length > 5 ? `${s.slice(0, 4).join(' ')} +${s.length - 4}` : s.join(' ');
}

function begin(id: string | null) {
  releaseAll();
  const all = macroList(useStudio.getState().s.macros);
  const m = id ? useStudio.getState().s.macros[id] : null;
  if (m) usePiano.setState({ lo: Math.max(24, Math.min(84, Math.floor(m.n[0] / 12) * 12)) });
  usePiano.setState({ making: { id, notes: m ? [...m.n] : [], name: m?.name ?? '', at: m ? all.findIndex((x) => x[0] === id) : all.length } });
}

export function Macros() {
  const making = usePiano((s) => s.making);
  return making ? <Editor /> : <Strip />;
}

function Strip() {
  const t = useTheme();
  const macros = useStudio((s) => s.s.macros);
  const all = useMemo(() => macroList(macros), [macros]);
  const [choosing, setChoosing] = useState(false);
  return (
    <Row style={{ gap: 0 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.xs, alignItems: 'center', paddingRight: space.sm }} style={{ flex: 1 }} testID="macros">
        {all.length === 0 && <Text style={{ color: t.textDim, fontSize: font.small }}>Save any notes on one button. Tap + to make one.</Text>}
        {all.map(([id, m]) => (
          <MacroKey key={id} id={id} name={m.name} choosing={choosing} onChoose={() => (setChoosing(false), begin(id))} />
        ))}
      </ScrollView>
      {all.length > 0 && <Button compact kind="ghost" title={choosing ? 'Done' : 'Edit'} onPress={() => setChoosing(!choosing)} testID="macro-edit" />}
      <IconButton icon="add" label="New chord button" onPress={() => begin(null)} testID="macro-new" />
    </Row>
  );
}

function MacroKey({ id, name, choosing, onChoose }: { id: string; name: string; choosing: boolean; onChoose: () => void }) {
  const t = useTheme();
  const [on, setOn] = useState(false);
  const handlers = useMemo(
    () =>
      choosing
        ? {}
        : touchHandlers({
            down: (p) => (setOn(true), macroDown(`m${id}${p.id}`, id)),
            up: (f) => (setOn(false), macroUp(`m${id}${f}`)),
          }),
    [id, choosing]
  );
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={choosing ? `Change ${name}` : name}
      onAccessibilityTap={() => (choosing ? onChoose() : (macroDown(`m${id}a`, id), setTimeout(() => macroUp(`m${id}a`), 900)))}
      onStartShouldSetResponder={() => choosing}
      onResponderRelease={() => choosing && onChoose()}
      style={[styles.macro, { backgroundColor: on ? t.accent : t.surface2, borderColor: choosing ? t.accent : 'transparent' }]}
      testID={`macro-${name}`}
      {...handlers}
    >
      <Text style={{ color: on ? t.accentText : t.text, fontWeight: '700', fontSize: font.body }} selectable={false}>
        {name}
      </Text>
    </View>
  );
}

function Editor() {
  const t = useTheme();
  const m = usePiano((s) => s.making)!;
  const total = useStudio((s) => Object.keys(s.s.macros).length) + (m.id ? 0 : 1);
  const set = (p: Partial<typeof m>) => usePiano.setState({ making: { ...m, ...p } });
  const name = m.name.trim() || suggest(m.notes);
  const close = () => usePiano.setState({ making: null });
  const save = () => {
    const id = m.id ?? `m${Date.now()}`;
    useStudio.getState().edit((s) => {
      const rest = macroList(s.macros).filter((x) => x[0] !== id);
      const t0 = Date.now();
      rest.splice(m.at, 0, [id, { name: cleanMacroName(name), n: m.notes, o: 0, t: t0 }]);
      rest.forEach(([k, x], i) => (s.macros[k] = x.o === i ? x : { ...x, o: i, t: t0 }));
    });
    close();
  };
  const remove = () => {
    const old = useStudio.getState().s.macros[m.id!];
    useStudio.getState().edit((s) => {
      delete s.macros[m.id!];
      s.gone[m.id!] = 1;
    });
    close();
    // it comes back under a new id: the old one is marked deleted on every device
    toast(`Deleted ${old.name}`, { label: 'Undo', run: () => useStudio.getState().edit((s) => void (s.macros[`m${Date.now()}`] = { ...old, t: Date.now() })) });
  };
  return (
    <View style={{ gap: space.xs }} testID="macro-making">
      <Row>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Field value={m.name} onChangeText={(v) => set({ name: v })} placeholder={suggest(m.notes) || 'Name'} maxLength={24} accessibilityLabel="Name of the button" testID="macro-name" />
        </View>
        <Button compact kind="ghost" title="Cancel" onPress={close} testID="macro-cancel" />
        <Button compact kind="primary" title="Save" disabled={!m.notes.length} onPress={save} testID="macro-save" />
      </Row>
      <Text style={{ color: t.textDim, fontSize: font.small }} accessibilityLiveRegion="polite" testID="macro-notes">
        {m.notes.length ? `${m.notes.length} ${m.notes.length === 1 ? 'note' : 'notes'}: ${T.detect(m.notes)!.notes.map((n) => T.name(n, 1)).join(' ')}` : 'Tap the keys you want in it.'}
      </Text>
      <Row style={{ flexWrap: 'wrap', gap: 0 }}>
        <Button compact kind="ghost" title="Hear" disabled={!m.notes.length} onPress={() => playPhrase([{ t: 0, m: m.notes, dur: 1.4 }], { inst: useSettings.getState().instrument })} testID="macro-hear" />
        <Button compact kind="ghost" title="Share" disabled={!m.notes.length} onPress={() => void copyWithToast(encodeShare({ macros: [{ name, n: m.notes }] }), 'Code copied')} testID="macro-share" />
        <IconButton icon="arrow-back" label="Move earlier" disabled={!m.at} onPress={() => set({ at: m.at - 1 })} testID="macro-left" />
        <Text style={{ color: t.textDim, fontSize: font.small }}>
          {m.at + 1} of {total}
        </Text>
        <IconButton icon="arrow-forward" label="Move later" disabled={m.at >= total - 1} onPress={() => set({ at: m.at + 1 })} testID="macro-right" />
        {m.id && <Button compact kind="ghost" title="Delete" onPress={remove} testID="macro-delete" />}
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  macro: { minHeight: 44, minWidth: 52, paddingHorizontal: space.md, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
