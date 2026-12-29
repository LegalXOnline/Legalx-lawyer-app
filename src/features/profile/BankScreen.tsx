import { useFocusEffect, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { useSecureScreen } from '@modules/secure-screen';
import { getBankAccount, saveBankAccount } from '@services/payouts.service';
import type { BankAccount } from '@services/payouts.service';
import { LoadFailure } from '@shared/components/feedback/LoadFailure';
import { Notice } from '@shared/components/feedback/Notice';
import { ListSkeleton } from '@shared/components/feedback/Skeleton';
import { TextField } from '@shared/components/form/TextField';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { Row } from '@shared/components/primitives/Row';
import { shortDate } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';
import { useResource } from '@shared/hooks/useResource';
import { useUnsavedGuard } from '@shared/hooks/useUnsavedGuard';
import { createResource } from '@shared/resource';
import { toast } from '@shared/toast';
import { LX, Typography } from '@theme';

import { EMPTY_BANK, checkBank } from './settingsForm';
import type { BankDraft } from './settingsForm';

/**
 * Where payouts are sent. What is typed here lives in this screen's memory only
 * and goes with it: it is never stored, logged or kept in a shared store.
 */
export function BankScreen() {
  const router = useRouter();
  useSecureScreen();
  const onBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/profile' as Href);
  }, [router]);
  const account = useMemo(() => createResource(async () => ({ bank: await getBankAccount() })), []);
  const { data, error } = useResource(account);
  const [editing, setEditing] = useState(false);
  useFocusEffect(
    useCallback(() => {
      void account.load();
    }, [account]),
  );

  if (!data) {
    return (
      <Screen title="Bank account" onBack={onBack}>
        {error ? <LoadFailure error={error} what="your bank account" onRetry={() => void account.load()} /> : <ListSkeleton rows={3} />}
      </Screen>
    );
  }
  if (data.bank && !editing) return <Current bank={data.bank} onChange={() => setEditing(true)} onBack={onBack} />;
  return (
    <Form
      replacing={data.bank !== null}
      onBack={data.bank ? () => setEditing(false) : onBack}
      onSaved={(bank) => {
        account.mutate(() => ({ bank }));
        setEditing(false);
        toast('Bank account saved');
      }}
    />
  );
}

function Current({ bank, onChange, onBack }: { bank: BankAccount; onChange: () => void; onBack: () => void }) {
  return (
    <Screen title="Bank account" onBack={onBack} footer={<Button label="Change account" onPress={onChange} full />}>
      <Text style={styles.body}>Your payouts are sent to this account.</Text>
      <Row label="Name" value={bank.beneficiary} />
      <Row label="Account number" value={bank.accountNumberMasked ?? 'On file'} />
      <Row label="IFSC" value={bank.ifsc} />
      <Row label="Bank" value={bank.bankName} />
      {bank.addedAt ? <Row label="Last changed" value={shortDate(bank.addedAt)} /> : null}
    </Screen>
  );
}

function Form({ replacing, onBack, onSaved }: { replacing: boolean; onBack: () => void; onSaved: (bank: BankAccount) => void }) {
  const [draft, setDraft] = useState<BankDraft>(EMPTY_BANK);
  const [errors, setErrors] = useState<Partial<Record<keyof BankDraft, string>>>({});
  const saving = useAction();
  const leave = useUnsavedGuard(Object.values(draft).some(Boolean), onBack, saving.busy);

  const field = (key: keyof BankDraft) => ({
    value: draft[key],
    error: errors[key],
    sensitive: true,
    onChangeText: (text: string) => {
      setDraft((d) => ({ ...d, [key]: text }));
      setErrors((e) => ({ ...e, [key]: undefined }));
    },
  });

  const save = () => {
    const check = checkBank(draft);
    if (!check.ok) return setErrors(check.errors);
    void saving.run(async () => onSaved(await saveBankAccount(check.details)));
  };

  return (
    <Screen
      title={replacing ? 'Change account' : 'Add bank account'}
      onBack={leave}
      footer={
        <>
          {saving.error ? <Notice text={saving.error} /> : null}
          {Object.values(errors).some(Boolean) ? <Notice text="Check the fields marked in red." /> : null}
          <Button label="Save account" onPress={save} loading={saving.busy} full />
        </>
      }
    >
      <Text style={styles.body}>
        {replacing ? 'Enter the new account in full. It replaces the old one.' : 'Use an account in your own name.'}
      </Text>
      <TextField label="Name on the account" autoCapitalize="words" maxLength={120} {...field('beneficiary')} />
      <TextField label="Account number" keyboardType="number-pad" maxLength={24} {...field('accountNumber')} />
      <TextField label="Account number again" keyboardType="number-pad" maxLength={24} {...field('confirmNumber')} />
      <TextField label="IFSC" autoCapitalize="characters" maxLength={11} hint="Printed on your cheque book, like HDFC0001234." {...field('ifsc')} />
      <TextField label="Bank" autoCapitalize="words" maxLength={120} {...field('bankName')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...Typography.body, color: LX.inkMuted },
});
