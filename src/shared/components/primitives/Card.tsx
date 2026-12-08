import { StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import type { ReactNode } from 'react';

import { LX, Layout, Radii } from '@theme';

/** An elevated charcoal card — the base surface for most content on the dark ground. */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: LX.surface,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: LX.border,
    padding: Layout.cardPadding,
  },
});
