import { Pressable, StyleSheet, Text } from 'react-native';

import { LX, Layout, Typography } from '@theme';

/** A small action written as text, with a full-size place to tap. */
export function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.target, (pressed || disabled) && styles.dim]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
    >
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minHeight: Layout.minTapTarget, justifyContent: 'center' },
  dim: { opacity: 0.6 },
  text: { ...Typography.label, color: LX.goldText },
});
