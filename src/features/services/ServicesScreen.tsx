import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import type { Offering } from '@services/models';
import { putOffering } from '@services/offerings.service';
import { EmptyState } from '@shared/components/feedback/EmptyState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Screen } from '@shared/components/layout/Screen';
import { Badge } from '@shared/components/primitives/Badge';
import type { BadgeTone } from '@shared/components/primitives/Badge';
import { Card } from '@shared/components/primitives/Card';
import { Toggle } from '@shared/components/primitives/Toggle';
import { formatPaise } from '@shared/format';
import { usePullToRefresh, useResource } from '@shared/hooks/useResource';
import { phaseOf } from '@shared/resource';
import { LX, Spacing, Typography } from '@theme';

import { mergeSaved, needsSetup, offeringState } from './offeringLogic';
import type { OfferingState } from './offeringLogic';

const STATE: Record<OfferingState, { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'success' },
  paused: { label: 'Paused', tone: 'warning' },
  unset: { label: 'Not set up', tone: 'neutral' },
};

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
      {phase === 'loading' ? <LoadingIndicator /> : null}
      {phase !== 'ready' && snapshot.error ? (
        <LoadFailure error={snapshot.error} what="your services" onRetry={() => void offerings.load()} />
      ) : null}
      {phase === 'ready' && snapshot.error ? <StaleNotice error={snapshot.error} /> : null}
      {phase === 'ready' && all.length === 0 ? (
        <EmptyState icon="document" title="No services available" message="There is nothing to set up yet." />
      ) : null}

      {groups.map((group) =>
        group.items.length === 0 ? null : (
          <View key={group.title} style={styles.group}>
            <Text style={styles.groupTitle}>{group.title}</Text>
            {group.items.map((o) => {
              const state = offeringState(o);
              return (
                <Card key={o.slug}>
                  <View style={styles.row}>
                    <Pressable
                      style={styles.main}
                      onPress={() => open(o.slug)}
                      accessibilityRole="button"
                      accessibilityLabel={`${state === 'unset' ? 'Set up' : 'Edit'} ${o.title}`}
                    >
                      <Text style={styles.title}>{o.title}</Text>
                      {state !== 'unset' ? (
                        <Text style={styles.meta}>
                          {formatPaise(o.pricePaise)}
                          {o.turnaroundDays !== null ? ` • ${o.turnaroundDays} day${o.turnaroundDays === 1 ? '' : 's'}` : ''}
                        </Text>
                      ) : null}
                      <Badge label={STATE[state].label} tone={STATE[state].tone} />
                    </Pressable>
                    {state === 'unset' ? (
                      <Pressable onPress={() => open(o.slug)} hitSlop={8} style={styles.add} accessibilityRole="button">
                        <Text style={styles.addText}>Set up</Text>
                      </Pressable>
                    ) : (
                      <Toggle
                        value={o.enabled}
                        disabled={!!busy[o.slug]}
                        onToggle={() => void toggle(o)}
                        label={`Offer ${o.title}`}
                      />
                    )}
                  </View>
                  {errors[o.slug] ? <Text style={styles.error}>{errors[o.slug]}</Text> : null}
                </Card>
              );
            })}
          </View>
        ),
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.md },
  groupTitle: { ...Typography.h2, color: LX.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  main: { flex: 1, gap: 6 },
  title: { ...Typography.body, color: LX.ink, fontWeight: '700' },
  meta: { ...Typography.bodySmall, color: LX.inkMuted },
  add: { paddingVertical: Spacing.sm },
  addText: { ...Typography.label, color: LX.goldText, fontWeight: '700' },
  error: { ...Typography.bodySmall, color: LX.danger, marginTop: Spacing.sm },
});
