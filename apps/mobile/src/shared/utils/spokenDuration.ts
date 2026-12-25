import { useCallback, useSyncExternalStore } from 'react';

import type { TranslateFn } from '@/i18n/useTranslation';

/**
 * Minutes until a deadline, rounded up, and 0 without one. It only changes by the minute,
 * so a label that carries it is not read again every second.
 */
export function useMinutesLeft(targetTimestamp: number | null): number {
  const subscribe = useCallback(
    (onTick: () => void) => {
      if (targetTimestamp === null) return () => undefined;
      const interval = setInterval(() => {
        onTick();
        if (Date.now() >= targetTimestamp) clearInterval(interval);
      }, 1000);
      return () => clearInterval(interval);
    },
    [targetTimestamp],
  );
  return useSyncExternalStore(subscribe, () =>
    targetTimestamp === null ? 0 : Math.max(0, Math.ceil((targetTimestamp - Date.now()) / 60_000)),
  );
}

/** "1 hour and 30 minutes": `formatDuration` would be read as a time of day. */
export function spokenDuration(totalSeconds: number, t: TranslateFn): string {
  const amounts = [
    ['hours', Math.floor(totalSeconds / 3600)],
    ['minutes', Math.floor((totalSeconds % 3600) / 60)],
    ['seconds', Math.floor(totalSeconds % 60)],
  ] as const;
  const parts = amounts
    .filter(([, value]) => value > 0)
    .map(([unit, value]) =>
      value === 1 ? t(`common.${unit}_one`) : t(`common.${unit}`, { count: value }),
    );
  const last = parts.pop();
  if (last === undefined) return t('common.minutes', { count: 0 });
  return parts.length === 0 ? last : t('common.and', { first: parts.join(', '), last });
}
