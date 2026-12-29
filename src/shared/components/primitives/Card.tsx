import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { ViewStyle } from 'react-native';

import { LX, Layout, Radii } from '@theme';

/**
 * A raised surface for one thing among several of its kind, such as an offer or
 * a quote. A part of a page is a Section, which needs no box.
 */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: LX.surface, borderRadius: Radii.card, padding: Layout.cardPadding },
});
