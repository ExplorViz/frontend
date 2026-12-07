import { useCallback, useEffect, useMemo, useRef } from 'react';

/**
 * Tracks the {@link AbortSignal} of the request that is currently of interest to a component,
 * e.g. the search that was submitted last. The signal is aborted when the component unmounts.
 * The returned object is stable across renders.
 */
export default function useLatestRequestSignal() {
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  /** Aborts the current request and returns the signal for the request that replaces it. */
  const supersede = useCallback(() => {
    controller.current?.abort();
    controller.current = new AbortController();
    return controller.current.signal;
  }, []);

  /** Returns the signal of the current request, for follow-up requests such as loading its next page. */
  const current = useCallback(() => controller.current?.signal, []);

  return useMemo(() => ({ supersede, current }), [supersede, current]);
}
