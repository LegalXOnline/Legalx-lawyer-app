import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@shared/components/primitives/Button';
import { Icon } from '@shared/components/primitives/Icon';
import { LX, Spacing, Typography } from '@theme';

/** Shown when a fetch fails, with a retry — distinct from an empty result. */
export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.badge}>
        <Icon name="alert" size={26} color={LX.danger} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.message}>{message ?? 'Please try again in a moment.'}</Text>
      {onRetry ? (
        <View style={styles.action}>
          <Button label="Try again" variant="secondary" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: Spacing.xl },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: LX.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  title: { ...Typography.h2, color: LX.ink, textAlign: 'center' },
  message: { ...Typography.bodySmall, color: LX.inkMuted, textAlign: 'center', marginTop: Spacing.xs, maxWidth: 280 },
  action: { marginTop: Spacing.xl },
});
