import { useSecureScreen } from '@modules/secure-screen';
import { TextField } from '@shared/components/form/TextField';

import { SettingsEditor } from './SettingsEditor';
import { checkTax, taxDraft } from './settingsForm';

export function TaxScreen() {
  useSecureScreen();
  return (
    <SettingsEditor title="Tax details" toDraft={taxDraft} check={checkTax}>
      {({ draft, set, errors }) => (
        <>
          <TextField
            label="PAN"
            value={draft.panNumber}
            onChangeText={(panNumber) => set({ panNumber })}
            autoCapitalize="characters"
            maxLength={10}
            sensitive
            error={errors.panNumber}
            hint="With a PAN, TDS is 10%. Without one it is 20%."
          />
          <TextField
            label="GST number, if you have one"
            value={draft.gstNumber}
            onChangeText={(gstNumber) => set({ gstNumber })}
            autoCapitalize="characters"
            maxLength={15}
            sensitive
            error={errors.gstNumber}
          />
          <TextField
            label="UPI ID, if you have one"
            value={draft.upiId}
            onChangeText={(upiId) => set({ upiId })}
            keyboardType="email-address"
            maxLength={100}
            sensitive
            error={errors.upiId}
          />
        </>
      )}
    </SettingsEditor>
  );
}
