import { useEffect, useMemo } from 'react';
import type { UseMutationResult } from '@tanstack/react-query';

import { ApiError } from '@/api/client';
import { describeFailure, isDeviceOffline } from '@/shared/utils/failure';

/** What the device said about its connection when the order was sent. */
export type OrderContext = { sentOffline: boolean };

export const noteConnection = (): OrderContext => ({ sentOffline: isDeviceOffline() });

/**
 * - `unsent`: the device had no connection, so nothing left it.
 * - `refused`: the server read the order and said no.
 * - `unconfirmed`: anything else. The server may have carried it out.
 */
export type OrderOutcome = 'unsent' | 'refused' | 'unconfirmed';

export type OrderFailure = {
  outcome: OrderOutcome;
  /** Translation key of the cause. */
  message: string;
  /** Translation key of what became of the order. */
  detail: string;
};

export function describeOrderFailure(error: unknown, sentOffline: boolean): OrderFailure {
  const { cause, message } = describeFailure(error);

  let outcome: OrderOutcome = 'unconfirmed';
  if (error instanceof ApiError && error.status < 500) outcome = 'refused';
  // Offline only at the end is not enough: the connection may have dropped after the order left.
  else if (cause === 'offline' && sentOffline) outcome = 'unsent';

  return {
    outcome,
    // The usual messages say "try again", which could send an order that arrived twice.
    message: outcome === 'unconfirmed' ? `order.cause_${cause}` : message,
    detail: `order.${outcome}`,
  };
}

/**
 * The part of an order's state that belongs to the item on screen.
 *
 * A sheet stays mounted while the player goes from one item to another, and so
 * does its mutation: without this, one building's failure would show up on the next.
 *
 * @param code The item on screen, or null while the sheet is closed.
 */
export function useOrder(
  {
    error,
    isPending,
    variables,
    context,
    reset,
  }: Pick<
    UseMutationResult<unknown, Error, string, OrderContext>,
    'error' | 'isPending' | 'variables' | 'context' | 'reset'
  >,
  code: string | null,
): { isPending: boolean; failure: OrderFailure | null } {
  const isCurrent = code !== null && variables === code;

  // Described once per error: the connection may be back by the next render.
  const failure = useMemo(
    () => (error ? describeOrderFailure(error, context?.sentOffline ?? false) : null),
    [error, context],
  );

  // Leaving the item dismisses its failure, so it is not there on the way back.
  useEffect(() => {
    if (error && !isCurrent) reset();
  }, [error, isCurrent, reset]);

  return { isPending: isPending && isCurrent, failure: isCurrent ? failure : null };
}
