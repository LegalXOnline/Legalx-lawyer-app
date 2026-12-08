import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@shared/components/primitives/Button';
import { TextField } from '@shared/components/form/TextField';
import { useAuth } from '@providers/AuthProvider';
import { otpError, requestSignupOtp } from '@services/auth.service';
import { getPendingSignup } from './signupDraft';
import { LX, Spacing, Typography } from '@theme';

export function OtpVerificationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { completeSignup } = useAuth();
  const draft = getPendingSignup();

  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);

  // No draft means this screen was reached out of order (e.g. a reload) — the
  // password it needs is gone, so send them back to start signup again.
  useEffect(() => {
    if (!draft) router.replace('/(auth)/signup');
  }, [draft, router]);

  if (!draft) return null;

  async function handleVerify() {
    const err = otpError(otp);
    if (err) {
      setError(err);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await completeSignup(draft!, otp);
      // AuthGate takes over on success.
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That code did not work. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setResending(true);
    setError(null);
    try {
      await requestSignupOtp(draft!);
      setResent(true);
      setTimeout(() => setResent(false), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not resend the code.');
    } finally {
      setResending(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xxl, paddingBottom: insets.bottom + Spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.heading}>Verify your email</Text>
        <Text style={styles.sub}>Enter the 6-digit code we sent to {draft.email}.</Text>

        <View style={styles.form}>
          <TextField
            label="Verification code"
            value={otp}
            onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            keyboardType="number-pad"
            onSubmitEditing={handleVerify}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button label="Verify & continue" onPress={handleVerify} loading={submitting} full />

          <View style={styles.resend}>
            <Text style={styles.footerText}>Didn&apos;t get it? </Text>
            <Pressable onPress={handleResend} disabled={resending} hitSlop={8}>
              <Text style={styles.link}>{resending ? 'Sending…' : resent ? 'Code resent' : 'Resend code'}</Text>
            </Pressable>
          </View>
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
  resend: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.md },
  footerText: { ...Typography.body, color: LX.inkMuted },
  link: { ...Typography.label, color: LX.goldText },
});
