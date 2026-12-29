import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { isUuid } from '@features/orders/orderLogic';
import { useIncoming } from '@providers/IncomingProvider';
import { declineConsultation, endConsultation, getConsultations, getIncomingCall } from '@services/consultations.service';
import type { ConsultType, IncomingCall, PortalConsultation } from '@services/consultations.service';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { ErrorState } from '@shared/components/feedback/ErrorState';
import { LoadFailure } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { dateTime } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { useFocusPoll } from '@shared/hooks/useFocusPoll';
import { useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { LX, Spacing, Typography } from '@theme';

import { ConsultCall } from './ConsultCall';
import { ConsultChatRoom } from './ConsultChatRoom';
import { forgetAgreement, joinAgreed } from './answer';
import { feeText, lengthText, ringMoney, typeName } from './consultLogic';

/**
 * One consultation. Joining needs the lawyer's own tap, on the ring, in the list
 * or here: a notification or a link only ever opens the page below.
 */
export function ConsultationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const onBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/consultations' as Href);
  }, [router]);

  if (!isUuid(id)) {
    return (
      <Screen title="Consultation" onBack={onBack}>
        <ErrorState title="That link is not valid" message="Open the consultation from your list." />
      </Screen>
    );
  }
  return <Consultation key={id} id={id} onBack={onBack} />;
}

function Consultation({ id, onBack }: { id: string; onBack: () => void }) {
  const { settle } = useIncoming();
  const [joined, setJoined] = useState<ConsultType | null>(() => joinAgreed(id));

  useEffect(() => {
    forgetAgreement();
    if (joined) settle(id);
  }, [id, joined, settle]);

  if (joined === 'chat') return <ConsultChatRoom id={id} onBack={onBack} />;
  if (joined) return <ConsultCall id={id} video={joined === 'video'} onBack={onBack} />;
  return <Lobby id={id} onJoin={setJoined} onBack={onBack} />;
}

type Found = { ring: IncomingCall | null; row: PortalConsultation | null };

/** The ring is asked too: a call that is still ringing can be answered from here. */
async function find(id: string): Promise<Found> {
  const [call, rows] = await Promise.all([getIncomingCall(), getConsultations()]);
  return { ring: call?.consultationId === id ? call : null, row: rows.find((r) => r.id === id) ?? null };
}

const lobbyDelay = (failures: number) => (failures === 0 ? 5_000 : Math.min(40_000, 5_000 * 2 ** failures));

function Lobby({ id, onJoin, onBack }: { id: string; onJoin: (type: ConsultType) => void; onBack: () => void }) {
  const { settle } = useIncoming();
  const found = useMemo(() => createResource(() => find(id)), [id]);
  const { data, error } = useResource(found);
  const closing = useAction();
  const read = useCallback(async () => {
    await found.load();
    return found.getSnapshot().error === null;
  }, [found]);
  useFocusPoll(read, lobbyDelay);

  if (!data) {
    return (
      <Screen title="Consultation" onBack={onBack}>
        {error ? <LoadFailure error={error} what="the consultation" onRetry={() => void read()} /> : <LoadingIndicator />}
      </Screen>
    );
  }

  const { ring, row } = data;
  const type = ring?.type ?? row?.type;
  if (!type) {
    return (
      <Screen title="Consultation" onBack={onBack}>
        <EmptyState icon="chat" title="This consultation is not in your list" message="It may have ended before it started." />
      </Screen>
    );
  }

  const open = ring !== null || row?.status === 'active' || row?.status === 'pending';
  const close = () =>
    void closing.run(async () => {
      settle(id);
      await (ring ? declineConsultation(id) : endConsultation(id));
      onBack();
    });

  const readable = !open && type === 'chat' && row?.status === 'completed';
  return (
    <Screen
      title={row?.clientName ?? 'New client'}
      subtitle={typeName(type)}
      onBack={onBack}
      footer={
        open ? (
          <>
            <Button label={ring ? 'Answer' : 'Join'} onPress={() => onJoin(type)} disabled={closing.busy} full />
            <Button label={ring ? 'Decline' : 'End consultation'} variant="danger" onPress={close} loading={closing.busy} full />
          </>
        ) : readable ? (
          <Button label="Read the chat" onPress={() => onJoin('chat')} full />
        ) : undefined
      }
    >
      {error ? <Notice text={error.message} tone="warning" /> : null}
      {closing.error ? <Notice text={closing.error} /> : null}
      <View style={styles.block}>
        <Text style={styles.heading}>
          {ring
            ? 'The client is calling now'
            : row?.status === 'active'
              ? 'This consultation is running'
              : row?.status === 'pending'
                ? 'This consultation has not started'
                : row?.status === 'cancelled'
                  ? 'This consultation was cancelled'
                  : 'This consultation has ended'}
        </Text>
        <Text style={styles.body}>
          {ring
            ? ringMoney(ring).note
            : open
              ? 'The client may have left. If nobody is there, end it.'
              : [dateTime(row?.scheduledAt), row && lengthText(row), row && feeText(row)].filter(Boolean).join(' • ')}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm, paddingVertical: Spacing.md },
  heading: { ...Typography.h1, color: LX.ink },
  body: { ...Typography.body, color: LX.inkMuted },
});
