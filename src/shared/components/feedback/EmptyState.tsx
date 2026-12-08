import { StyleSheet, Text, View } from 'react-native';
import type { ReactNode } from 'react';

import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { LX, Spacing, Typography } from '@theme';

/**
 * An honest empty state. Shown when the server returns nothing — never a
 * placeholder hiding missing data, and never invented rows (platform rule).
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
      <View style={styles.badge}>
        <Icon name={icon} size={26} color={LX.inkFaint} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {action ? <View style={styles.action}>{action}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 56, paddingHorizontal: Spacing.xl },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: LX.surface,
    borderWidth: 1,
    borderColor: LX.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  title: { ...Typography.h2, color: LX.ink, textAlign: 'center' },
  message: { ...Typography.bodySmall, color: LX.inkMuted, textAlign: 'center', marginTop: Spacing.xs, maxWidth: 280 },
  action: { marginTop: Spacing.xl },
});
