import { View } from 'react-native';

import { Text } from '@/shared/components/Text';
import { Timer, type TimerProps } from '@/shared/components/Timer';
import { useTheme } from '@/theme';

export type LabelledTimerProps = Pick<TimerProps, 'targetTimestamp' | 'onFinish'> & {
  label: string;
};

/** A countdown that says what it is counting down to. */
export function LabelledTimer({ label, ...timer }: LabelledTimerProps) {
  const theme = useTheme();

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: theme.spacing.sm }}>
      <Text variant="label" color={theme.color.text.secondary}>
        {label}
      </Text>
      <Timer {...timer} />
    </View>
  );
}
