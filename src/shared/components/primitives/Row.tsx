import { StyleSheet, Text, View } from 'react-native';

import { LX, Spacing, Typography } from '@theme';

/** A name and its value on one line, or on two when the text is large. */
export function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={[styles.label, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.value, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: Spacing.md, paddingVertical: 6 },
  label: { ...Typography.bodyMedium, color: LX.inkMuted },
  value: { ...Typography.bodyMedium, color: LX.ink, fontVariant: ['tabular-nums'] },
  strong: { color: LX.ink, fontWeight: '700' },
});
