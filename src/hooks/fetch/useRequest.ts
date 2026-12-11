import { useCallback, useEffect, useState } from 'react';

interface RequestOptions {
  /** If set, a failed request is repeated after this many milliseconds until it succeeds. */
  retryAfterMs?: number;
}

export interface RequestState<T> {
  /** What the last successful request answered. Kept while the request is repeated; null before that. */
  data: T | null;
  isLoading: boolean;
  /** Whether the latest request failed. */
  hasFailed: boolean;
  /** Sends the request again, e.g. after what it asks for was changed. */
  reload: () => void;
}

/**
 * Sends a request when the component mounts, and again whenever `request` changes or `reload` is called.
 * Answers that arrive after the component unmounted, or after a newer request was sent, are discarded.
 *
 * `request` must be stable across renders (defined outside the component, or memoized).
 */
export default function useRequest<T>(
  request: () => Promise<T>,
  { retryAfterMs }: RequestOptions = {}
): RequestState<T> {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasFailed, setHasFailed] = useState(false);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let retryTimeout: ReturnType<typeof setTimeout> | undefined;

    const send = async () => {
      setIsLoading(true);
      try {
        const answer = await request();
        if (cancelled) return;

        setData(answer);
        setHasFailed(false);
        setIsLoading(false);
      } catch {
        if (cancelled) return;

        setHasFailed(true);
        if (retryAfterMs === undefined) {
          setIsLoading(false);
        } else {
          retryTimeout = setTimeout(send, retryAfterMs);
        }
      }
    };

    void send();

    return () => {
      cancelled = true;
      clearTimeout(retryTimeout);
    };
  }, [request, retryAfterMs, reloads]);

  const reload = useCallback(() => setReloads((count) => count + 1), []);

  return { data, isLoading, hasFailed, reload };
}
