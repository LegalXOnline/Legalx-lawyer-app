import { requireOptionalNativeModule } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { Platform } from 'react-native';

const native = requireOptionalNativeModule<{ setSecure: (secure: boolean) => boolean }>('SecureScreen');

function setSecure(secure: boolean) {
  if (Platform.OS !== 'android') return;
  try {
    native?.setSecure(secure);
  } catch {
    // An older install without the module still works, only unprotected.
  }
}

/** Keeps a screen with bank or tax numbers out of screenshots and the recent-apps picture. */
export function useSecureScreen() {
  useFocusEffect(
    useCallback(() => {
      setSecure(true);
      return () => setSecure(false);
    }, []),
  );
}
