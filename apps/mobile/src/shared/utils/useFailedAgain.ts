import { useState } from 'react';

type Attempt = { failure: string; hasStarted: boolean };

/**
 * Counts the player's own attempts that ended in the failure already on screen, for the
 * `attempt` of a `SpokenAlert`: its words are the same, so nothing else tells that there was
 * an answer. A reread nobody asked for is not counted, nor is a failure with other words,
 * which is said for being new.
 *
 * @param failure What is said of the failure.
 * @param isAnswered No attempt is under way, and `failure` is about the last one.
 * @returns the count, and what to call when the player tries again.
 */
export function useFailedAgain(failure: string, isAnswered: boolean): [number, () => void] {
  const [count, setCount] = useState(0);
  const [attempt, setAttempt] = useState<Attempt | null>(null);

  // The press comes a render or more before the request is seen under way.
  if (attempt && !attempt.hasStarted && !isAnswered) setAttempt({ ...attempt, hasStarted: true });
  if (attempt?.hasStarted && isAnswered) {
    setAttempt(null);
    if (attempt.failure === failure) setCount(count + 1);
  }

  return [count, () => setAttempt({ failure, hasStarted: false })];
}
