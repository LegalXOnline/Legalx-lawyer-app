import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import { deliverFiles, getDeliverables, getRoom, uploadDeliverable } from '@services/orderRoom.service';
import type { Deliverable } from '@services/models';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Button } from '@shared/components/primitives/Button';
import { Icon } from '@shared/components/primitives/Icon';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { ProgressBar } from '@shared/components/primitives/ProgressBar';
import { TextLink } from '@shared/components/primitives/TextLink';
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
import { MAX_DELIVERY_FILES, deliverAll, fileSize, groupVersions } from './files';
import type { DeliveryFile } from './files';
import { pickPdfs } from './pickFile';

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
  const [files, setFiles] = useState<DeliveryFile[]>([]);
  const [progress, setProgress] = useState({ index: 0, fraction: 0 });
  const [failed, setFailed] = useState(false);
  const [delivered, setDelivered] = useState<number | null>(null);
  // Uploaded already, so trying again sends only what is missing.
  const uploaded = useRef(new Map<DeliveryFile, string>());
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
      setFiles(await pickPdfs(files));
      setFailed(false);
      setDelivered(null);
      sending.setError(null);
    });

  const remove = (f: DeliveryFile) => {
    setFiles(files.filter((x) => x !== f));
    setFailed(false);
    sending.setError(null);
  };

  const send = () =>
    void sending.run(async () => {
      setFailed(false);
      setProgress({ index: 0, fraction: 0 });
      try {
        const { version } = await deliverAll(files, uploaded.current, {
          upload: (f, index) => {
            setProgress({ index, fraction: 0 });
            return uploadDeliverable(orderId, f.file, (fraction) => setProgress({ index, fraction }));
          },
          deliver: (ids) => {
            setProgress({ index: files.length, fraction: 1 });
            return deliverFiles(orderId, ids);
          },
        });
        uploaded.current.clear();
        setFiles([]);
        setDelivered(version);
        successTap();
      } catch (err) {
        setFailed(true);
        throw err;
      } finally {
        await Promise.all([state.load(), orders.load()]);
      }
    });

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
      {files.length > 0 ? (
        <Button
          label={failed ? 'Try again' : files.length === 1 ? 'Deliver to client' : `Deliver ${files.length} files to client`}
          onPress={send}
          loading={uploading}
          full
        />
      ) : null}
      {uploading || files.length >= MAX_DELIVERY_FILES ? null : (
        <Button
          label={files.length > 0 ? 'Add another PDF' : 'Choose PDFs'}
          variant={files.length > 0 ? 'secondary' : 'primary'}
          onPress={choose}
          loading={picking.busy}
          full
        />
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
      {delivered === null ? null : <Notice text={`Version ${delivered} delivered. The client has been asked to review it.`} tone="success" />}

      {canDeliver ? (
        <Section
          title="The finished document"
          hint={`PDF only, up to ${MAX_DELIVERY_FILES} files of 20 MB each. They go together as one version, and the client is told.`}
        >
          {files.map((f, i) => (
            <View key={`${i}-${f.file.uri}`} style={styles.file}>
              <Icon name="document" size={22} color={LX.goldText} />
              <View style={styles.fileText}>
                <Text style={styles.fileName}>{f.file.name}</Text>
                {f.size === null ? null : <Text style={styles.body}>{fileSize(f.size)}</Text>}
              </View>
              {uploading ? null : <TextLink label="Remove" onPress={() => remove(f)} />}
            </View>
          ))}
          {uploading ? (
            <View style={styles.progress}>
              <ProgressBar value={Math.min(1, (progress.index + progress.fraction) / Math.max(1, files.length))} />
              <Text style={styles.body}>
                {progress.index < files.length ? `Uploading ${progress.index + 1} of ${files.length}. Keep the app open.` : 'Delivering…'}
              </Text>
            </View>
          ) : null}
        </Section>
      ) : delivered !== null ? null : (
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
          groupVersions(deliverables).map((v) => (
            <View key={v.version}>
              <Text style={styles.body}>Version {v.version}</Text>
              {v.files.map((d) => (
                <LinkRow key={d.id} icon="document" title={d.fileName} detail={`${fileSize(d.sizeBytes)} • ${dateTime(d.createdAt)}`} onPress={() => open(d)} />
              ))}
            </View>
          ))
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
