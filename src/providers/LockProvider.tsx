import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

import { LX, Spacing, Typography, Radii } from '@theme';

/**
 * Optional biometric lock.
 *
 * Off by default. When the advocate turns it on in Settings, the app covers its
 * contents with a lock the moment it returns from the background (and on launch)
 * until fingerprint / face / device PIN confirms it is them. This is a local
 * device gate only — it never touches the session or the backend.
 */
const FLAG_KEY = 'lx_biometric_lock_enabled';

interface LockState {
  /** Device can do biometric (or device-credential) auth. */
  available: boolean;
  /** The user's setting. */
  enabled: boolean;
  setEnabled: (on: boolean) => Promise<void>;
}

const Ctx = createContext<LockState | null>(null);

export function LockProvider({ children }: { children: ReactNode }) {
  const [available, setAvailable] = useState(false);
  const [enabled, setEnabledState] = useState(false);
  const [locked, setLocked] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);
  const appState = useRef(AppState.currentState);
  const enabledRef = useRef(false);
  const lockedRef = useRef(false);

  const lockNow = useCallback(() => {
    lockedRef.current = true;
    setLocked(true);
  }, []);

  const authenticate = useCallback(async () => {
    setAuthenticating(true);
    try {
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock LegalX for Advocates',
        // Falling back to the device PIN keeps a lawyer out even if a sensor
        // fails to read, rather than trapping them at a dead prompt.
        disableDeviceFallback: false,
      });
      if (res.success) {
        lockedRef.current = false;
        setLocked(false);
      }
    } finally {
      setAuthenticating(false);
    }
  }, []);

  // Capability + stored preference on launch; prompt immediately if it is on.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const hasHardware = await LocalAuthentication.hasHardwareAsync().catch(() => false);
      const enrolled = await LocalAuthentication.isEnrolledAsync().catch(() => false);
      const flag = await SecureStore.getItemAsync(FLAG_KEY).catch(() => null);
      if (cancelled) return;
      const can = hasHardware && enrolled;
      const on = can && flag === '1';
      setAvailable(can);
      setEnabledState(on);
      enabledRef.current = on;
      if (on) {
        lockNow();
        await authenticate();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authenticate, lockNow]);

  // Re-lock on background; re-prompt when coming back to the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const prev = appState.current;
      appState.current = next;
      if (!enabledRef.current) return;
      if (prev === 'active' && (next === 'background' || next === 'inactive')) {
        lockNow();
      } else if (next === 'active' && lockedRef.current) {
        // Only prompts if a background re-lock left us covered.
        void authenticate();
      }
    });
    return () => sub.remove();
  }, [authenticate, lockNow]);

  const setEnabled = useCallback(async (on: boolean) => {
    if (on) {
      // Confirm identity before turning the lock on, so it can never be enabled
      // by someone who cannot then unlock it.
      const res = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Confirm to enable the app lock',
        disableDeviceFallback: false,
      });
      if (!res.success) return;
    }
    await SecureStore.setItemAsync(FLAG_KEY, on ? '1' : '0');
    enabledRef.current = on;
    setEnabledState(on);
  }, []);

  const value = useMemo(() => ({ available, enabled, setEnabled }), [available, enabled, setEnabled]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {locked && (
        <View style={styles.cover}>
          <Text style={styles.brand}>LegalX</Text>
          <Text style={styles.sub}>for Advocates</Text>
          {authenticating ? (
            <ActivityIndicator color={LX.gold} style={{ marginTop: Spacing.xxl }} />
          ) : (
            <Pressable style={styles.btn} onPress={() => void authenticate()}>
              <Text style={styles.btnText}>Unlock</Text>
            </Pressable>
          )}
        </View>
      )}
    </Ctx.Provider>
  );
}

export function useLock(): LockState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useLock must be used inside LockProvider');
  return ctx;
}

const styles = StyleSheet.create({
  cover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: LX.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { ...Typography.display, color: LX.goldText },
  sub: { ...Typography.body, color: LX.inkMuted, marginTop: Spacing.xs },
  btn: {
    marginTop: Spacing.xxxl,
    backgroundColor: LX.gold,
    paddingHorizontal: Spacing.xxl,
    paddingVertical: Spacing.md,
    borderRadius: Radii.button,
  },
  btnText: { ...Typography.label, color: LX.onGold, fontWeight: '700' },
});
