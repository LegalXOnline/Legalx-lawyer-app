import * as Notifications from 'expo-notifications';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { eventOf, orderIdOf } from '@features/notifications/target';
import { useWork } from '@providers/WorkProvider';
import type { RoomMessage } from '@services/models';
import { setOpenChat } from '@services/push.service';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { ErrorState } from '@shared/components/feedback/ErrorState';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { Screen } from '@shared/components/layout/Screen';
import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { ProgressBar } from '@shared/components/primitives/ProgressBar';
import { dateTime } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { useFocusPoll } from '@shared/hooks/useFocusPoll';
import { useKeyboardHeight } from '@shared/hooks/useKeyboardHeight';
import { useResource } from '@shared/hooks/useResource';
import { openFile } from '@shared/openFile';
import { LX, Layout, Radii, Spacing, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { pollDelay } from './chatStore';
import type { Outgoing } from './chatStore';
import { pickFile } from './pickFile';

export function ChatScreen() {
  return <OrderRoute title="Messages">{(p) => <Chat key={p.orderId} {...p} />}</OrderRoute>;
}

type Row = { key: string; sent: RoomMessage } | { key: string; pending: Outgoing };

function Chat({ orderId, onBack }: OrderRouteProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const { chatFor, orders, feed, markSeen } = useWork();
  const chat = useMemo(() => chatFor(orderId), [chatFor, orderId]);
  const view = useSyncExternalStore(chat.subscribe, chat.getSnapshot, chat.getSnapshot);
  const orderNumber = useResource(orders).data?.find((o) => o.id === orderId)?.orderNumber;
  const notifications = useResource(feed).data;

  const [draft, setDraft] = useState('');
  const attaching = useAction();
  const opening = useAction();
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      setOpenChat(orderId);
      return () => {
        setFocused(false);
        setOpenChat(null);
      };
    }, [orderId]),
  );

  const read = useCallback(async () => {
    const ok = await chat.sync();
    if (ok) await chat.markSeen();
    return ok;
  }, [chat]);
  useFocusPoll(read, pollDelay);

  // A push means there is something to read now, rather than in five seconds.
  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((n) => {
      const { data } = n.request.content;
      if (eventOf(data) === 'chat_message' && orderIdOf(data) === orderId) void read();
    });
    return () => sub.remove();
  }, [orderId, read]);

  // Clears the bell row, and with it the alert on Home.
  useEffect(() => {
    if (focused && view.loaded && notifications) markSeen(orderId, 'chat_message');
  }, [focused, view.loaded, notifications, markSeen, orderId]);

  const rows = useMemo<Row[]>(
    () => [
      ...view.outbox.map((o) => ({ key: o.id, pending: o })).reverse(),
      ...view.messages.map((m) => ({ key: m.id, sent: m })).reverse(),
    ],
    [view.outbox, view.messages],
  );

  const send = () => {
    if (!draft.trim()) return;
    void chat.sendText(draft);
    setDraft('');
  };

  const attach = () =>
    void attaching.run(async () => {
      const picked = await pickFile();
      if (picked) void chat.sendFile(picked.file);
    });

  const open = (m: RoomMessage) => void opening.run(async () => openFile(await chat.freshUrl(m.seq)));

  const go = (path: string) => router.push(`/orders/${orderId}/${path}` as Href);
  const problem = attaching.error ?? opening.error;

  if (view.lostAccess || (!view.loaded && view.error)) {
    return (
      <Screen title="Messages" onBack={onBack}>
        <ErrorState
          title={view.lostAccess ? 'You no longer have this order' : view.error?.offline ? 'You appear to be offline' : 'Could not load the messages'}
          message={view.lostAccess ? 'Its messages can only be read by the lawyer working on it.' : view.error?.message}
          onRetry={view.lostAccess ? undefined : () => void read()}
        />
      </Screen>
    );
  }

  return (
    <Screen
      title="Messages"
      subtitle={orderNumber}
      onBack={onBack}
      scroll={false}
      flush
      headerRight={
        <View style={styles.headerActions}>
          <RoundButton icon="document" label="Client files" onPress={() => go('files')} />
          {view.readOnly ? null : <RoundButton icon="phone" label="Call the client" onPress={() => go('call')} />}
        </View>
      }
    >
      <View style={[styles.body, { paddingBottom: keyboard || insets.bottom }]}>
        {!view.loaded ? (
          <LoadingIndicator full />
        ) : rows.length === 0 ? (
          <View style={styles.flex}>
            <EmptyState
              icon="chat"
              title="No messages yet"
              message={
                view.readOnly
                  ? 'This order is closed.'
                  : 'Ask the client for what you need. Phone numbers, emails and UPI ids are hidden automatically.'
              }
            />
          </View>
        ) : (
          <FlatList
            // Upside down, so the newest stays at the bottom while older pages
            // load above it.
            inverted
            style={styles.flex}
            data={rows}
            keyExtractor={(r) => r.key}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            onEndReachedThreshold={0.3}
            onEndReached={() => void chat.loadOlder()}
            ListFooterComponent={view.loadingOlder ? <ActivityIndicator color={LX.gold} /> : null}
            renderItem={({ item }) =>
              'sent' in item ? (
                <Bubble message={item.sent} read={view.otherLastReadSeq >= item.sent.seq} onOpen={() => open(item.sent)} />
              ) : (
                <Pending
                  item={item.pending}
                  onRetry={() => void chat.retry(item.key)}
                  onDiscard={() => chat.discard(item.key)}
                />
              )
            }
          />
        )}

        {view.error ? (
          <Text style={styles.stale} accessibilityRole="alert">
            {view.error.offline ? 'Offline. New messages will appear when you are back.' : view.error.message}
          </Text>
        ) : null}
        {view.warning ? (
          <Pressable style={styles.notice} onPress={chat.dismissWarning} accessibilityHint="Tap to dismiss">
            <Notice text={view.warning} tone="warning" />
          </Pressable>
        ) : null}
        {problem ? (
          <View style={styles.notice}>
            <Notice text={problem} />
          </View>
        ) : null}

        {view.readOnly ? (
          <Text style={styles.closed}>This order is closed. Messages can only be read.</Text>
        ) : (
          <View style={styles.composer}>
            <RoundButton icon="paperclip" label="Attach a PDF, JPG or PNG" onPress={attach} disabled={attaching.busy || !view.loaded} />
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Write a message"
              placeholderTextColor={LX.inkFaint}
              style={styles.input}
              multiline
              maxLength={4000}
              accessibilityLabel="Message"
            />
            <RoundButton icon="send" label="Send" onPress={send} disabled={!draft.trim() || !view.loaded} filled />
          </View>
        )}
      </View>
    </Screen>
  );
}

function Bubble({ message, read, onOpen }: { message: RoomMessage; read: boolean; onOpen: () => void }) {
  const { mine, attachment } = message;
  const ink = mine ? styles.inkMine : styles.inkTheirs;
  return (
    <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
      {message.body ? <Text style={[styles.text, ink]} selectable>{message.body}</Text> : null}
      {attachment ? (
        <Pressable style={styles.file} onPress={onOpen} accessibilityRole="button" accessibilityLabel={`Open ${attachment.name}`}>
          <Icon name="document" size={18} color={mine ? LX.onGoldSoft : LX.ink} />
          <Text style={[styles.text, ink, styles.fileName]} numberOfLines={2}>{attachment.name}</Text>
        </Pressable>
      ) : null}
      <Text style={styles.meta}>
        {dateTime(message.createdAt)}
        {mine ? (read ? ' • Read' : ' • Sent') : ''}
      </Text>
    </View>
  );
}

function Pending({ item, onRetry, onDiscard }: { item: Outgoing; onRetry: () => void; onDiscard: () => void }) {
  return (
    <View style={[styles.bubble, styles.mine, styles.pending]}>
      <Text style={[styles.text, styles.inkMine]}>{item.text ?? item.file?.name}</Text>
      {item.progress !== null ? <ProgressBar value={item.progress} /> : null}
      {item.status === 'failed' ? (
        <>
          <Text style={styles.failed} accessibilityRole="alert">Not sent. {item.error}</Text>
          <View style={styles.pendingActions}>
            <Pressable onPress={onRetry} hitSlop={10} accessibilityRole="button">
              <Text style={styles.link}>Try again</Text>
            </Pressable>
            <Pressable onPress={onDiscard} hitSlop={10} accessibilityRole="button">
              <Text style={styles.discard}>Discard</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Text style={styles.meta}>{item.progress !== null ? 'Uploading…' : 'Sending…'}</Text>
      )}
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
  disabled,
  filled,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  filled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.round, filled && styles.roundFilled, disabled && styles.roundOff]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
    >
      <Icon name={icon} size={20} color={filled ? LX.onGold : LX.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1 },
  headerActions: { flexDirection: 'row', gap: Spacing.xs },
  list: { paddingHorizontal: Layout.screenPaddingH, paddingVertical: Spacing.md, gap: Spacing.sm },
  bubble: { maxWidth: '84%', borderRadius: Radii.card, padding: Spacing.md, gap: Spacing.xs, borderWidth: 1 },
  mine: { alignSelf: 'flex-end', backgroundColor: LX.goldSoft, borderColor: 'transparent' },
  theirs: { alignSelf: 'flex-start', backgroundColor: LX.surface, borderColor: LX.border },
  pending: { minWidth: '50%' },
  text: { ...Typography.bodyMedium },
  inkMine: { color: LX.onGoldSoft },
  inkTheirs: { color: LX.ink },
  file: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, minHeight: 32 },
  fileName: { flexShrink: 1, textDecorationLine: 'underline' },
  meta: { ...Typography.bodySmall, color: LX.inkMuted },
  failed: { ...Typography.bodySmall, color: LX.onDangerSoft },
  pendingActions: { flexDirection: 'row', gap: Spacing.xl },
  link: { ...Typography.label, color: LX.goldText },
  discard: { ...Typography.label, color: LX.inkMuted },
  stale: { ...Typography.bodySmall, color: LX.onWarningSoft, textAlign: 'center', padding: Spacing.sm },
  notice: { paddingHorizontal: Layout.screenPaddingH, paddingBottom: Spacing.sm },
  closed: { ...Typography.bodyMedium, color: LX.inkMuted, textAlign: 'center', padding: Spacing.lg },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: LX.border,
  },
  input: {
    flex: 1,
    minHeight: Layout.minTapTarget,
    maxHeight: 130,
    ...Typography.bodyMedium,
    color: LX.ink,
    backgroundColor: LX.surfaceSunken,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: LX.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  round: {
    width: Layout.minTapTarget,
    height: Layout.minTapTarget,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundFilled: { backgroundColor: LX.gold },
  roundOff: { opacity: 0.4 },
});
