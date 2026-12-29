import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import { ApiError } from '@services/api';
import type { OrderDetail, OrderSummary } from '@services/models';
import { acceptOrder, getOrder, startOrder } from '@services/orders.service';
import { ErrorState } from '@shared/components/feedback/ErrorState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Screen } from '@shared/components/layout/Screen';
import { Badge } from '@shared/components/primitives/Badge';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { dateTime, formatPaise } from '@shared/format';
import { useNow, usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { createResource, createSubmitGate } from '@shared/resource';
import { LX, Spacing, Typography } from '@theme';

import {
  acceptCountdown,
  firstName,
  isUuid,
  lawyerActions,
  replaceOrder,
  serviceTitle,
  statusLabel,
  statusTone,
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

function Order({ id, onBack }: { id: string; onBack: () => void }) {
  const { orders, offerings } = useWork();
  const detail = useMemo(() => createResource(() => getOrder(id)), [id]);
  const snapshot = useResource(detail);
  const catalogue = useResource(offerings).data;

  const [gate] = useState(createSubmitGate);
  const [acting, setActing] = useState<LawyerAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingAccept, setConfirmingAccept] = useState(false);
  const now = useNow();

  useFocusEffect(
    useCallback(() => {
      void detail.load();
    }, [detail]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(detail.load);

  async function run(action: LawyerAction, send: () => Promise<{ order: OrderSummary }>) {
    if (!gate.tryEnter()) return;
    setActing(action);
    setActionError(null);
    try {
      const { order } = await send();
      orders.mutate((list) => replaceOrder(list, order));
      detail.mutate((d) => ({ ...d, order: { ...d.order, ...order } }));
    } catch (err) {
      setActionError(
        err instanceof ApiError && err.status === 0
          ? 'We could not confirm that this went through. Check the status below before trying again.'
          : err instanceof Error
            ? err.message
            : 'That did not work. Please try again.',
      );
    } finally {
      // Re-read either way: the client may have cancelled, or the request may
      // have landed although its answer was lost.
      await Promise.all([detail.load(), orders.load()]);
      setConfirmingAccept(false);
      setActing(null);
      gate.leave();
    }
  }

  if (!snapshot.data) {
    const error = snapshot.error;
    const notMine = error?.status === 404 || error?.status === 403;
    return (
      <Screen title="Order" onBack={onBack} refreshing={refreshing} onRefresh={onRefresh}>
        {!error ? (
          <LoadingIndicator />
        ) : notMine ? (
          <ErrorState title="This order is not in your queue" message="It may have been removed or assigned elsewhere." />
        ) : (
          <LoadFailure error={error} what="this order" onRetry={() => void detail.load()} />
        )}
      </Screen>
    );
  }

  const { order } = snapshot.data;
  const actions = lawyerActions(order.status);
  const countdown = order.status === 'new' ? acceptCountdown(order.acceptDeadline, now) : null;
  const working = order.status === 'accepted' || order.status === 'in_progress' || order.status === 'awaiting_client';

  return (
    <Screen
      title={serviceTitle(order.serviceSlug, catalogue)}
      subtitle={order.orderNumber}
      onBack={onBack}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {snapshot.error ? <StaleNotice error={snapshot.error} /> : null}
      {actionError ? (
        <Card style={styles.errorCard}>
          <Text style={styles.errorText} accessibilityRole="alert">{actionError}</Text>
        </Card>
      ) : null}

      <Facts order={order} />

      {actions.includes('accept') ? (
        <Card>
          <Text style={styles.heading}>
            {countdown?.expired ? countdown.label : countdown?.label ? `Accept within: ${countdown.label}` : 'Accept this order?'}
          </Text>
          <Text style={styles.body}>
            {countdown?.expired
              ? 'It can now be cancelled and refunded at any moment.'
              : 'If it is not accepted in time, the order is cancelled and the client is refunded.'}{' '}
            Declining is not available yet.
          </Text>
          {confirmingAccept ? (
            <View style={styles.actions}>
              <Text style={styles.body}>
                Once you accept, the client can no longer cancel. The finished document is delivered from the website.
              </Text>
              <Button
                label="Yes, accept"
                loading={acting === 'accept'}
                disabled={acting !== null}
                onPress={() => void run('accept', () => acceptOrder(order.id))}
                full
              />
              <Button
                label="Not now"
                variant="secondary"
                disabled={acting !== null}
                onPress={() => setConfirmingAccept(false)}
                full
              />
            </View>
          ) : (
            <View style={styles.actions}>
              <Button label="Accept order" onPress={() => setConfirmingAccept(true)} full />
            </View>
          )}
        </Card>
      ) : null}

      {actions.includes('start') ? (
        <Card>
          <Text style={styles.heading}>Ready to begin?</Text>
          <Text style={styles.body}>Starting work lets the client see that it is under way.</Text>
          <View style={styles.actions}>
            <Button
              label="Start work"
              loading={acting === 'start'}
              disabled={acting !== null}
              onPress={() => void run('start', () => startOrder(order.id))}
              full
            />
          </View>
        </Card>
      ) : null}

      {order.revisionCount > 0 && working ? (
        <Card>
          <Text style={styles.heading}>The client asked for a revision</Text>
          <Text style={styles.body}>Open this order on the website to read their note.</Text>
        </Card>
      ) : null}

      <Card>
        <Text style={styles.heading}>{"Client's notes"}</Text>
        <Text style={styles.body}>{order.customerNotes || 'The client did not add any notes.'}</Text>
      </Card>

      <Card>
        <Text style={styles.heading}>Client files</Text>
        <Text style={styles.body}>Files from the client cannot be viewed in the app yet.</Text>
      </Card>

      {working ? (
        <Card>
          <Text style={styles.heading}>Delivering the document</Text>
          <Text style={styles.body}>Upload it on the website. Delivery is not in the app yet.</Text>
        </Card>
      ) : null}
    </Screen>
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
  if (order.completedAt) rows.push(['Completed', dateTime(order.completedAt)]);
  if (order.cancelledAt) rows.push(['Cancelled', dateTime(order.cancelledAt)]);

  return (
    <Card>
      <Badge label={statusLabel(order.status)} tone={statusTone(order.status)} />
      <View style={styles.facts}>
        {rows.map(([label, value]) => (
          <View key={label} style={styles.fact}>
            <Text style={styles.factLabel}>{label}</Text>
            <Text style={styles.factValue}>{value}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.xs },
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
  actions: { marginTop: Spacing.md, gap: Spacing.sm },
  errorCard: { backgroundColor: LX.dangerSoft },
  errorText: { ...Typography.bodyMedium, color: LX.onDangerSoft },
  facts: { marginTop: Spacing.md, gap: Spacing.sm },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.md },
  factLabel: { ...Typography.bodyMedium, color: LX.inkMuted },
  factValue: { ...Typography.bodyMedium, color: LX.ink, fontWeight: '600', flexShrink: 1, textAlign: 'right' },
});
