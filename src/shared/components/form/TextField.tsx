import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { KeyboardTypeOptions } from 'react-native';

import { LX, Radii, Spacing, Typography } from '@theme';

interface TextFieldProps {
  label?: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  error?: string | null;
  /** What to type, or what it is used for. Hidden while there is an error. */
  hint?: string;
  /** For account and tax numbers: kept out of autofill and the keyboard's memory. */
  sensitive?: boolean;
  secure?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoComplete?: 'email' | 'password' | 'name' | 'off';
  maxLength?: number;
  multiline?: boolean;
  editable?: boolean;
  onSubmitEditing?: () => void;
}

/** A single dark form field with label and inline error. */
export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  hint,
  sensitive,
  secure,
  keyboardType,
  autoCapitalize = 'none',
  autoComplete = 'off',
  maxLength,
  multiline,
  editable = true,
  onSubmitEditing,
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(!!secure);

  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.field,
          focused && styles.focused,
          !!error && styles.errored,
          !editable && styles.disabled,
          multiline && styles.multiline,
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={LX.inkFaint}
          secureTextEntry={hidden}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          maxLength={maxLength}
          multiline={multiline}
          editable={editable}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={onSubmitEditing}
          accessibilityLabel={label ?? placeholder}
          accessibilityHint={error ?? hint}
          autoCorrect={sensitive ? false : undefined}
          importantForAutofill={sensitive ? 'no' : 'auto'}
          style={styles.input}
        />
        {secure ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            style={styles.revealBox}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
          >
            <Text style={styles.reveal}>{hidden ? 'Show' : 'Hide'}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.xs },
  label: {
    ...Typography.bodyMedium,
    color: LX.inkMuted,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    minHeight: 56,
    paddingHorizontal: Spacing.md,
    backgroundColor: LX.surfaceSunken,
    borderRadius: Radii.input,
    borderWidth: 1,
    borderColor: LX.borderField,
  },
  multiline: { minHeight: 110, alignItems: 'flex-start', paddingVertical: Spacing.md },
  focused: { borderColor: LX.gold },
  errored: { borderColor: LX.danger },
  disabled: { opacity: 0.6 },
  input: { flex: 1, color: LX.ink, ...Typography.body, paddingVertical: Spacing.sm },
  revealBox: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  reveal: { ...Typography.label, color: LX.goldText },
  hint: { ...Typography.bodyMedium, color: LX.inkMuted },
  error: { ...Typography.bodyMedium, color: LX.danger },
});
