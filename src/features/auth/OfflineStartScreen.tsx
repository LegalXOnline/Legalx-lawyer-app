import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@providers/AuthProvider';
import { ErrorState } from '@shared/components/feedback/ErrorState';
import { LoadingIndicator } from '@shared/components/feedback/LoadingIndicator';
import { LX } from '@theme';

/** A session is stored but could not be checked. The lawyer is not signed out. */
export function OfflineStartScreen() {
  const { refresh } = useAuth();
  const [checking, setChecking] = useState(false);

  const retry = () => {
    setChecking(true);
    void refresh().finally(() => setChecking(false));
  };

  return (
    <View style={styles.root}>
      {checking ? (
        <LoadingIndicator />
      ) : (
        <ErrorState
          title="Could not reach LegalX"
          message="You are still signed in. Check your connection and try again."
          onRetry={retry}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', backgroundColor: LX.bg },
});
