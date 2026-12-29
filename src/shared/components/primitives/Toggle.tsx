import { Pressable, StyleSheet, View } from 'react-native';

import { LX } from '@theme';

/** A compact on/off switch. Gold when on; a neutral track when off. */
export function Toggle({
  value,
  onToggle,
  disabled,
  label,
}: {
  value: boolean;
  onToggle: () => void;
  disabled?: boolean;
  /** Read out by screen readers. */
  label?: string;
}) {
  return (
    <Pressable
      onPress={disabled ? undefined : onToggle}
      accessibilityRole="switch"
      accessibilityLabel={label}
      hitSlop={8}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      style={[styles.track, value ? styles.on : styles.off, disabled && styles.disabled]}
    >
      <View style={[styles.knob, value && styles.knobOn]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: 46, height: 28, borderRadius: 999, padding: 3, justifyContent: 'center' },
  on: { backgroundColor: LX.gold },
  off: { backgroundColor: 'rgba(255,255,255,0.14)' },
  disabled: { opacity: 0.5 },
  knob: { width: 22, height: 22, borderRadius: 999, backgroundColor: '#FFFFFF' },
  knobOn: { alignSelf: 'flex-end' },
});
