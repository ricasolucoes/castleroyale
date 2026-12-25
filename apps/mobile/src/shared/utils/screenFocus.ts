import { createContext, use } from 'react';

/**
 * Whether the screen around is the one in front. A tab stays mounted behind the others, and
 * behind what is pushed over them. True where nobody says otherwise.
 */
export const ScreenFocusContext = createContext(true);

export const useIsScreenInFront = (): boolean => use(ScreenFocusContext);
