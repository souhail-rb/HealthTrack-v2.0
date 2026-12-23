import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '../components/Text';
import { useTheme, useThemedStyles, type Colors } from '../context/ThemeContext';

/** Tab bar whose highlight glides to the selected tab. */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const width = useSharedValue(0);
  const index = useSharedValue(state.index);
  useEffect(() => {
    index.value = withSpring(state.index, { damping: 18, stiffness: 190 });
  }, [state.index, index]);

  const count = state.routes.length;
  const highlight = useAnimatedStyle(() => {
    const slot = width.value / count;
    return {
      opacity: width.value > 0 ? 1 : 0,
      transform: [{ translateX: slot * index.value + (slot - PILL) / 2 }],
    };
  });

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(bottom, 8) }]}>
      <View
        accessibilityRole="tablist"
        onLayout={(event) => {
          width.value = event.nativeEvent.layout.width;
        }}
        style={styles.row}
      >
        <Animated.View style={[styles.pill, highlight]} />
        {state.routes.map((route, i) => {
          const options = descriptors[route.key]?.options;
          const focused = state.index === i;
          const color = focused ? colors.accent : colors.textMuted;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={options?.title ?? route.name}
              onPress={() => {
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (focused || event.defaultPrevented) return;
                Haptics.selectionAsync().catch(() => {});
                navigation.navigate(route.name, route.params);
              }}
              style={styles.tab}
            >
              <TabIcon focused={focused}>{options?.tabBarIcon?.({ focused, color, size: 24 })}</TabIcon>
              <Text numberOfLines={1} style={[styles.label, { color }]}>{options?.title ?? route.name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TabIcon({ focused, children }: { focused: boolean; children: ReactNode }) {
  const active = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    active.value = focused ? withSpring(1, { damping: 10, stiffness: 260 }) : withTiming(0, { duration: 150 });
  }, [focused, active]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: 1 + active.value * 0.1 }] }));
  return <Animated.View style={[iconBox, animated]}>{children}</Animated.View>;
}

const PILL = 56;
const iconBox = { height: 32, alignItems: 'center', justifyContent: 'center' } as const;

const createStyles = (c: Colors) => StyleSheet.create({
  bar: { backgroundColor: c.surface, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8, paddingHorizontal: 8 },
  row: { flexDirection: 'row' },
  pill: { position: 'absolute', left: 0, top: 0, width: PILL, height: 32, borderRadius: 16, backgroundColor: c.accentDim },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  label: { fontSize: 11, fontWeight: '600' },
});
