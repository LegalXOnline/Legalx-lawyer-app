import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CallControl } from '@features/calls/CallStage';
import { useIncoming } from '@providers/IncomingProvider';
import { useLock } from '@providers/LockProvider';
import type { IncomingCall as Call } from '@services/consultations.service';
import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { useNow } from '@shared/hooks/useResource';
import { LX, Radii, Spacing, Typography } from '@theme';

import { isChatRunning } from './answer';
import { ringMoney, typeName } from './consultLogic';

const ICON: Record<string, IconName> = { chat: 'chat', voice: 'phone', video: 'video' };

/** A new consultation, over whatever the lawyer was doing. */
export function IncomingCall() {
  const { call, endsAt, accept, decline } = useIncoming();
  const { locked } = useLock();
  // Never above the lock: the cover itself says that someone is calling.
  if (!call || endsAt === null || locked) return null;
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => {}}>
      <Ringing call={call} endsAt={endsAt} onAccept={accept} onDecline={decline} />
    </Modal>
  );
}

function Ringing({ call, endsAt, onAccept, onDecline }: { call: Call; endsAt: number; onAccept: () => void; onDecline: () => void }) {
  const insets = useSafeAreaInsets();
  const left = Math.max(0, Math.ceil((endsAt - useNow(500)) / 1000));
  const money = ringMoney(call);
  const kind = typeName(call.type);
  const [chatOpen] = useState(isChatRunning);
  return (
    <View style={[styles.stage, { paddingTop: insets.top + Spacing.xxxl, paddingBottom: insets.bottom + Spacing.xxxl }]}>
      <View style={styles.centre}>
        <View style={styles.badge}>
          <Icon name={ICON[call.type] ?? 'chat'} size={44} color={LX.goldText} />
        </View>
        <Text style={styles.title} accessibilityRole="header" accessibilityLiveRegion="assertive">
          {`Incoming ${kind.toLowerCase()}`}
        </Text>
        {money.rate ? <Text style={styles.rate}>{money.rate}</Text> : null}
        <Text style={styles.note}>{money.note}</Text>
        {chatOpen ? <Text style={styles.warn}>Your open chat keeps running if you accept.</Text> : null}
        <Text style={styles.count} importantForAccessibility="no">{`${left} sec to answer`}</Text>
      </View>
      <View style={styles.actions}>
        <CallControl icon="close" label="Decline" danger onPress={onDecline} />
        <CallControl icon="check" label="Accept" accept onPress={onAccept} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, backgroundColor: LX.stage },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, paddingHorizontal: Spacing.xl },
  badge: {
    width: 104,
    height: 104,
    borderRadius: Radii.pill,
    backgroundColor: LX.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  title: { ...Typography.display, color: LX.onStage, textAlign: 'center' },
  rate: { ...Typography.h1, color: LX.goldText, textAlign: 'center' },
  note: { ...Typography.bodyMedium, color: LX.onStageMuted, textAlign: 'center', maxWidth: 320 },
  warn: { ...Typography.bodyMedium, color: LX.warning, textAlign: 'center', maxWidth: 320 },
  count: { ...Typography.bodyMedium, color: LX.onStageMuted, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', justifyContent: 'space-evenly' },
});
