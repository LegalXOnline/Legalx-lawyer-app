import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ToggleTrack } from '@shared/components/primitives/Toggle';
import { selectionTap } from '@shared/haptics';
import { LX, Spacing, Typography } from '@theme';

/** A setting that is on or off. The whole row is the switch, so it is easy to hit. */
export function SwitchRow({
  label,
  detail,
  value,
  onToggle,
  disabled,
}: {
  label: string;
  detail?: string;
  value: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={() => {
        selectionTap();
        onToggle();
      }}
      disabled={disabled}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && styles.disabled]}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={detail}
      accessibilityState={{ checked: value, disabled: !!disabled }}
    >
      <View style={styles.text}>
        <Text style={styles.label}>{label}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      <ToggleTrack value={value} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 56, paddingVertical: Spacing.sm },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  text: { flex: 1, gap: 2 },
  label: { ...Typography.body, color: LX.ink },
  detail: { ...Typography.bodyMedium, color: LX.inkMuted },
});
