import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { LX, Spacing } from '@theme';

export function LoadingIndicator({ full }: { full?: boolean }) {
  return (
    <View style={[styles.wrap, full && styles.full]}>
      <ActivityIndicator color={LX.gold} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: Spacing.xxxl, alignItems: 'center', justifyContent: 'center' },
  full: { flex: 1 },
});
