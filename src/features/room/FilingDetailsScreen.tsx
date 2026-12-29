import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { getFilingDetails, saveFilingDetails } from '@services/orderRoom.service';
import type { FilingDetails } from '@services/models';
import { LoadFailure } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Button } from '@shared/components/primitives/Button';
import { IconButton } from '@shared/components/primitives/IconButton';
import { dateTime } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { useBackGuard } from '@shared/hooks/useBackGuard';
import { useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { toast } from '@shared/toast';
import { newId } from '@shared/uuid';
import { LX, Layout, Radii, Spacing, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { checkFiling, rowsFrom } from './roomForms';
import type { FilingRow } from './roomForms';

/** Only a starting point: the server takes any name, and says nothing about which. */
const SUGGESTED = ['Full name', 'PAN', 'Address', 'Date', 'Place', 'Witness 1', 'Witness 2'];

export function FilingDetailsScreen() {
  return <OrderRoute title="Filing details">{(p) => <Filing key={p.orderId} {...p} />}</OrderRoute>;
}

function Filing({ orderId, onBack }: OrderRouteProps) {
  // Read once, when opened: every read is written to the audit log.
  const details = useMemo(() => createResource(() => getFilingDetails(orderId)), [orderId]);
  const { data, error } = useResource(details);
  useEffect(() => {
    void details.load();
  }, [details]);

  // Never an empty form after a failed read: saving it would erase what is there.
  if (!data) {
    return (
      <Screen title="Filing details" onBack={onBack}>
        {error ? <LoadFailure error={error} what="the filing details" onRetry={() => void details.load()} /> : <ListSkeleton />}
      </Screen>
    );
  }
  return <Form orderId={orderId} saved={data} onBack={onBack} />;
}

function Form({ orderId, saved, onBack }: { orderId: string; saved: FilingDetails; onBack: () => void }) {
  const [rows, setRows] = useState<FilingRow[]>(() => rowsFrom(saved.filingDetails, newId));
  const [updatedAt, setUpdatedAt] = useState(saved.updatedAt);
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const saving = useAction();

  const change = (next: FilingRow[]) => {
    setRows(next);
    setDirty(true);
  };
  const edit = (id: string, part: Partial<FilingRow>) => change(rows.map((r) => (r.id === id ? { ...r, ...part } : r)));
  const add = (name: string) => change([...rows, { id: newId(), name, value: '' }]);
  const used = new Set(rows.map((r) => r.name.trim().toLowerCase()));

  const leave = useCallback(() => {
    if (!dirty) return onBack();
    Alert.alert('Leave without saving?', 'Your changes to the filing details will be lost.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: onBack },
    ]);
  }, [dirty, onBack]);
  useBackGuard(dirty, leave);

  const save = () => {
    const check = checkFiling(rows);
    setErrors(check.ok ? {} : check.errors);
    if (!check.ok) return saving.setError(check.message);
    void saving.run(async () => {
      const result = await saveFilingDetails(orderId, check.data);
      setUpdatedAt(result.updatedAt);
      setDirty(false);
      toast('Filing details saved');
    });
  };

  return (
    <Screen
      title="Filing details"
      subtitle={updatedAt ? `Saved ${dateTime(updatedAt)}` : 'Nothing saved yet'}
      onBack={leave}
      footer={
        <>
          {saving.error ? <Notice text={saving.error} /> : null}
          <Button label="Save details" onPress={save} loading={saving.busy} disabled={!dirty} full />
        </>
      }
    >
      <Notice text="Only you and LegalX can see these. The client cannot. Every time they are opened or changed is recorded." tone="info" />

      {rows.map((r) => (
        <View key={r.id} style={styles.row}>
          <View style={styles.fields}>
            <TextField label="Detail" value={r.name} onChangeText={(name) => edit(r.id, { name })} maxLength={64} autoCapitalize="sentences" error={errors[r.id]} editable={!saving.busy} sensitive />
            <TextField label="Value" value={r.value} onChangeText={(value) => edit(r.id, { value })} maxLength={2000} autoCapitalize="sentences" editable={!saving.busy} sensitive />
          </View>
          <IconButton
            icon="close"
            label={`Remove ${r.name || 'this detail'}`}
            onPress={() => change(rows.filter((x) => x.id !== r.id))}
            disabled={saving.busy}
          />
        </View>
      ))}

      <Section title="Add a detail">
        <View style={styles.chips}>
          {[...SUGGESTED.filter((s) => !used.has(s.toLowerCase())), ''].map((s) => (
            <Pressable
              key={s}
              style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
              onPress={() => add(s)}
              disabled={saving.busy}
              accessibilityRole="button"
              accessibilityLabel={`Add ${s || 'another detail'}`}
            >
              <Text style={styles.chipText}>{s || 'Other'}</Text>
            </Pressable>
          ))}
        </View>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.xs },
  fields: { flex: 1, gap: Spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  chip: {
    minHeight: Layout.minTapTarget,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: LX.borderField,
  },
  pressed: { backgroundColor: LX.surface },
  chipText: { ...Typography.label, color: LX.ink },
});
