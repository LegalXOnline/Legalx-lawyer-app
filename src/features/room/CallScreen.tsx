import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, Vibration, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { endCall, getCall, getCallToken } from '@services/orderRoom.service';
import { LoadFailure } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { Card } from '@shared/components/primitives/Card';
import { Icon } from '@shared/components/primitives/Icon';
import type { IconName } from '@shared/components/primitives/Icon';
import { useAction } from '@shared/hooks/useAction';
import { useBackGuard } from '@shared/hooks/useBackGuard';
import { useFocusPoll } from '@shared/hooks/useFocusPoll';
import { useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { LX, Radii, Spacing, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { createCallSession } from './callSession';
import type { CallEnd, CallSession, CallSnapshot } from './callSession';
import { clock } from './roomForms';
import { createVoiceEngine } from './voiceEngine';
import type { OrderVoiceEngine } from './voiceEngine';

export function CallScreen() {
  return <OrderRoute title="Voice call">{(p) => <Call key={p.orderId} {...p} />}</OrderRoute>;
}

interface Live {
  session: CallSession;
  engine: OrderVoiceEngine;
}

function Call({ orderId, onBack }: OrderRouteProps) {
  const [live, setLive] = useState<Live | null>(null);

  const start = () => {
    const engine = createVoiceEngine();
    const session = createCallSession({
      token: (callId) => getCallToken(orderId, callId),
      state: () => getCall(orderId),
      end: (callId) => endCall(orderId, callId),
      engine,
      now: Date.now,
    });
    setLive({ session, engine });
    void session.start();
  };

  return live ? (
    <InCall live={live} onClose={() => setLive(null)} onBack={onBack} />
  ) : (
    <Lobby orderId={orderId} onStart={start} onBack={onBack} />
  );
}

const lobbyDelay = (failures: number) => (failures === 0 ? 3_000 : Math.min(40_000, 5_000 * 2 ** failures));

/** Before a call: ring, answer or decline. */
function Lobby({ orderId, onStart, onBack }: { orderId: string; onStart: () => void; onBack: () => void }) {
  const state = useMemo(() => createResource(() => getCall(orderId)), [orderId]);
  const { data, error } = useResource(state);
  const declining = useAction();
  const read = useCallback(async () => {
    await state.load();
    return state.getSnapshot().error === null;
  }, [state]);
  useFocusPoll(read, lobbyDelay);

  const call = data?.call ?? null;
  const incoming = call?.status === 'ringing' && !call.startedByMe;

  useFocusEffect(
    useCallback(() => {
      if (!incoming) return;
      Vibration.vibrate([0, 800, 1200], true);
      return () => Vibration.cancel();
    }, [incoming]),
  );

  if (!data) {
    return (
      <Screen title="Voice call" onBack={onBack}>
        {error ? <LoadFailure error={error} what="the call" onRetry={() => void read()} /> : <LoadingIndicator />}
      </Screen>
    );
  }

  const decline = () =>
    void declining.run(async () => {
      if (call) await endCall(orderId, call.id);
      await state.load();
      onBack();
    });

  const free = data.remainingSeconds;
  return (
    <Screen title="Voice call" onBack={onBack}>
      {error ? <Notice text={error.message} tone="warning" /> : null}
      {declining.error ? <Notice text={declining.error} /> : null}
      <Card>
        <Text style={styles.heading}>
          {incoming ? 'Your client is calling' : call ? 'This call is still open' : free > 0 ? 'Call your client' : 'The free minutes are used'}
        </Text>
        <Text style={styles.body}>
          {free > 0
            ? `${clock(free)} of free calling left on this order. The clock runs only while you are both on the call, and the call ends when it reaches zero.`
            : 'This order has no calling time left. You can still write in the chat.'}
        </Text>
        <View style={styles.actions}>
          {call || free > 0 ? (
            <Button label={incoming ? 'Answer' : call ? 'Join the call' : 'Call now'} onPress={onStart} disabled={declining.busy} full />
          ) : null}
          {call ? (
            <Button label={incoming ? 'Decline' : 'End it'} variant="danger" onPress={decline} loading={declining.busy} full />
          ) : null}
        </View>
      </Card>
    </Screen>
  );
}

const ENDED: Record<CallEnd, string> = {
  'hung-up': 'You ended the call.',
  ended: 'The call has ended.',
  'no-answer': 'The client did not answer.',
  limit: 'The free minutes for this order are used, so the call has ended.',
  closed: 'The call has ended.',
  error: 'The call could not continue.',
};

function statusLine(view: CallSnapshot): string {
  if (view.phase === 'ringing') return 'Ringing…';
  if (view.phase !== 'active') return 'Connecting…';
  return view.waitingForOther ? 'Waiting for the client to reconnect…' : 'Connected';
}

function InCall({ live, onClose, onBack }: { live: Live; onClose: () => void; onBack: () => void }) {
  const { session, engine } = live;
  const insets = useSafeAreaInsets();
  const view = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);

  useEffect(() => {
    const timer = setInterval(session.tick, 1000);
    return () => {
      clearInterval(timer);
      // Leaving the screen by any route ends the call.
      session.hangUp();
    };
  }, [session]);

  const running = view.phase !== 'ended';
  const confirmLeave = useCallback(() => {
    Alert.alert('End the call?', 'Leaving this screen ends the call.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'End call', style: 'destructive', onPress: session.hangUp },
    ]);
  }, [session]);
  useBackGuard(running, confirmLeave);

  if (view.phase === 'ended') {
    return (
      <Screen title="Voice call" onBack={onBack}>
        <Card>
          <Text style={styles.heading}>{ENDED[view.end ?? 'ended']}</Text>
          {view.message ? <Text style={styles.body}>{view.message}</Text> : null}
          <View style={styles.actions}>
            <Button label="Back" onPress={onBack} full />
            {view.end === 'limit' || view.end === 'closed' ? null : (
              <Button label="Call options" variant="secondary" onPress={onClose} full />
            )}
          </View>
        </Card>
      </Screen>
    );
  }

  const left = view.remainingSeconds;
  const low = view.phase === 'active' && left !== null && left <= 60;
  return (
    <View style={[styles.stage, { paddingTop: insets.top, paddingBottom: insets.bottom + Spacing.xl }]}>
      <View style={styles.centre}>
        <View style={styles.avatar}>
          <Icon name="profile" size={44} color={LX.goldText} />
        </View>
        <Text style={styles.name}>Client</Text>
        <Text style={styles.status} accessibilityLiveRegion="polite">{statusLine(view)}</Text>
        {left === null ? (
          <ActivityIndicator color={LX.gold} />
        ) : (
          <Text style={[styles.clock, low && styles.clockLow]}>{clock(left)} free left</Text>
        )}
        {low ? <Text style={styles.status}>The call ends when the free time runs out.</Text> : null}
      </View>
      <View style={styles.controls}>
        <Control
          icon={muted ? 'mic-off' : 'mic'}
          label={muted ? 'Unmute' : 'Mute'}
          active={muted}
          onPress={() => {
            engine.setMuted(!muted);
            setMuted(!muted);
          }}
        />
        <Control icon="phone" label="End call" danger onPress={session.hangUp} />
        <Control
          icon="speaker"
          label={speaker ? 'Speaker off' : 'Speaker'}
          active={speaker}
          onPress={() => {
            engine.setSpeaker(!speaker);
            setSpeaker(!speaker);
          }}
        />
      </View>
    </View>
  );
}

function Control({
  icon,
  label,
  onPress,
  active,
  danger,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  active?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={styles.control} accessibilityRole="button" accessibilityLabel={label}>
      <View style={[styles.disc, active && styles.discActive, danger && styles.discDanger]}>
        <Icon name={icon} size={26} color={active ? LX.stage : LX.onStage} />
      </View>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.h2, color: LX.ink, marginBottom: Spacing.xs },
  body: { ...Typography.bodyMedium, color: LX.inkMuted },
  actions: { marginTop: Spacing.lg, gap: Spacing.sm },
  stage: { flex: 1, backgroundColor: LX.stage },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, paddingHorizontal: Spacing.xl },
  avatar: {
    width: 104,
    height: 104,
    borderRadius: Radii.pill,
    backgroundColor: LX.goldSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { ...Typography.display, color: LX.onStage },
  status: { ...Typography.bodyMedium, color: LX.onStageMuted, textAlign: 'center' },
  clock: { ...Typography.h1, color: LX.onStage, fontVariant: ['tabular-nums'] },
  clockLow: { color: LX.warning },
  controls: { flexDirection: 'row', justifyContent: 'space-evenly', paddingHorizontal: Spacing.lg },
  control: { alignItems: 'center', gap: Spacing.sm, minWidth: 84 },
  disc: {
    width: 64,
    height: 64,
    borderRadius: Radii.pill,
    backgroundColor: LX.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discActive: { backgroundColor: LX.onStage },
  discDanger: { backgroundColor: LX.dangerFill },
  controlLabel: { ...Typography.labelSmall, color: LX.onStageMuted },
});
