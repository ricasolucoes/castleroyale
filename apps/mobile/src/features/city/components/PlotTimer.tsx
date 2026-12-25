import { useEffect, useState } from 'react';

import { Text } from '@/shared/components/Text';
import { formatDuration } from '@/shared/components/Timer';

export type PlotTimerProps = {
  /** Skew-corrected, in device epoch ms. */
  targetTimestamp: number;
  isLarge: boolean;
  color: string;
};

/**
 * The countdown on a plot's plate. The shared `Timer` always writes in the theme's own
 * ink, which the filled plate of a selected plot does not hold at AA in both themes.
 */
export function PlotTimer({ targetTimestamp, isLarge, color }: PlotTimerProps) {
  const [now, setNow] = useState(() => Date.now());
  const isRunning = now < targetTimestamp;

  useEffect(() => {
    if (!isRunning) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isRunning]);

  return (
    <Text
      variant={isLarge ? 'heading' : 'numeric'}
      color={color}
      style={isLarge && { fontVariant: ['tabular-nums'] }}
    >
      {formatDuration(targetTimestamp - now)}
    </Text>
  );
}
