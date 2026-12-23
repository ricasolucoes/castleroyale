import type { ReactNode } from 'react';
import { View } from 'react-native';

import { SheetHeader, type SheetHeaderProps } from '@/shared/components/SheetHeader';
import { useTheme } from '@/theme';

export type SheetContentProps = SheetHeaderProps & { children: ReactNode };

/**
 * The body of an upgrade sheet. The column stops growing on a tablet, where a
 * label and its value would otherwise drift to opposite ends of the screen.
 */
export function SheetContent({ title, onClose, children }: SheetContentProps) {
  const theme = useTheme();

  return (
    <View
      style={{
        width: '100%',
        maxWidth: theme.spacing['3xl'] * 12,
        alignSelf: 'center',
        gap: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.lg,
      }}
    >
      <SheetHeader title={title} onClose={onClose} />
      {children}
    </View>
  );
}
