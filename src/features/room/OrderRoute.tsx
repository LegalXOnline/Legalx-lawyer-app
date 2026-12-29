import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useCallback } from 'react';
import type { ReactNode } from 'react';

import { isUuid } from '@features/orders/orderLogic';
import { ErrorState } from '@shared/components/feedback/ErrorState';
import { Screen } from '@shared/components/layout/Screen';

export interface OrderRouteProps {
  orderId: string;
  onBack: () => void;
}

/**
 * Reads the order id out of the route for every screen of the room. The id can
 * come from a notification or a link, so it is checked before it is used, and
 * back goes to the order when there is nothing behind this screen.
 */
export function OrderRoute({ title, children }: { title: string; children: (p: OrderRouteProps) => ReactNode }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const valid = isUuid(id);
  const onBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace((valid ? `/orders/${id}` : '/documents') as Href);
  }, [router, valid, id]);

  if (!valid) {
    return (
      <Screen title={title} onBack={onBack}>
        <ErrorState title="That order link is not valid" message="Open the order from your list." />
      </Screen>
    );
  }
  return <>{children({ orderId: id, onBack })}</>;
}
