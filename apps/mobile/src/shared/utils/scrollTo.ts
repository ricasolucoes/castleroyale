import { AccessibilityInfo, type ScrollView } from 'react-native';

/** Scrolls with movement, unless the player asked the system for less of it. */
export async function scrollTo(
  view: ScrollView | null,
  position: { x?: number; y?: number },
): Promise<void> {
  const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled();
  view?.scrollTo({ ...position, animated: !reduceMotion });
}
