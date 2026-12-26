/**
 * A page: its name large at the top of what scrolls, and small in the bar once
 * the large one has gone by. Parts come in order when the page opens.
 */
import { Children, Fragment, isValidElement, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Animated, StyleSheet, Text, View, type ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton, pageStyle, Row } from './kit';
import { NATIVE, Rise, useValue } from './motion';
import { displayText, font, space, TAP, useTheme } from './theme';

interface Props {
  title: string;
  sub?: string;
  /** where Back goes when there is nothing to go back to */
  home: string;
  backID?: string;
  right?: ReactNode;
  children: ReactNode;
  testID?: string;
  scrollID?: string;
  scroll?: RefObject<ComponentRef<typeof ScrollView> | null>;
  width?: number;
  gap?: number;
  /** the page opens with something larger of its own, so its name stays small */
  quiet?: boolean;
  /** stays in view between the bar and what scrolls */
  pinned?: ReactNode;
}

/** The parts of a page, with groups opened up, so each part gets its own place and spacing. */
const parts = (children: ReactNode, at = ''): { key: string; node: ReactNode }[] =>
  Children.toArray(children).flatMap((node, i) => {
    const key = `${at}${(isValidElement(node) && node.key) || i}`;
    return isValidElement<{ children?: ReactNode }>(node) && node.type === Fragment ? parts(node.props.children, key) : [{ key, node }];
  });

export function Page({ title, sub, home, backID, right, children, testID, scrollID, scroll, width = 760, gap = space.md, quiet, pinned }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const y = useValue(0);
  const [past, setPast] = useState(false);
  const small = (
    <Text style={[{ color: t.text }, displayText(t, 19)]} numberOfLines={1} accessibilityRole={quiet ? 'header' : undefined}>
      {title}
    </Text>
  );
  return (
    <View style={[pageStyle(t), { paddingTop: insets.top }]} testID={testID}>
      <Row style={{ paddingHorizontal: space.sm, minHeight: TAP + space.sm, gap: space.xs }}>
        <IconButton icon="arrow-back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(home as never))} testID={backID} />
        <View style={{ flex: 1 }}>{quiet ? small : past && <Rise from={10}>{small}</Rise>}</View>
        {right}
        {/* a hairline, only while something is under the bar */}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: t.border, opacity: y.interpolate({ inputRange: [0, 24], outputRange: [0, 1], extrapolate: 'clamp' }) }} />
      </Row>
      {pinned}
      <Animated.ScrollView
        ref={scroll as never}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], {
          useNativeDriver: NATIVE,
          listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
            const gone = e.nativeEvent.contentOffset.y > 52;
            if (gone !== past) setPast(gone);
          },
        })}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: insets.bottom + space.xxl * 3, maxWidth: width, width: '100%', alignSelf: 'center', gap }}
        keyboardShouldPersistTaps="handled"
        testID={scrollID}
      >
        {!quiet && (
          <Rise from={20} style={{ marginBottom: space.sm }}>
            <Text style={[{ color: t.text, letterSpacing: -0.5 }, displayText(t, 40)]} accessibilityRole="header">
              {title}
            </Text>
            {!!sub && <Text style={{ color: t.textDim, fontSize: font.body, lineHeight: 23 }}>{sub}</Text>}
          </Rise>
        )}
        {parts(children).map((x, i) => (
          <Rise key={x.key} i={i + 1}>
            {x.node}
          </Rise>
        ))}
      </Animated.ScrollView>
    </View>
  );
}
