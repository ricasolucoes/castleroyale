import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Whether the player asked the system for less motion, read once on mount. `null` until
 * the system answers, so nothing moves before it is known to be welcome.
 */
export function useReduceMotion(): boolean | null {
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  useEffect(() => {
    let isCurrent = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((isEnabled) => {
      if (isCurrent) setReduceMotion(isEnabled);
    });
    return () => {
      isCurrent = false;
    };
  }, []);

  return reduceMotion;
}
