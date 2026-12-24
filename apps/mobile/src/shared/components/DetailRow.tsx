import type { ReactNode } from 'react';
import { View } from 'react-native';

import { SheetText } from '@/shared/components/SheetContent';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';

export type DetailRowProps = { label: string; children: ReactNode };

/** A label and its value. Labels share one column so the values line up. */
export function DetailRow({ label, children }: DetailRowProps) {
  const theme = useTheme();
  const isTablet = useIsTablet();

  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
      <SheetText
        variant="label"
        color={theme.color.text.secondary}
        style={{ minWidth: theme.spacing['3xl'] + theme.spacing[isTablet ? '2xl' : 'lg'] }}
      >
        {label}
      </SheetText>
      <View style={{ flex: 1, gap: theme.spacing.xs }}>{children}</View>
    </View>
  );
}
