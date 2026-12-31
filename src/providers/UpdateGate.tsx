import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Platform } from 'react-native';

import { UpdateRequiredScreen } from '@features/auth/UpdateRequiredScreen';
import { getAppVersion } from '@services/config.service';
import { mustUpdate } from './appVersion';

/**
 * Asks once, on launch, whether this build still works with the server. Until the
 * answer comes, and if it never does, the app opens as usual: being offline is not
 * being out of date.
 */
export function UpdateGate({ children }: { children: ReactNode }) {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    getAppVersion()
      .then((info) => setBlocked(mustUpdate(info, Constants.expoConfig?.version, Platform.OS)))
      .catch(() => undefined);
  }, []);

  return blocked ? <UpdateRequiredScreen /> : children;
}
