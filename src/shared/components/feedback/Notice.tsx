import { StyleSheet, Text, View } from 'react-native';

import { LX, Radii, Spacing, Typography } from '@theme';

const TONES = {
  danger: { bg: LX.dangerSoft, fg: LX.onDangerSoft },
  warning: { bg: LX.warningSoft, fg: LX.onWarningSoft },
  success: { bg: LX.successSoft, fg: LX.onSuccessSoft },
  info: { bg: LX.infoSoft, fg: LX.onInfoSoft },
};

/** A short message in the page: what went wrong, or what just happened. */
export function Notice({ text, tone = 'danger' }: { text: string; tone?: keyof typeof TONES }) {
  return (
    <View style={[styles.box, { backgroundColor: TONES[tone].bg }]} accessibilityRole="alert">
      <Text style={[styles.text, { color: TONES[tone].fg }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: Radii.sm, padding: Spacing.md },
  text: { ...Typography.bodyMedium },
});
