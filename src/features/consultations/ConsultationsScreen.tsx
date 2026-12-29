import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';

import { useLawyer } from '@providers/LawyerProvider';
import { getConsultations } from '@services/consultations.service';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { SegmentedTabs } from '@shared/components/primitives/SegmentedTabs';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';

import { ConsultRow } from './ConsultRow';
import { CONSULT_TABS, TAB_STATUSES } from './consultLogic';
import type { ConsultTab } from './consultLogic';

export function ConsultationsScreen() {
  const router = useRouter();
  const { presence } = useLawyer();
  const [tab, setTab] = useState<ConsultTab>('open');
  const lists = useMemo(
    () => ({
      open: listOf('open'),
      completed: listOf('completed'),
      cancelled: listOf('cancelled'),
    }),
    [],
  );
  const list = lists[tab];
  const { data, error } = useResource(list);

  useFocusEffect(
    useCallback(() => {
      void list.load();
    }, [list]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(list.load);

  const empty = CONSULT_TABS.find((t) => t.key === tab)!.empty;
  return (
    <Screen title="Consultations" refreshing={refreshing} onRefresh={onRefresh}>
      <SegmentedTabs options={CONSULT_TABS} value={tab} onChange={setTab} />
      {!data ? (
        error ? <LoadFailure error={error} what="your consultations" onRetry={() => void list.load()} /> : <ListSkeleton />
      ) : (
        <>
          {error ? <StaleNotice error={error} /> : null}
          {data.length === 0 ? (
            <EmptyState
              icon="chat"
              title={tab === 'open' ? 'No open consultations' : `No ${tab} consultations`}
              message={tab === 'open' && presence.known && !presence.online ? 'Go online on the Home tab to take consultations.' : empty}
            />
          ) : (
            <View>
              {data.map((c) => (
                <ConsultRow key={c.id} item={c} onPress={() => router.push(`/consultation/${c.id}` as Href)} />
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

function listOf(tab: ConsultTab) {
  return createResource(async () => (await Promise.all(TAB_STATUSES[tab].map((s) => getConsultations(s)))).flat());
}
