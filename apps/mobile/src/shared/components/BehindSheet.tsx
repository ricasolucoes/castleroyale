import { View, type ViewProps } from 'react-native';

import { useIsBackgroundHeld } from '@/shared/utils/background';
import { ScreenFocusContext, useIsScreenInFront } from '@/shared/utils/screenFocus';

/** Android, iOS and the browser, in this order. Only the last also keeps the keyboard out. */
const OUT_OF_REACH = {
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
  inert: true,
} as const;

/**
 * What a sheet with a backdrop covers: while one is open, no screen reader and no Tab gets
 * here, and an alert that shows up waits for it to close. Never around a modal sheet: out of
 * the front, it would let go of what it holds.
 */
export function BehindSheet(props: Omit<ViewProps, keyof typeof OUT_OF_REACH>) {
  const isHeld = useIsBackgroundHeld();
  const isInFront = useIsScreenInFront();

  return (
    <ScreenFocusContext value={isInFront && !isHeld}>
      {/* Never collapsed: Android would move everything in it to another parent, and back. */}
      <View {...props} collapsable={false} {...(isHeld && OUT_OF_REACH)} />
    </ScreenFocusContext>
  );
}
