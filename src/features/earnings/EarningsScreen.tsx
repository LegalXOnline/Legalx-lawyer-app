import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getPayoutSummary } from '@services/payouts.service';
import type { PayoutCycle, PayoutSummary } from '@services/payouts.service';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Badge } from '@shared/components/primitives/Badge';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { Row } from '@shared/components/primitives/Row';
import { rupees, shortDate } from '@shared/format';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { LX, Spacing, Typography } from '@theme';

import { breakdown, payoutStatus, workCount } from './payoutLogic';

export function EarningsScreen() {
  const summary = useMemo(() => createResource(getPayoutSummary), []);
  const { data, error } = useResource(summary);
  useFocusEffect(
    useCallback(() => {
      void summary.load();
    }, [summary]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(summary.load);

  return (
    <Screen title="Earnings" refreshing={refreshing} onRefresh={onRefresh}>
      {!data ? (
        error ? <LoadFailure error={error} what="your earnings" onRetry={() => void summary.load()} /> : <ListSkeleton />
      ) : (
        <>
          {error ? <StaleNotice error={error} /> : null}
          <Summary data={data} />
        </>
      )}
    </Screen>
  );
}

function Summary({ data }: { data: PayoutSummary }) {
  const router = useRouter();
  return (
    <>
      <View style={styles.hero} accessible>
        <Text style={styles.heroLabel}>Next payout</Text>
        <Text style={styles.heroValue}>{rupees(data.currentCyclePending)}</Text>
        <Text style={styles.heroLabel}>After platform fee and TDS</Text>
      </View>

      <View>
        {data.hasBankDetails ? null : (
          <LinkRow icon="bank" title="Add your bank account" detail="Payouts wait until you do." onPress={() => router.push('/settings/bank')} />
        )}
        {data.hasPan ? null : (
          <LinkRow
            icon="alert"
            title="Add your PAN"
            detail={`TDS is ${data.tdsRate}% without a PAN, instead of 10%.`}
            onPress={() => router.push('/settings/tax')}
          />
        )}
      </View>

      <View>
        {data.heldAmount > 0 ? <Row label="On hold" value={rupees(data.heldAmount)} /> : null}
        <Row label="Paid out so far" value={rupees(data.totalEarned)} />
      </View>

      <Section title="Payouts">
        {data.cycles.length === 0 ? (
          <Text style={styles.empty}>Your payouts will be listed here once you have earned.</Text>
        ) : (
          <View>
            {data.cycles.map((c) => (
              <Cycle key={c.id} cycle={c} />
            ))}
          </View>
        )}
      </Section>
    </>
  );
}

function Cycle({ cycle }: { cycle: PayoutCycle }) {
  const [open, setOpen] = useState(false);
  const status = payoutStatus(cycle.status);
  const period = `${shortDate(cycle.periodStart)} to ${shortDate(cycle.periodEnd)}`;
  return (
    <View style={styles.cycle}>
      <Pressable
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityLabel={`${period}, ${rupees(cycle.netAmount)}, ${status.label}`}
        accessibilityHint={open ? 'Hides the details' : 'Shows how it was worked out'}
        accessibilityState={{ expanded: open }}
      >
        <View style={styles.main}>
          <Text style={styles.net}>{rupees(cycle.netAmount)}</Text>
          <Text style={styles.period}>{period}</Text>
        </View>
        <Badge label={status.label} tone={status.tone} />
      </Pressable>
      {cycle.status === 'held' && cycle.holdReason ? <Text style={styles.hold}>{cycle.holdReason}</Text> : null}
      {open ? (
        <View style={styles.details}>
          {breakdown(cycle).map((r) => (
            <Row
              key={r.label}
              label={r.label}
              value={`${r.kind === 'minus' && r.amount > 0 ? '− ' : ''}${rupees(r.amount)}`}
              strong={r.kind === 'total'}
            />
          ))}
          <Text style={styles.period}>From {workCount(cycle.transactionCount)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Spacing.xs },
  heroLabel: { ...Typography.bodyMedium, color: LX.inkMuted },
  heroValue: { ...Typography.hero, color: LX.ink, fontVariant: ['tabular-nums'] },
  empty: { ...Typography.body, color: LX.inkMuted },
  cycle: { borderTopWidth: 1, borderTopColor: LX.border },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, minHeight: 64, paddingVertical: Spacing.md },
  pressed: { opacity: 0.7 },
  main: { flex: 1, gap: 2 },
  net: { ...Typography.h2, color: LX.ink, fontVariant: ['tabular-nums'] },
  period: { ...Typography.bodyMedium, color: LX.inkMuted },
  hold: { ...Typography.bodyMedium, color: LX.onWarningSoft, paddingBottom: Spacing.md },
  details: { paddingBottom: Spacing.lg },
});
