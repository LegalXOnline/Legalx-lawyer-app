import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { acceptCountdown } from '@features/orders/orderLogic';
import { useWork } from '@providers/WorkProvider';
import type { AboveBudgetOffer, Offering, OpenOffer } from '@services/models';
import { acceptOffer, askForDifference, withdrawAsk } from '@services/orders.service';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Section } from '@shared/components/layout/Section';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { codeOf, mayHaveLanded } from '@shared/errors';
import { formatPaise } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { useNow, useResource } from '@shared/hooks/useResource';
import { toast } from '@shared/toast';
import { LX, Spacing, Typography } from '@theme';

/**
 * Orders the chosen lawyer did not take, open to everyone offering the service.
 * One within what the client paid is taken at once; above it, the client is asked
 * for the difference first.
 */
export function AvailableWork() {
  const router = useRouter();
  const { offers, offerings, orders } = useWork();
  const { data, error } = useResource(offers);
  const services = useResource(offerings).data;
  const [confirming, setConfirming] = useState<string | null>(null);
  const accepting = useAction();
  const now = useNow();

  const reload = useCallback(() => {
    void offerings.load();
    return offers.load();
  }, [offers, offerings]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  const accept = (offer: OpenOffer) =>
    void accepting.run(async () => {
      try {
        const { order } = await acceptOffer(offer.id);
        void orders.load();
        void offers.load();
        toast('Order accepted');
        router.replace(`/orders/${order.id}` as Href);
      } catch (err) {
        await Promise.all([offers.load(), orders.load()]);
        if (codeOf(err) === 'OFFER_CLOSED') {
          setConfirming(null);
          throw new Error('This order is no longer open. Another lawyer may have taken it.');
        }
        if (mayHaveLanded(err)) throw new Error('We could not confirm that you got this order. It is safe to try again.');
        throw err;
      }
    });

  /** Asking and withdrawing are both safe to repeat, so the list is simply read again. */
  const answer = (send: () => Promise<unknown>, done: string) =>
    void accepting.run(async () => {
      try {
        await send();
        toast(done);
      } finally {
        setConfirming(null);
        await offers.load();
      }
    });

  if (!data) {
    return error ? <LoadFailure error={error} what="the available work" onRetry={() => void reload()} /> : <ListSkeleton />;
  }
  return (
    <View style={styles.list}>
      {error ? <StaleNotice error={error} /> : null}
      {accepting.error ? <Notice text={accepting.error} /> : null}
      {data.offers.length + data.aboveBudget.length === 0 ? (
        <EmptyState icon="inbox" title="No work is open to you" message="You see orders only for the services you have switched on." />
      ) : null}
      {data.offers.map((o) => (
        <OfferCard
          key={o.id}
          offer={o}
          service={services?.find((s) => s.slug === o.serviceSlug)}
          now={now}
          confirming={confirming === o.id}
          busy={accepting.busy}
          onAsk={() => setConfirming(o.id)}
          onCancel={() => setConfirming(null)}
          onAccept={() => accept(o)}
        />
      ))}
      {data.aboveBudget.length > 0 ? (
        <Section
          title="Priced above what the client paid"
          hint="Ask the client for the difference up to your listed price. If they pay it, the order is yours. Another lawyer can still take it before that."
        >
          {data.aboveBudget.map((o) => (
            <AboveBudgetCard
              key={o.id}
              offer={o}
              now={now}
              confirming={confirming === o.id}
              busy={accepting.busy}
              onAsk={() => setConfirming(o.id)}
              onCancel={() => setConfirming(null)}
              onSend={() => answer(() => askForDifference(o.id), 'The client has been asked')}
              onWithdraw={() => answer(() => withdrawAsk(o.id), 'Request withdrawn')}
            />
          ))}
        </Section>
      ) : null}
    </View>
  );
}

function AboveBudgetCard({
  offer,
  now,
  confirming,
  busy,
  onAsk,
  onCancel,
  onSend,
  onWithdraw,
}: {
  offer: AboveBudgetOffer;
  now: number;
  confirming: boolean;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onSend: () => void;
  onWithdraw: () => void;
}) {
  const left = acceptCountdown(offer.expiresAt, now);
  const extra = formatPaise(offer.extraPaise);
  return (
    <Card>
      <Text style={styles.title}>{offer.serviceTitle}</Text>
      <Text style={styles.meta}>The client paid {formatPaise(offer.amountPaise)}</Text>
      <Text style={styles.price}>Your listed price: {formatPaise(offer.yourPricePaise)}</Text>
      {left.label ? <Text style={styles.left}>{left.expired ? 'This offer may have ended' : left.label}</Text> : null}
      <View style={styles.actions}>
        {offer.requestId ? (
          <>
            <Text style={styles.meta}>You asked for {extra} extra. Waiting for the client.</Text>
            <Button label="Withdraw" variant="secondary" onPress={onWithdraw} disabled={busy} full />
          </>
        ) : confirming ? (
          <>
            <Text style={styles.meta}>If the client pays the {extra}, the order is yours at once and you commit to deliver it.</Text>
            <Button label="Yes, ask the client" onPress={onSend} loading={busy} full />
            <Button label="Not now" variant="secondary" onPress={onCancel} disabled={busy} full />
          </>
        ) : (
          <Button label={`Ask for ${extra} extra`} variant="secondary" onPress={onAsk} disabled={busy} full />
        )}
      </View>
    </Card>
  );
}

function OfferCard({
  offer,
  service,
  now,
  confirming,
  busy,
  onAsk,
  onCancel,
  onAccept,
}: {
  offer: OpenOffer;
  service: Offering | undefined;
  now: number;
  confirming: boolean;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onAccept: () => void;
}) {
  const left = acceptCountdown(offer.expiresAt, now);
  const price = service?.pricePaise ?? null;
  return (
    <Card>
      <Text style={styles.title}>{offer.serviceTitle}</Text>
      <Text style={styles.meta}>The client paid {formatPaise(offer.amountPaise)}</Text>
      <Text style={styles.price}>{price === null ? 'You take it at your own listed price' : `Your listed price: ${formatPaise(price)}`}</Text>
      {service?.takeHome ? <Text style={styles.meta}>{service.takeHome}</Text> : null}
      {left.label ? <Text style={styles.left}>{left.expired ? 'This offer may have ended' : left.label}</Text> : null}
      <View style={styles.actions}>
        {confirming ? (
          <>
            <Text style={styles.meta}>
              Once you accept, the order is yours at your listed price and the client can no longer cancel it. Files sent to the earlier lawyer are not passed on; ask the client to send them again.
            </Text>
            <Button label="Yes, accept at my price" onPress={onAccept} loading={busy} full />
            <Button label="Not now" variant="secondary" onPress={onCancel} disabled={busy} full />
          </>
        ) : (
          <Button label="Accept at my listed price" variant="secondary" onPress={onAsk} disabled={busy} full />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { gap: Spacing.lg },
  title: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.xs },
  meta: { ...Typography.bodyMedium, color: LX.inkMuted },
  price: { ...Typography.h2, color: LX.ink, marginTop: Spacing.sm },
  left: { ...Typography.bodyMedium, color: LX.warning, marginTop: Spacing.sm },
  actions: { marginTop: Spacing.md, gap: Spacing.sm },
});
