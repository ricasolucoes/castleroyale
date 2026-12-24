import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useIsAwaitingConnection } from './useIsAwaitingConnection';
import { useIsOutdated } from './useIsOutdated';
import { useQueryRetry } from './useQueryRetry';

type TabQueryOptions<TData> = {
  /** Must keep the same identity between renders: declare both outside the component. */
  queryKey: readonly string[];
  queryFn: () => Promise<TData>;
  /** For data that changes on its own, with no event to announce it. */
  refetchInterval?: number;
};

/**
 * Server state behind one screen, with the same connection rules as `useCityQuery`.
 *
 * A tab stays mounted once visited, so coming back to it is not a mount and
 * TanStack Query sees no reason to look at the data again. On focus,
 * `prefetchQuery` does: it asks the server only when the data is older than the
 * app's global `staleTime`, and joins a request already running.
 */
export function useTabQuery<TData>({
  queryKey,
  queryFn,
  refetchInterval,
}: TabQueryOptions<TData>) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey,
    queryFn,
    networkMode: 'offlineFirst',
    ...(refetchInterval !== undefined && { refetchInterval }),
  });
  const isOutdated = useIsOutdated(query);
  const isPaused = useIsAwaitingConnection(query);
  const [isPulled, setIsPulled] = useState(false);
  const { refetch } = query;
  const retry = useQueryRetry(queryKey, query);

  useFocusEffect(
    useCallback(() => {
      void queryClient.prefetchQuery({ queryKey, queryFn, networkMode: 'offlineFirst' });
    }, [queryClient, queryKey, queryFn]),
  );

  return {
    data: query.data,
    dataUpdatedAt: query.dataUpdatedAt,
    error: query.error,
    isOutdated,
    isPaused,
    /** Also while the app is in the background, which only holds the request back. */
    isFetching: query.fetchStatus !== 'idle' && !isPaused,
    /** Only a pull shows the pull indicator; a refresh on focus is silent. */
    isPulling: isPulled && query.isFetching,
    pull: () => {
      setIsPulled(true);
      void refetch().finally(() => setIsPulled(false));
    },
    retry,
  };
}

export type TabQuery<TData> = ReturnType<typeof useTabQuery<TData>>;
