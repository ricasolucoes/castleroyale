import { useEffect, useMemo, useRef } from 'react';
import { Platform, type View } from 'react-native';

import { useIsBackgroundHeld } from '@/shared/utils/background';
import { moveReaderFocus } from '@/shared/utils/moveReaderFocus';

type Find = () => View | null | undefined;

export type FocusReturn = {
  /** What opened the sheet. It is looked for only on the way back, when it may be gone. */
  openedBy: (find: Find) => void;
  /** Called by what closes the sheet and stays on the screen, right before it closes. */
  closing: () => void;
  forget: () => void;
};

/** In the browser the focus is lost to the page with the sheet that had it. */
function isFocusElsewhere(): boolean {
  const { activeElement, body } = globalThis.document ?? {};
  return Boolean(activeElement) && activeElement !== body;
}

/**
 * Takes the focus back to what opened a sheet, once that sheet is gone: the screen reader's,
 * and the keyboard's in the browser. Goes in the component that mounts the sheet.
 */
export function useFocusReturn(isScreenReaderOn: boolean): FocusReturn {
  const origin = useRef<Find | null>(null);
  const isDue = useRef(false);
  const isHeld = useIsBackgroundHeld();

  // On every commit: the one that takes the sheet away, or the next, which lets go of
  // what was behind it. Before that nothing there takes the focus.
  useEffect(() => {
    if (!isDue.current || isHeld) return;
    const find = origin.current;
    isDue.current = false;
    origin.current = null;
    if (Platform.OS === 'web' ? isFocusElsewhere() : !isScreenReaderOn) return;
    moveReaderFocus(find?.());
  });

  return useMemo(
    () => ({
      openedBy: (find) => {
        origin.current = find;
        isDue.current = false;
      },
      closing: () => {
        isDue.current = origin.current !== null;
      },
      forget: () => {
        origin.current = null;
        isDue.current = false;
      },
    }),
    [],
  );
}
