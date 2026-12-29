import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { declineReasonError } from '@features/room/roomForms';
import { Notice } from '@shared/components/feedback/Notice';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { useBackGuard } from '@shared/hooks/useBackGuard';
import { LX, Typography } from '@theme';

/** The reason form. The client reads what is written here. */
export function DeclineForm({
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
  // Back returns to the order, not to the list; and waits for an answer on its way.
  const cancel = () => {
    if (!busy) onCancel();
  };
  useBackGuard(true, cancel);

  const submit = () => {
    const problem = declineReasonError(reason);
    setReasonError(problem);
    if (!problem) onDecline(reason.trim());
  };

  return (
    <Screen
      title="Decline this order"
      onBack={cancel}
      footer={
        <>
          {error ? <Notice text={error} /> : null}
          <Button label="Keep the order" variant="secondary" onPress={cancel} disabled={busy} full />
          <Button label="Decline order" variant="danger" onPress={submit} loading={busy} full />
        </>
      }
    >
      <Text style={styles.body}>
        The order is then offered to another lawyer or refunded in full. This cannot be undone.
      </Text>
      <TextField
        label="Reason"
        hint="The client will see this."
        value={reason}
        onChangeText={setReason}
        multiline
        maxLength={500}
        autoCapitalize="sentences"
        error={reasonError}
        editable={!busy}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...Typography.body, color: LX.inkMuted },
});
