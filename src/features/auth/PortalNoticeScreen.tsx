import { StyleSheet, Text } from 'react-native';

import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { useAuth } from '@providers/AuthProvider';
import { LX, Typography } from '@theme';

/**
 * Shown to anyone who signs in but is not a lawyer. This app is lawyers only;
 * clients and admins have their own surfaces, so we point them there rather
 * than showing a dashboard that isn't theirs (mirror of android-ios's notice).
 */
export function PortalNoticeScreen({ role }: { role: 'client' | 'admin' }) {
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
    <Screen title={copy.title} footer={<Button label="Sign out" onPress={() => void signOut()} full />}>
      <Text style={styles.body}>{copy.body}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...Typography.body, color: LX.inkMuted },
});
