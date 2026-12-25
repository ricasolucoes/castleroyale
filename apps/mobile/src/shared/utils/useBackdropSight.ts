import type { SharedValue } from 'react-native-reanimated';

/** Only the browser needs it: see `useBackdropSight.web.ts`. */
export function useBackdropSight(
  _animatedIndex: SharedValue<number>,
  _releaseIndex: number,
  _onChange: (isInSight: boolean) => void,
): void {}
