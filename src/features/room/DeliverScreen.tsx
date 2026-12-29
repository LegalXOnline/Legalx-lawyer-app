import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import { deliver, getDeliverables, getRoom } from '@services/orderRoom.service';
import { getOrder } from '@services/orders.service';
import type { Deliverable } from '@services/models';
import type { UploadFile } from '@services/upload';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { ProgressBar } from '@shared/components/primitives/ProgressBar';
import { dateTime } from '@shared/format';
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
        {error ? <LoadFailure error={error} what="this order" onRetry={() => void state.load()} /> : <LoadingIndicator />}
      </Screen>
    );
  }

  const { deliverables, room } = data;
  const uploading = sending.busy;
  return (
    <Screen title="Deliver" onBack={uploading ? ignore : onBack} refreshing={refreshing} onRefresh={uploading ? undefined : onRefresh}>
      {error ? <StaleNotice error={error} /> : null}
      {done ? <Notice text="Delivered. The client has been asked to review it." tone="success" /> : null}

      {room.actions.deliver || uploading ? (
        <Card>
          <Text style={styles.heading}>The finished document</Text>
          <Text style={styles.body}>One PDF, JPG or PNG, up to 15 MB. The client is told as soon as it arrives.</Text>
          <View style={styles.form}>
            {picked ? (
              <Text style={styles.file}>
                {picked.file.name}
                {picked.size === null ? '' : ` (${fileSize(picked.size)})`}
              </Text>
            ) : null}
            {uploading ? (
              <View style={styles.progress}>
                <ProgressBar value={progress} />
                <Text style={styles.body}>
                  {progress < 1 ? `Uploading ${Math.round(progress * 100)}%. Keep the app open.` : 'Finishing…'}
                </Text>
              </View>
            ) : null}
            {picking.error ? <Notice text={picking.error} /> : null}
            {sending.error ? <Notice text={sending.error} /> : null}
            {picked ? <Button label={failed ? 'Try again' : 'Deliver to client'} onPress={send} loading={uploading} full /> : null}
            {uploading ? null : (
              <Button label={picked ? 'Choose another file' : 'Choose file'} variant={picked ? 'secondary' : 'primary'} onPress={choose} loading={picking.busy} full />
            )}
          </View>
        </Card>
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

      <Card>
        <Text style={styles.heading}>Delivered so far</Text>
        {opening.error ? <Notice text={opening.error} /> : null}
        {deliverables.length === 0 ? (
          <Text style={styles.body}>Nothing yet.</Text>
        ) : (
          deliverables.map((d) => (
            <LinkRow key={d.id} icon="document" title={d.fileName} detail={`${fileSize(d.sizeBytes)} • ${dateTime(d.createdAt)}`} onPress={() => open(d)} />
          ))
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.xs },
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
  form: { marginTop: Spacing.lg, gap: Spacing.md },
  file: { ...Typography.bodyMedium, color: LX.ink, fontWeight: '600' },
  progress: { gap: Spacing.sm },
});
