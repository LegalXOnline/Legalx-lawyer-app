import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { LX, Spacing, Typography } from '@theme';

/**
 * An honest empty state. Shown when the server returns nothing, never as a
 * placeholder hiding missing data, and never with invented rows.
 */
export function EmptyState({
  icon = 'inbox',
  title,
  message,
  action,
}: {
  icon?: IconName;
  title: string;
  message?: string;
  action?: ReactNode;
}) {
  return (
    <View style={styles.wrap}>
      <Icon name={icon} size={32} color={LX.inkMuted} />
      <Text style={styles.title} accessibilityRole="header">{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: Spacing.lg, gap: Spacing.sm },
  title: { ...Typography.h2, color: LX.ink, textAlign: 'center', marginTop: Spacing.sm },
  message: { ...Typography.bodyMedium, color: LX.inkMuted, textAlign: 'center', maxWidth: 320 },
  action: { marginTop: Spacing.lg },
});
