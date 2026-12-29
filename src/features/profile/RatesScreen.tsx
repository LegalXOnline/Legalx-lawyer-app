import { Section } from '@shared/components/layout/Section';
import { SwitchRow } from '@shared/components/primitives/SwitchRow';
import { TextField } from '@shared/components/form/TextField';

import { SettingsEditor } from './SettingsEditor';
import { CHANNELS, RATE_MIN, checkRates, ratesDraft, toggleItem } from './settingsForm';

export function RatesScreen() {
  return (
    <SettingsEditor title="Consultations" toDraft={ratesDraft} check={checkRates}>
      {({ draft, set, errors }) => (
        <>
          <Section title="How clients can reach you" hint={`You set the rate per minute. The minimum is ₹${RATE_MIN}.`}>
            {CHANNELS.map(({ key, label, fee }) => (
              <Channel
                key={key}
                label={label}
                on={draft.types.includes(key)}
                rate={draft[fee]}
                error={errors[fee]}
                onToggle={() => set({ types: toggleItem(draft.types, key) })}
                onRate={(text) => set({ [fee]: text })}
              />
            ))}
          </Section>
          <Section title="Document work" hint="Prices for each document are under Document services.">
            <SwitchRow
              label="Drafting"
              detail="Clients can ask you to write documents."
              value={draft.draftingEnabled}
              onToggle={() => set({ draftingEnabled: !draft.draftingEnabled })}
            />
            <SwitchRow
              label="Verification"
              detail="Clients can ask you to check their documents."
              value={draft.verificationEnabled}
              onToggle={() => set({ verificationEnabled: !draft.verificationEnabled })}
            />
          </Section>
        </>
      )}
    </SettingsEditor>
  );
}

function Channel({
  label,
  on,
  rate,
  error,
  onToggle,
  onRate,
}: {
  label: string;
  on: boolean;
  rate: string;
  error?: string;
  onToggle: () => void;
  onRate: (text: string) => void;
}) {
  return (
    <>
      <SwitchRow label={label} value={on} onToggle={onToggle} />
      {on ? <TextField label={`${label}, ₹ per minute`} value={rate} onChangeText={onRate} keyboardType="decimal-pad" maxLength={7} error={error} /> : null}
    </>
  );
}
