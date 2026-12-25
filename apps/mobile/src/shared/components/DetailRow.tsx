import { createContext, useContext, type ReactNode } from 'react';
import { View } from 'react-native';

import { SheetText } from '@/shared/components/SheetContent';
import { useIsTablet } from '@/shared/utils/useIsTablet';
import { useTheme } from '@/theme';

export type DetailRowProps = { label: string; children: ReactNode };

const WideLabelsContext = createContext(false);

/**
 * Rows with a `LabelledTimer` among them: its label is longer than the column, so
 * the column grows to hold it and every value moves along. Only where there is such
 * a timer (`isOn`), because a phone has no width to spare for it.
 */
export function WideDetailLabels({ isOn, children }: { isOn: boolean; children: ReactNode }) {
  return <WideLabelsContext.Provider value={isOn}>{children}</WideLabelsContext.Provider>;
}

/** The label column of the rows around, or null where a timer stands on its own. */
export function useWideLabelColumn(): { minWidth: number; gap: number } | null {
  const { spacing } = useTheme();
  const isTablet = useIsTablet();
  if (!useContext(WideLabelsContext)) return null;
  return isTablet
    ? { minWidth: spacing['3xl'] * 2 + spacing.lg, gap: spacing.sm }
    : { minWidth: spacing['3xl'] + spacing['2xl'] + spacing.md, gap: spacing.xs };
}

/**
 * A label and its value. Labels share one column so the values line up. The longest one,
 * "Você tem", takes a little of the gap: 63pt on a phone, 81 on a tablet.
 */
export function DetailRow({ label, children }: DetailRowProps) {
  const theme = useTheme();
  const isTablet = useIsTablet();
  const wide = useWideLabelColumn();

  return (
    <View style={{ flexDirection: 'row', gap: wide?.gap ?? theme.spacing.sm }}>
      <SheetText
        variant="label"
        color={theme.color.text.secondary}
        style={{
          minWidth:
            wide?.minWidth ??
            theme.spacing['3xl'] + theme.spacing[isTablet ? '2xl' : 'lg'] + theme.spacing.xs,
        }}
      >
        {label}
      </SheetText>
      <View
        style={{
          flex: 1,
          gap: theme.spacing.xs,
          // Four costs still take one line at 360: they may use half the side margin.
          ...(wide && !isTablet && { marginRight: -theme.spacing.sm }),
        }}
      >
        {children}
      </View>
    </View>
  );
}
