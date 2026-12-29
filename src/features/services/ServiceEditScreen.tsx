import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import { ApiError } from '@services/api';
import type { Offering } from '@services/models';
import { getMinPricePaise, putOffering } from '@services/offerings.service';
import { ErrorState } from '@shared/components/feedback/ErrorState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Button } from '@shared/components/primitives/Button';
import { SwitchRow } from '@shared/components/primitives/SwitchRow';
import { formatPaise } from '@shared/format';
import { useResource } from '@shared/hooks/useResource';
import { useUnsavedGuard } from '@shared/hooks/useUnsavedGuard';
import { createSubmitGate } from '@shared/resource';
import type { LoadError } from '@shared/resource';
import { toast } from '@shared/toast';
import { LX, Typography } from '@theme';

import { buildUpdate, draftFrom, isDirty, mergeSaved } from './offeringLogic';
import type { Draft, FieldErrors } from './offeringLogic';

/** The platform minimum, used for the hint only until the server answers. */
const FALLBACK_MIN_PAISE = 9_900;

export function ServiceEditScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const { offerings } = useWork();
  const snapshot = useResource(offerings);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/services'));

  useFocusEffect(
    useCallback(() => {
      void offerings.load();
    }, [offerings]),
  );

  const offering = snapshot.data?.find((o) => o.slug === slug);
  if (!offering) {
    return (
      <Screen title="Service" onBack={back}>
        {snapshot.data ? (
          <ErrorState title="Unknown service" message="Choose a service from your list." />
        ) : snapshot.error ? (
          <LoadFailure error={snapshot.error} what="this service" onRetry={() => void offerings.load()} />
        ) : (
          <ListSkeleton />
        )}
      </Screen>
    );
  }
  return <Form key={offering.slug} offering={offering} stale={snapshot.error} onBack={back} />;
}

function Form({ offering, stale, onBack }: { offering: Offering; stale: LoadError | null; onBack: () => void }) {
  const { offerings } = useWork();
  // Null until the lawyer types, so a refreshed offering shows through.
  const [edits, setEdits] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [gate] = useState(createSubmitGate);
  const [minPaise, setMinPaise] = useState(FALLBACK_MIN_PAISE);

  useEffect(() => {
    let cancelled = false;
    getMinPricePaise()
      .then((min) => {
        if (!cancelled && min > 0) setMinPaise(min);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const draft = edits ?? draftFrom(offering);
  const dirty = isDirty(offering, draft);
  const leave = useUnsavedGuard(dirty, onBack, saving);

  const change = (patch: Partial<Draft>) => {
    setEdits({ ...draft, ...patch });
    setErrors({});
    setFailure(null);
  };

  async function save() {
    const update = buildUpdate(offering, draft);
    if (!update.ok) {
      setErrors(update.errors);
      return;
    }
    if (!gate.tryEnter()) return;
    setSaving(true);
    setErrors({});
    setFailure(null);
    try {
      const result = await putOffering(offering.slug, update.body);
      offerings.mutate((list) => mergeSaved(list, result));
      setEdits(null);
      toast('Service saved');
    } catch (err) {
      const details = err instanceof ApiError ? err.details : undefined;
      const fields = { price: details?.pricePaise?.[0], days: details?.turnaroundDays?.[0] };
      setErrors(fields);
      if (!fields.price && !fields.days) {
        setFailure(err instanceof Error ? err.message : 'Could not save. Please try again.');
      }
    } finally {
      setSaving(false);
      gate.leave();
    }
  }

  return (
    <Screen
      title={offering.title}
      onBack={leave}
      footer={
        <>
          {failure ? <Notice text={failure} /> : null}
          <Button label="Save" loading={saving} disabled={!dirty} onPress={() => void save()} full />
        </>
      }
    >
      {stale ? <StaleNotice error={stale} /> : null}
      <SwitchRow
        label="Offer this service"
        detail="Switched off, clients cannot order it. Orders already placed stay."
        value={draft.enabled}
        disabled={saving}
        onToggle={() => change({ enabled: !draft.enabled })}
      />
      <TextField
        label="Your price in ₹"
        hint={`Minimum ${formatPaise(minPaise)}. Do not include the government fee.`}
        value={draft.price}
        onChangeText={(price) => change({ price })}
        keyboardType="decimal-pad"
        maxLength={12}
        editable={!saving}
        error={errors.price}
      />
      <TextField
        label="Turnaround in days"
        hint="1 to 60 days."
        value={draft.days}
        onChangeText={(days) => change({ days })}
        keyboardType="number-pad"
        maxLength={3}
        editable={!saving}
        error={errors.days}
      />
      {!dirty && offering.takeHome ? <Text style={styles.body}>{offering.takeHome}</Text> : null}
      {offering.govtDutyNote ? (
        <Section title="Government fee" hint="The client pays it separately.">
          <Text style={styles.body}>{offering.govtDutyNote}</Text>
        </Section>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
});
