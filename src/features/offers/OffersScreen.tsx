import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { acceptCountdown } from '@features/orders/orderLogic';
import { useWork } from '@providers/WorkProvider';
import type { Offering, OpenOffer } from '@services/models';
import { acceptOffer } from '@services/orders.service';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { codeOf, mayHaveLanded } from '@shared/errors';
import { formatPaise } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { useNow, usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { toast } from '@shared/toast';
import { LX, Spacing, Typography } from '@theme';

/** Orders another lawyer passed on, whose clients agreed to someone else taking them. */
export function OffersScreen() {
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
  const { refreshing, onRefresh } = usePullToRefresh(reload);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/documents'));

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

  return (
    <Screen title="Open orders" subtitle="Looking for another lawyer" onBack={back} refreshing={refreshing} onRefresh={onRefresh}>
      {data && error ? <StaleNotice error={error} /> : null}
      {accepting.error ? <Notice text={accepting.error} /> : null}
      {!data ? (
        error ? <LoadFailure error={error} what="the open orders" onRetry={() => void reload()} /> : <ListSkeleton />
      ) : data.length === 0 ? (
        <EmptyState icon="inbox" title="No open orders" message="When a client's order needs another lawyer for a service you offer, it appears here." />
      ) : (
        data.map((o) => (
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
        ))
      )}
    </Screen>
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
  title: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.xs },
  meta: { ...Typography.bodyMedium, color: LX.inkMuted },
  price: { ...Typography.h2, color: LX.ink, marginTop: Spacing.sm },
  left: { ...Typography.bodyMedium, color: LX.warning, marginTop: Spacing.sm },
  actions: { marginTop: Spacing.md, gap: Spacing.sm },
});
