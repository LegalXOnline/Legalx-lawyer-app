/**
 * App-level providers, composed once and imported from src/app/_layout.tsx.
 *
 *   GestureHandlerRootView  — required by react-native-gesture-handler
 *   SafeAreaProvider        — required by react-native-safe-area-context
 *   AuthProvider            — session + signed-in user
 *   LawyerProvider          — the advocate's record, availability, heartbeat
 *   WorkProvider            — the lawyer's document orders and services
 *   IncomingProvider        — rings for new consultations
 *   LockProvider            — optional biometric app lock (renders the overlay)
 */
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';

import { AuthProvider } from './AuthProvider';
import { IncomingProvider } from './IncomingProvider';
import { LawyerProvider } from './LawyerProvider';
import { LockProvider } from './LockProvider';
import { WorkProvider } from './WorkProvider';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Without seeded metrics the provider renders nothing until native
          reports insets, so the first frame is empty. */}
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <AuthProvider>
          <LawyerProvider>
            <WorkProvider>
              <IncomingProvider>
                <LockProvider>{children}</LockProvider>
              </IncomingProvider>
            </WorkProvider>
          </LawyerProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
