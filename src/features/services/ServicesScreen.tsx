import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import type { Offering } from '@services/models';
import { putOffering } from '@services/offerings.service';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { Toggle } from '@shared/components/primitives/Toggle';
import { formatPaise } from '@shared/format';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { phaseOf } from '@shared/resource';
import { LX, Spacing, Typography } from '@theme';

import { mergeSaved, needsSetup, offeringState } from './offeringLogic';

export function ServicesScreen() {
  const router = useRouter();
  const { offerings } = useWork();
  const snapshot = useResource(offerings);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  useFocusEffect(
    useCallback(() => {
      void offerings.load();
    }, [offerings]),
  );
  const { refreshing, onRefresh } = usePullToRefresh(offerings.load);

  const open = (slug: string) => router.push({ pathname: '/services/[slug]', params: { slug } });
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/documents'));

  async function toggle(o: Offering) {
    // The toggle is disabled while its own request runs.
    if (needsSetup(o)) return open(o.slug);
    setBusy((b) => ({ ...b, [o.slug]: true }));
    setErrors((e) => ({ ...e, [o.slug]: '' }));
    try {
      const saved = await putOffering(o.slug, { enabled: !o.enabled });
      offerings.mutate((list) => mergeSaved(list, saved));
    } catch (err) {
      setErrors((e) => ({ ...e, [o.slug]: err instanceof Error ? err.message : 'Could not save. Please try again.' }));
      await offerings.load();
    } finally {
      setBusy((b) => ({ ...b, [o.slug]: false }));
    }
  }

  const all = snapshot.data ?? [];
  const groups = [
    { title: 'Your services', items: all.filter((o) => offeringState(o) !== 'unset') },
    { title: 'Add a service', items: all.filter((o) => offeringState(o) === 'unset') },
  ];
  const phase = phaseOf(snapshot);

  return (
    <Screen
      title="My services"
      subtitle="Documents you offer, at your price"
      onBack={back}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {phase === 'loading' ? <ListSkeleton /> : null}
      {phase !== 'ready' && snapshot.error ? (
        <LoadFailure error={snapshot.error} what="your services" onRetry={() => void offerings.load()} />
      ) : null}
      {phase === 'ready' && snapshot.error ? <StaleNotice error={snapshot.error} /> : null}
      {phase === 'ready' && all.length === 0 ? (
        <EmptyState icon="document" title="No services available" message="There is nothing to set up yet." />
      ) : null}

      {groups.map((group) =>
        group.items.length === 0 ? null : (
          <Section key={group.title} title={group.title}>
            <View>
              {group.items.map((o) => {
                const state = offeringState(o);
                if (state === 'unset') {
                  return <LinkRow key={o.slug} icon="document" title={o.title} onPress={() => open(o.slug)} />;
                }
                const days = o.turnaroundDays === null ? '' : ` • ${o.turnaroundDays} day${o.turnaroundDays === 1 ? '' : 's'}`;
                return (
                  <View key={o.slug}>
                    <View style={styles.row}>
                      <Pressable
                        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
                        onPress={() => open(o.slug)}
                        accessibilityRole="button"
                        accessibilityHint="Opens the price and turnaround"
                      >
                        <Text style={styles.title}>{o.title}</Text>
                        <Text style={styles.meta}>
                          {formatPaise(o.pricePaise)}
                          {days}
                          {state === 'paused' ? ' • Paused' : ''}
                        </Text>
                      </Pressable>
                      <Toggle
                        value={o.enabled}
                        disabled={!!busy[o.slug]}
                        onToggle={() => void toggle(o)}
                        label={`Offer ${o.title}`}
                      />
                    </View>
                    {errors[o.slug] ? <Text style={styles.error} accessibilityLiveRegion="polite">{errors[o.slug]}</Text> : null}
                  </View>
                );
              })}
            </View>
          </Section>
        ),
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  main: { flex: 1, gap: 2, minHeight: 64, justifyContent: 'center', paddingVertical: Spacing.sm },
  pressed: { opacity: 0.7 },
  title: { ...Typography.body, color: LX.ink },
  meta: { ...Typography.bodyMedium, color: LX.inkMuted },
  error: { ...Typography.bodyMedium, color: LX.danger },
});
