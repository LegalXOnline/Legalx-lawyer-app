import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { LX, Radii, Spacing, Typography } from '@theme';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  full?: boolean;
}

const PALETTE = {
  primary: { bg: LX.gold, pressed: LX.goldPressed, fg: LX.onGold, border: LX.gold },
  secondary: { bg: 'transparent', pressed: LX.surface, fg: LX.ink, border: LX.borderField },
  danger: { bg: 'transparent', pressed: LX.dangerSoft, fg: LX.onDangerSoft, border: 'transparent' },
};

/**
 * The one button. `primary` is the gold fill with dark ink, for the one main
 * action of a screen. `secondary` is an outline. `danger` is quiet on purpose:
 * it must be found, not hit by accident.
 */
export function Button({ label, onPress, disabled, loading, variant = 'primary', full }: ButtonProps) {
  const off = !!disabled || !!loading;
  const palette = PALETTE[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.base,
        full && styles.full,
        { backgroundColor: pressed ? palette.pressed : palette.bg, borderColor: palette.border },
        off && styles.disabled,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: !!loading }}
    >
      {/* The label keeps its place while loading, so the button does not change size. */}
      <Text style={[styles.label, { color: loading ? 'transparent' : palette.fg }]}>{label}</Text>
      {loading ? <ActivityIndicator color={palette.fg} size="small" style={StyleSheet.absoluteFill} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  full: { alignSelf: 'stretch' },
  label: { ...Typography.h2, textAlign: 'center' },
  disabled: { opacity: 0.45 },
});
