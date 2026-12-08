import { StyleSheet, Text, View } from 'react-native';

import { LX, Radii, Spacing, Typography } from '@theme';

/**
 * A KPI tile. `value` is always a server number formatted by the caller — this
 * component never computes anything.
 */
export function StatCard({
  label,
  value,
  sub,
  valueColor = LX.goldText,
}: {
  label: string;
  value: string | number;
  sub?: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, { color: valueColor }]}>{value}</Text>
      {sub ? <Text style={styles.sub}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 150,
    backgroundColor: LX.surface,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: LX.border,
    padding: Spacing.lg,
  },
  label: {
    ...Typography.labelSmall,
    color: LX.inkFaint,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  value: { ...Typography.display, fontSize: 28, lineHeight: 34, marginTop: Spacing.sm },
  sub: { ...Typography.bodySmall, color: LX.inkFaint, marginTop: 2 },
});
