import { View } from 'react-native';

import { SheetText } from '@/shared/components/SheetContent';
import { Timer, type TimerProps } from '@/shared/components/Timer';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';

export type LabelledTimerProps = Pick<TimerProps, 'targetTimestamp' | 'onFinish'> & {
  label: string;
};

/** A countdown that says what it is counting down to. */
export function LabelledTimer({ label, ...timer }: LabelledTimerProps) {
  const theme = useTheme();
  const isTablet = useIsTablet();

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: theme.spacing.sm }}>
      <SheetText variant="label" color={theme.color.text.secondary}>
        {label}
      </SheetText>
      <Timer {...timer} isLarge={isTablet} />
    </View>
  );
}
