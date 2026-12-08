import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { LX, Spacing, Typography } from '@theme';

export default function NotFound() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not found' }} />
      <View style={styles.root}>
        <Text style={styles.title}>This screen doesn&apos;t exist.</Text>
        <Link href="/(tabs)" style={styles.link}>
          Go to home
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: LX.bg, padding: Spacing.xl },
  title: { ...Typography.h2, color: LX.ink },
  link: { ...Typography.label, color: LX.goldText, marginTop: Spacing.lg },
});
