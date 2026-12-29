import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import type { DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { LX, Radii, Spacing } from '@theme';

function useBreath() {
  const still = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!still) opacity.set(withRepeat(withTiming(0.45, { duration: 800 }), -1, true));
  }, [still, opacity]);
  return useAnimatedStyle(() => ({ opacity: opacity.get() }));
}

function Line({ width, height = 14 }: { width: DimensionValue; height?: number }) {
  return <View style={[styles.line, { width, height }]} />;
}

/** The shape of a list that is on its way, so nothing jumps when it arrives. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  const breath = useBreath();
  return (
    <Animated.View style={[styles.list, breath]} accessible accessibilityLabel="Loading" accessibilityRole="progressbar">
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.row}>
          <Line width="55%" height={16} />
          <Line width="80%" />
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.xl, paddingVertical: Spacing.sm },
  row: { gap: Spacing.sm },
  line: { borderRadius: Radii.badge, backgroundColor: LX.surfaceRaised },
});
