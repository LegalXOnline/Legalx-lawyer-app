import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import type { Offering, OrderSummary } from '@services/models';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Badge } from '@shared/components/primitives/Badge';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { SegmentedTabs } from '@shared/components/primitives/SegmentedTabs';
import { TextLink } from '@shared/components/primitives/TextLink';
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

  let empty = <ListSkeleton />;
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
      scroll={false}
      headerRight={
        <TextLink label="My services" onPress={() => router.push('/services')} />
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
              <LinkRow
                icon="inbox"
                title="Open orders"
                detail="Orders looking for another lawyer"
                count={openOffers}
                onPress={() => router.push('/offers')}
              />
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
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={LX.gold} colors={[LX.gold]} progressBackgroundColor={LX.surfaceRaised} />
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
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
    >
      <View style={styles.top}>
        <Text style={styles.title}>{serviceTitle(order.serviceSlug, catalogue)}</Text>
        <Text style={styles.price}>{formatPaise(order.pricePaise)}</Text>
      </View>
      <Text style={styles.meta}>
        {order.orderNumber} • {shortDate(order.createdAt)}
      </Text>
      <View style={styles.state}>
        <Badge label={statusLabel(order.status)} tone={statusTone(order.status)} />
        {countdown?.label ? (
          <Text style={[styles.countdown, countdown.expired && styles.expired]}>
            {countdown.expired ? countdown.label : `Accept within: ${countdown.label}`}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tabs: { marginBottom: Spacing.sm },
  header: { gap: Spacing.md },
  list: { paddingBottom: Spacing.xxxl },
  row: { gap: Spacing.xs, paddingVertical: Spacing.lg, borderTopWidth: 1, borderTopColor: LX.border },
  pressed: { opacity: 0.7 },
  top: { flexDirection: 'row', gap: Spacing.md },
  title: { ...Typography.h2, color: LX.ink, flex: 1 },
  price: { ...Typography.h2, color: LX.ink, fontVariant: ['tabular-nums'] },
  meta: { ...Typography.bodyMedium, color: LX.inkMuted },
  state: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.xs },
  countdown: { ...Typography.bodyMedium, color: LX.warning },
  expired: { color: LX.danger },
});
