import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

/**
 * Whether a screen reader is on, followed while the app is open. Always false in the browser,
 * which does not tell: React Native Web answers yes to everyone.
 */
export function useScreenReader(): boolean {
  const [isOn, setIsOn] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    // A change heard before the first answer is newer than it.
    let needsAnswer = true;
    const subscription = AccessibilityInfo.addEventListener('screenReaderChanged', (isEnabled) => {
      needsAnswer = false;
      setIsOn(isEnabled);
    });
    void AccessibilityInfo.isScreenReaderEnabled().then((isEnabled) => {
      if (needsAnswer && isEnabled) setIsOn(true);
    });
    return () => {
      needsAnswer = false;
      subscription.remove();
    };
  }, []);

  return isOn;
}
