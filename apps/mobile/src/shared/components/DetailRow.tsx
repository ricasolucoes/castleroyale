import type { ReactNode } from 'react';
import { View } from 'react-native';

import { Text } from '@/shared/components/Text';
import { useTheme } from '@/theme';

export type DetailRowProps = { label: string; children: ReactNode };

/** A label and its value. Labels share one column so the values line up. */
export function DetailRow({ label, children }: DetailRowProps) {
  const theme = useTheme();

  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
      <Text
        variant="label"
        color={theme.color.text.secondary}
        style={{ minWidth: theme.spacing['3xl'] + theme.spacing.lg }}
      >
        {label}
      </Text>
      <View style={{ flex: 1, gap: theme.spacing.xs }}>{children}</View>
    </View>
  );
}
