import { View } from 'react-native';

import { useWideLabelColumn } from '@/shared/components/DetailRow';
import { SheetText } from '@/shared/components/SheetContent';
import { Timer, type TimerProps } from '@/shared/components/Timer';
import { spokenDuration, useMinutesLeft } from '@/shared/utils/spokenDuration';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';
import { useTranslation } from '@/i18n/useTranslation';

export type LabelledTimerProps = Pick<TimerProps, 'targetTimestamp' | 'onFinish'> & {
  label: string;
};

/** A countdown that says what it is counting down to. */
export function LabelledTimer({ label, ...timer }: LabelledTimerProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const isTablet = useIsTablet();
  const column = useWideLabelColumn();
  const minutesLeft = useMinutesLeft(timer.targetTimestamp);

  return (
    <View
      accessible
      accessibilityLabel={`${label} ${spokenDuration(minutesLeft * 60, t)}`}
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: column?.gap ?? theme.spacing.sm,
      }}
    >
      <SheetText
        variant="label"
        color={theme.color.text.secondary}
        style={column && { minWidth: column.minWidth }}
      >
        {label}
      </SheetText>
      <Timer {...timer} isLarge={isTablet} />
    </View>
  );
}
