import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { PortalConsultation } from '@services/consultations.service';
import { Badge } from '@shared/components/primitives/Badge';
import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { dateTime } from '@shared/format';
import { LX, Spacing, Typography } from '@theme';

import { feeText, lengthText, statusBadge, typeName } from './consultLogic';

const ICON: Record<string, IconName> = { chat: 'chat', voice: 'phone', video: 'video' };

export function ConsultRow({ item, onPress }: { item: PortalConsultation; onPress: () => void }) {
  const badge = statusBadge(item.status);
  const open = item.status === 'active' || item.status === 'pending';
  const facts = [dateTime(item.scheduledAt), lengthText(item), feeText(item)].filter(Boolean).join(' • ');
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={[item.clientName, typeName(item.type), badge.label, facts].join(', ')}
    >
      <Icon name={ICON[item.type] ?? 'chat'} size={22} color={LX.goldText} />
      <View style={styles.main}>
        <Text style={styles.client} numberOfLines={2}>{item.clientName}</Text>
        <Text style={styles.facts}>{facts}</Text>
        {open ? <Badge label={badge.label} tone={badge.tone} /> : null}
      </View>
      <Icon name="chevron-right" size={18} color={LX.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 64, paddingVertical: Spacing.md },
  pressed: { opacity: 0.7 },
  main: { flex: 1, gap: Spacing.xs },
  client: { ...Typography.h2, color: LX.ink },
  facts: { ...Typography.bodyMedium, color: LX.inkMuted },
});
