import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, View } from 'react-native';

import { useReduceMotion } from '@/shared/utils/useReduceMotion';

/** The `small` size of `ActivityIndicator` on every platform, and the line height of a label. */
export const LOADING_MARK_SIZE = 20;
/** Its `large` size: the other one iOS can draw. */
const LARGE_SPINNER_SIZE = 36;

/**
 * Turns while something is in flight; a still hourglass for who asked the system for
 * less motion. Hidden from screen readers: the words next to it say what is loading.
 */
export function LoadingMark({
  color,
  size = LOADING_MARK_SIZE,
}: {
  color: string;
  /** Of the box, and of the hourglass; the spinner is the largest that fits in it. */
  size?: number;
}) {
  // Empty, but already in its place, until the system answers.
  const reduceMotion = useReduceMotion();

  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      {reduceMotion === true && (
        <MaterialCommunityIcons name="timer-sand" size={size} color={color} />
      )}
      {reduceMotion === false && (
        <ActivityIndicator size={size >= LARGE_SPINNER_SIZE ? 'large' : 'small'} color={color} />
      )}
    </View>
  );
}
