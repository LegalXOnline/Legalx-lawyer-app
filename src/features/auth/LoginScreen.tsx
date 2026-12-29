import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Notice } from '@shared/components/feedback/Notice';
import { TextField } from '@shared/components/form/TextField';
import { Button } from '@shared/components/primitives/Button';
import { TextLink } from '@shared/components/primitives/TextLink';
import { useKeyboardHeight } from '@shared/hooks/useKeyboardHeight';
import { useAuth } from '@providers/AuthProvider';
import { emailError } from '@services/auth.service';
import { LX, Spacing, Typography } from '@theme';

export function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const { signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSignIn() {
    const emailErr = emailError(email);
    const pwErr = password ? null : 'Enter your password';
    if (emailErr || pwErr) {
      setError(emailErr ?? pwErr);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signIn(email, password);
      // On success the AuthGate routes into the tabs; nothing to do here.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={[styles.root, { paddingBottom: keyboard || insets.bottom }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <Text style={styles.brand} accessibilityRole="header">LegalX</Text>
          <Text style={styles.sub}>for Advocates</Text>
        </View>

        <View style={styles.form}>
          <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" />
          <TextField label="Password" value={password} onChangeText={setPassword} secure autoComplete="password" onSubmitEditing={() => void handleSignIn()} />
          {error ? <Notice text={error} /> : null}
          <Button label="Sign in" onPress={() => void handleSignIn()} loading={submitting} full />
          <View style={styles.links}>
            <TextLink label="Forgot password?" onPress={() => router.push('/(auth)/forgot-password')} />
            <TextLink label="Create an account" onPress={() => router.push('/(auth)/signup')} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: LX.bg },
  // The name at the top, the form at the thumb.
  content: { flexGrow: 1, justifyContent: 'space-between', gap: Spacing.xxxl, paddingHorizontal: Spacing.xl, paddingBottom: Spacing.lg },
  brand: { ...Typography.hero, color: LX.goldText },
  sub: { ...Typography.body, color: LX.inkMuted },
  form: { gap: Spacing.lg },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: Spacing.lg },
});
