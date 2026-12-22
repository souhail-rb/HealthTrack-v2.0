import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

import { getErrorMessage } from '../api/client';

/** Loads data each time the screen gains focus. Pass a function defined outside the component. */
export function useQuery<T>(fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current; // only the newest request may update the screen
    try {
      const result = await fetcher();
      if (request !== latest.current) return;
      setData(result);
      setError(null);
    } catch (e) {
      if (request === latest.current) setError(getErrorMessage(e));
    }
  }, [fetcher]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        latest.current++;
      };
    }, [load]),
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  return { data, error, refreshing, refresh };
}
