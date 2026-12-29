import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import { startRinging, stopRinging } from '@modules/call-service';
import { isInCall } from '@features/calls/callEngine';
import { agreeToJoin } from '@features/consultations/answer';
import { createRing } from '@features/consultations/ring';
import type { RingSnapshot } from '@features/consultations/ring';
import { isConsultationCall } from '@features/notifications/target';
import { declineConsultation, getIncomingCall } from '@services/consultations.service';
import type { ConsultType } from '@services/consultations.service';
import { clearConsultationAlerts, setRingsInApp } from '@services/push.service';
import { useAuth } from './AuthProvider';
import { useLawyer } from './LawyerProvider';

/**
 * Rings for a new consultation wherever the lawyer is in the app. The timing is
 * in features/consultations/ring.ts; the screen is IncomingCall.
 */
interface IncomingState extends RingSnapshot {
  accept: () => void;
  decline: () => void;
  /** Opens a consultation the lawyer has agreed to join. */
  join: (id: string, type: ConsultType) => void;
  /** This consultation is open already, or was dealt with elsewhere. */
  settle: (id: string) => void;
}

const Ctx = createContext<IncomingState | null>(null);

/** A client waits 20 seconds. */
const RING_SECONDS = 22;

const isActive = () => AppState.currentState === 'active';

export function IncomingProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user } = useAuth();
  const { verified, presence } = useLawyer();
  const lawyerId = user?.role === 'lawyer' ? user.id : null;

  const store = useMemo(
    () => ({
      owner: lawyerId,
      ring: createRing({
        incoming: getIncomingCall,
        decline: declineConsultation,
        now: Date.now,
        isActive,
        isBusy: isInCall,
        setTimer: (run, ms) => setTimeout(run, ms),
        clearTimer: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
      }),
    }),
    [lawyerId],
  );
  const { ring } = store;

  useEffect(() => {
    if (!store.owner) return;
    setRingsInApp(() => !isInCall());
    const state = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        // Silenced on the way out, perhaps only by the unlock prompt.
        if (ring.getSnapshot().call) startRinging(RING_SECONDS);
        return void ring.check();
      }
      ring.rest();
      stopRinging();
    });
    const push = Notifications.addNotificationReceivedListener((n) => {
      if (isConsultationCall(n.request.content.data)) void ring.check();
    });
    return () => {
      setRingsInApp(() => false);
      state.remove();
      push.remove();
      ring.stop();
    };
  }, [store, ring]);

  const listening = lawyerId !== null && verified && presence.online;
  useEffect(() => ring.listen(listening), [ring, listening]);

  const view = useSyncExternalStore(ring.subscribe, ring.getSnapshot, ring.getSnapshot);
  const ringingId = view.call?.consultationId;
  useEffect(() => {
    if (!ringingId) return;
    startRinging(RING_SECONDS);
    return () => {
      stopRinging();
      // The same ring may also be waiting in the notification tray.
      void clearConsultationAlerts(ringingId);
    };
  }, [ringingId]);

  const value = useMemo(() => {
    const join = (id: string, type: ConsultType) => {
      ring.settle(id);
      agreeToJoin(id, type);
      router.push(`/consultation/${id}` as Href);
    };
    return {
      ...view,
      accept: () => {
        const call = ring.accept();
        if (call) join(call.consultationId, call.type);
      },
      decline: () => void ring.decline(),
      join,
      settle: (id: string) => {
        ring.settle(id);
        void clearConsultationAlerts(id);
      },
    };
  }, [view, ring, router]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useIncoming(): IncomingState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useIncoming must be used inside IncomingProvider');
  return ctx;
}
