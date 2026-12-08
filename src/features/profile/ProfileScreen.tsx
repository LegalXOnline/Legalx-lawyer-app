import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@shared/components/layout/Screen';
import { Card } from '@shared/components/primitives/Card';
import { Button } from '@shared/components/primitives/Button';
import { Toggle } from '@shared/components/primitives/Toggle';
import { Icon } from '@shared/components/primitives/Icon';
import { TextField } from '@shared/components/form/TextField';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { useAuth } from '@providers/AuthProvider';
import { useLock } from '@providers/LockProvider';
import { getLawyerSettings, updateLawyerSettings } from '@services/lawyer.service';
import type { LawyerSettings } from '@services/lawyer.service';
import { LX, Radii, Spacing, Typography } from '@theme';

const COURTS = ['Supreme Court', 'High Court', 'District Court', 'Family Court', 'Consumer Forum', 'Tribunal', 'Sessions Court'];
const LANGUAGES = ['English', 'Hindi', 'Marathi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Bengali', 'Gujarati', 'Punjabi', 'Urdu'];
const FEE_FLOOR = 25;

function SectionTitle({ children }: { children: string }) {
  return <Text style={styles.sectionTitle}>{children}</Text>;
}

function ChipGroup({ options, selected, onToggle }: { options: string[]; selected: string[]; onToggle: (v: string) => void }) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const active = selected.includes(o);
        return (
          <Pressable key={o} onPress={() => onToggle(o)} style={[styles.chip, active && styles.chipActive]}>
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function SettingRow({ label, desc, value, onToggle, disabled }: { label: string; desc?: string; value: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.settingText}>
        <Text style={styles.settingLabel}>{label}</Text>
        {desc ? <Text style={styles.settingDesc}>{desc}</Text> : null}
      </View>
      <Toggle value={value} onToggle={onToggle} disabled={disabled} />
    </View>
  );
}

export function ProfileScreen() {
  const { user, signOut } = useAuth();
  const lock = useLock();

  const [form, setForm] = useState<Partial<LawyerSettings>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const s = await getLawyerSettings();
      if (cancelled) return;
      if (s) setForm(s);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const set = useCallback(<K extends keyof LawyerSettings>(key: K, val: LawyerSettings[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  }, []);

  const toggleArrayItem = useCallback((key: 'courtsPracticed' | 'languages' | 'consultationTypes', val: string) => {
    setForm((prev) => {
      const arr = (prev[key] as string[] | undefined) ?? [];
      const next = arr.includes(val) ? arr.filter((v) => v !== val) : [...arr, val];
      return { ...prev, [key]: next };
    });
  }, []);

  const feeInvalid = (k: 'feeChat' | 'feeVoice' | 'feeVideo') =>
    !!form.consultationEnabled && (form[k] ?? 0) < FEE_FLOOR;
  const ratesInvalid = feeInvalid('feeChat') || feeInvalid('feeVoice') || feeInvalid('feeVideo');

  async function handleSave() {
    if (ratesInvalid) {
      setError(`Every consultation rate must be at least ₹${FEE_FLOOR}/min.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateLawyerSettings(form);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  function confirmSignOut() {
    Alert.alert('Sign out?', 'You will need to sign in again to use the app.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  async function handleBiometric() {
    try {
      await lock.setEnabled(!lock.enabled);
    } catch {
      Alert.alert('Could not change the lock', 'Please try again.');
    }
  }

  if (loading) {
    return (
      <Screen title="Profile">
        <LoadingIndicator />
      </Screen>
    );
  }

  const numeric = (t: string) => {
    const n = parseInt(t.replace(/\D/g, ''), 10);
    return Number.isNaN(n) ? 0 : n;
  };

  return (
    <Screen
      title="Profile"
      subtitle={user?.email ?? undefined}
      headerRight={<Button label={saved ? 'Saved' : 'Save'} onPress={handleSave} loading={saving} />}
    >
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {/* Professional profile */}
      <Card>
        <SectionTitle>Professional profile</SectionTitle>
        <View style={styles.fields}>
          <View style={styles.row}>
            <View style={styles.col}>
              <TextField label="First name" value={form.firstName ?? ''} onChangeText={(t) => set('firstName', t)} autoCapitalize="words" />
            </View>
            <View style={styles.col}>
              <TextField label="Last name" value={form.lastName ?? ''} onChangeText={(t) => set('lastName', t)} autoCapitalize="words" />
            </View>
          </View>
          <TextField label="Firm name" value={form.firmName ?? ''} onChangeText={(t) => set('firmName', t)} autoCapitalize="words" placeholder="Your firm or chamber" />
          <TextField label="LinkedIn" value={form.linkedinUrl ?? ''} onChangeText={(t) => set('linkedinUrl', t)} placeholder="https://linkedin.com/in/…" />
          <TextField label="Bio" value={form.bio ?? ''} onChangeText={(t) => set('bio', t)} placeholder="Describe your practice in 100–150 words." multiline maxLength={500} autoCapitalize="sentences" />

          <Text style={styles.subLabel}>Practicing courts</Text>
          <ChipGroup options={COURTS} selected={form.courtsPracticed ?? []} onToggle={(v) => toggleArrayItem('courtsPracticed', v)} />

          <Text style={styles.subLabel}>Languages</Text>
          <ChipGroup options={LANGUAGES} selected={form.languages ?? []} onToggle={(v) => toggleArrayItem('languages', v)} />
        </View>
      </Card>

      {/* Services */}
      <Card>
        <SectionTitle>Services</SectionTitle>
        <SettingRow label="Document drafting" desc="Clients can request custom documents" value={!!form.draftingEnabled} onToggle={() => set('draftingEnabled', !form.draftingEnabled)} />
        <SettingRow label="Document verification" desc="Review & certify client documents" value={!!form.verificationEnabled} onToggle={() => set('verificationEnabled', !form.verificationEnabled)} />
        <SettingRow label="Consultations" desc="Chat, voice & video sessions" value={!!form.consultationEnabled} onToggle={() => set('consultationEnabled', !form.consultationEnabled)} />

        {form.consultationEnabled ? (
          <View style={styles.rates}>
            <Text style={styles.subLabel}>Consultation types</Text>
            <ChipGroup
              options={['chat', 'voice', 'video']}
              selected={form.consultationTypes ?? []}
              onToggle={(v) => toggleArrayItem('consultationTypes', v)}
            />
            <Text style={styles.subLabel}>Rates — ₹/min (minimum ₹{FEE_FLOOR})</Text>
            <View style={styles.row}>
              <View style={styles.col}>
                <TextField label="Chat" value={form.feeChat ? String(form.feeChat) : ''} onChangeText={(t) => set('feeChat', numeric(t))} keyboardType="number-pad" error={feeInvalid('feeChat') ? `Min ₹${FEE_FLOOR}` : null} />
              </View>
              <View style={styles.col}>
                <TextField label="Voice" value={form.feeVoice ? String(form.feeVoice) : ''} onChangeText={(t) => set('feeVoice', numeric(t))} keyboardType="number-pad" error={feeInvalid('feeVoice') ? `Min ₹${FEE_FLOOR}` : null} />
              </View>
              <View style={styles.col}>
                <TextField label="Video" value={form.feeVideo ? String(form.feeVideo) : ''} onChangeText={(t) => set('feeVideo', numeric(t))} keyboardType="number-pad" error={feeInvalid('feeVideo') ? `Min ₹${FEE_FLOOR}` : null} />
              </View>
            </View>
            <Text style={styles.hint}>Rates are confirmed by the server and appear on your public profile.</Text>
          </View>
        ) : null}
      </Card>

      {/* Payout & tax */}
      <Card>
        <SectionTitle>Payout & tax</SectionTitle>
        <View style={styles.fields}>
          <TextField label="Bank account holder" value={form.bankAccountName ?? ''} onChangeText={(t) => set('bankAccountName', t)} autoCapitalize="words" />
          <TextField label="Bank name" value={form.bankName ?? ''} onChangeText={() => {}} editable={false} placeholder="Set during verification" />
          <Text style={styles.hint}>Your account number is stored encrypted and changed via support, not here.</Text>
          <TextField label="IFSC" value={form.bankIfsc ?? ''} onChangeText={(t) => set('bankIfsc', t.toUpperCase())} autoCapitalize="characters" maxLength={11} />
          <TextField label="UPI ID (optional)" value={form.upiId ?? ''} onChangeText={(t) => set('upiId', t)} placeholder="yourname@upi" />
          <TextField label="GST number" value={form.gstNumber ?? ''} onChangeText={(t) => set('gstNumber', t.toUpperCase())} autoCapitalize="characters" maxLength={15} />
          <TextField label="PAN number" value={form.panNumber ?? ''} onChangeText={(t) => set('panNumber', t.toUpperCase())} autoCapitalize="characters" maxLength={10} placeholder="ABCDE1234F" />
          {!form.panNumber ? <Text style={styles.warnHint}>Add your PAN to be taxed at 10% instead of 20%.</Text> : null}
        </View>
      </Card>

      {/* App */}
      <Card>
        <SectionTitle>App</SectionTitle>
        <SettingRow
          label="Biometric app lock"
          desc={lock.available ? 'Require fingerprint / face to open the app' : 'No biometrics enrolled on this device'}
          value={lock.enabled}
          onToggle={handleBiometric}
          disabled={!lock.available}
        />
      </Card>

      <View style={styles.signOut}>
        <Button label="Sign out" variant="danger" icon={<Icon name="logout" size={18} color={LX.onDangerSoft} />} onPress={confirmSignOut} full />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  error: { ...Typography.bodySmall, color: LX.danger, backgroundColor: LX.dangerSoft, padding: Spacing.md, borderRadius: 10 },
  sectionTitle: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.md },
  fields: { gap: Spacing.md },
  row: { flexDirection: 'row', gap: Spacing.sm },
  col: { flex: 1 },
  subLabel: { ...Typography.labelSmall, color: LX.inkMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: Spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  chip: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radii.pill, borderWidth: 1, borderColor: LX.border, backgroundColor: LX.surfaceSunken },
  chipActive: { borderColor: LX.gold, backgroundColor: LX.goldSoft },
  chipText: { ...Typography.labelSmall, color: LX.inkMuted },
  chipTextActive: { color: LX.onGoldSoft, fontWeight: '700' },
  settingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md, borderTopWidth: 1, borderTopColor: LX.border },
  settingText: { flex: 1 },
  settingLabel: { ...Typography.body, color: LX.ink, fontWeight: '600' },
  settingDesc: { ...Typography.bodySmall, color: LX.inkMuted, marginTop: 2 },
  rates: { gap: Spacing.md, marginTop: Spacing.md, paddingTop: Spacing.md, borderTopWidth: 1, borderTopColor: LX.border },
  hint: { ...Typography.bodySmall, color: LX.inkFaint },
  warnHint: { ...Typography.bodySmall, color: LX.warning },
  signOut: { marginTop: Spacing.sm },
});
