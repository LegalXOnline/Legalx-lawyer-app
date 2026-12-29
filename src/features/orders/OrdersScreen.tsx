import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import type { Offering, OrderSummary } from '@services/models';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Screen } from '@shared/components/layout/Screen';
import { Badge } from '@shared/components/primitives/Badge';
import { Card } from '@shared/components/primitives/Card';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { SegmentedTabs } from '@shared/components/primitives/SegmentedTabs';
import { formatPaise, shortDate } from '@shared/format';
import { useNow, usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { phaseOf } from '@shared/resource';
import { LX, Spacing, Typography } from '@theme';

import {
  ORDER_TABS,
  acceptCountdown,
  countByTab,
  ordersInTab,
  serviceTitle,
  statusLabel,
  statusTone,
} from './orderLogic';
import type { OrderTab } from './orderLogic';

/** The server sends everything at once (max 100); rows are revealed in pages. */
const PAGE_SIZE = 15;

export function OrdersScreen() {
  const router = useRouter();
  const { orders, offerings, offers } = useWork();
  const openOffers = useResource(offers).data?.length ?? 0;
  const snapshot = useResource(orders);
  const catalogue = useResource(offerings).data;
  const now = useNow();

  const [tab, setTab] = useState<OrderTab>('new');
  const [limit, setLimit] = useState(PAGE_SIZE);

  // Titles come from the offering list; fetch it again if it never arrived.
  const reload = useCallback(() => {
    if (!offerings.getSnapshot().data) void offerings.load();
    void offers.load();
    return orders.load();
  }, [orders, offerings, offers]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(reload);

  const all = snapshot.data ?? [];
  const counts = countByTab(all);
  const inTab = ordersInTab(all, tab);
  const phase = phaseOf(snapshot);

  const tabs = ORDER_TABS.map((t) => ({
    key: t.key,
    label: counts[t.key] > 0 ? `${t.label} (${counts[t.key]})` : t.label,
  }));

  const changeTab = (next: OrderTab) => {
    setTab(next);
    setLimit(PAGE_SIZE);
  };

  let empty = <LoadingIndicator />;
  if (phase === 'ready') {
    empty = (
      <EmptyState icon="document" title="Nothing here" message={ORDER_TABS.find((t) => t.key === tab)?.empty} />
    );
  } else if (snapshot.error) {
    empty = <LoadFailure error={snapshot.error} what="your orders" onRetry={() => void reload()} />;
  }

  return (
    <Screen
      title="Documents"
      subtitle="Orders clients have placed with you"
      scroll={false}
      headerRight={
        <Pressable onPress={() => router.push('/services')} hitSlop={12} accessibilityRole="button">
          <Text style={styles.link}>My services</Text>
        </Pressable>
      }
    >
      <View style={styles.tabs}>
        <SegmentedTabs options={tabs} value={tab} onChange={changeTab} />
      </View>
      <FlatList
        data={inTab.slice(0, limit)}
        keyExtractor={(o) => o.id}
        renderItem={({ item }) => (
          <OrderRow
            order={item}
            catalogue={catalogue}
            now={now}
            onPress={() => router.push({ pathname: '/orders/[id]', params: { id: item.id } })}
          />
        )}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.header}>
            {tab === 'new' ? (
              <Card>
                <LinkRow
                  icon="inbox"
                  title="Open orders"
                  detail="Orders looking for another lawyer"
                  count={openOffers}
                  onPress={() => router.push('/offers')}
                />
              </Card>
            ) : null}
            {phase === 'ready' && snapshot.error ? <StaleNotice error={snapshot.error} /> : null}
          </View>
        }
        ListEmptyComponent={empty}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (limit < inTab.length) setLimit((n) => n + PAGE_SIZE);
        }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={LX.gold} colors={[LX.gold]} />
        }
      />
    </Screen>
  );
}

function OrderRow({
  order,
  catalogue,
  now,
  onPress,
}: {
  order: OrderSummary;
  catalogue: Offering[] | null;
  now: number;
  onPress: () => void;
}) {
  const countdown = order.status === 'new' ? acceptCountdown(order.acceptDeadline, now) : null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <Card>
        <View style={styles.top}>
          <View style={styles.main}>
            <Text style={styles.title} numberOfLines={2}>{serviceTitle(order.serviceSlug, catalogue)}</Text>
            <Text style={styles.meta}>
              {order.orderNumber} • {shortDate(order.createdAt)}
            </Text>
            <Badge label={statusLabel(order.status)} tone={statusTone(order.status)} />
          </View>
          <Text style={styles.price}>{formatPaise(order.pricePaise)}</Text>
        </View>
        {countdown?.label ? (
          <Text style={[styles.countdown, countdown.expired && styles.expired]}>
            {countdown.expired ? countdown.label : `Accept within: ${countdown.label}`}
          </Text>
        ) : null}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { ...Typography.label, color: LX.goldText, fontWeight: '700' },
  tabs: { marginBottom: Spacing.md },
  header: { gap: Spacing.md },
  list: { gap: Spacing.md, paddingBottom: Spacing.xxxl },
  top: { flexDirection: 'row', gap: Spacing.md },
  main: { flex: 1, gap: 6 },
  title: { ...Typography.body, color: LX.ink, fontWeight: '700' },
  meta: { ...Typography.bodySmall, color: LX.inkMuted },
  price: { ...Typography.label, color: LX.goldText, fontWeight: '700' },
  countdown: { ...Typography.bodySmall, color: LX.warning, marginTop: Spacing.sm },
  expired: { color: LX.danger },
});
