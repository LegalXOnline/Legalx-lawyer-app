import { useState } from 'react';
import { useRouter } from 'expo-router';

import { TextField } from '@shared/components/form/TextField';
import {
  emailError,
  passwordError,
  requestPasswordReset,
  resetOtpError,
  resetPassword,
} from '@services/auth.service';

import { AuthStep } from './AuthStep';

/** Two steps: ask for the code, then set a new password with the code. */
export function ForgotPasswordScreen() {
  const router = useRouter();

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

  if (done) {
    return (
      <AuthStep
        title="Password changed"
        subtitle="You can sign in with it now."
        action="Back to sign in"
        onAction={() => router.replace('/(auth)/login')}
      />
    );
  }
  if (step === 'request') {
    return (
      <AuthStep
        title="Reset password"
        subtitle="We will email you a code."
        action="Send code"
        onAction={() => void handleRequest()}
        busy={busy}
        error={error}
      >
        <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" />
      </AuthStep>
    );
  }
  return (
    <AuthStep
      title="Choose a new password"
      subtitle={`Enter the code sent to ${email}.`}
      action="Set new password"
      onAction={() => void handleReset()}
      busy={busy}
      error={error}
    >
      <TextField label="Code from your email" value={otp} onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 10))} keyboardType="number-pad" />
      <TextField
        label="New password"
        hint="8 or more characters, with a capital letter and a number."
        value={password}
        onChangeText={setPassword}
        secure
        autoComplete="password"
      />
    </AuthStep>
  );
}
