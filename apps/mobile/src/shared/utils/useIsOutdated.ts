import { useState } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';

/**
 * Whether the last attempt to refresh a query did not reach an answer: it failed,
 * or it is paused waiting for a connection.
 *
 * Stays true while a new attempt runs, until one succeeds. A paused query carries
 * no error, so without that memory the warning would vanish on every retry.
 */
export function useIsOutdated(
  query: Pick<UseQueryResult, 'isError' | 'isSuccess' | 'fetchStatus'>,
): boolean {
  const { isError, isSuccess, fetchStatus } = query;
  const isBlocked = isError || fetchStatus === 'paused';
  const hasRecovered = isSuccess && fetchStatus === 'idle';
  const [wasBlocked, setWasBlocked] = useState(isBlocked);

  if (isBlocked && !wasBlocked) setWasBlocked(true);
  if (hasRecovered && wasBlocked) setWasBlocked(false);

  return isBlocked || (wasBlocked && !hasRecovered);
}
