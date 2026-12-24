import { useSyncExternalStore } from 'react';

import { isDeviceOffline } from '@/shared/utils/failure';

/** React Native has a `window` without events: there, nothing announces the connection. */
function subscribe(onChange: () => void): () => void {
  const target = globalThis.window as Partial<Window> | undefined;
  target?.addEventListener?.('online', onChange);
  target?.addEventListener?.('offline', onChange);
  return () => {
    target?.removeEventListener?.('online', onChange);
    target?.removeEventListener?.('offline', onChange);
  };
}

/** `isDeviceOffline`, for a screen that has to change when the connection does. */
export function useIsDeviceOffline(): boolean {
  return useSyncExternalStore(subscribe, isDeviceOffline, () => false);
}
