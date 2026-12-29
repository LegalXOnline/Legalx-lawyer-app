import * as Haptics from 'expo-haptics';
import { AccessibilityInfo, Platform } from 'react-native';

/**
 * A light touch when something changes state. Off for people who have asked the
 * phone for less motion, and silent wherever there is no motor.
 */
let quiet = Platform.OS === 'web';

if (!quiet) {
  AccessibilityInfo.isReduceMotionEnabled()
    .then((on) => {
      quiet = on;
    })
    .catch(() => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => {
    quiet = on;
  });
}

/** A switch, a tab or a choice moved. */
export function selectionTap(): void {
  if (!quiet) Haptics.selectionAsync().catch(() => {});
}

/** Something was saved, sent or accepted. */
export function successTap(): void {
  if (!quiet) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
