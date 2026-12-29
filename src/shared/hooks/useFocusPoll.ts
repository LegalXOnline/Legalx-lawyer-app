import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

/**
 * Repeats a read while the screen is in front and the app is open, waiting
 * `delay(failures in a row)` between the end of one and the start of the next.
 * Nothing runs in the background: a push brings the lawyer back instead.
 *
 * Both arguments must be stable, or the reading restarts on every render.
 */
export function useFocusPoll(read: () => Promise<boolean>, delay: (failures: number) => number) {
  useFocusEffect(
    useCallback(() => {
      let stopped = false;
      let running = false;
      let failures = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const run = async () => {
        clearTimeout(timer);
        if (running) return;
        running = true;
        const ok = await read().catch(() => false);
        running = false;
        failures = ok ? 0 : failures + 1;
        if (!stopped && AppState.currentState === 'active') timer = setTimeout(run, delay(failures));
      };

      void run();
      const state = AppState.addEventListener('change', (next) => {
        clearTimeout(timer);
        if (next === 'active') void run();
      });
      return () => {
        stopped = true;
        clearTimeout(timer);
        state.remove();
      };
    }, [read, delay]),
  );
}
