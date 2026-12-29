import { Platform, Vibration } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/**
 * The call foreground service.
 *
 * Android only, and optional even there: the module is absent in Expo Go and on
 * web, where a missing native module would otherwise take the bundle down. A
 * call still works without it — right up until the app is backgrounded.
 */
interface CallServiceNative {
  start: (video: boolean) => boolean;
  stop: () => boolean;
  startRinging?: (longestSeconds: number) => boolean;
  stopRinging?: () => boolean;
}

const native = requireOptionalNativeModule<CallServiceNative>('CallService');

export function startCallService(video: boolean): void {
  if (Platform.OS !== 'android' || !native) return;
  try {
    native.start(video);
  } catch {
    // Losing background capture is worse than a crash here would be useful.
  }
}

export function stopCallService(): void {
  if (Platform.OS !== 'android' || !native) return;
  try {
    native.stop();
  } catch {
    // Already stopped, or the service never started.
  }
}

/** Rings until told to stop, or for `longestSeconds`, following the phone's silent and vibrate modes. */
export function startRinging(longestSeconds: number): void {
  if (Platform.OS === 'web') return;
  try {
    if (native?.startRinging) native.startRinging(longestSeconds);
    // No module (Expo Go, iOS): a buzz is still better than a silent screen.
    else Vibration.vibrate([0, 800, 1200], true);
  } catch {
    // The call is on screen either way.
  }
}

export function stopRinging(): void {
  if (Platform.OS === 'web') return;
  try {
    if (native?.stopRinging) native.stopRinging();
    else Vibration.cancel();
  } catch {
    // Nothing was ringing.
  }
}
