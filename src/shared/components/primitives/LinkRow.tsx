import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { LX, Spacing, Typography } from '@theme';

/** A tappable line leading to another screen. */
export function LinkRow({
  icon,
  title,
  detail,
  count = 0,
  onPress,
}: {
  icon: IconName;
  title: string;
  detail?: string | null;
  /** Shown as a gold badge when above zero. */
  count?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={[title, detail, count > 0 ? `${count} new` : null].filter(Boolean).join(', ')}
    >
      <Icon name={icon} size={22} color={LX.goldText} />
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      </View>
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
      <Icon name="chevron-right" size={18} color={LX.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg, minHeight: 60, paddingVertical: Spacing.sm },
  pressed: { opacity: 0.7 },
  text: { flex: 1, gap: 2 },
  title: { ...Typography.body, color: LX.ink },
  detail: { ...Typography.bodyMedium, color: LX.inkMuted },
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: LX.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { ...Typography.labelSmall, letterSpacing: 0, color: LX.onGold },
});
