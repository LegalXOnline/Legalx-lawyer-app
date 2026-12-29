import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { Alert, StyleSheet, Text, View } from 'react-native';

import { startRinging, stopRinging } from '@modules/call-service';
import { CallStage } from '@features/calls/CallStage';
import { createCallEngine } from '@features/calls/callEngine';
import type { CallEngine } from '@features/calls/callEngine';
import { endCall, getCall, getCallToken } from '@services/orderRoom.service';
import { LoadFailure } from '@shared/components/feedback/LoadFailure';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { Notice } from '@shared/components/feedback/Notice';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { useAction } from '@shared/hooks/useAction';
import { useBackGuard } from '@shared/hooks/useBackGuard';
import { useFocusPoll } from '@shared/hooks/useFocusPoll';
import { useResource } from '@shared/hooks/useResource';
import { createResource } from '@shared/resource';
import { LX, Spacing, Typography } from '@theme';

import { OrderRoute } from './OrderRoute';
import type { OrderRouteProps } from './OrderRoute';
import { createCallSession } from './callSession';
import type { CallEnd, CallSession, CallSnapshot } from './callSession';
import { clock } from './roomForms';

export function CallScreen() {
  return <OrderRoute title="Voice call">{(p) => <Call key={p.orderId} {...p} />}</OrderRoute>;
}

interface Live {
  session: CallSession;
  engine: CallEngine;
}

function Call({ orderId, onBack }: OrderRouteProps) {
  const [live, setLive] = useState<Live | null>(null);

  const start = () => {
    const engine = createCallEngine();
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

/** The server gives a ring on an order a minute. */
const RING_SECONDS = 62;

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
      startRinging(RING_SECONDS);
      return stopRinging;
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
    <Screen
      title="Voice call"
      onBack={onBack}
      footer={
        <>
          {call || free > 0 ? (
            <Button label={incoming ? 'Answer' : call ? 'Join the call' : 'Call now'} onPress={onStart} disabled={declining.busy} full />
          ) : null}
          {call ? (
            <Button label={incoming ? 'Decline' : 'End it'} variant="danger" onPress={decline} loading={declining.busy} full />
          ) : null}
        </>
      }
    >
      {error ? <Notice text={error.message} tone="warning" /> : null}
      {declining.error ? <Notice text={declining.error} /> : null}
      <View style={styles.block}>
        <Text style={styles.heading}>
          {incoming ? 'Your client is calling' : call ? 'This call is still open' : free > 0 ? 'Call your client' : 'The free minutes are used'}
        </Text>
        <Text style={styles.body}>
          {free > 0
            ? `${clock(free)} of free calling left on this order. The clock runs only while you are both on the call, and the call ends when it reaches zero.`
            : 'This order has no calling time left. You can still write in the chat.'}
        </Text>
      </View>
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
      <Screen
        title="Voice call"
        onBack={onBack}
        footer={
          <>
            <Button label="Done" onPress={onBack} full />
            {view.end === 'limit' || view.end === 'closed' ? null : (
              <Button label="Call options" variant="secondary" onPress={onClose} full />
            )}
          </>
        }
      >
        <View style={styles.block}>
          <Text style={styles.heading}>{ENDED[view.end ?? 'ended']}</Text>
          {view.message ? <Text style={styles.body}>{view.message}</Text> : null}
        </View>
      </Screen>
    );
  }

  const left = view.remainingSeconds;
  const low = view.phase === 'active' && left !== null && left <= 60;
  return (
    <CallStage
      name="Client"
      status={statusLine(view)}
      time={left === null ? null : `${clock(left)} free left`}
      low={low}
      note={low ? 'The call ends when the free time runs out.' : null}
      controls={[
        {
          icon: muted ? 'mic-off' : 'mic',
          label: muted ? 'Unmute' : 'Mute',
          active: muted,
          onPress: () => {
            engine.setMuted(!muted);
            setMuted(!muted);
          },
        },
        {
          icon: 'speaker',
          label: speaker ? 'Speaker off' : 'Speaker',
          active: speaker,
          onPress: () => {
            engine.setSpeaker(!speaker);
            setSpeaker(!speaker);
          },
        },
        { icon: 'phone-off', label: 'End', danger: true, onPress: session.hangUp },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  heading: { ...Typography.h1, color: LX.ink },
  body: { ...Typography.body, color: LX.inkMuted },
  block: { gap: Spacing.sm, paddingVertical: Spacing.md },
});
