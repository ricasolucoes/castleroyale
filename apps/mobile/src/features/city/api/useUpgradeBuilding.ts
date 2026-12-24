import { useCallback, useSyncExternalStore } from 'react';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import type { Construction } from '@castleroyale/contracts';

import { apiRequest } from '@/api/client';
import { commitFeedback, rejectFeedback } from '@/shared/feedback/haptics';
import { noteConnection } from '@/shared/utils/useOrder';

const CITY_KEY = ['game', 'city'];

/**
 * When the cached city arrived, or null while it is in doubt. A failed order
 * invalidates it before the failure is reported, and only a successful reread
 * clears that; a failed or paused one leaves it in doubt.
 * It only watches the cache: it never asks for a reread of its own.
 */
function useTrustedCityAt(queryClient: QueryClient): number | null {
  const subscribe = useCallback(
    (onChange: () => void) => queryClient.getQueryCache().subscribe(onChange),
    [queryClient],
  );
  const trustedAt = () => {
    const state = queryClient.getQueryState(CITY_KEY);
    const isTrusted =
      state?.status === 'success' && !state.isInvalidated && state.fetchStatus !== 'paused';
    return isTrusted ? state.dataUpdatedAt : null;
  };
  return useSyncExternalStore(subscribe, trustedAt, trustedAt);
}

/**
 * Start a building upgrade.
 *
 * `onSettled` fires on both outcomes, not just a happy path: a refusal means
 * the server's state moved without us (another device spent the resources, an
 * order freed a slot), so the honest response to both outcomes is to refetch
 * truth and let the CTA re-derive itself — never to patch the cache
 * optimistically (docs/mobile/architecture.md).
 * `apiRequest` attaches a fresh Idempotency-Key per call, which is correct: a
 * retry after a refusal is a new logical operation, not a replay of the old one.
 *
 * `always` because the default mode would hold the order while offline and send
 * it on reconnection, long after the player gave up on it.
 */
export function useUpgradeBuilding() {
  const queryClient = useQueryClient();
  const trustedCityAt = useTrustedCityAt(queryClient);
  const upgrade = useMutation({
    networkMode: 'always',
    onMutate: noteConnection,
    mutationFn: (buildingCode: string) =>
      apiRequest<{ construction: Construction }>(
        `/game/city/buildings/${encodeURIComponent(buildingCode)}/upgrade`,
        { method: 'POST' },
        { authenticated: true },
      ),
    // Feedback follows the server's answer, never the tap: a refusal must not
    // feel like a confirmation, and the tap itself is already acknowledged by
    // the CTA's pressed state.
    onSuccess: () => commitFeedback(),
    onError: () => rejectFeedback(),
    onSettled: (_order, error) => {
      const reread = queryClient.invalidateQueries({ queryKey: CITY_KEY });
      // An accepted order stays pending until the city shows it. A failed one is
      // reported now: offline, the reread pauses until the connection is back.
      return error ? undefined : reread;
    },
  });

  return { ...upgrade, trustedCityAt };
}
