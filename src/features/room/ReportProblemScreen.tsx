import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { reportProblem } from '@services/orderRoom.service';
import { Notice } from '@shared/components/feedback/Notice';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { mayHaveLanded } from '@shared/errors';
import { useAction } from '@shared/hooks/useAction';
import { toast } from '@shared/toast';
import { LX, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { problemError } from './roomForms';

export function ReportProblemScreen() {
  return <OrderRoute title="Report a problem">{(p) => <Report key={p.orderId} {...p} />}</OrderRoute>;
}

function Report({ orderId, onBack }: OrderRouteProps) {
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);
  const sending = useAction();

  const send = () => {
    const problem = problemError(reason);
    setReasonError(problem);
    if (problem) return;
    void sending.run(async () => {
      try {
        await reportProblem(orderId, reason.trim());
      } catch (err) {
        // Nothing recognises a repeat, so a second send could open a second case.
        if (mayHaveLanded(err)) throw new Error('We could not confirm that this was sent. It may have reached LegalX, so wait a little before sending it again.');
        throw err;
      }
      toast('Sent to LegalX');
      onBack();
    });
  };

  return (
    <Screen
      title="Report a problem"
      onBack={onBack}
      footer={
        <>
          {sending.error ? <Notice text={sending.error} /> : null}
          <Button label="Send to LegalX" onPress={send} loading={sending.busy} full />
        </>
      }
    >
      <Text style={styles.body}>
        If you and the client cannot agree, LegalX looks at the order and decides. The order goes on as it is until then.
      </Text>
      <TextField label="What is wrong" value={reason} onChangeText={setReason} multiline maxLength={2000} autoCapitalize="sentences" error={reasonError} editable={!sending.busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({ body: { ...Typography.body, color: LX.inkMuted } });
