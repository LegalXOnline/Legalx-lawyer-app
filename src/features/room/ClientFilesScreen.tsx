import { useCallback, useMemo } from 'react';
import { useFocusEffect } from 'expo-router';
import { Text, StyleSheet } from 'react-native';

import { getClientFiles } from '@services/orderRoom.service';
import type { ClientFile } from '@services/models';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { Screen } from '@shared/components/layout/Screen';
import { Card } from '@shared/components/primitives/Card';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { dateTime } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { openFile } from '@shared/openFile';
import { createResource } from '@shared/resource';
import { LX, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';

export function ClientFilesScreen() {
  return <OrderRoute title="Client files">{(p) => <Files key={p.orderId} {...p} />}</OrderRoute>;
}

function Files({ orderId, onBack }: OrderRouteProps) {
  const files = useMemo(() => createResource(() => getClientFiles(orderId)), [orderId]);
  const { data, error } = useResource(files);
  const opening = useAction();
  useFocusEffect(
    useCallback(() => {
      void files.load();
    }, [files]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(files.load);

  // The links are short-lived, so the list is read again for a fresh one.
  const open = (file: ClientFile) =>
    void opening.run(async () => {
      const fresh = await getClientFiles(orderId);
      await openFile(fresh.find((f) => f.messageId === file.messageId)?.url);
    });

  return (
    <Screen title="Client files" onBack={onBack} refreshing={refreshing} onRefresh={onRefresh}>
      {data && error ? <StaleNotice error={error} /> : null}
      {opening.error ? <Notice text={opening.error} /> : null}
      {!data ? (
        error ? <LoadFailure error={error} what="the files" onRetry={() => void files.load()} /> : <LoadingIndicator />
      ) : data.length === 0 ? (
        <EmptyState icon="document" title="No files yet" message="Files the client sends in the chat are listed here." />
      ) : (
        <>
          <Card>
            {data.map((f) => (
              <LinkRow key={f.messageId} icon="document" title={f.name} detail={dateTime(f.createdAt)} onPress={() => open(f)} />
            ))}
          </Card>
          <Text style={styles.hint}>Open files only if you expect them. Their contents are not checked by LegalX.</Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hint: { ...Typography.bodySmall, color: LX.inkMuted },
});
