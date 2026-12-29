import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { Screen } from '@shared/components/layout/Screen';
import { Card } from '@shared/components/primitives/Card';
import { StatCard } from '@shared/components/primitives/StatCard';
import { Badge } from '@shared/components/primitives/Badge';
import { Toggle } from '@shared/components/primitives/Toggle';
import { Icon } from '@shared/components/primitives/Icon';
import { Button } from '@shared/components/primitives/Button';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { useAuth } from '@providers/AuthProvider';
import { useLawyer } from '@providers/LawyerProvider';
import { useWork } from '@providers/WorkProvider';
import { countByTab } from '@features/orders/orderLogic';
import { getLawyerStats } from '@services/lawyer.service';
import type { LawyerStats } from '@services/lawyer.service';
import { getPortalConsultations } from '@services/consultations.service';
import type { PortalConsultation } from '@services/consultations.service';
import { greeting, rupees } from '@shared/format';
import { useResource } from '@shared/hooks/useResource';
import { LX, Spacing, Typography } from '@theme';

const WEBSITE_ONBOARDING = 'https://legalxonline.com/onboarding/lawyer';

export function HomeScreen() {
  const { user } = useAuth();
  const { me, loading: meLoading, isOnline, toggleOnline, refresh: refreshMe } = useLawyer();
  const router = useRouter();
  const { orders } = useWork();
  const orderSnapshot = useResource(orders);
  const waiting = orderSnapshot.data ? countByTab(orderSnapshot.data).new : null;

  const [stats, setStats] = useState<LawyerStats | null>(null);
  const [calls, setCalls] = useState<PortalConsultation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const verified = me?.verification_status === 'verified';

  const load = useCallback(async () => {
    // The order count loads beside the rest, not ahead of it.
    void orders.load();
    const [st, cs] = await Promise.all([getLawyerStats(), getPortalConsultations('upcoming')]);
    setStats(st);
    setCalls(cs.slice(0, 6));
    setLoading(false);
  }, [orders]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        await refreshMe();
        if (active) await load();
      })();
      return () => {
        active = false;
      };
    }, [load, refreshMe]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshMe();
    await load();
    setRefreshing(false);
  }, [load, refreshMe]);

  const firstName = user?.firstName?.trim() || 'Advocate';

  // ── Verification gate (mirrors the web dashboard) ──────────────────────────
  if (!meLoading && me && !verified) {
    const rejected = me.verification_status === 'rejected';
    return (
      <Screen title="LegalX" subtitle="for Advocates">
        <Card>
          <View style={styles.gateIconWrap}>
            <Icon name="alert" size={26} color={rejected ? LX.danger : LX.goldText} />
          </View>
          <Text style={styles.gateTitle}>
            {rejected ? 'Application not approved' : 'Verification pending'}
          </Text>
          <Text style={styles.gateBody}>
            {rejected
              ? `Reason: ${me.rejection_reason ?? 'No reason provided.'} Please correct the issues and resubmit on the website.`
              : me.onboarding_complete
                ? 'Your Bar Council credentials are under review. You will get an email once approved — usually within 24–48 hours.'
                : 'Complete your advocate profile and submit your credentials on the website to start taking clients.'}
          </Text>
          {(rejected || !me.onboarding_complete) && (
            <View style={styles.gateAction}>
              <Button
                label={rejected ? 'Resubmit on the website' : 'Complete profile on the website'}
                variant="secondary"
                onPress={() => void Linking.openURL(WEBSITE_ONBOARDING)}
              />
            </View>
          )}
        </Card>
      </Screen>
    );
  }

  return (
    <Screen
      title={`${greeting()},`}
      subtitle={firstName}
      refreshing={refreshing}
      onRefresh={onRefresh}
      headerRight={
        <View style={styles.online}>
          <Text style={[styles.onlineLabel, { color: isOnline ? LX.success : LX.inkMuted }]}>
            {isOnline ? 'Online' : 'Offline'}
          </Text>
          <Toggle value={isOnline} onToggle={() => void toggleOnline()} />
        </View>
      }
    >
      {/* KPIs — every figure is a server number. */}
      <View style={styles.kpis}>
        <StatCard label="Consults this month" value={stats?.consultationsThisMonth ?? 0} sub={`${stats?.totalHandled ?? 0} handled in total`} />
        <StatCard label="Avg rating" value={stats?.avgRating ? `${stats.avgRating}★` : '—'} sub={`${stats?.reviewCount ?? 0} review${stats?.reviewCount === 1 ? '' : 's'}`} />
      </View>
      <View style={styles.kpis}>
        <StatCard label="Earned this month" value={rupees(stats?.earnedThisMonth)} sub="Before commission" valueColor={LX.success} />
        <StatCard label="Minutes this month" value={stats?.minutesThisMonth ?? 0} sub="Across all consultations" valueColor={LX.info} />
      </View>

      <Card>
        <Text style={styles.sectionTitle}>Document orders</Text>
        <Text style={styles.ordersLine}>
          {waiting === null
            ? orderSnapshot.error
              ? 'Could not load your orders.'
              : 'Loading…'
            : waiting === 0
              ? 'No new orders waiting.'
              : `${waiting} new order${waiting === 1 ? '' : 's'} waiting for you to accept.`}
        </Text>
        <View style={styles.ordersActions}>
          <Button label="View orders" variant="secondary" onPress={() => router.push('/(tabs)/documents')} />
          <Button label="My services" variant="secondary" onPress={() => router.push('/services')} />
        </View>
      </Card>

      {/* Today's consultations */}
      <Card>
        <Text style={styles.sectionTitle}>Upcoming consultations</Text>
        {loading ? (
          <LoadingIndicator />
        ) : calls.length === 0 ? (
          <EmptyState
            icon="chat"
            title="Nothing scheduled"
            message={isOnline ? 'You are online — new requests will appear here.' : 'Go online to start accepting clients.'}
          />
        ) : (
          <View style={styles.list}>
            {calls.map((c) => (
              <View key={c.id} style={styles.row}>
                <View style={styles.rowMain}>
                  <Text style={styles.client} numberOfLines={1}>{c.clientName}</Text>
                  <View style={styles.rowMeta}>
                    <Badge label={c.type} tone="gold" />
                    <Badge label={c.status} tone={c.status === 'active' ? 'success' : 'neutral'} />
                  </View>
                </View>
                <Text style={styles.fee}>{rupees(c.fee)}</Text>
              </View>
            ))}
          </View>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  online: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  onlineLabel: { ...Typography.label, fontWeight: '700' },
  kpis: { flexDirection: 'row', gap: Spacing.md },
  sectionTitle: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.sm },
  list: { gap: Spacing.sm },
  ordersLine: { ...Typography.bodyMedium, color: LX.inkMuted },
  ordersActions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md, flexWrap: 'wrap' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: LX.border,
  },
  rowMain: { flex: 1, gap: 4 },
  rowMeta: { flexDirection: 'row', gap: Spacing.xs },
  client: { ...Typography.body, color: LX.ink, fontWeight: '600' },
  fee: { ...Typography.label, color: LX.goldText, fontWeight: '700' },
  gateIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: LX.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  gateTitle: { ...Typography.h1, color: LX.ink },
  gateBody: { ...Typography.body, color: LX.inkMuted, marginTop: Spacing.sm },
  gateAction: { marginTop: Spacing.xl, alignSelf: 'flex-start' },
});
