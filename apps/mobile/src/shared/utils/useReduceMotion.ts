import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the player asks the system for less motion, now: it follows the setting while
 * the app is open. `null` until the system answers, so nothing moves before it is known
 * to be welcome.
 */
export function useReduceMotion(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    // A change that arrives before the first answer is newer than it.
    let isAwaitingAnswer = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (isEnabled) => {
      isAwaitingAnswer = false;
      setReduceMotion(isEnabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then((isEnabled) => {
      if (isAwaitingAnswer) setReduceMotion(isEnabled);
    });
    return () => {
      isAwaitingAnswer = false;
      subscription.remove();
    };
  }, []);

  return reduceMotion;
}
