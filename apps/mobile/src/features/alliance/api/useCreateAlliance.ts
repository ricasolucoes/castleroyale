import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AllianceData } from '@castleroyale/contracts';

import { ApiError, apiRequest } from '@/api/client';
import { commitFeedback, rejectFeedback } from '@/shared/feedback/haptics';

import { ALLIANCE_QUERY } from './useAllianceQuery';

/**
 * Found an alliance. The answer is the same document the alliance tab reads, so
 * it goes straight into the cache.
 *
 * `apiRequest` attaches a fresh Idempotency-Key per call. If the connection drops
 * after the server committed, the next attempt is refused with
 * `ALREADY_IN_ALLIANCE`: the tab then reads the alliance that does exist.
 *
 * `always` because the default mode would hold the request while offline and
 * send it on reconnection, long after the player gave up on it.
 */
export function useCreateAlliance() {
  const queryClient = useQueryClient();
  const { queryKey } = ALLIANCE_QUERY;

  return useMutation({
    networkMode: 'always',
    mutationFn: (alliance: { name: string; tag: string }) =>
      apiRequest<AllianceData>(
        '/game/alliance',
        { method: 'POST', body: JSON.stringify(alliance) },
        { authenticated: true },
      ),
    onSuccess: async (created) => {
      commitFeedback();
      // A read that started before the founding would land after it and bring the form back.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, created);
    },
    onError: (error) => {
      rejectFeedback();
      if (error instanceof ApiError && error.code === 'ALREADY_IN_ALLIANCE') {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });
}
