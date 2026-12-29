import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { getFilingDetails, saveFilingDetails } from '@services/orderRoom.service';
import type { FilingDetails } from '@services/models';
import { LoadFailure } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { dateTime } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { useBackGuard } from '@shared/hooks/useBackGuard';
import { useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { newId } from '@shared/uuid';
import { LX, Spacing, Typography } from '@theme';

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
        {error ? <LoadFailure error={error} what="the filing details" onRetry={() => void details.load()} /> : <LoadingIndicator />}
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
  const [done, setDone] = useState(false);
  const saving = useAction();

  const change = (next: FilingRow[]) => {
    setRows(next);
    setDirty(true);
    setDone(false);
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
      setDone(true);
    });
  };

  return (
    <Screen title="Filing details" subtitle={updatedAt ? `Saved ${dateTime(updatedAt)}` : 'Nothing saved yet'} onBack={leave}>
      <Notice text="Only you and LegalX can see these. The client cannot. Every time they are opened or changed is recorded." tone="info" />

      {rows.map((r) => (
        <Card key={r.id}>
          <View style={styles.row}>
            <TextField label="Detail" value={r.name} onChangeText={(name) => edit(r.id, { name })} maxLength={64} autoCapitalize="sentences" error={errors[r.id]} editable={!saving.busy} />
            <TextField label="Value" value={r.value} onChangeText={(value) => edit(r.id, { value })} maxLength={2000} autoCapitalize="sentences" editable={!saving.busy} />
            <Pressable
              onPress={() => change(rows.filter((x) => x.id !== r.id))}
              disabled={saving.busy}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${r.name || 'this detail'}`}
            >
              <Text style={styles.remove}>Remove</Text>
            </Pressable>
          </View>
        </Card>
      ))}

      <Card>
        <Text style={styles.heading}>Add a detail</Text>
        <View style={styles.chips}>
          {SUGGESTED.filter((s) => !used.has(s.toLowerCase())).map((s) => (
            <Pressable key={s} style={styles.chip} onPress={() => add(s)} disabled={saving.busy} accessibilityRole="button" accessibilityLabel={`Add ${s}`}>
              <Text style={styles.chipText}>{s}</Text>
            </Pressable>
          ))}
          <Pressable style={styles.chip} onPress={() => add('')} disabled={saving.busy} accessibilityRole="button">
            <Text style={styles.chipText}>Other</Text>
          </Pressable>
        </View>
      </Card>

      {saving.error ? <Notice text={saving.error} /> : null}
      {done ? <Notice text="Filing details saved." tone="success" /> : null}
      <Button label="Save details" onPress={save} loading={saving.busy} disabled={!dirty} full />
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.h2, color: LX.ink },
  row: { gap: Spacing.md },
  remove: { ...Typography.label, color: LX.onDangerSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm, marginTop: Spacing.md },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: LX.borderStrong,
  },
  chipText: { ...Typography.label, color: LX.ink },
});
