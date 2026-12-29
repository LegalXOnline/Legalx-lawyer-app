import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { selectionTap } from '@shared/haptics';
import { LX, Layout, Radii, Spacing, Typography } from '@theme';

export interface SegmentOption<T extends string> {
  key: T;
  label: string;
}

/** Tabs within a screen. Scrolls sideways when they do not all fit. */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      // A horizontal ScrollView otherwise stretches to fill a fixed-height column.
      style={styles.scroller}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.track}
      accessibilityRole="tablist"
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => {
              if (active) return;
              selectionTap();
              onChange(o.key);
            }}
            style={({ pressed }) => [styles.tab, active && styles.tabActive, pressed && styles.pressed]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroller: { flexGrow: 0 },
  track: { gap: Spacing.xs },
  tab: {
    minHeight: Layout.minTapTarget,
    minWidth: Layout.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    borderRadius: Radii.pill,
  },
  // Tonal, not solid: solid gold is kept for the screen's main action.
  tabActive: { backgroundColor: LX.goldSoft },
  pressed: { opacity: 0.7 },
  label: { ...Typography.label, color: LX.inkMuted },
  labelActive: { color: LX.onGoldSoft },
});
