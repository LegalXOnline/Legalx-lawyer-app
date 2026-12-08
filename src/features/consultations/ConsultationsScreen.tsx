import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Screen } from '@shared/components/layout/Screen';
import { Card } from '@shared/components/primitives/Card';
import { Badge } from '@shared/components/primitives/Badge';
import type { BadgeTone } from '@shared/components/primitives/Badge';
import { Button } from '@shared/components/primitives/Button';
import { SegmentedTabs } from '@shared/components/primitives/SegmentedTabs';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import {
  getPortalConsultations,
  markConsultationComplete,
} from '@services/consultations.service';
import type { ConsultStatus, PortalConsultation } from '@services/consultations.service';
import { dateTime, rupees } from '@shared/format';
import { LX, Spacing, Typography } from '@theme';

const TABS: { key: ConsultStatus; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

const STATUS_TONE: Record<string, BadgeTone> = {
  pending: 'warning',
  upcoming: 'gold',
  active: 'success',
  completed: 'neutral',
  cancelled: 'danger',
};

export function ConsultationsScreen() {
  const [tab, setTab] = useState<ConsultStatus>('upcoming');
  const [items, setItems] = useState<PortalConsultation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (status: ConsultStatus) => {
    setLoading(true);
    setItems(await getPortalConsultations(status));
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load(tab);
    }, [load, tab]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load(tab);
    setRefreshing(false);
  }, [load, tab]);

  const handleComplete = useCallback(
    (c: PortalConsultation) => {
      Alert.alert('Mark complete?', `End and complete the consultation with ${c.clientName}.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark complete',
          onPress: async () => {
            try {
              await markConsultationComplete(c.id, '');
              await load(tab);
            } catch (e) {
              Alert.alert('Could not complete', e instanceof Error ? e.message : 'Please try again.');
            }
          },
        },
      ]);
    },
    [load, tab],
  );

  return (
    <Screen title="Consultations" subtitle="Your client sessions" refreshing={refreshing} onRefresh={onRefresh}>
      <SegmentedTabs options={TABS} value={tab} onChange={setTab} />

      {loading ? (
        <LoadingIndicator />
      ) : items.length === 0 ? (
        <EmptyState icon="chat" title={`No ${tab} consultations`} message="They will show here as clients book and complete sessions." />
      ) : (
        <View style={styles.list}>
          {items.map((c) => (
            <Card key={c.id}>
              <View style={styles.top}>
                <View style={styles.main}>
                  <Text style={styles.client} numberOfLines={1}>{c.clientName}</Text>
                  <View style={styles.meta}>
                    <Badge label={c.type} tone="gold" />
                    <Badge label={c.status} tone={STATUS_TONE[c.status] ?? 'neutral'} />
                  </View>
                  <Text style={styles.when}>{dateTime(c.scheduledAt)}</Text>
                </View>
                <View style={styles.right}>
                  <Text style={styles.fee}>{rupees(c.fee)}</Text>
                  <Text style={styles.dur}>{c.durationMin ? `${c.durationMin} min` : 'Per call'}</Text>
                </View>
              </View>

              {c.caseNote ? (
                <View style={styles.note}>
                  <Text style={styles.noteLabel}>Client&apos;s case note</Text>
                  <Text style={styles.noteText}>{c.caseNote}</Text>
                </View>
              ) : null}

              {c.status === 'active' ? (
                <View style={styles.action}>
                  <Button label="Mark complete" variant="secondary" onPress={() => handleComplete(c)} full />
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.md },
  top: { flexDirection: 'row', gap: Spacing.md },
  main: { flex: 1, gap: 6 },
  meta: { flexDirection: 'row', gap: Spacing.xs },
  client: { ...Typography.body, color: LX.ink, fontWeight: '700' },
  when: { ...Typography.bodySmall, color: LX.inkMuted },
  right: { alignItems: 'flex-end' },
  fee: { ...Typography.label, color: LX.goldText, fontWeight: '700' },
  dur: { ...Typography.bodySmall, color: LX.inkFaint, marginTop: 2 },
  note: { marginTop: Spacing.md, backgroundColor: LX.surfaceSunken, borderRadius: 10, padding: Spacing.md },
  noteLabel: { ...Typography.labelSmall, color: LX.inkFaint, textTransform: 'uppercase', marginBottom: 4 },
  noteText: { ...Typography.bodySmall, color: LX.ink },
  action: { marginTop: Spacing.md },
});
