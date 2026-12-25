import { runOnJS, useAnimatedReaction, type SharedValue } from 'react-native-reanimated';

/**
 * Tells when a backdrop goes out of sight and when it is back, at the index where it lets go
 * of the touches. `inert` takes the clicks from what is behind too, and the sheet only
 * reports that it closed after its spring has settled.
 */
export function useBackdropSight(
  animatedIndex: SharedValue<number>,
  releaseIndex: number,
  onChange: (isInSight: boolean) => void,
): void {
  useAnimatedReaction(
    () => animatedIndex.value > releaseIndex,
    (isInSight, wasInSight) => {
      // It starts out of sight, on its way up.
      if (wasInSight !== null && isInSight !== wasInSight) runOnJS(onChange)(isInSight);
    },
    [releaseIndex, onChange],
  );
}
