/**
 * The screen-module UI: read a screen's layout, a "More" panel that holds every
 * module the screen is not showing, and the editor that toggles and reorders
 * modules (used both from a screen's More panel and from Settings → Interface).
 */
import { Fragment, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SLOTS, defaultSlot, everythingSlot, hiddenIn, moveModule, shownIn, toggleModule, type SlotId } from '../core/ui/modules';
import { useSettings } from '../store/settings';
import { BottomSheet } from './BottomSheet';
import { Button, Icon, IconButton, Row, SectionTitle, Toggle } from './kit';
import { font, space, TAP, useTheme } from './theme';

export function useSlot(slot: SlotId) {
  const layout = useSettings((s) => s.modules[slot]);
  const shown = shownIn(layout);
  return { layout, shown, hidden: hiddenIn(layout), has: (id: string) => shown.includes(id) };
}

/** Render a slot's shown modules in the chosen order. `render` returns null for ones it doesn't draw here. */
export function SlotModules({ slot, render }: { slot: SlotId; render: (id: string) => ReactNode }) {
  const { shown } = useSlot(slot);
  return (
    <>
      {shown.map((id) => (
        <Fragment key={id}>{render(id)}</Fragment>
      ))}
    </>
  );
}

/** The small "More" button a screen shows at the end of its tools. */
export function MoreButton({ onPress, slot, label = 'More' }: { onPress: () => void; slot: string; label?: string }) {
  const t = useTheme();
  return (
    <Pressable onPress={onPress} style={[styles.more, { borderColor: t.border, borderRadius: t.r.pill }]} accessibilityRole="button" accessibilityLabel={`${label}: hidden tools and customise this screen`} testID={`more-${slot}`}>
      <Icon name="ellipsis-horizontal" size={16} color={t.textDim} />
      <Text style={{ color: t.textDim, fontSize: font.small, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

/**
 * Everything a screen is not showing, plus "Customise this screen".
 * `children` are the hidden modules themselves (each screen draws its own).
 */
export function MoreSheet({ visible, onClose, slots, children, empty }: { visible: boolean; onClose: () => void; slots: SlotId[]; children?: ReactNode; empty?: boolean }) {
  const t = useTheme();
  const [editing, setEditing] = useState(false);
  return (
    <BottomSheet visible={visible} onClose={() => (setEditing(false), onClose())} title={editing ? 'Customise this screen' : 'More'} height={editing ? 0.85 : 0.5} testID="more-sheet">
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: space.xxl, gap: space.sm }}>
        {editing ? (
          <ModuleEditor slots={slots} />
        ) : (
          <>
            {empty ? <Text style={{ color: t.textDim, fontSize: font.small }}>Everything is already on the screen. Customise to hide what you don't use.</Text> : children}
            <Button title="Customise this screen" icon="options-outline" kind="ghost" onPress={() => setEditing(true)} testID="customize-screen" />
          </>
        )}
      </ScrollView>
    </BottomSheet>
  );
}

/** Toggle and reorder the modules of these slots. */
export function ModuleEditor({ slots }: { slots: SlotId[] }) {
  const t = useTheme();
  const modules = useSettings((s) => s.modules);
  const set = useSettings((s) => s.set);
  const put = (slot: SlotId, l: (typeof modules)[SlotId]) => set({ modules: { ...modules, [slot]: l } });
  return (
    <View style={{ gap: space.lg }}>
      {slots.map((slot) => {
        const info = SLOTS[slot];
        const l = modules[slot];
        return (
          <View key={slot} testID={`slot-${slot}`}>
            <SectionTitle>{info.name}</SectionTitle>
            <Text style={{ color: t.textFaint, fontSize: font.small, marginBottom: space.xs }}>{info.screen}</Text>
            {l.map((m, i) => {
              const mi = info.modules.find((x) => x.id === m.id)!;
              return (
                <View key={m.id} style={[styles.row, { borderBottomColor: t.border }]}>
                  <Pressable
                    onPress={() => put(slot, toggleModule(l, slot, m.id))}
                    disabled={mi.fixed}
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: TAP }}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: !m.hidden, disabled: !!mi.fixed }}
                    aria-checked={!m.hidden}
                    accessibilityLabel={`Show ${mi.name}`}
                    testID={`mod-${slot}-${m.id}`}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: m.hidden ? t.textDim : t.text, fontSize: font.body }}>{mi.name}</Text>
                      <Text style={{ color: t.textFaint, fontSize: font.small }}>{mi.fixed ? 'Always shown' : mi.blurb}</Text>
                    </View>
                    {!mi.fixed && <Toggle value={!m.hidden} />}
                  </Pressable>
                  <IconButton icon="chevron-up" label={`Move ${mi.name} earlier`} size={18} onPress={() => put(slot, moveModule(l, m.id, -1))} disabled={i === 0} />
                  <IconButton icon="chevron-down" label={`Move ${mi.name} later`} size={18} onPress={() => put(slot, moveModule(l, m.id, 1))} disabled={i === l.length - 1} />
                </View>
              );
            })}
            <Row style={{ marginTop: space.sm, flexWrap: 'wrap' }}>
              <Button compact title="Calm (essentials)" kind="ghost" onPress={() => put(slot, defaultSlot(slot))} testID={`calm-${slot}`} />
              <Button compact title="Show everything" kind="ghost" onPress={() => put(slot, everythingSlot(slot))} testID={`all-${slot}`} />
            </Row>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, minHeight: 36, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
});
