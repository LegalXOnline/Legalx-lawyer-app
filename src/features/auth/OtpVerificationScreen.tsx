import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { TextLink } from '@shared/components/primitives/TextLink';
import { TextField } from '@shared/components/form/TextField';
import { useAuth } from '@providers/AuthProvider';
import { otpError, requestSignupOtp } from '@services/auth.service';
import { AuthStep } from './AuthStep';
import { getPendingSignup } from './signupDraft';
import { LX, Spacing, Typography } from '@theme';

export function OtpVerificationScreen() {
  const router = useRouter();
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
    <AuthStep
      title="Verify your email"
      subtitle={`Enter the 6-digit code sent to ${draft.email}.`}
      action="Verify and continue"
      onAction={() => void handleVerify()}
      busy={submitting}
      error={error}
    >
      <TextField
        label="Verification code"
        value={otp}
        onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        onSubmitEditing={() => void handleVerify()}
      />
      <View style={styles.resend}>
        <Text style={styles.text}>No code yet?</Text>
        <TextLink label={resending ? 'Sending…' : resent ? 'Code sent again' : 'Send it again'} onPress={() => void handleResend()} disabled={resending} />
      </View>
    </AuthStep>
  );
}

const styles = StyleSheet.create({
  resend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: Spacing.sm },
  text: { ...Typography.bodyMedium, color: LX.inkMuted },
});
