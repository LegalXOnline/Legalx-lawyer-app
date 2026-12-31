import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';

import { OnlineSwitch } from '@features/availability/OnlineSwitch';
import { typeName } from '@features/consultations/consultLogic';
import { ALERT_TEXT, orderAlerts } from '@features/orders/alerts';
import { acceptCountdown, serviceTitle } from '@features/orders/orderLogic';
import { useAuth } from '@providers/AuthProvider';
import { useIncoming } from '@providers/IncomingProvider';
import { useLawyer } from '@providers/LawyerProvider';
import { useWork } from '@providers/WorkProvider';
import { getConsultations } from '@services/consultations.service';
import { getLawyerStats } from '@services/lawyer.service';
import type { LawyerMe } from '@services/lawyer.service';
import { pushAllowed } from '@services/push.service';
import { LoadFailure } from '@shared/components/feedback/LoadFailure';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Button } from '@shared/components/primitives/Button';
import { Icon } from '@shared/components/primitives/Icon';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { greeting, rupees } from '@shared/format';
import { useNow, usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { LX, Layout, Radii, Spacing, Typography } from '@theme';

/** The rest are one tap away in the Documents tab. */
const MAX_ALERTS = 5;

const WEBSITE_ONBOARDING = 'https://legalxonline.com/onboarding/lawyer';

export function HomeScreen() {
  const { user } = useAuth();
  const { me, error, verified, refresh } = useLawyer();
  const name = user?.firstName?.trim() || 'Advocate';
  const title = `${greeting()}, ${name}`;

  if (me && verified) return <Dashboard title={title} />;
  return (
    <Screen title={me ? 'LegalX for Advocates' : title}>
      {me ? (
        <Gate me={me} />
      ) : error ? (
        <LoadFailure error={error} what="your account" onRetry={() => void refresh()} />
      ) : (
        <ListSkeleton />
      )}
    </Screen>
  );
}

/** Only a verified lawyer can take clients, as on the website. */
function Gate({ me }: { me: LawyerMe }) {
  const { refresh } = useLawyer();
  const rejected = me.verification_status === 'rejected';
  const onWebsite = rejected || !me.onboarding_complete;
  const title = rejected ? 'Your application was not approved' : onWebsite ? 'Finish your profile' : 'Your documents are being checked';
  const body = rejected
    ? `Reason: ${me.rejection_reason ?? 'none was given.'} Correct it on the website and send it again.`
    : onWebsite
      ? 'Add your details and Bar Council documents on the website. Then you can take clients here.'
      : 'We are reviewing your Bar Council documents. This usually takes 24 to 48 hours, and we will email you.';
  return (
    <View style={styles.gate}>
      <Icon name={rejected ? 'alert' : 'clock'} size={32} color={rejected ? LX.danger : LX.goldText} />
      <Text style={styles.gateTitle} accessibilityRole="header">{title}</Text>
      <Text style={styles.gateBody}>{body}</Text>
      <View style={styles.gateActions}>
        {onWebsite ? <Button label="Open the website" onPress={() => void Linking.openURL(WEBSITE_ONBOARDING)} full /> : null}
        <Button label="Check again" variant="secondary" onPress={() => void refresh()} full />
      </View>
    </View>
  );
}

function Dashboard({ title }: { title: string }) {
  const router = useRouter();
  const { refresh } = useLawyer();
  const { join } = useIncoming();
  const { orders, offers, offerings, feed } = useWork();
  const orderSnapshot = useResource(orders);
  const work = useResource(offers).data;
  const openOffers = (work?.offers.length ?? 0) + (work?.aboveBudget.length ?? 0);
  const catalogue = useResource(offerings).data;
  const notifications = useResource(feed).data;
  const alerts = orderSnapshot.data ? orderAlerts(orderSnapshot.data, notifications?.notifications ?? []) : null;
  // Revisions have a card of their own above the list.
  const revisions = alerts?.filter((a) => a.kind === 'revision') ?? [];
  const others = alerts?.filter((a) => a.kind !== 'revision') ?? [];
  const now = useNow();
  const pushOff = usePushOff();

  const stats = useMemo(() => createResource(getLawyerStats), []);
  const running = useMemo(() => createResource(() => getConsultations('active')), []);
  const month = useResource(stats);
  const active = useResource(running).data ?? [];

  const load = useCallback(async () => {
    await Promise.all([refresh(), orders.load(), offers.load(), feed.load(), stats.load(), running.load()]);
  }, [refresh, orders, offers, feed, stats, running]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(load);

  const unread = notifications?.unread ?? 0;
  return (
    <Screen
      title={title}
      refreshing={refreshing}
      onRefresh={onRefresh}
      headerRight={
        <Pressable
          onPress={() => router.push('/notifications')}
          style={({ pressed }) => [styles.bell, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        >
          <Icon name="bell" size={24} color={LX.ink} />
          {unread ? <View style={styles.unread} /> : null}
        </Pressable>
      }
    >
      {active.map((c) => (
        <View key={c.id} style={styles.running}>
          <Text style={styles.runningTitle}>{typeName(c.type)} in progress</Text>
          <Text style={styles.runningBody}>With {c.clientName}</Text>
          <Button label="Rejoin" onPress={() => join(c.id, c.type)} full />
        </View>
      ))}

      <OnlineSwitch />

      {revisions.length > 0 ? (
        <Pressable
          onPress={() => router.push((revisions.length === 1 ? revisions[0].route : '/(tabs)/documents?tab=revisions') as Href)}
          style={({ pressed }) => [styles.running, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.runningTitle}>
            {revisions.length === 1 ? '1 revision is waiting for you' : `${revisions.length} revisions are waiting for you`}
          </Text>
          <Text style={styles.runningBody}>
            {revisions.length === 1 ? serviceTitle(revisions[0].order.serviceSlug, catalogue) : 'Tap to see the orders'}
          </Text>
        </Pressable>
      ) : null}

      {pushOff ? (
        <LinkRow
          icon="bell"
          title="Notifications are off"
          detail="You will miss calls while the app is in the background. Tap to turn them on."
          onPress={() => void Linking.openSettings()}
        />
      ) : null}

      <Section title={others.length ? 'Needs your action' : 'Document orders'}>
        {alerts === null ? (
          orderSnapshot.error ? (
            <Text style={styles.line}>Could not load your orders. Pull down to try again.</Text>
          ) : (
            <ListSkeleton rows={2} />
          )
        ) : others.length === 0 ? (
          <Text style={styles.line}>{revisions.length > 0 ? 'Nothing else is waiting for you.' : 'Nothing is waiting for you.'}</Text>
        ) : (
          <View>
            {others.slice(0, MAX_ALERTS).map(({ order, kind, route }) => {
              const left = kind === 'respond' ? acceptCountdown(order.acceptDeadline, now).label : '';
              return (
                <LinkRow
                  key={order.id}
                  icon={kind === 'message' ? 'chat' : 'document'}
                  title={serviceTitle(order.serviceSlug, catalogue)}
                  detail={left ? `${ALERT_TEXT[kind]} • ${left}` : ALERT_TEXT[kind]}
                  onPress={() => router.push(route as Href)}
                />
              );
            })}
            {others.length > MAX_ALERTS ? (
              <LinkRow icon="document" title={`${others.length - MAX_ALERTS} more in Documents`} onPress={() => router.push('/(tabs)/documents')} />
            ) : null}
          </View>
        )}
        {openOffers > 0 ? (
          <LinkRow icon="inbox" title="Available work" detail="Orders looking for another lawyer" count={openOffers} onPress={() => router.push('/offers')} />
        ) : null}
      </Section>

      <Section title="This month">
        {month.data ? (
          <View style={styles.figures}>
            <Figure label="Earned, after commission and TDS" value={rupees(month.data.earnedThisMonth)} wide />
            {month.data.documentsThisMonth === undefined ? null : <Figure label="Documents" value={String(month.data.documentsThisMonth)} />}
            <Figure label="Consultations" value={String(month.data.consultationsThisMonth)} />
            <Figure label="Minutes" value={String(month.data.minutesThisMonth)} />
            <Figure
              label={month.data.reviewCount === 1 ? '1 review' : `${month.data.reviewCount} reviews`}
              value={month.data.avgRating ? `${month.data.avgRating}★` : '–'}
            />
          </View>
        ) : month.error ? (
          <Text style={styles.line}>Could not load your figures. Pull down to try again.</Text>
        ) : (
          <ListSkeleton rows={1} />
        )}
      </Section>
    </Screen>
  );
}

function Figure({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <View style={wide ? styles.figureWide : styles.figure} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={wide ? styles.valueWide : styles.value}>{value}</Text>
      <Text style={styles.figureLabel}>{label}</Text>
    </View>
  );
}

/** Asked again on every return: it may have been changed in the phone's settings. */
function usePushOff(): boolean {
  const [off, setOff] = useState(false);
  useEffect(() => {
    let gone = false;
    const check = () =>
      void pushAllowed().then((allowed) => {
        if (!gone) setOff(allowed === false);
      });
    check();
    const state = AppState.addEventListener('change', (next) => {
      if (next === 'active') check();
    });
    return () => {
      gone = true;
      state.remove();
    };
  }, []);
  return off;
}

const styles = StyleSheet.create({
  bell: { width: Layout.minTapTarget, height: Layout.minTapTarget, alignItems: 'center', justifyContent: 'center' },
  unread: { position: 'absolute', top: 12, right: 12, width: 10, height: 10, borderRadius: Radii.pill, backgroundColor: LX.gold },
  pressed: { opacity: 0.7 },
  running: { backgroundColor: LX.goldSoft, borderRadius: Radii.card, padding: Spacing.lg, gap: Spacing.xs },
  runningTitle: { ...Typography.h2, color: LX.ink },
  runningBody: { ...Typography.bodyMedium, color: LX.ink, marginBottom: Spacing.sm },
  line: { ...Typography.body, color: LX.inkMuted },
  figures: { flexDirection: 'row', flexWrap: 'wrap', rowGap: Spacing.lg, columnGap: Spacing.xl },
  figureWide: { width: '100%' },
  figure: { flexGrow: 1, minWidth: 88 },
  valueWide: { ...Typography.display, color: LX.ink, fontVariant: ['tabular-nums'] },
  value: { ...Typography.h1, color: LX.ink, fontVariant: ['tabular-nums'] },
  figureLabel: { ...Typography.bodyMedium, color: LX.inkMuted },
  gate: { gap: Spacing.md, paddingTop: Spacing.xxl },
  gateTitle: { ...Typography.display, color: LX.ink },
  gateBody: { ...Typography.body, color: LX.inkMuted },
  gateActions: { gap: Spacing.sm, marginTop: Spacing.lg },
});
