import { useCallback } from 'react';
import { useRouter } from 'expo-router';

import { useWork } from '@providers/WorkProvider';
import { Screen } from '@shared/components/layout/Screen';
import { usePullToRefresh } from '@shared/hooks/useResource';

import { AvailableWork } from './AvailableWork';

/** Where a notification about open work leads. The Documents tab shows the same list. */
export function OffersScreen() {
  const router = useRouter();
  const { offers, offerings } = useWork();
  const reload = useCallback(() => Promise.all([offers.load(), offerings.load()]), [offers, offerings]);
  const { refreshing, onRefresh } = usePullToRefresh(reload);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/documents'));

  return (
    <Screen title="Available work" subtitle="Looking for another lawyer" onBack={back} refreshing={refreshing} onRefresh={onRefresh}>
      <AvailableWork />
    </Screen>
  );
}
