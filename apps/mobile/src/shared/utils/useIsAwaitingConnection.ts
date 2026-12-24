import { useSyncExternalStore } from 'react';
import { onlineManager, type UseQueryResult } from '@tanstack/react-query';

const isOnline = () => onlineManager.isOnline();

/**
 * Whether a query is paused because there is no connection.
 *
 * `fetchStatus` alone does not say so: TanStack Query also pauses while the app is
 * in the background, and that pause ends by itself when the player comes back.
 */
export function useIsAwaitingConnection({
  fetchStatus,
}: Pick<UseQueryResult, 'fetchStatus'>): boolean {
  const hasConnection = useSyncExternalStore(onlineManager.subscribe, isOnline, isOnline);
  return fetchStatus === 'paused' && !hasConnection;
}
