import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { LX, Layout, Radii } from '@theme';

/** A round button that is only an icon, so its label is for screen readers. */
export function IconButton({
  icon,
  label,
  onPress,
  disabled,
  filled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  filled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.round, filled && styles.filled, pressed && styles.pressed, disabled && styles.off]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
    >
      <Icon name={icon} size={22} color={filled ? LX.onGold : LX.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: {
    width: Layout.minTapTarget,
    height: Layout.minTapTarget,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filled: { backgroundColor: LX.gold },
  pressed: { opacity: 0.7 },
  off: { opacity: 0.4 },
});
