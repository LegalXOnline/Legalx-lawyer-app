import { useKeepAwake } from 'expo-keep-awake';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { LX, Radii, Spacing, Typography } from '@theme';

export interface CallButton {
  icon: IconName;
  label: string;
  onPress: () => void;
  active?: boolean;
  danger?: boolean;
  /** Answering a ring. */
  accept?: boolean;
}

/** The dark stage of a running call: who, how long, and the buttons at the thumb. */
export function CallStage({
  name,
  status,
  time,
  low,
  note,
  video,
  controls,
}: {
  name: string;
  status: string;
  time: string | null;
  /** Little time is left. */
  low?: boolean;
  note?: string | null;
  /** The other side's picture. Without it the name is shown large. */
  video?: ReactNode;
  controls: CallButton[];
}) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.stage}>
      {video}
      <View style={[styles.head, video ? styles.headOverVideo : styles.headCentre, { paddingTop: insets.top + Spacing.lg }]}>
        {video ? null : (
          <View style={styles.avatar}>
            <Icon name="profile" size={44} color={LX.goldText} />
          </View>
        )}
        <Text style={video ? styles.nameSmall : styles.name} numberOfLines={2} accessibilityRole="header">{name}</Text>
        <Text style={styles.status} accessibilityLiveRegion="polite">{status}</Text>
        {time ? <Text style={[styles.time, low && styles.timeLow]}>{time}</Text> : null}
        {note ? <Text style={styles.status}>{note}</Text> : null}
      </View>
      <View style={[styles.controls, { paddingBottom: insets.bottom + Spacing.xl }]}>
        {controls.map((c) => (
          <CallControl key={c.icon} {...c} />
        ))}
      </View>
    </View>
  );
}

export function CallControl({ icon, label, onPress, active, danger, accept }: CallButton) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.control, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={[styles.disc, active && styles.discActive, danger && styles.discDanger, accept && styles.discAccept]}>
        <Icon name={icon} size={26} color={active ? LX.stage : LX.onStage} />
      </View>
      <Text style={styles.controlLabel} maxFontSizeMultiplier={1.4}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: LX.stage, justifyContent: 'space-between' },
  head: { alignItems: 'center', gap: Spacing.sm, paddingHorizontal: Spacing.xl },
  headCentre: { flex: 1, justifyContent: 'center' },
  headOverVideo: { backgroundColor: LX.scrim, paddingBottom: Spacing.md },
  avatar: {
    width: 104,
    height: 104,
    borderRadius: Radii.pill,
    backgroundColor: LX.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  name: { ...Typography.display, color: LX.onStage, textAlign: 'center' },
  nameSmall: { ...Typography.h2, color: LX.onStage, textAlign: 'center' },
  status: { ...Typography.bodyMedium, color: LX.onStageMuted, textAlign: 'center' },
  time: { ...Typography.h1, color: LX.onStage, fontVariant: ['tabular-nums'], textAlign: 'center' },
  timeLow: { color: LX.warning },
  controls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-evenly',
    paddingHorizontal: Spacing.sm,
    paddingTop: Spacing.lg,
    backgroundColor: LX.scrim,
  },
  control: { alignItems: 'center', gap: Spacing.sm, minWidth: 68 },
  pressed: { opacity: 0.7 },
  disc: {
    width: 60,
    height: 60,
    borderRadius: Radii.pill,
    backgroundColor: LX.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discActive: { backgroundColor: LX.onStage },
  discDanger: { backgroundColor: LX.dangerFill },
  discAccept: { backgroundColor: LX.successFill },
  controlLabel: { ...Typography.labelSmall, color: LX.onStageMuted },
});
