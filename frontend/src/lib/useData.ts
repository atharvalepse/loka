import { useCallback, useEffect, useState } from "react";

export interface DataState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  /** Re-run the fetch (used by error-state "Try again" buttons). */
  reload: () => void;
}

// Fetch helper that re-runs when the dependency (e.g. politician id or the
// global time window) changes, with cancellation of stale responses.
export function useData<T>(fetcher: () => Promise<T>, dep: unknown): DataState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    // Don't fetch until the dependency (e.g. politician id) is available.
    if (dep === null || dep === undefined) {
      setLoading(false);
      setData(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    fetcher()
      .then((d) => alive && setData(d))
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dep, version]);

  return { data, loading, error, reload };
}
