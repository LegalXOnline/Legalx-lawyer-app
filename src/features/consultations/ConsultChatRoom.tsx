import * as Notifications from 'expo-notifications';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { consultationIdOf } from '@features/notifications/target';
import { pickFile } from '@features/room/pickFile';
import { clock } from '@features/room/roomForms';
import {
  endConsultation,
  getAttachmentUrl,
  getConsultThread,
  sendConsultMessage,
  uploadChatAttachment,
} from '@services/consultations.service';
import { setOpenConsultation } from '@services/push.service';
import { Bubble, PendingBubble } from '@shared/components/chat/Bubble';
import { Composer } from '@shared/components/chat/Composer';
import { LoadOlder } from '@shared/components/chat/LoadOlder';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { ErrorState } from '@shared/components/feedback/ErrorState';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { dateTime } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { useBackGuard } from '@shared/hooks/useBackGuard';
import { useFocusPoll } from '@shared/hooks/useFocusPoll';
import { useKeyboardHeight } from '@shared/hooks/useKeyboardHeight';
import { openFile } from '@shared/openFile';
import { newId } from '@shared/uuid';
import { LX, Layout, Spacing, Typography } from '@theme';

import { setChatRunning } from './answer';
import { chatDelay, createConsultChat } from './consultChat';
import type { ChatLine, Unsent } from './consultChat';
import { spokenLength } from './consultLogic';

/** The server's limit for this chat. */
const MAX_BYTES = 5 * 1024 * 1024;

type Row = { key: string; line: ChatLine; divider: string | null } | { key: string; pending: Unsent };

/** A chat consultation. Once it has ended the same screen is its transcript. */
export function ConsultChatRoom({ id, onBack }: { id: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const [chat] = useState(() =>
    createConsultChat(id, {
      thread: (before) => getConsultThread(id, before),
      send: (m) => sendConsultMessage(id, m),
      upload: (file, onProgress) => uploadChatAttachment(id, file, onProgress),
      end: () => endConsultation(id),
      newId,
      now: Date.now,
    }),
  );
  const view = useSyncExternalStore(chat.subscribe, chat.getSnapshot, chat.getSnapshot);
  const attaching = useAction();
  const opening = useAction();
  const ending = useAction();
  const { run: runEnd } = ending;

  useFocusPoll(chat.sync, chatDelay);
  useEffect(() => {
    const timer = setInterval(chat.tick, 1000);
    return () => clearInterval(timer);
  }, [chat]);
  useFocusEffect(
    useCallback(() => {
      setOpenConsultation(id);
      const push = Notifications.addNotificationReceivedListener((n) => {
        if (consultationIdOf(n.request.content.data) === id) void chat.sync();
      });
      return () => {
        setOpenConsultation(null);
        push.remove();
      };
    }, [id, chat]),
  );

  const open = view.loaded && view.phase !== 'ended';
  useEffect(() => {
    setChatRunning(open);
    return () => setChatRunning(false);
  }, [open]);
  const confirmEnd = useCallback(() => {
    Alert.alert('End the consultation?', 'The chat closes for the client too, and cannot be opened again.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'End', style: 'destructive', onPress: () => void runEnd(chat.end) },
    ]);
  }, [chat, runEnd]);
  const leave = useCallback(() => {
    if (!open) return onBack();
    Alert.alert('Leave the chat?', 'The client is still in it, and their time keeps running.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave, keep it open', onPress: onBack },
      { text: 'End consultation', style: 'destructive', onPress: () => void runEnd(chat.end) },
    ]);
  }, [open, onBack, chat, runEnd]);
  useBackGuard(open, leave);

  // Newest first, for the upside-down list.
  const rows = useMemo<Row[]>(() => {
    const lines = view.lines.map((line, i): Row => {
      const before = view.lines[i - 1];
      const first = line.consultationId !== before?.consultationId;
      const divider =
        line.consultationId === id
          ? first && before ? 'This consultation' : null
          : first ? 'Earlier consultation' : null;
      return { key: line.id, line, divider };
    });
    return [...lines, ...view.outbox.map((o): Row => ({ key: o.id, pending: o }))].reverse();
  }, [view.lines, view.outbox, id]);

  if (view.lost || (!view.loaded && view.error)) {
    return (
      <Screen title="Chat" onBack={onBack}>
        <ErrorState
          title={view.lost ? 'This chat is not available' : view.error?.offline ? 'You appear to be offline' : 'Could not open the chat'}
          message={view.error?.message}
          onRetry={view.lost ? undefined : () => void chat.sync()}
        />
      </Screen>
    );
  }

  const attach = () =>
    void attaching.run(async () => {
      const picked = await pickFile({ maxBytes: MAX_BYTES });
      if (picked) void chat.sendFile(picked.file);
    });
  // A file from an earlier consultation is only handed out under that one's id.
  const openAttachment = (line: ChatLine) =>
    void opening.run(async () => {
      if (line.attachment) await openFile(await getAttachmentUrl(line.consultationId, line.attachment.path));
    });

  const problem = ending.error ?? attaching.error ?? opening.error;
  const time = view.elapsed === null ? null : clock(view.elapsed);
  const subtitle = !view.loaded
    ? undefined
    : view.phase === 'waiting'
      ? 'Waiting for the client'
      : view.phase === 'live'
        ? `${time ?? ''}${view.remaining !== null ? ` • ${clock(view.remaining)} left` : ''}`
        : 'Ended';

  return (
    <Screen
      title="Chat"
      subtitle={subtitle}
      onBack={leave}
      scroll={false}
      flush
      headerRight={open ? <Button label="End" variant="danger" onPress={confirmEnd} loading={ending.busy} /> : undefined}
    >
      <View style={[styles.flex, { paddingBottom: keyboard || insets.bottom }]}>
        {!view.loaded ? (
          <LoadingIndicator full />
        ) : rows.length === 0 ? (
          <View style={styles.flex}>
            <EmptyState
              icon="chat"
              title={view.phase === 'ended' ? 'No messages were sent' : 'Say hello'}
              message={view.phase === 'ended' ? undefined : 'The client can see that you have joined.'}
            />
          </View>
        ) : (
          <FlatList
            inverted
            style={styles.flex}
            data={rows}
            keyExtractor={(r) => r.key}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            ListFooterComponent={view.hasOlder ? <LoadOlder loading={view.loadingOlder} onPress={() => void chat.loadOlder()} /> : null}
            renderItem={({ item }) =>
              'line' in item ? (
                <View style={styles.row}>
                  {item.divider ? <Text style={styles.divider}>{item.divider}</Text> : null}
                  <Bubble
                    mine={item.line.mine}
                    body={item.line.body}
                    fileName={item.line.attachment?.name}
                    meta={dateTime(item.line.createdAt)}
                    onOpen={() => openAttachment(item.line)}
                  />
                </View>
              ) : (
                <PendingBubble item={item.pending} onRetry={() => void chat.retry(item.key)} onDiscard={() => chat.discard(item.key)} />
              )
            }
          />
        )}

        <View style={styles.notices}>
          {view.error ? (
            <Notice text={view.error.offline ? 'Offline. New messages appear when you are back.' : view.error.message} tone="warning" />
          ) : null}
          {view.outOfTime ? <Notice text="The client's paid time is used up. Waiting for them to add more." tone="warning" /> : null}
          {problem ? <Notice text={problem} /> : null}
        </View>

        {view.phase === 'ended' ? (
          <Text style={styles.closed}>
            {view.elapsed ? `This consultation has ended. It lasted ${spokenLength(view.elapsed)}.` : 'This consultation has ended.'}
          </Text>
        ) : (
          <Composer
            onSend={(text) => void chat.sendText(text)}
            onAttach={attach}
            attaching={attaching.busy}
            disabled={!view.loaded || view.outOfTime}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { paddingHorizontal: Layout.screenPaddingH, paddingVertical: Spacing.md, gap: Spacing.sm },
  row: { gap: Spacing.sm },
  divider: { ...Typography.labelSmall, color: LX.inkMuted, textAlign: 'center', paddingVertical: Spacing.sm },
  notices: { paddingHorizontal: Layout.screenPaddingH, gap: Spacing.sm },
  closed: { ...Typography.bodyMedium, color: LX.inkMuted, textAlign: 'center', padding: Spacing.lg },
});
