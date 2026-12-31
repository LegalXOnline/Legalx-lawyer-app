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

import { IncomingCall } from '@features/consultations/IncomingCall';
import { NotificationRouter } from '@features/notifications/NotificationRouter';
import { AuthGate } from '@providers/AuthGate';
import { Providers } from '@providers/index';
import { UpdateGate } from '@providers/UpdateGate';
import { LX } from '@theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <Providers>
      {/* Light icons on the dark ground. */}
      <StatusBar style="light" />
      <UpdateGate>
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
          <Stack.Screen name="orders/[id]/index" />
          {/* A swipe back would drop a call, an upload or an unsaved form. */}
          <Stack.Screen name="orders/[id]/call" options={{ gestureEnabled: false }} />
          <Stack.Screen name="orders/[id]/deliver" options={{ gestureEnabled: false }} />
          <Stack.Screen name="orders/[id]/filing" options={{ gestureEnabled: false }} />
          <Stack.Screen name="consultation/[id]" options={{ gestureEnabled: false }} />
          <Stack.Screen name="offers" />
          <Stack.Screen name="notifications" />
          <Stack.Screen name="settings/profile" options={{ gestureEnabled: false }} />
          <Stack.Screen name="settings/consultations" options={{ gestureEnabled: false }} />
          <Stack.Screen name="settings/tax" options={{ gestureEnabled: false }} />
          <Stack.Screen name="settings/bank" options={{ gestureEnabled: false }} />
          <Stack.Screen name="services/index" />
          <Stack.Screen name="services/[slug]" />
          <Stack.Screen name="+not-found" />
        </Stack>
        <NotificationRouter />
        <IncomingCall />
      </AuthGate>
      </UpdateGate>
    </Providers>
  );
}
