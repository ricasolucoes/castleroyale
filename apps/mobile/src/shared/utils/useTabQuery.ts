import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useIsOutdated } from './useIsOutdated';

type TabQueryOptions<TData> = {
  /** Must keep the same identity between renders: declare both outside the component. */
  queryKey: readonly string[];
  queryFn: () => Promise<TData>;
};

/**
 * Server state behind one tab, with the same connection rules as `useCityQuery`.
 *
 * A tab stays mounted once visited, so coming back to it is not a mount and
 * TanStack Query sees no reason to look at the data again. On focus,
 * `prefetchQuery` does: it asks the server only when the data is older than the
 * app's global `staleTime`, and joins a request already running.
 */
export function useTabQuery<TData>({ queryKey, queryFn }: TabQueryOptions<TData>) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey, queryFn, networkMode: 'offlineFirst' });
  const isOutdated = useIsOutdated(query);
  const [isPulled, setIsPulled] = useState(false);
  const { refetch } = query;

  useFocusEffect(
    useCallback(() => {
      void queryClient.prefetchQuery({ queryKey, queryFn, networkMode: 'offlineFirst' });
    }, [queryClient, queryKey, queryFn]),
  );

  return {
    data: query.data,
    error: query.error,
    isOutdated,
    isPaused: query.fetchStatus === 'paused',
    isFetching: query.isFetching,
    /** Only a pull shows the pull indicator; a refresh on focus is silent. */
    isPulling: isPulled && query.isFetching,
    pull: () => {
      setIsPulled(true);
      void refetch().finally(() => setIsPulled(false));
    },
    /** With no data yet, `refetch` joins a paused first load instead of replacing it. */
    retry: async () => {
      if (query.data === undefined) await queryClient.cancelQueries({ queryKey });
      await refetch();
    },
  };
}

export type TabQuery<TData> = ReturnType<typeof useTabQuery<TData>>;
