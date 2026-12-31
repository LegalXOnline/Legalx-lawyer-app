import { useState } from 'react';

import { Notice } from '@shared/components/feedback/Notice';
import { TextField } from '@shared/components/form/TextField';
import { Button } from '@shared/components/primitives/Button';
import { formatPaise } from '@shared/format';
import { useAction } from '@shared/hooks/useAction';

import { checkQuote } from './roomForms';
import type { Quote, QuoteErrors } from './roomForms';

const EMPTY = { title: '', amount: '', days: '', note: '' };

/**
 * A price the client is asked to accept: for extra work, which has a name of its
 * own, or for a further revision, which does not.
 */
export function PriceForm({ kind, maxPaise, submitLabel, onSend }: {
  kind: 'addon' | 'revision';
  maxPaise: number;
  submitLabel: string;
  onSend: (quote: Quote) => Promise<void>;
}) {
  const [draft, setDraft] = useState(EMPTY);
  const [errors, setErrors] = useState<QuoteErrors>({});
  const sending = useAction();
  const field = (key: keyof typeof EMPTY) => ({
    value: draft[key],
    onChangeText: (text: string) => setDraft((d) => ({ ...d, [key]: text })),
    error: errors[key],
    editable: !sending.busy,
  });

  const send = () => {
    const check = checkQuote(kind, draft, maxPaise);
    setErrors(check.ok ? {} : check.errors);
    if (check.ok) void sending.run(() => onSend(check.quote));
  };

  return (
    <>
      {kind === 'addon' ? (
        <TextField label="Name of the work" {...field('title')} maxLength={80} autoCapitalize="sentences" placeholder="Extra affidavit" />
      ) : null}
      <TextField label={`Price in ₹, up to ${formatPaise(maxPaise)}`} {...field('amount')} keyboardType="decimal-pad" placeholder="200" />
      <TextField label="Days you need" {...field('days')} keyboardType="number-pad" placeholder="3" />
      <TextField
        label={kind === 'addon' ? 'Details' : 'Note for the client (optional)'}
        {...field('note')}
        multiline
        maxLength={1000}
        autoCapitalize="sentences"
      />
      {sending.error ? <Notice text={sending.error} /> : null}
      <Button label={submitLabel} onPress={send} loading={sending.busy} full />
    </>
  );
}
