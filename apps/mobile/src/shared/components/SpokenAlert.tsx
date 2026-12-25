import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, View, type ViewProps } from 'react-native';

import { useIsScreenInFront } from '@/shared/utils/screenFocus';

export type SpokenAlertProps = Omit<
  ViewProps,
  'accessible' | 'accessibilityRole' | 'accessibilityLabel' | 'accessibilityLiveRegion'
> & {
  /** What is said, in order, for what is written in it. */
  message: string | readonly string[];
  /** Waits for its turn instead of interrupting: for what is not the answer to a press. */
  isPolite?: boolean;
  /** Which failed attempt it answers. Another one is said again, though in the same words. */
  attempt?: number;
};

const asSentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

function spoken(message: SpokenAlertProps['message']): string {
  if (typeof message === 'string') return message;
  return message.map((line, i) => (i < message.length - 1 ? asSentence(line) : line)).join(' ');
}

/**
 * A failure or a warning that shows up on its own, said once by a screen reader when it does
 * and again only when its words change, or when they answer another `attempt`. Mount it
 * with the message.
 *
 * One means for each system, or it would be said twice. Android reads a live region and only
 * describes the role. A view that is one before it is on the screen reports nothing of its own
 * when it gets there, so it becomes one right after, and stays one unless its words change out
 * of the front, where nobody hears them. iOS has no live region, so there it is announced. Both
 * wait for the screen to be in front, with no modal sheet over it. In the browser the role
 * already is a live region, and one that is read when it is inserted with its words, as a plain
 * one is not.
 *
 * Another attempt is another element, for the same reason: it is new to every system.
 */
export function SpokenAlert({ attempt = 0, ...alert }: SpokenAlertProps) {
  return <Alert key={attempt} {...alert} />;
}

function Alert({ message, isPolite = false, ...rest }: Omit<SpokenAlertProps, 'attempt'>) {
  const text = spoken(message);
  const isInFront = useIsScreenInFront();
  const lastSaid = useRef<string | null>(null);
  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    if (isInFront) lastSaid.current = text;
    setIsLive(lastSaid.current === text);
  }, [text, isInFront]);

  useEffect(() => {
    if (Platform.OS !== 'ios' || !isInFront || lastSaid.current === text) return;
    lastSaid.current = text;
    if (isPolite) AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
    else AccessibilityInfo.announceForAccessibility(text);
  }, [text, isInFront, isPolite]);

  return (
    <View
      {...rest}
      accessible
      accessibilityRole="alert"
      accessibilityLabel={text}
      {...(isLive && {
        accessibilityLiveRegion: isPolite ? 'polite' : 'assertive',
      })}
    />
  );
}
