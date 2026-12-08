import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@shared/components/primitives/Button';
import { TextField } from '@shared/components/form/TextField';
import { useAuth } from '@providers/AuthProvider';
import { emailError } from '@services/auth.service';
import { LX, Spacing, Typography } from '@theme';

export function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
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
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 48, paddingBottom: insets.bottom + Spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brandWrap}>
          <Text style={styles.brand}>LegalX</Text>
          <Text style={styles.brandSub}>for Advocates</Text>
        </View>

        <Text style={styles.heading}>Sign in</Text>
        <Text style={styles.sub}>Welcome back, advocate.</Text>

        <View style={styles.form}>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoComplete="email"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            placeholder="Your password"
            secure
            autoComplete="password"
            onSubmitEditing={handleSignIn}
          />

          <Pressable onPress={() => router.push('/(auth)/forgot-password')} hitSlop={8} style={styles.forgot}>
            <Text style={styles.link}>Forgot password?</Text>
          </Pressable>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button label="Sign in" onPress={handleSignIn} loading={submitting} full />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>New to LegalX? </Text>
          <Pressable onPress={() => router.push('/(auth)/signup')} hitSlop={8}>
            <Text style={styles.link}>Create an advocate account</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: LX.bg },
  content: { paddingHorizontal: Spacing.xl, flexGrow: 1 },
  brandWrap: { alignItems: 'center', marginBottom: 40 },
  brand: { ...Typography.display, fontSize: 40, color: LX.goldText },
  brandSub: { ...Typography.body, color: LX.inkMuted, letterSpacing: 1, marginTop: 2 },
  heading: { ...Typography.h1, color: LX.ink },
  sub: { ...Typography.body, color: LX.inkMuted, marginTop: Spacing.xs },
  form: { marginTop: Spacing.xxl, gap: Spacing.lg },
  forgot: { alignSelf: 'flex-end' },
  link: { ...Typography.label, color: LX.goldText },
  error: { ...Typography.bodySmall, color: LX.danger },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: Spacing.xxxl, flexWrap: 'wrap' },
  footerText: { ...Typography.body, color: LX.inkMuted },
});
