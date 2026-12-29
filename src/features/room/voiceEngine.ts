import { PermissionsAndroid, Platform } from 'react-native';

import { startCallService, stopCallService } from '@modules/call-service';
import type { CallToken } from '@services/models';

import type { EngineEvents, VoiceEngine } from './callSession';

/**
 * The Agora engine for order calls: voice only, ported from android-ios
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

/** Runs one engine call that may already be moot, such as leaving twice. */
function quietly(step: () => void) {
  try {
    step();
  } catch {
    // Not in a channel, or already released.
  }
}

/**
 * Declaring the microphone in the manifest only makes it requestable. Without
 * the grant Agora fails silently: the lawyer hears the client and is not heard.
 */
async function microphoneAllowed(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

/** initialize() and joinChannel() return a code instead of throwing. */
function joinFailure(code: unknown): string | null {
  if (typeof code !== 'number' || code >= 0) return null;
  if (code === -7) return 'The call service did not start on this phone. Reopen the app and try again.';
  return `Could not join the call (error ${code}).`;
}

const TOKEN_EXPIRED = 9;
const CONNECTION_FAILED = 5;
/** onUserOffline reasons: 0 hung up, 1 dropped. */
const HUNG_UP = 0;

function connectionFailure(state: number, reason: number): string | null {
  if (reason === 3 || reason === 10) return 'This phone was not allowed to join the call.';
  if (reason === 8) return "This call's access was not accepted. Please try again.";
  return state === CONNECTION_FAILED ? 'Could not connect to the call. Please try again.' : null;
}

export interface OrderVoiceEngine extends VoiceEngine {
  setMuted: (muted: boolean) => void;
  setSpeaker: (on: boolean) => void;
}

export function createVoiceEngine(): OrderVoiceEngine {
  const ticket = Symbol('order-call');
  const agora = loadAgora();
  let rtc: Agora = null;
  let handler: unknown = null;
  let call: CallToken | null = null;
  let expired = false;

  const joinChannel = (token: string) =>
    rtc.joinChannel(token, call!.channel, call!.uid, {
      clientRoleType: agora.ClientRoleType.ClientRoleBroadcaster,
      publishMicrophoneTrack: true,
      publishCameraTrack: false,
      autoSubscribeAudio: true,
      autoSubscribeVideo: false,
    });

  return {
    prepare: async () => {
      if (!agora) return 'Calls need the installed app. This preview cannot make them.';
      if (owner) return 'You are already on another call. End it first.';
      owner = ticket;
      return (await microphoneAllowed())
        ? null
        : 'Microphone access is needed for a call. Allow it in the phone settings and try again.';
    },

    join: (next: CallToken, events: EngineEvents) => {
      if (owner !== ticket) return 'You are already on another call. End it first.';
      call = next;
      try {
        rtc = agora.createAgoraRtcEngine();
        const refused = joinFailure(
          rtc.initialize({
            appId: next.agoraAppId,
            channelProfile: agora.ChannelProfileType.ChannelProfileCommunication,
          }),
        );
        if (refused) return refused;

        handler = {
          onJoinChannelSuccess: () => events.joined(),
          onUserJoined: () => events.otherJoined(),
          onUserOffline: (_c: unknown, _uid: number, reason: number) => events.otherLeft(reason === HUNG_UP),
          onTokenPrivilegeWillExpire: () => events.tokenExpiring(),
          onRequestToken: () => {
            expired = true;
            events.tokenExpiring();
          },
          // A refused join reports itself here, not on the joinChannel call.
          onConnectionStateChanged: (_c: unknown, state: number, reason: number) => {
            if (reason === TOKEN_EXPIRED) {
              expired = true;
              events.tokenExpiring();
              return;
            }
            const failure = connectionFailure(state, reason);
            if (failure) events.failed(failure);
          },
          // Every two seconds from native code, so it still arrives with the app
          // in the background, where Android stops JavaScript timers.
          onRtcStats: () => events.tick(),
        };
        rtc.registerEventHandler(handler);
        rtc.enableAudio();
        rtc.disableVideo();
        rtc.setDefaultAudioRouteToSpeakerphone(false);

        // Before the join: the microphone grant has to be held when capture
        // begins, or a lawyer who switches apps while connecting goes silent.
        startCallService(false);
        return joinFailure(joinChannel(next.token));
      } catch {
        return 'The call service did not start on this phone. Reopen the app and try again.';
      }
    },

    renew: (token: string) => {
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
      quietly(() => rtc.leaveChannel());
      // Frees the microphone. Without it Android stays in its in-call audio mode.
      quietly(() => rtc.release());
      rtc = null;
    },

    setMuted: (muted) => quietly(() => rtc?.muteLocalAudioStream(muted)),
    setSpeaker: (on) => quietly(() => rtc?.setEnableSpeakerphone(on)),
  };
}
