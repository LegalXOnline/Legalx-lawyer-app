import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { getAddons, getRoom, quoteAddon, withdrawAddon } from '@services/orderRoom.service';
import type { Addon } from '@services/models';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Badge } from '@shared/components/primitives/Badge';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { mayHaveLanded } from '@shared/errors';
import { dateTime, formatPaise } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { newId } from '@shared/uuid';
import { LX, Spacing, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { addonLabel, checkQuote, createRequestIds } from './roomForms';

export function AddonsScreen() {
  return <OrderRoute title="Extra work">{(p) => <Addons key={p.orderId} {...p} />}</OrderRoute>;
}

async function load(orderId: string) {
  const [addons, room] = await Promise.all([getAddons(orderId), getRoom(orderId)]);
  return { addons, canQuote: room.actions.quoteAddon };
}

function Addons({ orderId, onBack }: OrderRouteProps) {
  const quotes = useMemo(() => createResource(() => load(orderId)), [orderId]);
  const { data, error } = useResource(quotes);
  const [ids] = useState(() => createRequestIds(newId));
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<{ amount?: string; note?: string }>({});
  const [sent, setSent] = useState(false);
  const sending = useAction();
  const withdrawing = useAction();

  useFocusEffect(
    useCallback(() => {
      void quotes.load();
    }, [quotes]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(quotes.load);

  const send = () => {
    setSent(false);
    const check = checkQuote({ amount, note });
    setErrors(check.ok ? {} : check.errors);
    if (!check.ok) return;
    void sending.run(async () => {
      try {
        await quoteAddon(orderId, { ...check.quote, clientRequestId: ids.idFor(check.quote) });
      } catch (err) {
        await quotes.load();
        if (mayHaveLanded(err)) {
          throw new Error('We could not confirm that this was sent. Look for it in the list below. Sending the same quote again will not create a second one.');
        }
        throw err;
      }
      ids.done();
      setAmount('');
      setNote('');
      setSent(true);
      await quotes.load();
    });
  };

  const withdraw = (addon: Addon) =>
    Alert.alert('Withdraw this quote?', 'The client will no longer be able to pay it.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Withdraw',
        style: 'destructive',
        onPress: () =>
          void withdrawing.run(async () => {
            try {
              await withdrawAddon(orderId, addon.id);
            } finally {
              // The client may have paid or declined it in the meantime.
              await quotes.load();
            }
          }),
      },
    ]);

  if (!data) {
    return (
      <Screen title="Extra work" onBack={onBack}>
        {error ? <LoadFailure error={error} what="the quotes" onRetry={() => void quotes.load()} /> : <LoadingIndicator />}
      </Screen>
    );
  }

  return (
    <Screen title="Extra work" subtitle="Quotes the client can choose to pay" onBack={onBack} refreshing={refreshing} onRefresh={onRefresh}>
      {error ? <StaleNotice error={error} /> : null}

      {data.canQuote ? (
        <Card>
          <Text style={styles.heading}>New quote</Text>
          <Text style={styles.body}>
            For work outside the original order. If the client pays, it is added to your earning when you deliver, and the platform fee applies as usual.
          </Text>
          <View style={styles.form}>
            <TextField label="Amount in ₹" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="200" error={errors.amount} editable={!sending.busy} />
            <TextField label="What it is for" value={note} onChangeText={setNote} multiline maxLength={1000} autoCapitalize="sentences" error={errors.note} editable={!sending.busy} />
            {sending.error ? <Notice text={sending.error} /> : null}
            {sent ? <Notice text="Quote sent to the client." tone="success" /> : null}
            <Button label="Send quote" onPress={send} loading={sending.busy} full />
          </View>
        </Card>
      ) : (
        <Notice text="A new quote can be sent only while you are working on the order." tone="info" />
      )}

      {withdrawing.error ? <Notice text={withdrawing.error} /> : null}
      {data.addons.length === 0 ? (
        <EmptyState icon="document" title="No quotes yet" message="Quotes you send on this order are listed here." />
      ) : (
        data.addons.map((a) => {
          const state = addonLabel(a);
          return (
            <Card key={a.id}>
              <View style={styles.top}>
                <Text style={styles.amount}>{formatPaise(a.amountPaise)}</Text>
                <Badge label={state.label} tone={state.tone} />
              </View>
              <Text style={styles.note}>{a.note}</Text>
              <Text style={styles.meta}>
                Sent {dateTime(a.createdAt)}
                {a.paidAt ? ` • Paid ${dateTime(a.paidAt)}` : ''}
              </Text>
              {a.status === 'quoted' ? (
                <View style={styles.withdraw}>
                  <Button label="Withdraw" variant="secondary" onPress={() => withdraw(a)} disabled={withdrawing.busy} />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.xs },
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
  form: { marginTop: Spacing.lg, gap: Spacing.md },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md },
  amount: { ...Typography.h1, color: LX.goldText },
  note: { ...Typography.bodyMedium, color: LX.ink, marginTop: Spacing.sm },
  meta: { ...Typography.bodySmall, color: LX.inkMuted, marginTop: Spacing.xs },
  withdraw: { marginTop: Spacing.md, alignSelf: 'flex-start' },
});
