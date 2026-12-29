import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CallStage } from '@features/calls/CallStage';
import { VideoPicture } from '@features/calls/VideoPicture';
import { createCallEngine } from '@features/calls/callEngine';
import { clock } from '@features/room/roomForms';
import { endConsultation, getConsultToken, reportMediaConnected } from '@services/consultations.service';
import { Screen } from '@shared/components/layout/Screen';
import { Button } from '@shared/components/primitives/Button';
import { useBackGuard } from '@shared/hooks/useBackGuard';
import { LX, Radii, Spacing, Typography } from '@theme';

import { spokenLength } from './consultLogic';
import { LOW_SECONDS, createConsultSession } from './consultSession';
import type { ConsultEnd, ConsultSnapshot } from './consultSession';

const ENDED: Record<ConsultEnd, string> = {
  'hung-up': 'You ended the consultation',
  ended: 'The consultation has ended',
  'client-left': 'The client left',
  'out-of-time': 'The paid time is used up',
  closed: 'This consultation is closed',
};

function statusLine(view: ConsultSnapshot): string {
  if (view.phase === 'connecting') return 'Connecting…';
  if (view.outOfTime) return 'The paid time is used up. Waiting for the client to add more.';
  if (view.clientDropped) return 'Waiting for the client to reconnect…';
  if (view.phase === 'waiting') return 'Waiting for the client…';
  return 'Connected';
}

/** A voice or video consultation, from joining to its last screen. */
export function ConsultCall({ id, video, onBack }: { id: string; video: boolean; onBack: () => void }) {
  const [{ session, engine }] = useState(() => {
    const eng = createCallEngine({ video });
    return {
      engine: eng,
      session: createConsultSession({
        token: () => getConsultToken(id),
        mediaConnected: () => reportMediaConnected(id),
        end: (reason) => endConsultation(id, reason),
        engine: eng,
        now: Date.now,
      }),
    };
  });
  const view = useSyncExternalStore(session.subscribe, session.getSnapshot, session.getSnapshot);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(video);
  const [cameraOff, setCameraOff] = useState(false);

  useEffect(() => {
    void session.start();
    const timer = setInterval(session.tick, 1000);
    return () => {
      clearInterval(timer);
      // Leaving the screen by any route ends the consultation.
      void session.hangUp();
    };
  }, [session]);

  const confirmEnd = useCallback(() => {
    Alert.alert('End the consultation?', 'It ends for the client too, and cannot be opened again.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'End', style: 'destructive', onPress: () => void session.hangUp() },
    ]);
  }, [session]);
  useBackGuard(view.phase !== 'ended', confirmEnd);

  const title = video ? 'Video call' : 'Voice call';
  if (view.phase === 'ended') {
    return (
      <Screen title={title} onBack={onBack} footer={<Button label="Done" onPress={onBack} full />}>
        <View style={styles.block}>
          <Text style={styles.heading}>{ENDED[view.end ?? 'ended']}</Text>
          {view.finalSeconds ? <Text style={styles.body}>{`It lasted ${spokenLength(view.finalSeconds)}.`}</Text> : null}
          {view.message ? <Text style={styles.body}>{view.message}</Text> : null}
        </View>
      </Screen>
    );
  }

  if (view.phase === 'failed') {
    const toSettings = engine.needsSettings();
    return (
      <Screen
        title={title}
        onBack={confirmEnd}
        footer={
          <>
            <Button label="Try again" onPress={() => void session.start()} full />
            {toSettings ? <Button label="Open phone settings" variant="secondary" onPress={() => void Linking.openSettings()} full /> : null}
            <Button label="End consultation" variant="danger" onPress={confirmEnd} full />
          </>
        }
      >
        <View style={styles.block}>
          <Text style={styles.heading}>The call did not connect</Text>
          <Text style={styles.body}>{view.message}</Text>
        </View>
      </Screen>
    );
  }

  const left = view.remainingSeconds;
  const low = !view.outOfTime && left !== null && left <= LOW_SECONDS;
  return (
    <CallStage
      name={view.clientName ?? 'Client'}
      status={statusLine(view)}
      time={view.elapsedSeconds === null ? null : clock(view.elapsedSeconds)}
      low={low}
      note={low ? `${clock(left)} of paid time left` : null}
      video={video ? <Pictures clientUid={view.clientVideo ? view.clientUid : null} selfOn={!cameraOff && (view.phase === 'waiting' || view.phase === 'live')} /> : undefined}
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
        ...(video
          ? [
              {
                icon: cameraOff ? ('video-off' as const) : ('video' as const),
                label: cameraOff ? 'Camera on' : 'Camera off',
                active: cameraOff,
                onPress: () => {
                  engine.setCameraOff(!cameraOff);
                  setCameraOff(!cameraOff);
                },
              },
              { icon: 'flip' as const, label: 'Flip', onPress: engine.switchCamera },
            ]
          : []),
        {
          icon: 'speaker',
          label: speaker ? 'Speaker off' : 'Speaker',
          active: speaker,
          onPress: () => {
            engine.setSpeaker(!speaker);
            setSpeaker(!speaker);
          },
        },
        { icon: 'phone-off', label: 'End', danger: true, onPress: confirmEnd },
      ]}
    />
  );
}

/** The client over the whole screen, and the lawyer's own camera in the corner. */
function Pictures({ clientUid, selfOn }: { clientUid: number | null; selfOn: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={StyleSheet.absoluteFill}>
      {clientUid !== null ? <VideoPicture key={clientUid} uid={clientUid} style={StyleSheet.absoluteFill} /> : null}
      {/* Only once the engine runs: Agora ties a picture to it when the view is made. */}
      {selfOn ? (
        <View style={[styles.self, { bottom: insets.bottom + 150 }]} accessibilityLabel="Your camera" accessible>
          <VideoPicture uid={0} onTop style={styles.selfPicture} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm, paddingVertical: Spacing.md },
  heading: { ...Typography.h1, color: LX.ink },
  body: { ...Typography.body, color: LX.inkMuted },
  self: { position: 'absolute', right: Spacing.lg, width: 108, height: 152, borderRadius: Radii.card, overflow: 'hidden' },
  selfPicture: { flex: 1 },
});
