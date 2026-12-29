import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useWork } from '@providers/WorkProvider';
import { ApiError } from '@services/api';
import type { Offering } from '@services/models';
import { getMinPricePaise, putOffering } from '@services/offerings.service';
import { ErrorState } from '@shared/components/feedback/ErrorState';
import { LoadFailure, StaleNotice } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { Toggle } from '@shared/components/primitives/Toggle';
import { formatPaise } from '@shared/format';
import { useResource } from '@shared/hooks/useResource';
import { createSubmitGate } from '@shared/resource';
import { LX, Spacing, Typography } from '@theme';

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
          <LoadingIndicator />
        )}
      </Screen>
    );
  }
  return (
    <Screen title={offering.title} subtitle="Your price and turnaround" onBack={back}>
      {snapshot.error ? <StaleNotice error={snapshot.error} /> : null}
      <Form key={offering.slug} offering={offering} />
    </Screen>
  );
}

function Form({ offering }: { offering: Offering }) {
  const { offerings } = useWork();
  // Null until the lawyer types, so a refreshed offering shows through.
  const [edits, setEdits] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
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

  const change = (patch: Partial<Draft>) => {
    setEdits({ ...draft, ...patch });
    setErrors({});
    setFailure(null);
    setSaved(false);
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
      setSaved(true);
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
    <>
      {offering.govtDutyNote ? (
        <Card>
          <Text style={styles.label}>Government fee (the client pays it separately)</Text>
          <Text style={styles.body}>{offering.govtDutyNote}</Text>
        </Card>
      ) : null}

      <Card>
        <View style={styles.form}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.label}>Offer this service</Text>
              <Text style={styles.body}>Switched off, clients cannot order it. Orders already placed stay.</Text>
            </View>
            <Toggle
              value={draft.enabled}
              disabled={saving}
              onToggle={() => change({ enabled: !draft.enabled })}
              label={`Offer ${offering.title}`}
            />
          </View>

          <View style={styles.field}>
            <TextField
              label="Your price (₹)"
              value={draft.price}
              onChangeText={(price) => change({ price })}
              placeholder="Amount in rupees"
              keyboardType="decimal-pad"
              maxLength={12}
              editable={!saving}
              error={errors.price}
            />
            <Text style={styles.hint}>Minimum {formatPaise(minPaise)}. Do not include the government fee.</Text>
          </View>

          <View style={styles.field}>
            <TextField
              label="Turnaround (days)"
              value={draft.days}
              onChangeText={(days) => change({ days })}
              placeholder="Number of days"
              keyboardType="number-pad"
              maxLength={3}
              editable={!saving}
              error={errors.days}
            />
            <Text style={styles.hint}>1 to 60 days.</Text>
          </View>

          {!dirty && offering.takeHome ? <Text style={styles.body}>{offering.takeHome}</Text> : null}
          {failure ? <Text style={styles.error} accessibilityRole="alert">{failure}</Text> : null}
          {saved && !dirty ? <Text style={styles.saved}>Saved</Text> : null}

          <Button label="Save" loading={saving} disabled={!dirty} onPress={() => void save()} full />
        </View>
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.lg },
  field: { gap: Spacing.xs },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  switchText: { flex: 1, gap: 2 },
  label: { ...Typography.label, color: LX.ink },
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
  hint: { ...Typography.bodySmall, color: LX.inkFaint },
  error: { ...Typography.bodyMedium, color: LX.danger },
  saved: { ...Typography.bodyMedium, color: LX.success },
});
