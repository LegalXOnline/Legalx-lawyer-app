import { ChipGroup } from '@shared/components/form/ChipGroup';
import { TextField } from '@shared/components/form/TextField';

import { SettingsEditor } from './SettingsEditor';
import { checkProfile, profileDraft, toggleItem } from './settingsForm';

const COURTS = ['Supreme Court', 'High Court', 'District Court', 'Family Court', 'Consumer Forum', 'Tribunal', 'Sessions Court'];
const LANGUAGES = ['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Bengali', 'Gujarati', 'Punjabi', 'Urdu'];

/** The usual choices, and any other the website has saved, so it can be seen and removed. */
const options = (usual: string[], chosen: string[]) =>
  [...new Set([...usual, ...chosen])].map((label) => ({ key: label, label }));

export function EditProfileScreen() {
  return (
    <SettingsEditor title="Public profile" toDraft={profileDraft} check={checkProfile}>
      {({ draft, set, errors }) => (
        <>
          <TextField label="First name" value={draft.firstName} onChangeText={(firstName) => set({ firstName })} autoCapitalize="words" autoComplete="name" error={errors.firstName} />
          <TextField label="Last name" value={draft.lastName} onChangeText={(lastName) => set({ lastName })} autoCapitalize="words" error={errors.lastName} />
          <TextField label="Firm or chamber" value={draft.firmName} onChangeText={(firmName) => set({ firmName })} autoCapitalize="words" error={errors.firmName} />
          <TextField
            label="About your practice"
            value={draft.bio}
            onChangeText={(bio) => set({ bio })}
            multiline
            autoCapitalize="sentences"
            error={errors.bio}
            hint={`${draft.bio.trim().length} of 500 characters. State facts only: the Bar Council does not allow advertising.`}
          />
          <TextField label="LinkedIn" value={draft.linkedinUrl} onChangeText={(linkedinUrl) => set({ linkedinUrl })} keyboardType="url" placeholder="https://" error={errors.linkedinUrl} />
          <ChipGroup
            label="Courts you practise in"
            options={options(COURTS, draft.courtsPracticed)}
            selected={draft.courtsPracticed}
            onToggle={(court) => set({ courtsPracticed: toggleItem(draft.courtsPracticed, court) })}
          />
          <ChipGroup
            label="Languages"
            options={options(LANGUAGES, draft.languages)}
            selected={draft.languages}
            onToggle={(language) => set({ languages: toggleItem(draft.languages, language) })}
          />
        </>
      )}
    </SettingsEditor>
  );
}
