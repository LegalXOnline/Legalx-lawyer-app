import { Pressable, StyleSheet, View } from 'react-native';

import { selectionTap } from '@shared/haptics';
import { LX, Layout, Radii } from '@theme';

/** A switch on its own, for a row that already opens something else. */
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
  label: string;
}) {
  return (
    <Pressable
      onPress={() => {
        selectionTap();
        onToggle();
      }}
      disabled={disabled}
      style={[styles.target, disabled && styles.disabled]}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
    >
      <ToggleTrack value={value} />
    </Pressable>
  );
}

/** Only the picture of a switch, for a row that takes the tap itself: see SwitchRow. */
export function ToggleTrack({ value }: { value: boolean }) {
  return (
    <View style={[styles.track, value ? styles.on : styles.off]}>
      <View style={[styles.knob, value && styles.knobOn]} />
    </View>
  );
}

const styles = StyleSheet.create({
  target: { minWidth: Layout.minTapTarget, minHeight: Layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.5 },
  track: { width: 52, height: 32, borderRadius: Radii.pill, borderWidth: 2, padding: 4, justifyContent: 'center' },
  on: { backgroundColor: LX.gold, borderColor: LX.gold },
  off: { backgroundColor: LX.surfaceSunken, borderColor: LX.borderField },
  knob: { width: 16, height: 16, borderRadius: Radii.pill, backgroundColor: LX.inkMuted },
  knobOn: { alignSelf: 'flex-end', width: 20, height: 20, backgroundColor: LX.onGold },
});
