/**
 * Root layout — Expo Router entry point.
 *
 * ONE theme only (dark). Wraps the app in all shared providers and manages the
 * splash lifecycle through AuthGate, which knows when the stored session has
 * been read.
 */
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';

import { AuthGate } from '@providers/AuthGate';
import { Providers } from '@providers/index';
import { LX } from '@theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <Providers>
      {/* Light icons on the dark ground. */}
      <StatusBar style="light" />
      <AuthGate>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: LX.bg },
            animation: 'slide_from_right',
            animationDuration: 260,
            gestureEnabled: true,
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="orders/[id]" />
          <Stack.Screen name="services/index" />
          <Stack.Screen name="services/[slug]" />
          <Stack.Screen name="+not-found" />
        </Stack>
      </AuthGate>
    </Providers>
  );
}
