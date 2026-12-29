import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { markRowsRead, useWork } from '@providers/WorkProvider';
import { markAllNotificationsRead, markNotificationRead } from '@services/notifications.service';
import type { AppNotification } from '@services/notifications.service';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { TextLink } from '@shared/components/primitives/TextLink';
import { dateTime } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { LX, Spacing, Typography } from '@theme';

import { notificationTarget } from './target';

const PAGE_SIZE = 20;

export function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { feed } = useWork();
  const { data, error } = useResource(feed);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const clearing = useAction();

  useFocusEffect(
    useCallback(() => {
      void feed.load();
    }, [feed]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(feed.load);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));

  const open = (n: AppNotification) => {
    if (!n.is_read) {
      feed.mutate((f) => markRowsRead(f, [n.id]));
      // If this is lost the row shows as unread again after the next read.
      markNotificationRead(n.id).catch(() => {});
    }
    const target = notificationTarget(n.data, n.link);
    if (target) router.push(target as Href);
  };

  const clear = () =>
    void clearing.run(async () => {
      await markAllNotificationsRead();
      await feed.load();
    });

  return (
    <Screen
      title="Notifications"
      onBack={back}
      scroll={false}
      headerRight={
        data && data.unread > 0 ? (
          <TextLink label="Mark all read" onPress={clear} disabled={clearing.busy} />
        ) : null
      }
    >
      <FlatList
        data={data?.notifications.slice(0, limit) ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ paddingBottom: Spacing.xxl + insets.bottom }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => open(item)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${item.is_read ? '' : 'Unread. '}${item.title}. ${item.message}. ${dateTime(item.created_at)}`}
          >
            <View style={styles.top}>
              {item.is_read ? null : <View style={styles.dot} />}
              <Text style={[styles.title, item.is_read && styles.read]}>{item.title}</Text>
            </View>
            <Text style={styles.body}>{item.message}</Text>
            <Text style={styles.when}>{dateTime(item.created_at)}</Text>
          </Pressable>
        )}
        ListHeaderComponent={
          <>
            {data && error ? <StaleNotice error={error} /> : null}
            {clearing.error ? <Notice text={clearing.error} /> : null}
          </>
        }
        ListEmptyComponent={
          data ? (
            <EmptyState icon="bell" title="No notifications" message="News about your orders and consultations appears here." />
          ) : error ? (
            <LoadFailure error={error} what="your notifications" onRetry={() => void feed.load()} />
          ) : (
            <ListSkeleton />
          )
        }
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (data && limit < data.notifications.length) setLimit((n) => n + PAGE_SIZE);
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={LX.gold} colors={[LX.gold]} progressBackgroundColor={LX.surfaceRaised} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: Spacing.lg, borderTopWidth: 1, borderTopColor: LX.border },
  pressed: { opacity: 0.7 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: LX.gold },
  title: { ...Typography.h2, color: LX.ink, flex: 1 },
  read: { fontWeight: '400' },
  body: { ...Typography.bodyMedium, color: LX.inkMuted, marginTop: 2 },
  when: { ...Typography.bodySmall, color: LX.inkMuted, marginTop: Spacing.xs },
});
