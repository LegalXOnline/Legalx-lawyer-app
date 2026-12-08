import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Screen } from '@shared/components/layout/Screen';
import { Card } from '@shared/components/primitives/Card';
import { StatCard } from '@shared/components/primitives/StatCard';
import { Badge } from '@shared/components/primitives/Badge';
import type { BadgeTone } from '@shared/components/primitives/Badge';
import { Icon } from '@shared/components/primitives/Icon';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { getPayoutSummary } from '@services/payouts.service';
import type { PayoutCycle, PayoutSummary } from '@services/payouts.service';
import { shortDate, rupees } from '@shared/format';
import { LX, Spacing, Typography } from '@theme';

const STATUS_TONE: Record<string, BadgeTone> = {
  paid: 'success',
  processing: 'warning',
  pending: 'neutral',
};

function CycleRow({ cycle }: { cycle: PayoutCycle }) {
  const [open, setOpen] = useState(false);
  return (
    <Card style={styles.cycle}>
      <Pressable style={styles.cycleHead} onPress={() => setOpen((o) => !o)}>
        <View style={styles.cycleMain}>
          <Text style={styles.period}>
            {shortDate(cycle.periodStart)} – {shortDate(cycle.periodEnd)}
          </Text>
          <Text style={styles.txns}>{cycle.transactionCount} transactions</Text>
        </View>
        <View style={styles.cycleRight}>
          <Text style={styles.net}>{rupees(cycle.netAmount)}</Text>
          <Badge label={cycle.status} tone={STATUS_TONE[cycle.status] ?? 'neutral'} />
        </View>
      </Pressable>

      {open ? (
        <View style={styles.breakdown}>
          {[
            { label: 'Consultations', value: cycle.consultationEarnings },
            { label: 'Drafting', value: cycle.draftingEarnings },
            { label: 'Verification', value: cycle.verificationEarnings },
            { label: 'Platform fee', value: -cycle.platformFee },
            { label: 'Gross', value: cycle.grossAmount },
            { label: 'TDS', value: -cycle.tdsAmount },
          ].map((r) => (
            <View key={r.label} style={styles.brow}>
              <Text style={styles.blabel}>{r.label}</Text>
              <Text style={[styles.bvalue, r.value < 0 && { color: LX.danger }]}>{rupees(r.value)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

export function EarningsScreen() {
  const [data, setData] = useState<PayoutSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setData(await getPayoutSummary());
    setLoading(false);
  }, []);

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

  return (
    <Screen title="Earnings" subtitle="Payouts & income" refreshing={refreshing} onRefresh={onRefresh}>
      {loading ? (
        <LoadingIndicator />
      ) : (
        <>
          {data && !data.hasPan ? (
            <View style={styles.warn}>
              <Icon name="alert" size={20} color={LX.danger} />
              <View style={styles.warnText}>
                <Text style={styles.warnTitle}>PAN not on file — higher TDS</Text>
                <Text style={styles.warnBody}>
                  Without a PAN, TDS is {data.tdsRate}% instead of 10%. Add your PAN in Profile to reduce it.
                </Text>
              </View>
            </View>
          ) : null}

          <View style={styles.kpis}>
            <StatCard label="This cycle (pending)" value={rupees(data?.currentCyclePending ?? 0)} sub="After TDS" />
            <StatCard label="TDS rate" value={`${data?.tdsRate ?? 20}%`} sub={data?.hasPan ? 'PAN on file' : 'No PAN'} valueColor={data?.hasPan ? LX.success : LX.danger} />
          </View>
          <StatCard label="Total earned (all time, net)" value={rupees(data?.totalEarned ?? 0)} valueColor={LX.success} />

          <Text style={styles.section}>Payout history</Text>
          {!data || data.cycles.length === 0 ? (
            <EmptyState icon="earnings" title="No payout cycles yet" message="Complete consultations and documents to start earning." />
          ) : (
            <View style={styles.list}>
              {data.cycles.map((c) => (
                <CycleRow key={c.id} cycle={c} />
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  warn: {
    flexDirection: 'row',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: 12,
    backgroundColor: LX.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(248,113,113,0.3)',
  },
  warnText: { flex: 1 },
  warnTitle: { ...Typography.label, color: LX.onDangerSoft, fontWeight: '700' },
  warnBody: { ...Typography.bodySmall, color: LX.onDangerSoft, marginTop: 2 },
  kpis: { flexDirection: 'row', gap: Spacing.md },
  section: { ...Typography.h2, color: LX.ink, marginTop: Spacing.sm },
  list: { gap: Spacing.md },
  cycle: { padding: 0, overflow: 'hidden' },
  cycleHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.lg },
  cycleMain: { flex: 1 },
  period: { ...Typography.body, color: LX.ink, fontWeight: '600' },
  txns: { ...Typography.bodySmall, color: LX.inkFaint, marginTop: 2 },
  cycleRight: { alignItems: 'flex-end', gap: 4 },
  net: { ...Typography.label, color: LX.goldText, fontWeight: '700' },
  breakdown: {
    borderTopWidth: 1,
    borderTopColor: LX.border,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  brow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  blabel: { ...Typography.bodySmall, color: LX.inkMuted },
  bvalue: { ...Typography.bodySmall, color: LX.ink, fontWeight: '600' },
});
