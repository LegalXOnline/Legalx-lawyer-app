import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { getAddons, getRoom, quoteAddon, withdrawAddon } from '@services/orderRoom.service';
import type { Addon } from '@services/models';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Badge } from '@shared/components/primitives/Badge';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { mayHaveLanded } from '@shared/errors';
import { dateTime, formatPaise } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { toast } from '@shared/toast';
import { newId } from '@shared/uuid';
import { LX, Spacing, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { PriceForm } from './PriceForm';
import { addonLabel, createRequestIds, slotText } from './roomForms';
import type { Quote } from './roomForms';

export function AddonsScreen() {
  return <OrderRoute title="Extra work">{(p) => <Addons key={p.orderId} {...p} />}</OrderRoute>;
}

async function load(orderId: string) {
  const [addons, room] = await Promise.all([getAddons(orderId), getRoom(orderId)]);
  return { addons, slots: room.addonSlots, canQuote: room.actions.quoteAddon };
}

function Addons({ orderId, onBack }: OrderRouteProps) {
  const quotes = useMemo(() => createResource(() => load(orderId)), [orderId]);
  const { data, error } = useResource(quotes);
  const [ids] = useState(() => createRequestIds(newId));
  const withdrawing = useAction();

  useFocusEffect(
    useCallback(() => {
      void quotes.load();
    }, [quotes]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(quotes.load);

  const send = async (quote: Quote) => {
    try {
      await quoteAddon(orderId, { ...quote, clientRequestId: ids.idFor(quote) });
    } catch (err) {
      await quotes.load();
      if (mayHaveLanded(err)) {
        throw new Error('We could not confirm that this was sent. If the box still shows the form, sending the same request again will not create a second one.');
      }
      throw err;
    }
    ids.done();
    toast('Request sent to the client');
    await quotes.load();
  };

  const withdraw = (addon: Addon) =>
    Alert.alert('Withdraw this request?', 'The client will no longer be able to accept it, and you can use this box again.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Withdraw',
        style: 'destructive',
        onPress: () =>
          void withdrawing.run(async () => {
            try {
              await withdrawAddon(orderId, addon.id);
            } finally {
              // The client may have answered it in the meantime.
              await quotes.load();
            }
          }),
      },
    ]);

  if (!data) {
    return (
      <Screen title="Extra work" onBack={onBack}>
        {error ? <LoadFailure error={error} what="the requests" onRetry={() => void quotes.load()} /> : <ListSkeleton />}
      </Screen>
    );
  }

  const boxed = new Set(data.slots.map((s) => s.addonId));
  const others = data.addons.filter((a) => !boxed.has(a.id));
  const cards = (list: Addon[]) =>
    list.map((a) => <AddonCard key={a.id} addon={a} busy={withdrawing.busy} onWithdraw={() => withdraw(a)} />);
  return (
    <Screen title="Extra work" subtitle="Two paid requests an order" onBack={onBack} refreshing={refreshing} onRefresh={onRefresh}>
      {error ? <StaleNotice error={error} /> : null}
      <Notice text="Need a document or a detail from the client? Ask in Messages. That is free, as often as you need." tone="info" />
      {withdrawing.error ? <Notice text={withdrawing.error} /> : null}

      {data.slots.map((slot) => {
        const used = data.addons.filter((a) => a.id === slot.addonId);
        return (
          <Section key={slot.slot} title={`Request ${slot.slot}`} hint={slotText(slot, data.canQuote)}>
            {cards(used)}
            {slot.state === 'open' && data.canQuote ? (
              <PriceForm kind="addon" maxPaise={slot.maxPaise} submitLabel="Send payment request" onSend={send} />
            ) : null}
          </Section>
        );
      })}

      {others.length > 0 ? <Section title="Other requests">{cards(others)}</Section> : null}
    </Screen>
  );
}

function AddonCard({ addon: a, busy, onWithdraw }: { addon: Addon; busy: boolean; onWithdraw: () => void }) {
  const state = addonLabel(a);
  return (
    <Card>
      <View style={styles.top}>
        <Text style={styles.amount}>{formatPaise(a.amountPaise)}</Text>
        <Badge label={state.label} tone={state.tone} />
      </View>
      {a.kind === 'revision' || a.title ? (
        <Text style={styles.title}>{a.kind === 'revision' ? 'Further revision' : a.title}</Text>
      ) : null}
      {a.note ? <Text style={styles.note}>{a.note}</Text> : null}
      {a.declineReason ? <Text style={styles.note}>Client declined. Reason: {a.declineReason}</Text> : null}
      <Text style={styles.meta}>
        Sent {dateTime(a.createdAt)}
        {a.turnaroundDays ? ` • ${a.turnaroundDays} ${a.turnaroundDays === 1 ? 'day' : 'days'}` : ''}
        {a.paidAt ? ` • Paid ${dateTime(a.paidAt)}` : ''}
      </Text>
      {a.status === 'quoted' ? (
        <View style={styles.withdraw}>
          <Button label="Withdraw" variant="secondary" onPress={onWithdraw} disabled={busy} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.md },
  amount: { ...Typography.h1, color: LX.ink },
  title: { ...Typography.h2, color: LX.ink, marginTop: Spacing.sm },
  note: { ...Typography.bodyMedium, color: LX.ink, marginTop: Spacing.sm },
  meta: { ...Typography.bodySmall, color: LX.inkMuted, marginTop: Spacing.xs },
  withdraw: { marginTop: Spacing.md, alignSelf: 'flex-start' },
});
