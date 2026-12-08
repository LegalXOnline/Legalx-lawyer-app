import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@shared/components/primitives/Button';
import { Icon } from '@shared/components/primitives/Icon';
import { useAuth } from '@providers/AuthProvider';
import { LX, Spacing, Typography } from '@theme';

/**
 * Shown to anyone who signs in but is not a lawyer. This app is lawyers only;
 * clients and admins have their own surfaces, so we point them there rather
 * than showing a dashboard that isn't theirs (mirror of android-ios's notice).
 */
export function PortalNoticeScreen({ role }: { role: 'client' | 'admin' }) {
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();

  const copy =
    role === 'admin'
      ? {
          title: 'Admins use the web console',
          body: 'This app is for advocates. Please manage LegalX from the admin panel on the website.',
        }
      : {
          title: 'This app is for advocates',
          body: 'You signed in with a client account. Please use the LegalX client app or the website to talk to a lawyer.',
        };

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.center}>
        <View style={styles.badge}>
          <Icon name="alert" size={30} color={LX.goldText} />
        </View>
        <Text style={styles.title}>{copy.title}</Text>
        <Text style={styles.body}>{copy.body}</Text>
        <View style={styles.action}>
          <Button label="Sign out" variant="secondary" onPress={() => void signOut()} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: LX.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.xxl },
  badge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: LX.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xl,
  },
  title: { ...Typography.h1, color: LX.ink, textAlign: 'center' },
  body: { ...Typography.body, color: LX.inkMuted, textAlign: 'center', marginTop: Spacing.md, maxWidth: 320 },
  action: { marginTop: Spacing.xxxl, alignSelf: 'stretch', paddingHorizontal: Spacing.xl },
});
