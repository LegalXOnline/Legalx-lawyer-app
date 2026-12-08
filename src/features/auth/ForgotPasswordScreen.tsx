import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@shared/components/primitives/Button';
import { TextField } from '@shared/components/form/TextField';
import {
  emailError,
  passwordError,
  requestPasswordReset,
  resetOtpError,
  resetPassword,
} from '@services/auth.service';
import { LX, Spacing, Typography } from '@theme';

/** Two steps: ask for the code, then set a new password with the code. */
export function ForgotPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleRequest() {
    const err = emailError(email);
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      // Always advances — whether or not the address exists is the server's to
      // keep, not something the UI should reveal.
      setStep('reset');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the code. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    const err = resetOtpError(otp) ?? passwordError(password);
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resetPassword(email, otp, password);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reset the password. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xxl, paddingBottom: insets.bottom + Spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.heading}>Reset password</Text>

        {done ? (
          <>
            <Text style={styles.sub}>Your password has been reset. You can sign in now.</Text>
            <View style={styles.form}>
              <Button label="Back to sign in" onPress={() => router.replace('/(auth)/login')} full />
            </View>
          </>
        ) : step === 'request' ? (
          <>
            <Text style={styles.sub}>Enter your email and we&apos;ll send a reset code.</Text>
            <View style={styles.form}>
              <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Button label="Send reset code" onPress={handleRequest} loading={busy} full />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.sub}>Enter the code sent to {email} and choose a new password.</Text>
            <View style={styles.form}>
              <TextField label="Reset code" value={otp} onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 10))} placeholder="Code from your email" keyboardType="number-pad" />
              <TextField label="New password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure autoComplete="password" />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Button label="Set new password" onPress={handleReset} loading={busy} full />
            </View>
          </>
        )}

        <View style={styles.footer}>
          <Pressable onPress={() => router.replace('/(auth)/login')} hitSlop={8}>
            <Text style={styles.link}>Back to sign in</Text>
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
  error: { ...Typography.bodySmall, color: LX.danger },
  footer: { alignItems: 'center', marginTop: Spacing.xxxl },
  link: { ...Typography.label, color: LX.goldText },
});
