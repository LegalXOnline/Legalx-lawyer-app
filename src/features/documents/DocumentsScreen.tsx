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
  getPortalDocuments,
  markDocumentComplete,
} from '@services/documents.service';
import type { DocServiceType, DocStatus, PortalDocument } from '@services/documents.service';
import { shortDate, rupees } from '@shared/format';
import { LX, Spacing, Typography } from '@theme';

const SERVICE_TABS: { key: DocServiceType; label: string }[] = [
  { key: 'drafting', label: 'Drafting' },
  { key: 'verification', label: 'Verification' },
];

const DRAFT_SUB: { key: DocStatus; label: string }[] = [
  { key: 'new', label: 'New' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'revision_requested', label: 'Revision' },
  { key: 'delivered', label: 'Delivered' },
];

const STATUS_TONE: Record<string, BadgeTone> = {
  new: 'info',
  in_progress: 'warning',
  revision_requested: 'warning',
  delivered: 'success',
  completed: 'neutral',
};

export function DocumentsScreen() {
  const [service, setService] = useState<DocServiceType>('drafting');
  const [sub, setSub] = useState<DocStatus>('new');
  const [items, setItems] = useState<PortalDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const status = service === 'drafting' ? sub : undefined;
    setItems(await getPortalDocuments(service, status));
    setLoading(false);
  }, [service, sub]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const handleComplete = useCallback(
    (d: PortalDocument) => {
      Alert.alert('Mark complete?', `Mark "${d.documentType}" for ${d.clientName} as complete.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark complete',
          onPress: async () => {
            try {
              await markDocumentComplete(d.id);
              await load();
            } catch (e) {
              Alert.alert('Could not complete', e instanceof Error ? e.message : 'Please try again.');
            }
          },
        },
      ]);
    },
    [load],
  );

  return (
    <Screen title="Documents" subtitle="Drafting & verification requests" refreshing={refreshing} onRefresh={onRefresh}>
      <SegmentedTabs options={SERVICE_TABS} value={service} onChange={setService} />
      {service === 'drafting' ? <SegmentedTabs options={DRAFT_SUB} value={sub} onChange={setSub} /> : null}

      {loading ? (
        <LoadingIndicator />
      ) : items.length === 0 ? (
        <EmptyState icon="document" title="Nothing in this queue" message="Client requests will appear here." />
      ) : (
        <View style={styles.list}>
          {items.map((d) => {
            const actionable = d.status === 'new' || d.status === 'in_progress';
            return (
              <Card key={d.id}>
                <View style={styles.top}>
                  <View style={styles.main}>
                    <Text style={styles.docType} numberOfLines={2}>{d.documentType}</Text>
                    <View style={styles.meta}>
                      <Badge label={d.status.replace('_', ' ')} tone={STATUS_TONE[d.status] ?? 'neutral'} />
                      {d.revisionCount >= 3 ? <Badge label={`${d.revisionCount} revisions`} tone="danger" /> : null}
                    </View>
                    <Text style={styles.sub}>
                      {d.clientName} • {shortDate(d.createdAt)}
                      {d.verificationTier
                        ? ` • ${d.verificationTier === 'review_and_consult' ? 'Review + consult' : 'Review only'}`
                        : ''}
                      {d.pageCount ? ` • ${d.pageCount} pages` : ''}
                    </Text>
                  </View>
                  <Text style={styles.fee}>{rupees(d.fee)}</Text>
                </View>

                {actionable ? (
                  <View style={styles.actions}>
                    {/* Deliverable upload is intentionally disabled: the backend
                        has no deliverable-upload route yet (PWA bug B1). We do
                        not fake a success — see docs/PWA_PARITY.md. */}
                    <View style={styles.actionHalf}>
                      <Button label="Upload (soon)" variant="secondary" disabled full />
                    </View>
                    <View style={styles.actionHalf}>
                      <Button label="Mark complete" onPress={() => handleComplete(d)} full />
                    </View>
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.md },
  top: { flexDirection: 'row', gap: Spacing.md },
  main: { flex: 1, gap: 6 },
  meta: { flexDirection: 'row', gap: Spacing.xs, flexWrap: 'wrap' },
  docType: { ...Typography.body, color: LX.ink, fontWeight: '700' },
  sub: { ...Typography.bodySmall, color: LX.inkMuted },
  fee: { ...Typography.label, color: LX.goldText, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md },
  actionHalf: { flex: 1 },
});
