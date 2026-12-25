import { create } from 'zustand';

/** How many open sheets keep what is behind them out of reach. */
const useHolds = create<{ count: number }>(() => ({ count: 0 }));

const add = (change: number) => useHolds.setState(({ count }) => ({ count: count + change }));

/** Puts everything in a `BehindSheet` out of reach, until the function it returns is called. */
export function holdBackground(): () => void {
  add(1);
  return () => add(-1);
}

export const useIsBackgroundHeld = (): boolean => useHolds(({ count }) => count > 0);
