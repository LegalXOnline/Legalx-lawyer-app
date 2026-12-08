import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@shared/components/primitives/Button';
import { TextField } from '@shared/components/form/TextField';
import { emailError, nameError, passwordError, requestSignupOtp } from '@services/auth.service';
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
  const insets = useSafeAreaInsets();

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
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xxl, paddingBottom: insets.bottom + Spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.heading}>Create your account</Text>
        <Text style={styles.sub}>For advocates joining LegalX.</Text>

        <View style={styles.form}>
          <View style={styles.row}>
            <View style={styles.col}>
              <TextField label="First name" value={firstName} onChangeText={setFirstName} placeholder="First" autoCapitalize="words" autoComplete="name" />
            </View>
            <View style={styles.col}>
              <TextField label="Last name" value={lastName} onChangeText={setLastName} placeholder="Last" autoCapitalize="words" autoComplete="name" />
            </View>
          </View>
          <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" />
          <TextField label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure autoComplete="password" />
          <Text style={styles.hint}>Use 8+ characters with an uppercase letter and a number.</Text>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button label="Send verification code" onPress={handleContinue} loading={submitting} full />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account? </Text>
          <Pressable onPress={() => router.replace('/(auth)/login')} hitSlop={8}>
            <Text style={styles.link}>Sign in</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: LX.bg },
  content: { paddingHorizontal: Spacing.xl, flexGrow: 1 },
  heading: { ...Typography.h1, color: LX.ink },
  sub: { ...Typography.body, color: LX.inkMuted, marginTop: Spacing.xs },
  form: { marginTop: Spacing.xxl, gap: Spacing.lg },
  row: { flexDirection: 'row', gap: Spacing.md },
  col: { flex: 1 },
  hint: { ...Typography.bodySmall, color: LX.inkFaint, marginTop: -Spacing.sm },
  error: { ...Typography.bodySmall, color: LX.danger },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.xxxl },
  footerText: { ...Typography.body, color: LX.inkMuted },
  link: { ...Typography.label, color: LX.goldText },
});
