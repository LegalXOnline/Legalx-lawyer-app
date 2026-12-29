import { useCallback, useState } from 'react';

import { messageOf } from '../errors';
import { createSubmitGate } from '../resource';

/** One button press at a time, with its spinner and its error. */
export function useAction() {
  const [gate] = useState(createSubmitGate);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (task: () => Promise<void>) => {
      if (!gate.tryEnter()) return;
      setBusy(true);
      setError(null);
      try {
        await task();
      } catch (err) {
        setError(messageOf(err));
      } finally {
        setBusy(false);
        gate.leave();
      }
    },
    [gate],
  );

  return { busy, error, setError, run };
}
