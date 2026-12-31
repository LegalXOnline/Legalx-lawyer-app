import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import type { DeclineResult, OrderDetail, OrderEarning, OrderSummary, OrderTimelineEntry } from '@services/models';
import { getRoom } from '@services/orderRoom.service';
import { acceptOrder, declineOrder, getOrder, startOrder } from '@services/orders.service';
import { ErrorState } from '@shared/components/feedback/ErrorState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Badge } from '@shared/components/primitives/Badge';
import { Button } from '@shared/components/primitives/Button';
import { Row } from '@shared/components/primitives/Row';
import { mayHaveLanded, messageOf, statusOf } from '@shared/errors';
import { dateTime, formatPaise } from '@shared/format';
import { useFocusPoll } from '@shared/hooks/useFocusPoll';
import { useNow, usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { createResource, createSubmitGate } from '@shared/resource';
import { toast } from '@shared/toast';
import { LX, Spacing, Typography } from '@theme';

import { DeclineForm } from './DeclineForm';
import { RoomCard } from './RoomCard';
import {
  acceptCountdown,
  firstName,
  isUuid,
  lawyerActions,
  orderBadge,
  replaceOrder,
  serviceTitle,
  statusLabel,
} from './orderLogic';
import type { LawyerAction } from './orderLogic';

export function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/documents'));

  if (!isUuid(id)) {
    return (
      <Screen title="Order" onBack={back}>
        <ErrorState title="That order link is not valid" message="Open the order from your list." />
      </Screen>
    );
  }
  return <Order key={id} id={id} onBack={back} />;
}

/** Within the contract's 20–30 s, and slower while the server is failing. */
const roomDelay = (failures: number) => 25_000 * 2 ** Math.min(failures, 2);

function Order({ id, onBack }: { id: string; onBack: () => void }) {
  const router = useRouter();
  const { orders, offerings } = useWork();
  const detail = useMemo(() => createResource(() => getOrder(id)), [id]);
  const room = useMemo(() => createResource(() => getRoom(id)), [id]);
  const snapshot = useResource(detail);
  const roomSnapshot = useResource(room);
  const catalogue = useResource(offerings).data;

  const [gate] = useState(createSubmitGate);
  const [acting, setActing] = useState<LawyerAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [answering, setAnswering] = useState<'accept' | 'decline' | null>(null);
  const [declined, setDeclined] = useState<DeclineResult['outcome'] | null>(null);
  const now = useNow();

  const reload = useCallback(() => Promise.all([detail.load(), room.load()]), [detail, room]);
  const read = useCallback(async () => {
    // A declined order is no longer this lawyer's to read.
    if (declined) return true;
    await reload();
    return detail.getSnapshot().error === null;
  }, [declined, reload, detail]);
  useFocusPoll(read, roomDelay);
  const { refreshing, onRefresh } = usePullToRefresh(reload);

  async function run(action: LawyerAction, send: () => Promise<{ order: OrderSummary }>) {
    if (!gate.tryEnter()) return;
    setActing(action);
    setActionError(null);
    try {
      const { order } = await send();
      toast(action === 'accept' ? 'Order accepted' : 'Work started');
      orders.mutate((list) => replaceOrder(list, order));
      detail.mutate((d) => ({ ...d, order: { ...d.order, ...order } }));
    } catch (err) {
      setActionError(
        mayHaveLanded(err)
          ? 'We could not confirm that this went through. Check the status below before trying again.'
          : messageOf(err),
      );
    } finally {
      // Re-read either way: the client may have cancelled, or the request may
      // have landed although its answer was lost.
      await Promise.all([reload(), orders.load()]);
      setAnswering(null);
      setActing(null);
      gate.leave();
    }
  }

  async function decline(reason: string) {
    if (!gate.tryEnter()) return;
    setActing('decline');
    setActionError(null);
    try {
      setDeclined((await declineOrder(id, reason)).outcome);
      void orders.load();
    } catch (err) {
      // The form and the reason stay: declining again is safe.
      setActionError(
        mayHaveLanded(err) ? 'We could not confirm that this went through. It is safe to decline again.' : messageOf(err),
      );
      if (statusOf(err) === 409 || statusOf(err) === 403) {
        setAnswering(null);
        await Promise.all([reload(), orders.load()]);
      }
    } finally {
      setActing(null);
      gate.leave();
    }
  }

  if (declined) {
    return (
      <Screen
        title="Order declined"
        onBack={onBack}
        footer={<Button label="Back to orders" onPress={() => router.replace('/(tabs)/documents')} full />}
      >
        <Text style={styles.body}>
          {declined === 'offered'
            ? 'It is now open to other lawyers. The client has been told your reason.'
            : 'It has been cancelled and the client is being refunded. They have been told your reason.'}
        </Text>
      </Screen>
    );
  }

  // Reassigned, or a decline whose answer was lost: what is on screen is no
  // longer this lawyer's to see.
  const notMine = snapshot.error?.status === 404 || snapshot.error?.status === 403;
  if (!snapshot.data || notMine) {
    const error = snapshot.error;
    return (
      <Screen title="Order" onBack={onBack} refreshing={refreshing} onRefresh={onRefresh}>
        {!error ? (
          <ListSkeleton />
        ) : notMine ? (
          <ErrorState title="This order is not in your queue" message="It may have been removed or assigned elsewhere." />
        ) : (
          <LoadFailure error={error} what="this order" onRetry={() => void detail.load()} />
        )}
      </Screen>
    );
  }

  const { order, timeline } = snapshot.data;
  const actions = lawyerActions(order.status);
  const countdown = order.status === 'new' ? acceptCountdown(order.acceptDeadline, now) : null;
  const accepting = actions.includes('accept');

  if (accepting && answering === 'decline') {
    return (
      <DeclineForm
        busy={acting === 'decline'}
        error={actionError}
        onDecline={(reason) => void decline(reason)}
        onCancel={() => {
          setActionError(null);
          setAnswering(null);
        }}
      />
    );
  }

  let footer = null;
  if (accepting && answering === 'accept') {
    footer = (
      <>
        <Text style={styles.body}>Once you accept, the client can no longer cancel.</Text>
        <Button
          label="Yes, accept"
          loading={acting === 'accept'}
          disabled={acting !== null}
          onPress={() => void run('accept', () => acceptOrder(order.id))}
          full
        />
        <Button label="Not now" variant="secondary" disabled={acting !== null} onPress={() => setAnswering(null)} full />
      </>
    );
  } else if (accepting) {
    footer = (
      <>
        <Button label="Accept order" onPress={() => setAnswering('accept')} full />
        <Button
          label="Decline"
          variant="secondary"
          onPress={() => {
            setActionError(null);
            setAnswering('decline');
          }}
          full
        />
      </>
    );
  } else if (actions.includes('start')) {
    footer = (
      <>
        <Text style={styles.body}>The client will see that work is under way.</Text>
        <Button
          label="Start work"
          loading={acting === 'start'}
          disabled={acting !== null}
          onPress={() => void run('start', () => startOrder(order.id))}
          full
        />
      </>
    );
  }

  return (
    <Screen
      title={serviceTitle(order.serviceSlug, catalogue)}
      subtitle={order.orderNumber}
      onBack={onBack}
      refreshing={refreshing}
      onRefresh={onRefresh}
      footer={footer}
    >
      {snapshot.error ? <StaleNotice error={snapshot.error} /> : null}
      {actionError ? <Notice text={actionError} /> : null}
      {roomSnapshot.data?.underReview ? (
        <Notice text="LegalX is reviewing this order. You can still message and call the client; everything else waits for the decision." tone="info" />
      ) : null}

      {accepting && countdown?.label ? (
        <View>
          <Text style={[styles.countdown, countdown.expired && styles.expired]}>
            {countdown.expired ? countdown.label : `Accept within: ${countdown.label}`}
          </Text>
          <Text style={styles.body}>
            {countdown.expired
              ? 'You can still try, but it may already have gone to another lawyer or been refunded.'
              : 'If you do not answer in time, the order is offered to another lawyer or refunded to the client.'}
          </Text>
        </View>
      ) : null}

      <Facts order={order} />
      {order.earning ? <Earning earning={order.earning} /> : null}

      <Section title={"Client's notes"}>
        <Text style={order.customerNotes ? styles.notes : styles.body}>
          {order.customerNotes || 'The client did not add any notes.'}
        </Text>
      </Section>

      {roomSnapshot.data ? (
        <RoomCard room={roomSnapshot.data} />
      ) : roomSnapshot.error ? (
        <LoadFailure error={roomSnapshot.error} what="the order room" onRetry={() => void room.load()} />
      ) : (
        <ListSkeleton />
      )}

      <Timeline entries={timeline} />
    </Screen>
  );
}

function Timeline({ entries }: { entries: OrderTimelineEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <Section title="History">
      {entries.map((e, i) => (
        <View key={`${e.createdAt}-${i}`}>
          <Row label={statusLabel(e.status)} value={dateTime(e.createdAt)} />
          {e.note ? <Text style={styles.body}>{e.note}</Text> : null}
        </View>
      ))}
    </Section>
  );
}

const EARNING_STATE: Record<OrderEarning['state'], string> = {
  after_acceptance: 'Added to your payout once the client accepts the document.',
  on_hold: 'On hold while LegalX reviews this order.',
  payable: 'In your next payout.',
  paid: 'Already in a payout.',
};

function Earning({ earning }: { earning: OrderEarning }) {
  return (
    <Section title="You earn, before TDS">
      <View>
        {earning.lines.map((l, i) => (
          <Row key={i} label={l.title} value={formatPaise(l.netPaise)} />
        ))}
        {earning.lines.length > 1 ? <Row label="Total" value={formatPaise(earning.netPaise)} /> : null}
      </View>
      <Text style={styles.body}>{EARNING_STATE[earning.state]}</Text>
    </Section>
  );
}

function Facts({ order }: { order: OrderDetail }) {
  const rows: [string, string][] = [
    ['Client', firstName(order.counterpartyName)],
    ['Order price', formatPaise(order.pricePaise)],
    ['Placed', dateTime(order.createdAt)],
  ];
  if (order.status === 'new' && order.acceptDeadline) rows.push(['Accept by', dateTime(order.acceptDeadline)]);
  if (order.deliveredAt) rows.push(['Delivered', dateTime(order.deliveredAt)]);
  if (order.autoAcceptAt) rows.push(['Accepted by itself on', dateTime(order.autoAcceptAt)]);
  if (order.completedAt) rows.push(['Completed', dateTime(order.completedAt)]);
  if (order.cancelledAt) rows.push(['Cancelled', dateTime(order.cancelledAt)]);

  return (
    <View style={styles.facts}>
      <Badge {...orderBadge(order)} />
      <View>
        {rows.map(([label, value]) => (
          <Row key={label} label={label} value={value} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
  notes: { ...Typography.body, color: LX.ink },
  countdown: { ...Typography.h1, color: LX.warning },
  expired: { color: LX.danger },
  facts: { gap: Spacing.sm },
});
