import { AccessibilityInfo, Platform, type View } from 'react-native';

/** Takes the screen reader to an element, which on the web needs a `tabIndex`. */
export function moveReaderFocus(target: View | null | undefined): void {
  if (!target) return;
  if (Platform.OS === 'web') {
    // Scrolling to it would shift a sheet's clipped container for good.
    (target as unknown as HTMLElement).focus({ preventScroll: true });
  } else AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
}
