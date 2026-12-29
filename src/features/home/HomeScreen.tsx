import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';

import { Screen } from '@shared/components/layout/Screen';
import { Card } from '@shared/components/primitives/Card';
import { LinkRow } from '@shared/components/primitives/LinkRow';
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
import { ALERT_TEXT, orderAlerts } from '@features/orders/alerts';
import { acceptCountdown, serviceTitle } from '@features/orders/orderLogic';
import { getLawyerStats } from '@services/lawyer.service';
import type { LawyerStats } from '@services/lawyer.service';
import { getPortalConsultations } from '@services/consultations.service';
import type { PortalConsultation } from '@services/consultations.service';
import { greeting, rupees } from '@shared/format';
import { useNow, useResource } from '@shared/hooks/useResource';
import { LX, Spacing, Typography } from '@theme';

/** The rest are one tap away in the Documents tab. */
const MAX_ALERTS = 5;

const WEBSITE_ONBOARDING = 'https://legalxonline.com/onboarding/lawyer';

export function HomeScreen() {
  const { user } = useAuth();
  const { me, loading: meLoading, isOnline, toggleOnline, refresh: refreshMe } = useLawyer();
  const router = useRouter();
  const { orders, offers, offerings, feed } = useWork();
  const orderSnapshot = useResource(orders);
  const openOffers = useResource(offers).data?.length ?? 0;
  const catalogue = useResource(offerings).data;
  const notifications = useResource(feed).data;
  const alerts = orderSnapshot.data ? orderAlerts(orderSnapshot.data, notifications?.notifications ?? []) : null;
  const now = useNow();

  const [stats, setStats] = useState<LawyerStats | null>(null);
  const [calls, setCalls] = useState<PortalConsultation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const verified = me?.verification_status === 'verified';

  const load = useCallback(async () => {
    // The order count loads beside the rest, not ahead of it.
    void orders.load();
    void offers.load();
    void feed.load();
    const [st, cs] = await Promise.all([getLawyerStats(), getPortalConsultations('upcoming')]);
    setStats(st);
    setCalls(cs.slice(0, 6));
    setLoading(false);
  }, [orders, offers, feed]);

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
          <Pressable
            onPress={() => router.push('/notifications')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={notifications?.unread ? `Notifications, ${notifications.unread} unread` : 'Notifications'}
          >
            <Icon name="bell" color={LX.ink} />
            {notifications?.unread ? <View style={styles.unread} /> : null}
          </Pressable>
          <Text style={[styles.onlineLabel, { color: isOnline ? LX.success : LX.inkMuted }]}>
            {isOnline ? 'Online' : 'Offline'}
          </Text>
          <Toggle value={isOnline} onToggle={() => void toggleOnline()} />
        </View>
      }
    >
      <Card style={alerts?.length ? styles.alertCard : undefined}>
        <Text style={styles.sectionTitle}>
          {alerts?.length ? `${alerts.length} order${alerts.length === 1 ? ' needs' : 's need'} your action` : 'Document orders'}
        </Text>
        {alerts === null ? (
          <Text style={styles.ordersLine}>{orderSnapshot.error ? 'Could not load your orders.' : 'Loading…'}</Text>
        ) : alerts.length === 0 ? (
          <Text style={styles.ordersLine}>Nothing is waiting for you.</Text>
        ) : (
          alerts.slice(0, MAX_ALERTS).map(({ order, kind, route }) => {
            const left = kind === 'respond' ? acceptCountdown(order.acceptDeadline, now).label : '';
            return (
              <LinkRow
                key={order.id}
                icon={kind === 'message' ? 'chat' : kind === 'revision' ? 'edit' : 'document'}
                title={serviceTitle(order.serviceSlug, catalogue)}
                detail={left ? `${ALERT_TEXT[kind]} • ${left}` : ALERT_TEXT[kind]}
                onPress={() => router.push(route as Href)}
              />
            );
          })
        )}
        {openOffers > 0 ? (
          <LinkRow icon="inbox" title="Open orders" detail="Looking for another lawyer" count={openOffers} onPress={() => router.push('/offers')} />
        ) : null}
        <View style={styles.ordersActions}>
          <Button label="View orders" variant="secondary" onPress={() => router.push('/(tabs)/documents')} />
          <Button label="My services" variant="secondary" onPress={() => router.push('/services')} />
        </View>
      </Card>

      {/* KPIs — every figure is a server number. */}
      <View style={styles.kpis}>
        <StatCard label="Consults this month" value={stats?.consultationsThisMonth ?? 0} sub={`${stats?.totalHandled ?? 0} handled in total`} />
        <StatCard label="Avg rating" value={stats?.avgRating ? `${stats.avgRating}★` : '—'} sub={`${stats?.reviewCount ?? 0} review${stats?.reviewCount === 1 ? '' : 's'}`} />
      </View>
      <View style={styles.kpis}>
        <StatCard label="Earned this month" value={rupees(stats?.earnedThisMonth)} sub="Before commission" valueColor={LX.success} />
        <StatCard label="Minutes this month" value={stats?.minutesThisMonth ?? 0} sub="Across all consultations" valueColor={LX.info} />
      </View>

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
  unread: { position: 'absolute', top: -1, right: -1, width: 9, height: 9, borderRadius: 5, backgroundColor: LX.gold },
  alertCard: { borderColor: LX.gold },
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
