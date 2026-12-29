import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { LX, Spacing, Typography } from '@theme';

/** A titled group. Space and the title set it apart, so it needs no box. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Spacing.md },
  title: { ...Typography.h2, color: LX.ink },
  hint: { ...Typography.bodyMedium, color: LX.inkMuted, marginTop: 2 },
});
