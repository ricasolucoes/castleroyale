import { View } from 'react-native';

import { ProgressEdge } from './ProgressEdge';
import { SheetText } from './SheetContent';
import { progressPercent, useTickingNow } from '@/shared/utils/serverProgress';
import { useTheme } from '@/theme';

type OrderProgressProps = {
  order: { started_at: string; finishes_at: string };
  skew: number;
  label: string;
};

export function OrderProgress({ order, skew, label }: OrderProgressProps) {
  const theme = useTheme();
  const now = useTickingNow(true);
  const start = Date.parse(order.started_at);
  const finish = Date.parse(order.finishes_at);
  // Leave completion to the timer and the next server snapshot.
  if (!(finish > start) || now >= finish + skew) return null;
  const percent = progressPercent(order.started_at, order.finishes_at, now, skew);
  const whole = Math.floor(percent);
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: whole }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}
    >
      <View style={{ flex: 1, height: theme.spacing.xs }}>
        <ProgressEdge percent={percent} />
      </View>
      <SheetText variant="label" color={theme.color.accent.bronze}>
        {`${whole}%`}
      </SheetText>
    </View>
  );
}
