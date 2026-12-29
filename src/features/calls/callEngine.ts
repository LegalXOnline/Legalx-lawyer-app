import type { ComponentType } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import type { ViewProps } from 'react-native';

import { startCallService, stopCallService } from '@modules/call-service';

/**
 * The Agora engine for every call in the app: voice on orders, voice and video
 * in consultations. Ported from android-ios
 * (features/consultation/useAgoraEngine.tsx).
 *
 * react-native-agora is a native module, absent in Expo Go and on web, so it is
 * loaded lazily. createAgoraRtcEngine() returns one process-wide instance whose
 * handlers are shared by every caller; the owner below keeps it with one call at
 * a time.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Agora = any;

function loadAgora(): Agora | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-agora');
  } catch {
    return null;
  }
}

/** Who holds the shared engine. A call that does not must never touch it. */
let owner: symbol | null = null;

export const isInCall = () => owner !== null;

const tickListeners = new Set<() => void>();
/** Fires every two seconds during a call, also in the background. */
export function onCallTick(listener: () => void): () => void {
  tickListeners.add(listener);
  return () => {
    tickListeners.delete(listener);
  };
}

/** Where a call happens. The server decides all of it. */
export interface CallSeat {
  agoraAppId: string;
  channel: string;
  uid: number;
  token: string;
}

export interface CallEngineEvents {
  joined: () => void;
  otherJoined: (uid: number) => void;
  otherLeft: (hungUp: boolean) => void;
  /** Their camera is sending a picture. */
  otherVideo?: (on: boolean) => void;
  tokenExpiring: () => void;
  /** The token ran out, so this phone is out of the channel until the next one. */
  dropped?: () => void;
  failed: (message: string) => void;
  tick: () => void;
}

export interface CallEngine {
  prepare: () => Promise<string | null>;
  /** The last refusal was a permission, which only the phone's settings can undo. */
  needsSettings: () => boolean;
  join: (seat: CallSeat, events: CallEngineEvents) => string | null;
  renew: (token: string) => void;
  leave: () => void;
  setMuted: (muted: boolean) => void;
  setSpeaker: (on: boolean) => void;
  setCameraOff: (off: boolean) => void;
  switchCamera: () => void;
}

/** Runs one engine call that may already be moot, such as leaving twice. */
function quietly(step: () => void) {
  try {
    step();
  } catch {
    // Not in a channel, or already released.
  }
}

/**
 * Declaring these in the manifest only makes them requestable. Without the grant
 * Agora fails silently: the lawyer hears the client and is not heard.
 */
async function captureAllowed(video: boolean): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const { RECORD_AUDIO, CAMERA } = PermissionsAndroid.PERMISSIONS;
  const wanted = video ? [RECORD_AUDIO, CAMERA] : [RECORD_AUDIO];
  const result = await PermissionsAndroid.requestMultiple(wanted);
  return wanted.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED);
}

const NOT_STARTED = 'The call service did not start on this phone. Reopen the app and try again.';
const BUSY = 'You are already on another call. End it first.';

/** initialize() and joinChannel() return a code instead of throwing. */
function joinFailure(code: unknown): string | null {
  if (typeof code !== 'number' || code >= 0) return null;
  return code === -7 ? NOT_STARTED : `Could not join the call (error ${code}).`;
}

const TOKEN_EXPIRED = 9;
const CONNECTION_FAILED = 5;
/** onUserOffline reasons: 0 hung up, 1 dropped. */
const HUNG_UP = 0;
/** onRemoteVideoStateChanged: 0 stopped, 4 failed; the rest have a picture. */
const NO_PICTURE = [0, 4];

function connectionFailure(state: number, reason: number): string | null {
  if (reason === 3 || reason === 10) return 'This phone was not allowed to join the call.';
  if (reason === 8) return "This call's access was not accepted. Please try again.";
  return state === CONNECTION_FAILED ? 'Could not connect to the call. Please try again.' : null;
}

export function createCallEngine({ video = false }: { video?: boolean } = {}): CallEngine {
  const ticket = Symbol('call');
  const agora = loadAgora();
  let rtc: Agora = null;
  let handler: unknown = null;
  let seat: CallSeat | null = null;
  let expired = false;
  let refused = false;
  // Kept here and not only on the buttons: they can be pressed before the engine
  // exists, and a new one starts with everything on.
  const wants = { muted: false, cameraOff: false, speaker: video };

  const applyCamera = () => {
    if (!video) return;
    // Stops the camera itself, not only the sending: its light goes out.
    rtc?.enableLocalVideo(!wants.cameraOff);
    rtc?.muteLocalVideoStream(wants.cameraOff);
    if (!wants.cameraOff) rtc?.startPreview();
  };
  const applyWants = () => {
    quietly(() => rtc?.muteLocalAudioStream(wants.muted));
    quietly(applyCamera);
  };

  const joinChannel = (token: string) =>
    rtc.joinChannel(token, seat!.channel, seat!.uid, {
      clientRoleType: agora.ClientRoleType.ClientRoleBroadcaster,
      publishMicrophoneTrack: true,
      publishCameraTrack: video,
      autoSubscribeAudio: true,
      autoSubscribeVideo: video,
    });

  return {
    prepare: async () => {
      refused = false;
      if (!agora) return 'Calls need the installed app. This preview cannot make them.';
      if (owner) return BUSY;
      owner = ticket;
      if (await captureAllowed(video)) return null;
      refused = true;
      return video
        ? 'Camera and microphone access is needed for a video call. Allow both in the phone settings and try again.'
        : 'Microphone access is needed for a call. Allow it in the phone settings and try again.';
    },

    needsSettings: () => refused,

    join: (next, events) => {
      if (owner !== ticket) return BUSY;
      seat = next;
      expired = false;
      const outOfChannel = () => {
        if (expired) return;
        expired = true;
        events.dropped?.();
      };
      try {
        rtc = agora.createAgoraRtcEngine();
        const failure = joinFailure(
          rtc.initialize({
            appId: next.agoraAppId,
            channelProfile: agora.ChannelProfileType.ChannelProfileCommunication,
          }),
        );
        if (failure) return failure;

        handler = {
          onJoinChannelSuccess: () => {
            applyWants();
            quietly(() => rtc?.setEnableSpeakerphone(wants.speaker));
            events.joined();
          },
          onUserJoined: (_c: unknown, uid: number) => events.otherJoined(uid),
          onUserOffline: (_c: unknown, _uid: number, reason: number) => events.otherLeft(reason === HUNG_UP),
          onRemoteVideoStateChanged: (_c: unknown, _uid: number, state: number) =>
            events.otherVideo?.(!NO_PICTURE.includes(state)),
          onTokenPrivilegeWillExpire: () => events.tokenExpiring(),
          onRequestToken: () => {
            outOfChannel();
            events.tokenExpiring();
          },
          // A refused join reports itself here, not on the joinChannel call.
          onConnectionStateChanged: (_c: unknown, state: number, reason: number) => {
            if (reason === TOKEN_EXPIRED) {
              outOfChannel();
              events.tokenExpiring();
              return;
            }
            const failed = connectionFailure(state, reason);
            if (failed) events.failed(failed);
          },
          // Every two seconds from native code, so it still arrives with the app
          // in the background, where Android stops JavaScript timers.
          onRtcStats: () => {
            events.tick();
            tickListeners.forEach((l) => l());
          },
        };
        rtc.registerEventHandler(handler);
        rtc.enableAudio();
        if (video) {
          rtc.enableVideo();
        } else {
          rtc.disableVideo();
        }
        applyWants();
        rtc.setDefaultAudioRouteToSpeakerphone(wants.speaker);

        // Before the join: the grants have to be held when capture begins, or a
        // lawyer who switches apps while connecting goes silent.
        startCallService(video);
        return joinFailure(joinChannel(next.token));
      } catch {
        return NOT_STARTED;
      }
    },

    renew: (token) => {
      if (owner !== ticket || !rtc) return;
      quietly(() => {
        if (expired) {
          // Agora has already dropped us from the channel: join it again.
          expired = false;
          rtc.leaveChannel();
          joinChannel(token);
        } else {
          rtc.renewToken(token);
        }
      });
    },

    leave: () => {
      if (owner !== ticket) return;
      owner = null;
      stopCallService();
      if (!rtc) return;
      if (handler) quietly(() => rtc.unregisterEventHandler(handler));
      if (video) quietly(() => rtc.stopPreview());
      quietly(() => rtc.leaveChannel());
      // Frees the microphone and camera. Without it Android stays in its in-call
      // audio mode.
      quietly(() => rtc.release());
      rtc = null;
      handler = null;
    },

    setMuted: (muted) => {
      wants.muted = muted;
      quietly(() => rtc?.muteLocalAudioStream(muted));
    },
    setSpeaker: (on) => {
      wants.speaker = on;
      quietly(() => rtc?.setEnableSpeakerphone(on));
    },
    setCameraOff: (off) => {
      wants.cameraOff = off;
      quietly(applyCamera);
    },
    switchCamera: () => quietly(() => rtc?.switchCamera()),
  };
}

type VideoViewProps = ViewProps & { canvas: { uid: number }; zOrderMediaOverlay?: boolean };

let videoView: ComponentType<VideoViewProps> | null | undefined;
/** The native picture, `uid: 0` being this phone's own camera. Null where there is none. */
export function getVideoView(): ComponentType<VideoViewProps> | null {
  if (videoView === undefined) videoView = loadAgora()?.RtcSurfaceView ?? null;
  return videoView ?? null;
}
