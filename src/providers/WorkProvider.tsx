import * as Notifications from 'expo-notifications';
import { createContext, useContext, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import type { Offering, OrderSummary } from '@services/models';
import { getOfferings } from '@services/offerings.service';
import { getOrders } from '@services/orders.service';
import { createResource } from '@shared/resource';
import type { Resource } from '@shared/resource';
import { useAuth } from './AuthProvider';

/**
 * The lawyer's orders and offered services, held once so the list, the detail
 * screen and the tab badge cannot disagree.
 */
interface Work {
  orders: Resource<OrderSummary[]>;
  offerings: Resource<Offering[]>;
}

const Ctx = createContext<Work | null>(null);

export function WorkProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const lawyerId = user?.role === 'lawyer' ? user.id : null;

  // New stores for each account: nothing of one lawyer's survives into the next.
  const work = useMemo<Work & { owner: string | null }>(
    () => ({ owner: lawyerId, orders: createResource(getOrders), offerings: createResource(getOfferings) }),
    [lawyerId],
  );

  useEffect(() => {
    if (!work.owner) return;
    void work.orders.load();
    void work.offerings.load();

    // A new order arrives as a push, or while the app was in the background.
    const state = AppState.addEventListener('change', (next) => {
      if (next === 'active') void work.orders.load();
    });
    const push = Notifications.addNotificationReceivedListener(() => void work.orders.load());
    return () => {
      state.remove();
      push.remove();
    };
  }, [work]);

  return <Ctx.Provider value={work}>{children}</Ctx.Provider>;
}

export function useWork(): Work {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useWork must be used inside WorkProvider');
  return ctx;
}
