import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

/**
 * Loads one API resource and keeps the lifecycle honest: state is never written
 * after unmount, the error stays an `ApiError` (status + code intact) and
 * `reload()` re-fetches without a page refresh.
 *
 * @param {string} path                 API path, e.g. `/api/analytics`.
 * @param {object} [options]
 * @param {Array<string|number>} [options.deps] Re-fetch when these values change.
 * @returns {{data: any, error: Error|null, loading: boolean, reload: () => void}}
 */
export function useResource(path, { deps = [] } = {}) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);
  const depKey = deps.join('|');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    api(path).then(
      (result) => {
        if (!alive) return;
        setData(result);
        setLoading(false);
      },
      (failure) => {
        if (!alive) return;
        setError(failure);
        setLoading(false);
      },
    );
    return () => {
      alive = false;
    };
  }, [path, depKey, nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  return { data, error, loading, reload };
}
