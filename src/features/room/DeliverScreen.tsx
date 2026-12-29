import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import { deliver, getDeliverables, getRoom } from '@services/orderRoom.service';
import { getOrder } from '@services/orders.service';
import type { Deliverable } from '@services/models';
import type { UploadFile } from '@services/upload';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Button } from '@shared/components/primitives/Button';
import { Icon } from '@shared/components/primitives/Icon';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { ProgressBar } from '@shared/components/primitives/ProgressBar';
import { dateTime } from '@shared/format';
import { successTap } from '@shared/haptics';
import { useAction } from '@shared/hooks/useAction';
import { useBackGuard } from '@shared/hooks/useBackGuard';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { openFile } from '@shared/openFile';
import { createResource } from '@shared/resource';
import { LX, Spacing, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { deliverOnce, fileSize } from './files';
import { pickFile } from './pickFile';

export function DeliverScreen() {
  return <OrderRoute title="Deliver">{(p) => <Deliver key={p.orderId} {...p} />}</OrderRoute>;
}

async function load(orderId: string) {
  const [deliverables, room] = await Promise.all([getDeliverables(orderId), getRoom(orderId)]);
  return { deliverables, room };
}

const ignore = () => {};

function Deliver({ orderId, onBack }: OrderRouteProps) {
  const { orders } = useWork();
  const state = useMemo(() => createResource(() => load(orderId)), [orderId]);
  const { data, error } = useResource(state);
  const [picked, setPicked] = useState<{ file: UploadFile; size: number | null } | null>(null);
  const [progress, setProgress] = useState(0);
  const [unsure, setUnsure] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const picking = useAction();
  const sending = useAction();
  const opening = useAction();

  useFocusEffect(
    useCallback(() => {
      void state.load();
    }, [state]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(state.load);
  // The upload would carry on unseen, so stay until it has an answer.
  useBackGuard(sending.busy, ignore);

  const choose = () =>
    void picking.run(async () => {
      const next = await pickFile();
      if (!next) return;
      setPicked(next);
      setFailed(false);
      setDone(false);
      sending.setError(null);
    });

  const send = () => {
    if (!picked) return;
    void sending.run(async () => {
      setProgress(0);
      const result = await deliverOnce({
        send: () => deliver(orderId, picked.file, setProgress),
        readStatus: async () => (await getOrder(orderId)).order.status,
        unsure,
      });
      setUnsure(!result.ok && result.unsure);
      setFailed(!result.ok);
      if (result.ok) {
        setDone(true);
        successTap();
        setPicked(null);
      }
      await Promise.all([state.load(), orders.load()]);
      if (!result.ok) throw new Error(result.error);
    });
  };

  // Links are short-lived: fetch the list again for a fresh one.
  const open = (d: Deliverable) =>
    void opening.run(async () => {
      const fresh = await getDeliverables(orderId);
      await openFile(fresh.find((x) => x.id === d.id)?.url);
    });

  if (!data) {
    return (
      <Screen title="Deliver" onBack={onBack}>
        {error ? <LoadFailure error={error} what="this order" onRetry={() => void state.load()} /> : <ListSkeleton />}
      </Screen>
    );
  }

  const { deliverables, room } = data;
  const uploading = sending.busy;
  const canDeliver = room.actions.deliver || uploading;
  const footer = canDeliver ? (
    <>
      {picking.error ? <Notice text={picking.error} /> : null}
      {sending.error ? <Notice text={sending.error} /> : null}
      {picked ? <Button label={failed ? 'Try again' : 'Deliver to client'} onPress={send} loading={uploading} full /> : null}
      {uploading ? null : (
        <Button label={picked ? 'Choose another file' : 'Choose file'} variant={picked ? 'secondary' : 'primary'} onPress={choose} loading={picking.busy} full />
      )}
    </>
  ) : null;
  return (
    <Screen
      title="Deliver"
      onBack={uploading ? ignore : onBack}
      refreshing={refreshing}
      onRefresh={uploading ? undefined : onRefresh}
      footer={footer}
    >
      {error ? <StaleNotice error={error} /> : null}
      {done ? <Notice text="Delivered. The client has been asked to review it." tone="success" /> : null}

      {canDeliver ? (
        <Section title="The finished document" hint="One PDF, JPG or PNG, up to 15 MB. The client is told as soon as it arrives.">
          {picked ? (
            <View style={styles.file}>
              <Icon name="document" size={22} color={LX.goldText} />
              <View style={styles.fileText}>
                <Text style={styles.fileName}>{picked.file.name}</Text>
                {picked.size === null ? null : <Text style={styles.body}>{fileSize(picked.size)}</Text>}
              </View>
            </View>
          ) : null}
          {uploading ? (
            <View style={styles.progress}>
              <ProgressBar value={progress} />
              <Text style={styles.body}>
                {progress < 1 ? `Uploading ${Math.round(progress * 100)}%. Keep the app open.` : 'Finishing…'}
              </Text>
            </View>
          ) : null}
        </Section>
      ) : done ? null : (
        <Notice
          tone="info"
          text={
            room.underReview
              ? 'LegalX is reviewing this order, so nothing can be delivered right now.'
              : room.orderStatus === 'accepted'
                ? 'Start work on the order first, then deliver here.'
                : 'There is nothing to deliver on this order right now.'
          }
        />
      )}

      <Section title="Delivered so far">
        {opening.error ? <Notice text={opening.error} /> : null}
        {deliverables.length === 0 ? (
          <Text style={styles.body}>Nothing yet.</Text>
        ) : (
          <View>
            {deliverables.map((d) => (
              <LinkRow key={d.id} icon="document" title={d.fileName} detail={`${fileSize(d.sizeBytes)} • ${dateTime(d.createdAt)}`} onPress={() => open(d)} />
            ))}
          </View>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
  file: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg },
  fileText: { flex: 1, gap: 2 },
  fileName: { ...Typography.body, color: LX.ink },
  progress: { gap: Spacing.sm },
});
