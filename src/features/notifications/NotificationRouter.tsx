import * as Notifications from 'expo-notifications';
import { usePathname, useRouter, useSegments } from 'expo-router';
import type { Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';

import { isInCall } from '@features/room/voiceEngine';
import { useAuth } from '@providers/AuthProvider';
import { getCall } from '@services/orderRoom.service';

import { eventOf, notificationTarget, orderIdOf } from './target';

/** Opens the right screen for a tapped push, and rings for a call while the app is open. */
export function NotificationRouter() {
  const { user } = useAuth();
  const inAuth = useSegments()[0] === '(auth)';
  // The web build has no push module behind these hooks.
  if (Platform.OS === 'web' || user?.role !== 'lawyer' || inAuth) return null;
  return <Router />;
}

function Router() {
  const router = useRouter();
  const pathname = usePathname();
  const here = useRef(pathname);
  useEffect(() => {
    here.current = pathname;
  }, [pathname]);

  // Holds the tap that launched the app too, so a cold start lands correctly.
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<Notifications.NotificationResponse | null>(null);
  useEffect(() => {
    if (!response || handled.current === response) return;
    handled.current = response;
    Notifications.clearLastNotificationResponse();
    const target = notificationTarget(response.notification.request.content.data);
    if (target && here.current !== target) router.push(target as Href);
  }, [response, router]);

  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((n) => {
      const { data } = n.request.content;
      const orderId = orderIdOf(data);
      if (eventOf(data) !== 'call_incoming' || !orderId || AppState.currentState !== 'active' || isInCall()) return;
      const target = `/orders/${orderId}/call`;
      // The push may be late: ring only if the client is still calling.
      getCall(orderId)
        .then(({ call }) => {
          const ringing = call?.status === 'ringing' && !call.startedByMe;
          if (ringing && !isInCall() && here.current !== target) router.push(target as Href);
        })
        // The notification itself is still there to tap.
        .catch(() => {});
    });
    return () => sub.remove();
  }, [router]);

  return null;
}
