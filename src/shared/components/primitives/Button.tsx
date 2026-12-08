import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';

import { LX, Radii, Spacing, Typography } from '@theme';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: ReactNode;
  full?: boolean;
}

/**
 * The one button. `primary` is the gold fill with dark ink — the only place
 * the brand gold is used as a fill (platform rule). `secondary` is an outline;
 * `danger` tints for destructive actions like signing out.
 */
export function Button({
  label,
  onPress,
  disabled,
  loading,
  variant = 'primary',
  icon,
  full,
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const palette = {
    primary: { bg: LX.gold, fg: LX.onGold, border: LX.gold },
    secondary: { bg: 'transparent', fg: LX.ink, border: LX.borderStrong },
    danger: { bg: LX.dangerSoft, fg: LX.onDangerSoft, border: 'transparent' },
  }[variant];

  return (
    <Pressable
      onPress={isDisabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.base,
        full && styles.full,
        { backgroundColor: palette.bg, borderColor: palette.border },
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
      ]}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!isDisabled }}
    >
      {loading ? (
        <ActivityIndicator color={palette.fg} size="small" />
      ) : (
        <View style={styles.row}>
          {icon}
          <Text style={[styles.label, { color: palette.fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radii.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  full: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  label: { ...Typography.label, fontWeight: '700', fontSize: 15 },
  pressed: { opacity: 0.85 },
  disabled: { opacity: 0.45 },
});
