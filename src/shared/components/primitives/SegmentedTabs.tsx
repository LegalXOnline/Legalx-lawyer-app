import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { LX, Radii, Spacing, Typography } from '@theme';

export interface SegmentOption<T extends string> {
  key: T;
  label: string;
}

/** A horizontal segmented control (used for the Consultations / Documents filters). */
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
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={[styles.tab, active && styles.tabActive]}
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
  track: {
    gap: Spacing.xs,
    padding: Spacing.xs,
    backgroundColor: LX.surfaceSunken,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: LX.border,
  },
  tab: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.sm - 2,
  },
  tabActive: { backgroundColor: LX.gold },
  label: { ...Typography.label, color: LX.inkMuted },
  labelActive: { color: LX.onGold, fontWeight: '700' },
});
