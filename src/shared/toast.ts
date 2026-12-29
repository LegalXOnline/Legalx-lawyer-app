import { AccessibilityInfo, Platform, ToastAndroid } from 'react-native';

import { successTap } from './haptics';

/** A short confirmation that needs no answer. */
export function toast(text: string): void {
  successTap();
  if (Platform.OS === 'android') ToastAndroid.show(text, ToastAndroid.SHORT);
  else AccessibilityInfo.announceForAccessibility(text);
}
