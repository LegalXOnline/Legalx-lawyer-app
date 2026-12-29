import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { IconButton } from '@shared/components/primitives/IconButton';
import { LX, Layout, Radii, Spacing, Typography } from '@theme';

/** The line a message is written on. */
export function Composer({
  onSend,
  onAttach,
  attaching,
  disabled,
}: {
  onSend: (text: string) => void;
  onAttach: () => void;
  attaching: boolean;
  disabled: boolean;
}) {
  const [draft, setDraft] = useState('');
  const empty = !draft.trim();

  const send = () => {
    if (empty) return;
    onSend(draft);
    setDraft('');
  };

  return (
    <View style={styles.bar}>
      <IconButton icon="paperclip" label="Attach a PDF, JPG or PNG" onPress={onAttach} disabled={attaching || disabled} />
      <TextInput
        value={draft}
        onChangeText={setDraft}
        placeholder="Write a message"
        placeholderTextColor={LX.inkFaint}
        style={styles.input}
        multiline
        maxLength={4000}
        accessibilityLabel="Message"
      />
      <IconButton icon="send" label="Send" onPress={send} disabled={empty || disabled} filled />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: LX.border,
  },
  input: {
    flex: 1,
    minHeight: Layout.minTapTarget,
    maxHeight: 130,
    ...Typography.body,
    color: LX.ink,
    backgroundColor: LX.surfaceSunken,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: LX.borderField,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
});
