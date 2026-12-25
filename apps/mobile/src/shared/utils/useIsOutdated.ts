import { useState } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';

import { useIsAwaitingConnection } from './useIsAwaitingConnection';
import { useIsDeviceOffline } from './useIsDeviceOffline';

/**
 * Whether the last attempt to refresh a query did not reach an answer: it failed,
 * or it is paused waiting for a connection.
 *
 * Stays true while a new attempt runs, until one succeeds. A paused query carries
 * no error, and one without data drops its error on every new attempt, so without
 * that memory the warning would vanish on every retry.
 *
 * With data, a pause is forgotten once the connection is back and the attempt goes on:
 * nothing failed. A query that did fail keeps its error, and so its warning, until an
 * attempt succeeds.
 *
 * Without data this tells the two waits apart: false is the first load, true is a
 * load that already failed and keeps its message until there is data.
 *
 * The memory is the component's: a screen mounted again starts over with the first
 * load, until the query fails or pauses again.
 */
export function useHasFailedRefresh(
  query: Pick<UseQueryResult, 'isError' | 'isSuccess' | 'fetchStatus' | 'errorUpdateCount'>,
): boolean {
  const { isError, isSuccess, fetchStatus, errorUpdateCount } = query;
  const isAwaitingConnection = useIsAwaitingConnection(query);
  const isBlocked = isError || isAwaitingConnection;
  const hasNoConnection = useIsAwaitingConnection({ fetchStatus: 'paused' });
  const hasRecovered =
    isSuccess && (fetchStatus === 'idle' || (fetchStatus === 'fetching' && !hasNoConnection));
  // How many failures the query had when it was last blocked. A query only adds to
  // them, so fewer means another query: a cleared cache, or a new key. A query that
  // was paused before any failure has none to compare, so its memory does pass on to
  // the next one, until that one succeeds.
  const [blockedAt, setBlockedAt] = useState(isBlocked ? errorUpdateCount : null);
  const wasBlocked = blockedAt !== null && errorUpdateCount >= blockedAt;

  if (isBlocked && blockedAt !== errorUpdateCount) setBlockedAt(errorUpdateCount);
  if (hasRecovered && blockedAt !== null) setBlockedAt(null);

  return isBlocked || (wasBlocked && !hasRecovered);
}

/**
 * `useHasFailedRefresh`, and also data on screen while the device is known to have no
 * connection: nothing can refresh it, so there is no attempt to wait for. This half has
 * no memory. It ends with the connection, and leaves no failure behind to explain.
 */
export function useIsOutdated(
  query: Parameters<typeof useHasFailedRefresh>[0] & Pick<UseQueryResult, 'data'>,
): boolean {
  const hasFailedRefresh = useHasFailedRefresh(query);
  const isDeviceOffline = useIsDeviceOffline();
  return hasFailedRefresh || (isDeviceOffline && query.data !== undefined);
}
