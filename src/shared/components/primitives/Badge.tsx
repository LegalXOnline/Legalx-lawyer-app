import { StyleSheet, Text, View } from 'react-native';

import { LX, Radii, Spacing, Typography } from '@theme';

export type BadgeTone = 'gold' | 'success' | 'danger' | 'warning' | 'info' | 'neutral';

const TONES: Record<BadgeTone, { bg: string; fg: string }> = {
  gold: { bg: LX.goldSoft, fg: LX.onGoldSoft },
  success: { bg: LX.successSoft, fg: LX.onSuccessSoft },
  danger: { bg: LX.dangerSoft, fg: LX.onDangerSoft },
  warning: { bg: LX.warningSoft, fg: LX.onWarningSoft },
  info: { bg: LX.infoSoft, fg: LX.onInfoSoft },
  neutral: { bg: 'rgba(255,255,255,0.08)', fg: LX.inkMuted },
};

/** A small status/type chip. */
export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const t = TONES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]}>
      <Text style={[styles.text, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radii.badge,
    alignSelf: 'flex-start',
  },
  text: { ...Typography.labelSmall, fontWeight: '700', textTransform: 'capitalize' },
});
