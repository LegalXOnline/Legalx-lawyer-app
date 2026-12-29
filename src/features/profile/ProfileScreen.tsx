import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { pickFile } from '@features/room/pickFile';
import { useAuth } from '@providers/AuthProvider';
import { useLawyer } from '@providers/LawyerProvider';
import { useLock } from '@providers/LockProvider';
import { apiBaseUrl } from '@services/api';
import { updateLawyerSettings, uploadLawyerDoc } from '@services/lawyer.service';
import { Notice } from '@shared/components/feedback/Notice';
import { Screen } from '@shared/components/layout/Screen';
import { Section } from '@shared/components/layout/Section';
import { Button } from '@shared/components/primitives/Button';
import { LinkRow } from '@shared/components/primitives/LinkRow';
import { SwitchRow } from '@shared/components/primitives/SwitchRow';
import { useAction } from '@shared/hooks/useAction';
import { toast } from '@shared/toast';
import { LX, Layout, Radii, Spacing, Typography } from '@theme';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const SUPPORT = 'https://legalxonline.com/contact';

export function ProfileScreen() {
  const router = useRouter();
  const { signOut } = useAuth();
  const lock = useLock();
  const locking = useAction();

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'You will not get calls or messages on this phone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);

  return (
    <Screen title="Profile">
      <Identity />
      <View>
        <LinkRow icon="profile" title="Public profile" detail="Name, practice, courts and languages" onPress={() => router.push('/settings/profile')} />
        <LinkRow icon="chat" title="Consultations" detail="Chat, voice and video, and your rates" onPress={() => router.push('/settings/consultations')} />
        <LinkRow icon="document" title="Document services" detail="What you offer, and your prices" onPress={() => router.push('/services')} />
      </View>
      <Section title="Payments">
        <View>
          <LinkRow icon="bank" title="Bank account" detail="Where your payouts go" onPress={() => router.push('/settings/bank')} />
          <LinkRow icon="earnings" title="Tax details" detail="PAN, GST and UPI" onPress={() => router.push('/settings/tax')} />
        </View>
      </Section>
      <Section title="This phone">
        {locking.error ? <Notice text={locking.error} /> : null}
        <SwitchRow
          label="App lock"
          detail={lock.available ? 'Ask for your fingerprint, face or PIN' : 'Set up a fingerprint or face on this phone first'}
          value={lock.enabled}
          onToggle={() => void locking.run(() => lock.setEnabled(!lock.enabled))}
          disabled={!lock.available || locking.busy}
        />
        <LinkRow icon="bell" title="Notifications" detail="Sounds and permission" onPress={() => void Linking.openSettings()} />
        <LinkRow icon="alert" title="Help" detail="Contact LegalX" onPress={() => void Linking.openURL(SUPPORT)} />
      </Section>
      <Button label="Sign out" variant="danger" onPress={confirmSignOut} full />
      <Text style={styles.version}>Version {Constants.expoConfig?.version}</Text>
    </Screen>
  );
}

function Identity() {
  const { user } = useAuth();
  const { me, verified, refresh } = useLawyer();
  const saving = useAction();
  // Shown at once: the server's own copy may be cached for half an hour.
  const [picked, setPicked] = useState<string | null>(null);

  const change = () =>
    void saving.run(async () => {
      const file = await pickFile({ types: ['image/jpeg', 'image/png'], maxBytes: MAX_PHOTO_BYTES });
      if (!file) return;
      const { path } = await uploadLawyerDoc(file.file, 'profile_photo');
      await updateLawyerSettings({ profilePhotoUrl: path });
      setPicked(file.file.uri);
      toast('Photo saved');
      void refresh();
    });

  const avatar = me?.profile?.avatarUrl;
  const photo = picked ?? (avatar ? (/^https:/.test(avatar) ? avatar : `${apiBaseUrl()}${avatar}`) : null);
  const name = me?.profile?.name || `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim();
  return (
    <>
      {saving.error ? <Notice text={saving.error} /> : null}
      <View style={styles.identity}>
        <Pressable
          onPress={change}
          disabled={saving.busy}
          style={({ pressed }) => [styles.photo, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel={photo ? 'Change your photo' : 'Add a photo'}
          accessibilityHint="JPG or PNG, up to 5 MB. Clients see it."
        >
          {photo ? (
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory" />
          ) : (
            <Text style={styles.initials} maxFontSizeMultiplier={1.3}>{me?.profile?.initials || 'LX'}</Text>
          )}
          {saving.busy ? (
            <View style={styles.photoBusy}>
              <ActivityIndicator color={LX.gold} />
            </View>
          ) : null}
        </Pressable>
        <View style={styles.who}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.line}>{user?.email}</Text>
          {me ? (
            <Text style={styles.line}>
              {verified ? ['Verified', me.profile?.barNumber].filter(Boolean).join(' • ') : 'Not verified yet'}
            </Text>
          ) : null}
          <Pressable onPress={change} disabled={saving.busy} style={styles.link} accessibilityElementsHidden importantForAccessibility="no">
            <Text style={styles.linkText}>{saving.busy ? 'Saving…' : photo ? 'Change photo' : 'Add a photo'}</Text>
          </Pressable>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg },
  photo: {
    width: 88,
    height: 88,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    backgroundColor: LX.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBusy: { ...StyleSheet.absoluteFill, backgroundColor: LX.scrim, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  initials: { ...Typography.display, color: LX.goldText },
  who: { flex: 1, gap: 2 },
  name: { ...Typography.h1, color: LX.ink },
  line: { ...Typography.bodyMedium, color: LX.inkMuted },
  link: { minHeight: Layout.minTapTarget, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { ...Typography.label, color: LX.goldText },
  version: { ...Typography.bodyMedium, color: LX.inkMuted, textAlign: 'center' },
});
