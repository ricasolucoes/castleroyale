import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ActivityIndicator, View } from 'react-native';

import { useReduceMotion } from '@/shared/utils/useReduceMotion';

/** The `small` size of `ActivityIndicator` on every platform, and the line height of a label. */
export const LOADING_MARK_SIZE = 20;

/**
 * Turns while something is in flight; a still hourglass for who asked the system for
 * less motion. Hidden from screen readers: the words next to it say what is loading.
 */
export function LoadingMark({ color }: { color: string }) {
  // Empty, but already in its place, until the system answers.
  const reduceMotion = useReduceMotion();

  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: LOADING_MARK_SIZE, height: LOADING_MARK_SIZE }}
    >
      {reduceMotion === true && (
        <MaterialCommunityIcons name="timer-sand" size={LOADING_MARK_SIZE} color={color} />
      )}
      {reduceMotion === false && <ActivityIndicator size="small" color={color} />}
    </View>
  );
}
