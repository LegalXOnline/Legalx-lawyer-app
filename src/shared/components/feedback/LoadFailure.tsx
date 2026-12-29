import { StyleSheet, Text, View } from 'react-native';

import { ErrorState } from '@shared/components/feedback/ErrorState';
import type { LoadError } from '@shared/resource';
import { LX, Radii, Spacing, Typography } from '@theme';

/** Nothing to show because the read failed. Never worded like an empty list. */
export function LoadFailure({ error, what, onRetry }: { error: LoadError; what: string; onRetry: () => void }) {
  return (
    <ErrorState
      title={error.offline ? 'You appear to be offline' : `Could not load ${what}`}
      message={error.message}
      onRetry={onRetry}
    />
  );
}

/** A refresh failed but older data is still on screen. */
export function StaleNotice({ error }: { error: LoadError }) {
  return (
    <View style={styles.notice} accessibilityRole="alert">
      <Text style={styles.title}>{error.offline ? 'Offline' : 'Could not refresh'}</Text>
      <Text style={styles.body}>Showing what was loaded earlier. {error.message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { backgroundColor: LX.warningSoft, borderRadius: Radii.sm, padding: Spacing.md, gap: 2 },
  title: { ...Typography.label, color: LX.onWarningSoft },
  body: { ...Typography.bodyMedium, color: LX.ink },
});
