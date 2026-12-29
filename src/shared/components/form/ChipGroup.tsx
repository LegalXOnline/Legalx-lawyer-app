import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@shared/components/primitives/Icon';
import { selectionTap } from '@shared/haptics';
import { LX, Layout, Radii, Spacing, Typography } from '@theme';

/** Choices of which any number can be on. */
export function ChipGroup<T extends string>({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: readonly { key: T; label: string }[];
  selected: readonly T[];
  onToggle: (key: T) => void;
}) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.chips}>
        {options.map((o) => {
          const active = selected.includes(o.key);
          return (
            <Pressable
              key={o.key}
              onPress={() => {
                selectionTap();
                onToggle(o.key);
              }}
              style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
              accessibilityRole="checkbox"
              accessibilityLabel={`${label}: ${o.label}`}
              accessibilityState={{ checked: active }}
            >
              {active ? <Icon name="check" size={16} color={LX.onGoldSoft} /> : null}
              <Text style={[styles.text, active && styles.textActive]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  label: { ...Typography.bodyMedium, color: LX.inkMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: Layout.minTapTarget,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: LX.borderField,
  },
  chipActive: { borderColor: LX.goldSoft, backgroundColor: LX.goldSoft },
  pressed: { opacity: 0.7 },
  text: { ...Typography.bodyMedium, color: LX.ink },
  textActive: { color: LX.onGoldSoft, fontWeight: '600' },
});
