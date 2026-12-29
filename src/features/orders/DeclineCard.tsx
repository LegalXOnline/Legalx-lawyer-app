import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { declineReasonError } from '@features/room/roomForms';
import { Notice } from '@shared/components/feedback/Notice';
import { TextField } from '@shared/components/form/TextField';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { LX, Spacing, Typography } from '@theme';

/** The reason form. The client reads what is written here. */
export function DeclineCard({
  busy,
  error,
  onDecline,
  onCancel,
}: {
  busy: boolean;
  error: string | null;
  onDecline: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  const submit = () => {
    const problem = declineReasonError(reason);
    setReasonError(problem);
    if (!problem) onDecline(reason.trim());
  };

  return (
    <Card>
      <Text style={styles.heading}>Decline this order</Text>
      <Text style={styles.body}>
        The client will see your reason. The order is then offered to another lawyer or refunded in full. This cannot be undone.
      </Text>
      <View style={styles.form}>
        <TextField label="Reason" value={reason} onChangeText={setReason} multiline maxLength={500} autoCapitalize="sentences" error={reasonError} editable={!busy} />
        {error ? <Notice text={error} /> : null}
        <Button label="Decline order" variant="danger" onPress={submit} loading={busy} full />
        <Button label="Keep the order" variant="secondary" onPress={onCancel} disabled={busy} full />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.xs },
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
  form: { marginTop: Spacing.md, gap: Spacing.md },
});
