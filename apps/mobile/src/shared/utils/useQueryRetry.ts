import { useCallback } from 'react';
import { useQueryClient, type QueryKey, type UseQueryResult } from '@tanstack/react-query';

/**
 * A retry that really asks again. With no data yet, `refetch` would join a
 * paused first load instead of replacing it.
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
    await refetch();
  }, [queryClient, queryKey, hasData, refetch]);
}
