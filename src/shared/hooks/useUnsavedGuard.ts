import { useCallback } from 'react';
import { Alert } from 'react-native';

import { useBackGuard } from './useBackGuard';

/**
 * Asks before typed changes are thrown away, and stays put while they are being
 * saved. Returns the back action to use.
 */
export function useUnsavedGuard(dirty: boolean, onBack: () => void, saving = false): () => void {
  const guarded = useCallback(() => {
    if (saving) return;
    if (!dirty) return onBack();
    Alert.alert('Discard your changes?', 'They have not been saved.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: onBack },
    ]);
  }, [dirty, saving, onBack]);
  useBackGuard(dirty || saving, guarded);
  return guarded;
}
