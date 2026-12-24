import { useCallback } from 'react';
import { hashKey, useQueryClient, type QueryKey, type UseQueryResult } from '@tanstack/react-query';

/**
 * A retry that really asks again. With no data yet, `refetch` would join a
 * paused first load instead of replacing it.
 *
 * Settles when the attempt ends or pauses: a paused one waits for the connection,
 * for as long as that takes.
 *
 * `queryKey` must keep the same identity between renders.
 */
export function useQueryRetry(
  queryKey: QueryKey,
  { data, refetch }: Pick<UseQueryResult, 'data' | 'refetch'>,
): () => Promise<void> {
  const queryClient = useQueryClient();
  const hasData = data !== undefined;

  return useCallback(async () => {
    if (!hasData) await queryClient.cancelQueries({ queryKey, exact: true });

    const queryHash = hashKey(queryKey);
    let unsubscribe = () => {};
    const pause = new Promise<void>((resolve) => {
      unsubscribe = queryClient.getQueryCache().subscribe((event) => {
        if (event.type !== 'updated' || event.query.queryHash !== queryHash) return;
        if (event.action.type === 'pause') resolve();
      });
    });
    await Promise.race([refetch(), pause]);
    unsubscribe();
  }, [queryClient, queryKey, hasData, refetch]);
}
