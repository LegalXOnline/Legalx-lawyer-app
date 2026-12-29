import { StyleSheet, View } from 'react-native';

import { LX, Radii } from '@theme';

/** 0 to 1. */
export function ProgressBar({ value }: { value: number }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }}>
      <View style={[styles.fill, { width: `${percent}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: Radii.pill, backgroundColor: LX.surfaceSunken, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: LX.goldText },
});
