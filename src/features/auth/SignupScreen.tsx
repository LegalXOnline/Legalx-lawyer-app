import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { TextLink } from '@shared/components/primitives/TextLink';
import { TextField } from '@shared/components/form/TextField';
import { emailError, nameError, passwordError, requestSignupOtp } from '@services/auth.service';
import { AuthStep } from './AuthStep';
import { setPendingSignup } from './signupDraft';
import { LX, Spacing, Typography } from '@theme';

/**
 * Advocate signup — the same backend flow as the client app and the website:
 * validate, request a 6-digit email OTP, then verify on the next screen. The
 * role is fixed to `lawyer` here; verification of credentials happens after,
 * on the website (see docs/PWA_PARITY.md §7).
 */
export function SignupScreen() {
  const router = useRouter();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleContinue() {
    const err =
      nameError(firstName, 'first name') ??
      nameError(lastName, 'last name') ??
      emailError(email) ??
      passwordError(password);
    if (err) {
      setError(err);
      return;
    }

    const draft = {
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: email.trim().toLowerCase(),
      password,
      role: 'lawyer' as const,
    };

    setSubmitting(true);
    setError(null);
    try {
      await requestSignupOtp(draft);
      setPendingSignup(draft);
      router.push('/(auth)/otp');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start signup. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthStep
      title="Create your account"
      subtitle="For advocates joining LegalX."
      action="Send verification code"
      onAction={() => void handleContinue()}
      busy={submitting}
      error={error}
    >
      <TextField label="First name" value={firstName} onChangeText={setFirstName} autoCapitalize="words" autoComplete="name" />
      <TextField label="Last name" value={lastName} onChangeText={setLastName} autoCapitalize="words" autoComplete="name" />
      <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" />
      <TextField
        label="Password"
        hint="8 or more characters, with a capital letter and a number."
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="password"
      />
      <View style={styles.other}>
        <Text style={styles.text}>Already have an account?</Text>
        <TextLink label="Sign in" onPress={() => router.replace('/(auth)/login')} />
      </View>
    </AuthStep>
  );
}

const styles = StyleSheet.create({
  other: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Spacing.sm },
  text: { ...Typography.bodyMedium, color: LX.inkMuted },
});
